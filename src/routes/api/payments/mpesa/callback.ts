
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
            console.error("M-Pesa lookup failed:", lookupError);
            return json({ ResultCode: 1, ResultDesc: "Lookup failed" }, 500);
          }

          if (!paymentRequest) {
            console.error("Unknown M-Pesa checkout:", callback.CheckoutRequestID);
            return json({ ResultCode: 0, ResultDesc: "Unknown checkout ignored" });
          }

          if (paymentRequest.status === "successful") {
            return json({ ResultCode: 0, ResultDesc: "Already processed" });
          }

          if (paymentRequest.status !== "pending") {
            return json({ ResultCode: 0, ResultDesc: "Request is not pending" });
          }

          const resultCode = Number(callback.ResultCode);
          const resultDescription = String(callback.ResultDesc ?? "");

          if (resultCode !== 0) {
            const { error } = await supabaseAdmin
              .from("mpesa_payment_requests")
              .update({
                status: "failed",
                result_code: resultCode,
                result_description: resultDescription,
                callback_payload: body,
              })
              .eq("id", paymentRequest.id)
              .eq("status", "pending");

            if (error) {
              console.error("Could not record failed payment:", error);
              return json({ ResultCode: 1, ResultDesc: "Update failed" }, 500);
            }

            return json({ ResultCode: 0, ResultDesc: "Failure recorded" });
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
            console.error("M-Pesa callback details do not match the request.");
            return json({ ResultCode: 1, ResultDesc: "Payment details mismatch" }, 400);
          }

          const consumerKey = process.env.MPESA_CONSUMER_KEY;
          const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
          const shortcode = process.env.MPESA_SHORTCODE;
          const passkey = process.env.MPESA_PASSKEY;
          const environment = process.env.MPESA_ENVIRONMENT || "sandbox";

          if (
            !consumerKey ||
            !consumerSecret ||
            !shortcode ||
            !passkey ||
            !paymentRequest.stk_timestamp
          ) {
            console.error("M-Pesa verification configuration is incomplete.");
            return json({ ResultCode: 1, ResultDesc: "Verification unavailable" }, 500);
          }

          const baseUrl =
            environment === "production"
              ? "https://api.safaricom.co.ke"
              : "https://sandbox.safaricom.co.ke";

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
            console.error("M-Pesa authentication failed.");
            return json({ ResultCode: 1, ResultDesc: "Verification failed" }, 502);
          }

          const timestamp = paymentRequest.stk_timestamp;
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
            console.error("Safaricom has not verified the payment:", queryData);
            return json({ ResultCode: 1, ResultDesc: "Payment not verified yet" }, 502);
          }

          const { data: recorded, error: recordError } =
            await supabaseAdmin.rpc("record_mpesa_payment", {
              _request_id: paymentRequest.id,
              _receipt: receipt,
              _amount: amount,
              _paid_on: nairobiDate(),
              _callback_payload: body,
              _result_code: resultCode,
              _result_description: resultDescription,
            });

          if (recordError) {
            console.error("Atomic payment recording failed:", recordError);
            return json({ ResultCode: 1, ResultDesc: "Payment recording failed" }, 500);
          }

          if (!recorded?.success) {
            return json({ ResultCode: 1, ResultDesc: "Payment not recorded" }, 500);
          }

          return json({
            ResultCode: 0,
            ResultDesc: "Payment successfully recorded",
          });
        } catch (error) {
          console.error("M-Pesa callback error:", error);
          return json({ ResultCode: 1, ResultDesc: "Callback processing failed" }, 500);
        }
      },
    },
  },
});
