import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type OnboardingRow = {
  id: string;
  user_id: string;
  recipient_email: string;
  recipient_name: string;
  welcome_status: string;
  reminder_status: string;
};

function appUrl(): string {
  return (process.env["APP_URL"] || process.env["VITE_APP_URL"] || "https://pixel-perfect-recreation-345.vercel.app").replace(/\/$/, "");
}

async function sendOnboardingEmail(to: string, subject: string, html: string, key: string): Promise<void> {
  const apiKey = process.env["RESEND_API_KEY"];
  const from = process.env["RESEND_FROM_EMAIL"];
  if (!apiKey || !from) throw new Error("Onboarding email is queued but delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

function welcomeHtml(name: string): string {
  const safeName = name.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const url = appUrl();
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033;line-height:1.6"><h2>Welcome to Worshipper Edu, ${safeName || "there"}!</h2><p>Your account is ready. To start using Worshipper Edu, connect it to the school you work with.</p><p><strong>If you are a school administrator:</strong> use the school registration process to submit your school's details for review.</p><p><strong>If you are a teacher or staff member:</strong> do not register a second copy of your school. Ask your school administrator to add you to the existing school.</p><p><a href="${url}/schools" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Continue to school setup</a></p><p>If you have already joined a school, you can ignore this message.</p><p>— Worshipper Edu Team</p></div>`;
}

function reminderHtml(name: string): string {
  const safeName = name.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  const url = appUrl();
  return `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172033;line-height:1.6"><h2>Your Worshipper Edu setup is waiting</h2><p>Hello ${safeName || "there"},</p><p>It looks like your account is not yet connected to a school. School administrators can submit a school for review. Teachers and staff should ask their existing school's administrator to add them—please do not register a duplicate school.</p><p><a href="${url}/schools" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Continue setup</a></p><p>If you have already joined a school, no action is needed.</p><p>— Worshipper Edu Team</p></div>`;
}

async function hasSchoolOrPendingApplication(admin: any, userId: string): Promise<boolean> {
  const { data: roles, error: roleError } = await admin.from("user_roles").select("id").eq("user_id", userId).not("school_id", "is", null).limit(1);
  if (roleError) throw roleError;
  if (roles?.length) return true;
  const { data: applications, error: appError } = await admin.from("school_applications").select("id").eq("applicant_id", userId).in("status", ["pending", "correction_requested"]).limit(1);
  if (appError) throw appError;
  return !!applications?.length;
}

export const checkSchoolOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: ownRoles, error: ownRoleError } = await supabase.from("user_roles").select("role,school_id").eq("user_id", userId);
    if (ownRoleError) throw ownRoleError;
    // Platform operators are not school users and must never receive school setup reminders.
    if ((ownRoles ?? []).some((r) => r.role === "system_admin")) return { status: "excluded" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    if (await hasSchoolOrPendingApplication(admin, userId)) {
      await admin.from("school_onboarding_emails").update({ reminder_status: "cancelled", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("user_id", userId).in("reminder_status", ["pending","failed"]);
      return { status: "already_associated" as const };
    }

    const { data: authResult, error: authError } = await admin.auth.admin.getUserById(userId);
    if (authError || !authResult?.user?.email) return { status: "no_verified_email" as const };
    const user = authResult.user;
    const name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "").slice(0, 120);
    const { error: insertError } = await admin.from("school_onboarding_emails").upsert({
      user_id: userId, recipient_email: user.email, recipient_name: name,
    }, { onConflict: "user_id", ignoreDuplicates: true });
    if (insertError) throw insertError;

    const { data: row, error: rowError } = await admin.from("school_onboarding_emails").select("*").eq("user_id", userId).single();
    if (rowError || !row) throw rowError ?? new Error("Unable to load onboarding state.");
    const onboarding = row as OnboardingRow;
    if (onboarding.welcome_status === "pending") {
      const { data: claimed } = await admin.from("school_onboarding_emails").update({ welcome_status: "sending", updated_at: new Date().toISOString() }).eq("id", onboarding.id).eq("welcome_status", "pending").select("id").maybeSingle();
      if (claimed) {
        try {
          await sendOnboardingEmail(onboarding.recipient_email, "Welcome to Worshipper Edu — connect your school", welcomeHtml(onboarding.recipient_name), `school-onboarding-welcome-${userId}`);
          await admin.from("school_onboarding_emails").update({ welcome_status: "sent", welcome_sent_at: new Date().toISOString(), welcome_error: null, updated_at: new Date().toISOString() }).eq("id", onboarding.id);
          return { status: "welcome_sent" as const };
        } catch (error) {
          await admin.from("school_onboarding_emails").update({ welcome_status: "failed", welcome_error: String(error).slice(0, 500), updated_at: new Date().toISOString() }).eq("id", onboarding.id);
          return { status: "email_not_sent" as const };
        }
      }
    }
    return { status: onboarding.welcome_status === "sent" ? "already_welcomed" as const : "welcome_in_progress" as const };
  });

export async function deliverOnboardingReminder(admin: any, row: OnboardingRow): Promise<"sent" | "failed" | "skipped"> {
  if (await hasSchoolOrPendingApplication(admin, row.user_id)) {
    await admin.from("school_onboarding_emails").update({ reminder_status: "cancelled", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", row.id);
    return "skipped";
  }
  const { data: claimed } = await admin.from("school_onboarding_emails").update({ reminder_status: "sending", updated_at: new Date().toISOString() }).eq("id", row.id).eq("reminder_status", "pending").select("id").maybeSingle();
  if (!claimed) return "skipped";
  try {
    await sendOnboardingEmail(row.recipient_email, "Reminder: finish connecting your school to Worshipper Edu", reminderHtml(row.recipient_name), `school-onboarding-reminder-${row.user_id}`);
    await admin.from("school_onboarding_emails").update({ reminder_status: "sent", reminder_sent_at: new Date().toISOString(), reminder_error: null, updated_at: new Date().toISOString() }).eq("id", row.id);
    return "sent";
  } catch (error) {
    await admin.from("school_onboarding_emails").update({ reminder_status: "failed", reminder_error: String(error).slice(0, 500), updated_at: new Date().toISOString() }).eq("id", row.id);
    return "failed";
  }
}
