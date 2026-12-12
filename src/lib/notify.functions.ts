import { classLabel } from "@/lib/class-match";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { eligibleAbsences, messageFor, recipientFor, type Channel, type LearnerContact } from "./notify-message";
import { EMAIL_CONFIGURED, sendTemplateEmail } from "./email-templates/send-email";

type Settings = {
  school_id: string;
  enabled: boolean;
  send_sms: boolean;
  send_email: boolean;
  timing: string;
  unexplained_only: boolean;
  sms_sender: string | null;
  sms_template: string;
  email_template: string;
};

export function smsConfigured(): boolean {
  return !!process.env['TWILIO_API_KEY'] && !!process.env['LOVABLE_API_KEY'];
}

async function sendSms(to: string, from: string, body: string): Promise<void> {
  const key = process.env['TWILIO_API_KEY'];
  const lov = process.env['LOVABLE_API_KEY'];
  if (!key || !lov) throw new Error("The SMS provider (Twilio) is not connected yet.");
  const res = await fetch("https://connector-gateway.lovable.dev/twilio/Messages.json", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lov}`,
      "X-Connection-Api-Key": key,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`SMS provider refused the message (${res.status}): ${text.slice(0, 200)}`);
  try {
    const json = JSON.parse(text) as { error_code?: number | null; error_message?: string | null };
    if (json.error_code) throw new Error(`SMS provider error: ${json.error_message ?? json.error_code}`);
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error("SMS provider returned an unreadable response.");
    throw e;
  }
}

type AbsenceItem = {
  attendanceId: string;
  learner: LearnerContact;
  recipient: string | null;
  message: string;
  already: string | null; // status of an existing notification for this learner/date/channel
};

/** Shared core: collect eligible absences and build per-channel messages. Works with any school-scoped client. */
export async function buildAbsenceQueue(
  client: any,
  schoolId: string,
  date: string,
): Promise<{ settings: Settings | null; schoolName: string; items: Record<Channel, AbsenceItem[]> }> {
  const [{ data: settings }, { data: school }, { data: rows, error }] = await Promise.all([
    client.from("notification_settings").select("*").eq("school_id", schoolId).maybeSingle(),
    client.from("schools").select("name").eq("id", schoolId).single(),
    client.from("attendance").select("id, learner_id, reason, status").eq("school_id", schoolId).eq("date", date).eq("session", "morning"),
  ]);
  if (error) throw error;
  const eligible = eligibleAbsences(rows ?? [], settings?.unexplained_only ?? true);
  const ids = [...new Set(eligible.map((r: any) => r.learner_id))];
  const { data: learners } = ids.length
    ? await client.from("learners").select("id, first_name, last_name, grade, stream, guardian_name, guardian_phone, guardian_email").in("id", ids)
    : { data: [] as LearnerContact[] };
  const { data: existing } = await client
    .from("absence_notifications").select("learner_id, channel, status").eq("school_id", schoolId).eq("date", date);
  const byLearner = new Map<string, LearnerContact>((learners ?? []).map((l: LearnerContact) => [l.id, l]));
  const existingKey = new Map<string, string>((existing ?? []).map((n: any) => [`${n.learner_id}:${n.channel}`, n.status as string]));

  const items: Record<Channel, AbsenceItem[]> = { sms: [], email: [] };
  for (const row of eligible) {
    const learner = byLearner.get(row.learner_id);
    if (!learner) continue;
    for (const channel of ["sms", "email"] as Channel[]) {
      if (channel === "sms" && !settings?.send_sms) continue;
      if (channel === "email" && !settings?.send_email) continue;
      const template = channel === "sms" ? settings.sms_template : settings.email_template;
      items[channel].push({
        attendanceId: row.id,
        learner,
        recipient: recipientFor(learner, channel),
        message: messageFor(template, school?.name ?? "", learner, date),
        already: existingKey.get(`${row.learner_id}:${channel}`) ?? null,
      });
    }
  }
  return { settings: (settings as Settings) ?? null, schoolName: school?.name ?? "", items };
}

/** Sends one queued notification row; updates its status. Never marks sent without provider confirmation. */
export async function deliverOne(client: any, n: { id: string; channel: Channel; recipient: string; message: string }, settings: Settings | null): Promise<"sent" | "failed"> {
  let error: string | null = null;
  try {
    if (n.channel === "sms") {
      if (!settings?.sms_sender) throw new Error("No sender number is configured for SMS.");
      await sendSms(n.recipient, settings.sms_sender, n.message);
    } else {
      if (!EMAIL_CONFIGURED) throw new Error("Email sending is not set up yet — the school's sender domain has not been configured.");
      await sendTemplateEmail("absence-notice", n.recipient, {
        templateData: { message: n.message },
        idempotencyKey: `absence-${n.id}`,
      });
    }
  } catch (e) {
    error = (e as Error).message;
  }
  await client
    .from("absence_notifications")
    .update(error ? { status: "failed", error } : { status: "sent", error: null, sent_at: new Date().toISOString() })
    .eq("id", n.id);
  return error ? "failed" : "sent";
}

export const getProviderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ sms: smsConfigured(), email: EMAIL_CONFIGURED }));

export const previewAbsences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string; date: string }) => input)
  .handler(async ({ data, context }) => {
    const { settings, items } = await buildAbsenceQueue(context.supabase, data.schoolId, data.date);
    const map = (list: AbsenceItem[]) =>
      list.map((i) => ({
        learnerName: `${i.learner.first_name} ${i.learner.last_name}`,
        klass: classLabel(i.learner.grade, i.learner.stream, " "),
        recipient: i.recipient,
        message: i.message,
        already: i.already,
      }));
    return {
      configured: !!settings?.enabled,
      timing: settings?.timing ?? "end_of_day",
      sms: map(items.sms),
      email: map(items.email),
    };
  });

export const sendAbsenceNotifications = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string; date: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { settings, items } = await buildAbsenceQueue(supabase, data.schoolId, data.date);
    if (!settings?.enabled) throw new Error("Absence notifications are not enabled for this school.");

    const summary = { sent: 0, failed: 0, skipped: 0, noContact: 0 };
    for (const channel of ["sms", "email"] as Channel[]) {
      for (const item of items[channel]) {
        if (item.already === "sent" || item.already === "pending") { summary.skipped++; continue; }
        if (!item.recipient) { summary.noContact++; continue; }
        // Unique (learner_id, date, channel) prevents duplicates; ignoreDuplicates skips an existing row.
        const { data: inserted, error } = await supabase
          .from("absence_notifications")
          .upsert(
            {
              school_id: data.schoolId, learner_id: item.learner.id, attendance_id: item.attendanceId,
              date: data.date, channel, recipient: item.recipient, message: item.message,
              status: "pending", created_by: userId,
            },
            { onConflict: "learner_id,date,channel", ignoreDuplicates: true },
          )
          .select("id");
        if (error) throw error;
        const row = inserted?.[0];
        if (!row) { summary.skipped++; continue; } // already existed
        const result = await deliverOne(supabase, { id: row.id, channel, recipient: item.recipient, message: item.message }, settings);
        summary[result]++;
      }
    }
    return summary;
  });

export const retryNotification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => input)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: n, error } = await supabase.from("absence_notifications").select("*").eq("id", data.id).single();
    if (error || !n) throw new Error("Notification not found.");
    if (n.status === "sent") throw new Error("This notification was already delivered.");
    const { data: settings } = await supabase.from("notification_settings").select("*").eq("school_id", n.school_id).maybeSingle();
    const result = await deliverOne(supabase, { id: n.id, channel: n.channel as Channel, recipient: n.recipient, message: n.message }, (settings as Settings) ?? null);
    return { status: result };
  });
