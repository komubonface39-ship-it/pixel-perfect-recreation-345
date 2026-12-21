
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function normalisePhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (/^07\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^01\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  return null;
}

function mpesaTimestamp() {
  const date = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return date.toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
}

export const Route = createFileRoute("/api/payments/mpesa/stk-push")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const authHeader = request.headers.get("authorization");
          if (!authHeader?.startsWith("Bearer ")) {
            return json({ error: "Please sign in again." }, 401);
          }

          const token = authHeader.slice(7);
          const url = process.env.SUPABASE_URL;
          const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

          if (!url || !publishableKey) {
            return json({ error: "Authentication configuration is missing." }, 500);
          }

          const userClient = createClient<Database>(url, publishableKey, {
            global: {
              headers: { Authorization: `Bearer ${token}` },
            },
            auth: {
              persistSession: false,
              autoRefreshToken: false,
            },
          });

          const { data: claimsData, error: authError } =
            await userClient.auth.getClaims(token);

          const userId = claimsData?.claims?.sub;

          if (authError || !userId) {
            return json({ error: "Your session is invalid. Please sign in again." }, 401);
          }

          const body = await request.json();
          const { invoiceId, billingType, phoneNumber } = body ?? {};

          if (
            typeof invoiceId !== "string" ||
            !["school_management", "ai_planner"].includes(billingType) ||
            typeof phoneNumber !== "string"
          ) {
            return json({ error: "Invalid payment details." }, 400);
          }

          const phone = normalisePhone(phoneNumber);
          if (!phone) {
            return json({ error: "Enter a valid Kenyan M-Pesa number." }, 400);
          }

          const { data: roles } = await userClient
            .from("user_roles")
            .select("school_id, role")
            .eq("user_id", userId)
            .in("role", ["school_admin", "headteacher", "deputy_headteacher"]);

          let invoice: any = null;

          if (billingType === "school_management") {
            const { data, error } = await userClient
              .from("school_invoices")
              .select("id, school_id, invoice_no, total, status")
              .eq("id", invoiceId)
              .maybeSingle();

            if (error) return json({ error: "Could not load the invoice." }, 500);
            invoice = data;
          } else {
            const { data, error } = await userClient
              .from("ai_invoices")
              .select("id, school_id, invoice_no, total, status")
              .eq("id", invoiceId)
              .maybeSingle();

            if (error) return json({ error: "Could not load the invoice." }, 500);
            invoice = data;
          }

          if (!invoice) return json({ error: "Invoice not found or access denied." }, 404);

          const allowed = (roles ?? []).some(
            (role) => role.school_id === invoice.school_id
          );

          if (!allowed) {
            return json({ error: "You are not authorised to pay this invoice." }, 403);
          }

          if (invoice.status === "void") {
            return json({ error: "This invoice has been cancelled." }, 400);
          }

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          const paymentTable =
            billingType === "school_management" ? "school_payments" : "ai_payments";

          const { data: payments, error: paymentError } = await supabaseAdmin
            .from(paymentTable)
            .select("amount")
            .eq("invoice_id", invoiceId)
            .eq("status", "confirmed");

          if (paymentError) return json({ error: "Could not check previous payments." }, 500);

          const paid = (payments ?? []).reduce(
            (sum: number, item: any) => sum + Number(item.amount),
            0
          );

          const amount = Math.round((Number(invoice.total) - paid) * 100) / 100;

          if (amount <= 0) {
            return json({ error: "This invoice has already been paid." }, 400);
          }

          if (!Number.isInteger(amount)) {
            return json({ error: "The invoice balance must be a whole number of Kenya shillings." }, 400);
          }

          const consumerKey = process.env.MPESA_CONSUMER_KEY;
          const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
          const shortcode = process.env.MPESA_SHORTCODE;
          const passkey = process.env.MPESA_PASSKEY;
          const tillNumber = process.env.MPESA_TILL_NUMBER;
          const callbackUrl = process.env.MPESA_CALLBACK_URL;
          const environment = process.env.MPESA_ENVIRONMENT || "sandbox";

          if (!consumerKey || !consumerSecret || !shortcode || !passkey || !callbackUrl) {
            return json({ error: "M-Pesa configuration is incomplete. Please contact the administrator." }, 503);
          }

          if (environment === "production" && !tillNumber) {
            return json({ error: "Production Till number is missing." }, 503);
          }

          if (!callbackUrl.startsWith("https://")) {
            return json({ error: "The M-Pesa callback must use a public HTTPS address." }, 503);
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
            console.error("M-Pesa authentication failed:", tokenData);
            return json({ error: "Could not connect to M-Pesa. Please try again." }, 502);
          }

          const timestamp = mpesaTimestamp();
          const password = Buffer.from(
            `${shortcode}${passkey}${timestamp}`
          ).toString("base64");

          const accountReference = String(invoice.invoice_no).slice(0, 12);

          const { data: paymentRequest, error: insertError } =
            await supabaseAdmin
              .from("mpesa_payment_requests")
              .insert({
                school_id: invoice.school_id,
                billing_type: billingType,
                invoice_id: invoiceId,
                phone_number: phone,
                amount,
                account_reference: accountReference,
                status: "pending",
              })
              .select("id")
              .single();

          if (insertError || !paymentRequest) {
            console.error("M-Pesa request insert failed:", insertError);
            return json({ error: "Could not create the payment request." }, 500);
          }

          const stkResponse = await fetch(
            `${baseUrl}/mpesa/stkpush/v1/processrequest`,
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
                TransactionType:
                  environment === "production"
                    ? "CustomerBuyGoodsOnline"
                    : "CustomerPayBillOnline",
                Amount: amount,
                PartyA: phone,
                PartyB:
                  environment === "production" ? tillNumber : shortcode,
                PhoneNumber: phone,
                CallBackURL: callbackUrl,
                AccountReference: accountReference,
                TransactionDesc: "Worshipper Edu invoice payment",
              }),
            }
          );

          const stkData = await stkResponse.json();

          if (!stkResponse.ok || !stkData.CheckoutRequestID) {
            await supabaseAdmin
              .from("mpesa_payment_requests")
              .update({
                status: "failed",
                result_description: stkData.errorMessage || "STK Push request failed",
              })
              .eq("id", paymentRequest.id);

            console.error("M-Pesa STK request failed:", stkData);
            return json({ error: "M-Pesa could not start the payment. Please try again." }, 502);
          }

          const { error: updateError } = await supabaseAdmin
            .from("mpesa_payment_requests")
            .update({
              merchant_request_id: stkData.MerchantRequestID,
              checkout_request_id: stkData.CheckoutRequestID,
              stk_timestamp: timestamp,
            })
            .eq("id", paymentRequest.id);

          if (updateError) {
            console.error("Could not save M-Pesa checkout ID:", updateError);
            return json({ error: "Payment started, but its reference could not be saved. Contact support." }, 500);
          }

          return json({
            success: true,
            message: "Payment request sent. Check your phone and enter your M-Pesa PIN.",
            checkoutRequestId: stkData.CheckoutRequestID,
          });
        } catch (error) {
          console.error("M-Pesa STK Push error:", error);
          return json({ error: "An unexpected payment error occurred." }, 500);
        }
      },
    },
  },
});
