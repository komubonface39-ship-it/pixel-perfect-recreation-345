import { createFileRoute } from "@tanstack/react-router";
import { deliverOnboardingReminder } from "@/lib/school-onboarding.functions";
import { createHash, timingSafeEqual } from "node:crypto";

function authorized(request: Request): boolean {
  const secret = process.env["CRON_SECRET"] || process.env["LOVABLE_CRON_SECRET"];
  if (!secret) return false;
  const match = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "");
  if (!match?.[1]) return false;
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(match[1]), digest(secret));
}

async function run(request: Request): Promise<Response> {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as any;
  const { data: due, error } = await admin.from("school_onboarding_emails")
    .select("id,user_id,recipient_email,recipient_name,welcome_status,reminder_status")
    .eq("reminder_status", "pending")
    .lte("reminder_due_at", new Date().toISOString())
    .order("reminder_due_at", { ascending: true })
    .limit(100);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const summary = { sent: 0, failed: 0, skipped: 0 };
  for (const row of due ?? []) {
    const result = await deliverOnboardingReminder(admin, row);
    summary[result]++;
  }
  return Response.json({ success: true, checked: due?.length ?? 0, ...summary });
}

export const Route = createFileRoute("/api/public/jobs/school-onboarding")({
  server: { handlers: { GET: ({ request }) => run(request), POST: ({ request }) => run(request) } },
});
