import { createFileRoute } from "@tanstack/react-router";

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function normalisePhone(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;

  const digits = String(value).replace(/\D/g, "");

  if (/^07\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^01\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^254[17]\d{8}$/.test(digits)) return digits;

  return null;
}

function nairobiDate() {
  return new Date(Date.now() + 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function mpesaTimestamp() {
  return new Date(Date.now() + 3 * 60 * 60 * 1000)
    .toISOString()
    .replace(/[-:TZ.]/g, "")
    .slice(0, 14);
}

export const Route = createFileRoute("/api/payments/mpesa/callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const callback = body?.Body?.stkCallback;

          if (!callback?.CheckoutRequestID) {
            return json({ ResultCode: 0, ResultDesc: "Callback received" });
          }

          const { supabaseAdmin } = await import(
            "@/integrations/supabase/client.server"
          );

          const { data: paymentRequest, error: lookupError } =
            await supabaseAdmin
              .from("mpesa_payment_requests")
              .select("*")
              .eq("checkout_request_id", callback.CheckoutRequestID)
              .maybeSingle();

          if (lookupError) {
            console.error("M-Pesa callback lookup failed:", lookupError);
            return json({ error: "Could not find payment request." }, 500);
          }

          if (!paymentRequest) {
            console.error("Unknown M-Pesa checkout:", callback.CheckoutRequestID);
            return json({ ResultCode: 0, ResultDesc: "Unknown checkout ignored" });
          }

          // Safaricom may retry callbacks. Do not record an already completed payment again.
          if (paymentRequest.status === "successful") {
            return json({ ResultCode: 0, ResultDesc: "Payment already processed" });
          }

          const resultCode = Number(callback.ResultCode);
          const resultDescription = String(callback.ResultDesc ?? "");

          if (resultCode !== 0) {
            await supabaseAdmin
              .from("mpesa_payment_requests")
              .update({
                status: "failed",
                result_code: resultCode,
                result_description: resultDescription,
                callback_payload: body,
              })
              .eq("id", paymentRequest.id)
              .eq("status", "pending");

            return json({ ResultCode: 0, ResultDesc: "Payment failure recorded" });
          }

          const items = callback.CallbackMetadata?.Item ?? [];

          const metadata: Record<string, unknown> = {};
          for (const item of items) {
            if (item?.Name) metadata[item.Name] = item.Value;
          }

          const receipt = String(metadata.MpesaReceiptNumber ?? "");
          const amount = Number(metadata.Amount);
          const phone = normalisePhone(metadata.PhoneNumber);

          if (
            !receipt ||
            !Number.isFinite(amount) ||
            !phone ||
            amount !== Number(paymentRequest.amount) ||
            phone !== normalisePhone(paymentRequest.phone_number)
          ) {
            console.error("M-Pesa callback details did not match the payment request.", {
              checkoutRequestId: callback.CheckoutRequestID,
            });
            return json({ error: "Payment details could not be verified." }, 400);
          }

          const consumerKey = process.env.MPESA_CONSUMER_KEY;
          const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
          const shortcode = process.env.MPESA_SHORTCODE;
          const passkey = process.env.MPESA_PASSKEY;
          const environment = process.env.MPESA_ENVIRONMENT || "sandbox";

          if (!consumerKey || !consumerSecret || !shortcode || !passkey) {
            console.error("M-Pesa credentials are missing.");
            return json({ error: "Payment verification is unavailable." }, 500);
          }

          const baseUrl =
            environment === "production"
              ? "https://api.safaricom.co.ke"
              : "https://sandbox.safaricom.co.ke";

          // Verify the successful STK transaction with Safaricom before recording it.
          const credentials = Buffer.from(
            `${consumerKey}:${consumerSecret}`
          ).toString("base64");

          const tokenResponse = await fetch(
            `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
            {
              headers: { Authorization: `Basic ${credentials}` },
            }
          );

          const tokenData = await tokenResponse.json();

          if (!tokenResponse.ok || !tokenData.access_token) {
            console.error("Could not obtain M-Pesa verification token.");
            return json({ error: "Could not verify payment with Safaricom." }, 502);
          }

          const timestamp = mpesaTimestamp();
          const password = Buffer.from(
            `${shortcode}${passkey}${timestamp}`
          ).toString("base64");

          const queryResponse = await fetch(
            `${baseUrl}/mpesa/stkpushquery/v1/query`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${tokenData.access_token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                BusinessShortCode: shortcode,
                Password: password,
                Timestamp: timestamp,
                CheckoutRequestID: callback.CheckoutRequestID,
              }),
            }
          );

          const queryData = await queryResponse.json();

          if (
            !queryResponse.ok ||
            String(queryData.ResultCode) !== "0"
          ) {
            console.error("Safaricom STK verification was not successful:", queryData);
            return json({ error: "Safaricom has not confirmed this payment yet." }, 502);
          }

          const paymentTable =
            paymentRequest.billing_type === "school_management"
              ? "school_payments"
              : paymentRequest.billing_type === "ai_planner"
                ? "ai_payments"
                : null;

          if (!paymentTable) {
            console.error("Unknown billing type:", paymentRequest.billing_type);
            return json({ error: "Unknown billing type." }, 400);
          }

          // Check whether this M-Pesa receipt has already been recorded.
          const { data: existingReceipt, error: receiptError } =
            await supabaseAdmin
              .from("mpesa_payment_requests")
              .select("id")
              .eq("mpesa_receipt_number", receipt)
              .neq("id", paymentRequest.id)
              .maybeSingle();

          if (receiptError) {
            console.error("Receipt lookup failed:", receiptError);
            return json({ error: "Could not verify payment receipt." }, 500);
          }

          if (existingReceipt) {
            return json({ ResultCode: 0, ResultDesc: "Receipt already processed" });
          }

          // Record the confirmed payment in the correct billing system.
          const { error: insertError } = await (supabaseAdmin as any)
            .from(paymentTable)
            .insert({
              invoice_id: paymentRequest.invoice_id,
              school_id: paymentRequest.school_id,
              amount,
              method: "M-Pesa",
              reference: receipt,
              paid_on: nairobiDate(),
              status: "confirmed",
              notes: "Automatically confirmed through Safaricom M-Pesa STK Push.",
            });

          if (insertError) {
            console.error("Could not record confirmed M-Pesa payment:", insertError);
            return json({ error: "Could not record the confirmed payment." }, 500);
          }

          const { error: updateError } = await supabaseAdmin
            .from("mpesa_payment_requests")
            .update({
              status: "successful",
              result_code: resultCode,
              result_description: resultDescription,
              mpesa_receipt_number: receipt,
              callback_payload: body,
            })
            .eq("id", paymentRequest.id)
            .eq("status", "pending");

          if (updateError) {
            console.error("Could not update M-Pesa request:", updateError);
            return json({ error: "Payment was recorded but request status needs review." }, 500);
          }

          return json({ ResultCode: 0, ResultDesc: "Payment successfully recorded" });
        } catch (error) {
          console.error("M-Pesa callback error:", error);
          return json({ error: "Callback processing failed." }, 500);
        }
      },
    },
  },
});