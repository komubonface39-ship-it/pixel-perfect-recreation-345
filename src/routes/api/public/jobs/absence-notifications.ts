import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { buildAbsenceQueue, deliverOne } from "@/lib/notify.functions";
import type { Channel } from "@/lib/notify-message";

/** Nairobi "today" (Africa/Nairobi, UTC+3, no DST). */
function nairobiToday(): string {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export const Route = createFileRoute("/api/public/jobs/absence-notifications")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const date = nairobiToday();
        const { data: configs, error } = await supabaseAdmin
          .from("notification_settings")
          .select("school_id")
          .eq("enabled", true)
          .eq("timing", "end_of_day");
        if (error) return Response.json({ success: false, error: error.message }, { status: 500 });

        const results: Record<string, { sent: number; failed: number; skipped: number; noContact: number }> = {};
        for (const cfg of configs ?? []) {
          const summary = { sent: 0, failed: 0, skipped: 0, noContact: 0 };
          const { settings, items } = await buildAbsenceQueue(supabaseAdmin, cfg.school_id, date);
          for (const channel of ["sms", "email"] as Channel[]) {
            for (const item of items[channel]) {
              if (item.already === "sent" || item.already === "pending") { summary.skipped++; continue; }
              if (!item.recipient) { summary.noContact++; continue; }
              const { data: inserted, error: insErr } = await supabaseAdmin
                .from("absence_notifications")
                .upsert(
                  {
                    school_id: cfg.school_id, learner_id: item.learner.id, attendance_id: item.attendanceId,
                    date, channel, recipient: item.recipient, message: item.message, status: "pending",
                  },
                  { onConflict: "learner_id,date,channel", ignoreDuplicates: true },
                )
                .select("id");
              if (insErr) { summary.failed++; continue; }
              const row = inserted?.[0];
              if (!row) { summary.skipped++; continue; }
              const result = await deliverOne(supabaseAdmin, { id: row.id, channel, recipient: item.recipient, message: item.message }, settings);
              summary[result]++;
            }
          }
          results[cfg.school_id] = summary;
        }
        return Response.json({ success: true, date, results });
      },
    },
  },
});
