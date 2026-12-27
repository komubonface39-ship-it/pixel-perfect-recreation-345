import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const checkSchoolOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: ownRoles, error: ownRoleError } = await supabase.from("user_roles").select("role,school_id").eq("user_id", userId);
    if (ownRoleError) throw ownRoleError;
    if ((ownRoles ?? []).some((r) => r.role === "system_admin")) return { status: "excluded" as const };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { hasSchoolOrPendingApplication, sendWelcomeOnboardingEmail } = await import("@/lib/school-onboarding.server");
    if (await hasSchoolOrPendingApplication(admin, userId)) {
      await admin.from("school_onboarding_emails").update({ reminder_status: "cancelled", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("user_id", userId).in("reminder_status", ["pending","failed"]);
      return { status: "already_associated" as const };
    }

    const { data: authResult, error: authError } = await admin.auth.admin.getUserById(userId);
    if (authError || !authResult?.user?.email || !authResult.user.email_confirmed_at) return { status: "no_verified_email" as const };
    const user = authResult.user;
    const name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? "").slice(0, 120);
    const { error: insertError } = await admin.from("school_onboarding_emails").upsert({
      user_id: userId, recipient_email: user.email, recipient_name: name,
    }, { onConflict: "user_id", ignoreDuplicates: true });
    if (insertError) throw insertError;

    // A provider failure is retryable after configuration is corrected. Reset it on a later login/app visit.
    const { error: retryError } = await admin.from("school_onboarding_emails")
      .update({ welcome_status: "pending", welcome_error: null, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("welcome_status", "failed");
    if (retryError) throw retryError;

    const { data: row, error: rowError } = await admin.from("school_onboarding_emails").select("*").eq("user_id", userId).single();
    if (rowError || !row) throw rowError ?? new Error("Unable to load onboarding state.");
    if (row.welcome_status === "pending") {
      const { data: claimed } = await admin.from("school_onboarding_emails").update({ welcome_status: "sending", updated_at: new Date().toISOString() }).eq("id", row.id).eq("welcome_status", "pending").select("id").maybeSingle();
      if (claimed) {
        try {
          await sendWelcomeOnboardingEmail(row);
          await admin.from("school_onboarding_emails").update({ welcome_status: "sent", welcome_sent_at: new Date().toISOString(), welcome_error: null, updated_at: new Date().toISOString() }).eq("id", row.id);
          return { status: "welcome_sent" as const };
        } catch (error) {
          await admin.from("school_onboarding_emails").update({ welcome_status: "failed", welcome_error: String(error).slice(0, 500), updated_at: new Date().toISOString() }).eq("id", row.id);
          return { status: "email_not_sent" as const };
        }
      }
    }
    return { status: row.welcome_status === "sent" ? "already_welcomed" as const : "welcome_in_progress" as const };
  });
