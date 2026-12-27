import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Read-only, aggregate platform telemetry for the System Administration page.
 * Service-role access is used only after an explicit server-side system-admin
 * check because school delivery rows are otherwise scoped to school staff.
 * No recipient addresses, message bodies, document titles or error text leave
 * this function.
 */
export const getPlatformHealthSnapshot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc(
      "is_system_admin",
      { _uid: context.userId },
    );
    if (roleError) throw new Error(roleError.message);
    if (!isAdmin) throw new Error("Only System Administrators can view platform health.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin;

    const [
      failedDeliveries,
      pendingDeliveries,
      sentDeliveries,
      failedExtractions,
      processingExtractions,
      reviewExtractions,
      latestDelivery,
      latestExtraction,
    ] = await Promise.all([
      db.from("announcement_recipients").select("id", { count: "exact", head: true }).eq("status", "failed"),
      db.from("announcement_recipients").select("id", { count: "exact", head: true }).eq("status", "pending"),
      db.from("announcement_recipients").select("id", { count: "exact", head: true }).eq("status", "sent"),
      db.from("cl_documents").select("id", { count: "exact", head: true }).eq("extraction_status", "failed"),
      db.from("cl_documents").select("id", { count: "exact", head: true }).eq("extraction_status", "processing"),
      db.from("cl_documents").select("id", { count: "exact", head: true }).eq("extraction_status", "review"),
      db.from("announcement_recipients").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("cl_documents").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    ]);

    const errors = [
      failedDeliveries.error, pendingDeliveries.error, sentDeliveries.error,
      failedExtractions.error, processingExtractions.error, reviewExtractions.error,
      latestDelivery.error, latestExtraction.error,
    ].filter(Boolean);
    if (errors.length) throw new Error("Platform health telemetry could not be loaded.");

    return {
      notifications: {
        failed: failedDeliveries.count ?? 0,
        pending: pendingDeliveries.count ?? 0,
        sent: sentDeliveries.count ?? 0,
        latestActivityAt: latestDelivery.data?.created_at ?? null,
        instrumented: true,
      },
      curriculumDocuments: {
        failed: failedExtractions.count ?? 0,
        processing: processingExtractions.count ?? 0,
        awaitingReview: reviewExtractions.count ?? 0,
        latestActivityAt: latestExtraction.data?.updated_at ?? null,
        instrumented: true,
      },
      coverage: {
        notifications: "Per-recipient delivery rows are recorded for in-app, email and SMS announcements.",
        curriculumDocuments: "Curriculum Library PDF extraction status is recorded.",
        backgroundJobs: "Not instrumented",
        paymentProviders: "Not instrumented",
        storageAvailability: "Not instrumented",
        emailAndSmsProviderUptime: "Not instrumented; delivery outcomes only",
      },
      checkedAt: new Date().toISOString(),
    };
  });
