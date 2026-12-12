import { normStream } from "@/lib/class-match";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MAX_RECIPIENTS_PER_SEND,
  allowedChannels,
  canSendNow,
  dedupeRecipients,
  renderTemplate,
  validateAnnouncement,
  type AnnounceChannel,
  type AnnouncementStatus,
  type Audience,
  type ResolvedRecipient,
} from "./announce";
import { EMAIL_CONFIGURED, sendTemplateEmail } from "./email-templates/send-email";

async function canManage(supabase: any, userId: string, schoolId: string): Promise<boolean> {
  const { data: allowed } = await supabase.rpc("can_manage_school", { _uid: userId, _school: schoolId });
  const { data: sys } = await supabase.rpc("is_system_admin", { _uid: userId });
  return !!(allowed || sys);
}

async function isStaff(supabase: any, userId: string, schoolId: string): Promise<boolean> {
  const { data } = await supabase.rpc("is_school_staff", { _uid: userId, _school: schoolId });
  return !!data;
}

export function smsConfigured(): boolean {
  return !!process.env["TWILIO_API_KEY"] && !!process.env["LOVABLE_API_KEY"];
}

async function sendSms(to: string, from: string, body: string): Promise<void> {
  const key = process.env["TWILIO_API_KEY"];
  const lov = process.env["LOVABLE_API_KEY"];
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

/** Resolve an audience selector into concrete recipients. Server-side only — contact details never leave this function except into recipient rows. */
async function resolveAudience(admin: any, schoolId: string, audience: Audience): Promise<ResolvedRecipient[]> {
  const out: ResolvedRecipient[] = [];

  // Parents of learners matching the selection (approved links only).
  let linkQuery = admin
    .from("parent_learner_links")
    .select("parent_user_id, learner_id, learners!inner(id, first_name, last_name, grade, stream, guardian_name, guardian_phone, guardian_email, status)")
    .eq("school_id", schoolId)
    .eq("status", "approved")
    .eq("learners.status", "active");
  const { data: links } = await linkQuery;
  let rows = (links ?? []) as any[];
  if (!audience.all_parents) {
    rows = rows.filter((r) => {
      const l = r.learners;
      if (audience.learners?.includes(l.id)) return true;
      if (audience.grades?.includes(l.grade)) return true;
      return false;
    });
  }
  if (audience.classes?.length) {
    const { data: classes } = await admin.from("classes").select("id, grade, stream").eq("school_id", schoolId).in("id", audience.classes);
    const classKeys = new Set((classes ?? []).map((c: any) => `${c.grade}|${normStream(c.stream)}`));
    rows = rows.filter((r) => classKeys.has(`${r.learners.grade}|${normStream(r.learners.stream)}`) || audience.learners?.includes(r.learners.id));
  }
  const parentIds = [...new Set(rows.map((r) => r.parent_user_id as string))];
  const { data: profiles } = parentIds.length
    ? await admin.from("profiles").select("id, full_name, phone").in("id", parentIds)
    : { data: [] as any[] };
  const profileById = new Map<string, any>((profiles ?? []).map((p: any) => [p.id, p]));
  for (const r of rows) {
    const p = profileById.get(r.parent_user_id);
    out.push({
      kind: "parent",
      userId: r.parent_user_id,
      learnerId: r.learner_id,
      name: p?.full_name ?? r.learners.guardian_name ?? "Parent/Guardian",
      email: r.learners.guardian_email ?? null,
      phone: p?.phone ?? r.learners.guardian_phone ?? null,
    });
  }

  // Staff group.
  if (audience.staff) {
    const { data: staffRoles } = await admin
      .from("user_roles")
      .select("user_id")
      .eq("school_id", schoolId)
      .not("role", "in", "(parent,learner)");
    const staffIds = [...new Set((staffRoles ?? []).map((r: any) => r.user_id as string))];
    const { data: staffProfiles } = staffIds.length
      ? await admin.from("profiles").select("id, full_name, phone").in("id", staffIds)
      : { data: [] as any[] };
    for (const p of staffProfiles ?? []) {
      out.push({ kind: "staff", userId: p.id, learnerId: null, name: p.full_name ?? "Staff", email: null, phone: p.phone ?? null });
    }
  }

  // Individual linked learners (in-app only — learners have no direct contact details stored for messaging).
  if (audience.learners?.length) {
    const { data: learnerLinks } = await admin
      .from("learner_links")
      .select("learner_user_id, learner_id, learners!inner(first_name, last_name, status)")
      .eq("school_id", schoolId)
      .eq("status", "approved")
      .in("learner_id", audience.learners)
      .eq("learners.status", "active");
    for (const r of learnerLinks ?? []) {
      out.push({
        kind: "learner",
        userId: r.learner_user_id,
        learnerId: r.learner_id,
        name: `${r.learners.first_name} ${r.learners.last_name}`,
        email: null,
        phone: null,
      });
    }
  }

  return dedupeRecipients(out);
}

/** Deliver one recipient row honestly: sent only on provider confirmation. */
async function deliverRecipient(
  admin: any,
  row: { id: string; channel: AnnounceChannel; recipient: string; message: string },
  smsSender: string | null,
): Promise<"sent" | "failed"> {
  let error: string | null = null;
  try {
    if (row.channel === "in_app") {
      // In-app rows are the notification itself — writing the row IS delivery.
    } else if (row.channel === "sms") {
      if (!smsSender) throw new Error("No sender number is configured for SMS.");
      await sendSms(row.recipient, smsSender, row.message);
    } else {
      if (!EMAIL_CONFIGURED) throw new Error("Email sending is not set up yet — the school's sender domain has not been configured.");
      const res = await sendTemplateEmail("school-announcement", row.recipient, {
        templateData: { message: row.message },
        idempotencyKey: `announce-${row.id}`,
      });
      if (!res.sent) throw new Error(res.reason ?? "Email was not accepted.");
    }
  } catch (e) {
    error = (e as Error).message;
  }
  await admin
    .from("announcement_recipients")
    .update(error ? { status: "failed", error } : { status: "sent", error: null, sent_at: new Date().toISOString() })
    .eq("id", row.id);
  return error ? "failed" : "sent";
}

export const getAnnounceProviderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ sms: smsConfigured(), email: EMAIL_CONFIGURED }));

// Staff create a draft (or scheduled) announcement.
export const createAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    schoolId: string; title: string; body: string; priority: "routine" | "emergency";
    channels: AnnounceChannel[]; audience: Audience; scheduledFor?: string | null;
  }) => input)
  .handler(async ({ data, context }) => {
    if (!(await isStaff(context.supabase, context.userId, data.schoolId)))
      throw new Error("Only school staff can create announcements.");
    const errors = validateAnnouncement(data);
    if (errors.length) throw new Error(errors[0]);
    const { error } = await context.supabase.from("announcements").insert({
      school_id: data.schoolId,
      title: data.title.trim(),
      body: data.body.trim(),
      priority: data.priority,
      channels: data.channels,
      audience: data.audience,
      status: data.scheduledFor ? "scheduled" : "draft",
      scheduled_for: data.scheduledFor ?? null,
      created_by: context.userId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// Management approves a draft/scheduled announcement (separate permission from drafting).
export const approveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { announcementId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: a, error } = await context.supabase.from("announcements").select("*").eq("id", data.announcementId).single();
    if (error || !a) throw new Error("Announcement not found.");
    if (!(await canManage(context.supabase, context.userId, a.school_id)))
      throw new Error("Only school management can approve announcements.");
    if (!["draft", "scheduled"].includes(a.status)) throw new Error("Only drafts can be approved.");
    const { error: ue } = await context.supabase
      .from("announcements")
      .update({ status: "approved", approved_by: context.userId, approved_at: new Date().toISOString() })
      .eq("id", a.id);
    if (ue) throw new Error(ue.message);
    return { ok: true };
  });

// Preview: resolve the audience and show recipient counts before sending (no contact details returned).
export const previewAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { announcementId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: a, error } = await context.supabase.from("announcements").select("*").eq("id", data.announcementId).single();
    if (error || !a) throw new Error("Announcement not found.");
    if (!(await isStaff(context.supabase, context.userId, a.school_id)))
      throw new Error("Only school staff can preview announcements.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const recipients = await resolveAudience(supabaseAdmin, a.school_id, a.audience as Audience);
    const byKind = { parent: 0, staff: 0, learner: 0 };
    for (const r of recipients) byKind[r.kind]++;
    return { total: recipients.length, byKind, channels: a.channels as AnnounceChannel[] };
  });

// Management sends an approved (or due scheduled) announcement.
export const sendAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { announcementId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: a, error } = await context.supabase.from("announcements").select("*").eq("id", data.announcementId).single();
    if (error || !a) throw new Error("Announcement not found.");
    if (!(await canManage(context.supabase, context.userId, a.school_id)))
      throw new Error("Only school management can send announcements.");
    if (!canSendNow(a.status as AnnouncementStatus, a.scheduled_for))
      throw new Error("This announcement is not approved yet, or its scheduled time has not arrived.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const channels = a.channels as AnnounceChannel[];
    const recipients = await resolveAudience(supabaseAdmin, a.school_id, a.audience as Audience);
    if (recipients.length > MAX_RECIPIENTS_PER_SEND)
      throw new Error(`This announcement targets ${recipients.length} recipients, above the ${MAX_RECIPIENTS_PER_SEND} per-send limit. Narrow the audience and try again.`);

    const { data: settings } = await supabaseAdmin
      .from("notification_settings").select("sms_sender").eq("school_id", a.school_id).maybeSingle();
    const parentIds = recipients.filter((r) => r.kind === "parent" && r.userId).map((r) => r.userId as string);
    const { data: prefs } = parentIds.length
      ? await supabaseAdmin.from("notification_prefs").select("parent_user_id, allow_email, allow_sms").eq("school_id", a.school_id).in("parent_user_id", parentIds)
      : { data: [] as any[] };
    const prefByUser = new Map((prefs ?? []).map((p: any) => [p.parent_user_id, p]));

    const summary = { sent: 0, failed: 0, skipped: 0 };
    for (const r of recipients) {
      const allowed = r.kind === "parent" ? allowedChannels(channels, prefByUser.get(r.userId ?? "")) : channels;
      for (const channel of allowed) {
        const address =
          channel === "in_app" ? (r.userId ?? "") :
          channel === "email" ? (r.email ?? "") :
          (r.phone ?? "");
        if (!address) { summary.skipped++; continue; }
        const message = renderTemplate(a.body, { name: r.name, title: a.title });
        // Unique (announcement_id, channel, recipient) prevents duplicates.
        const { data: inserted, error: ie } = await supabaseAdmin
          .from("announcement_recipients")
          .upsert(
            {
              announcement_id: a.id, school_id: a.school_id, recipient_kind: r.kind,
              learner_id: r.learnerId, recipient_user_id: r.userId,
              channel, recipient: address, message, status: "pending",
            },
            { onConflict: "announcement_id,channel,recipient", ignoreDuplicates: true },
          )
          .select("id");
        if (ie) throw new Error(ie.message);
        const row = inserted?.[0];
        if (!row) { summary.skipped++; continue; } // already sent/queued
        const result = await deliverRecipient(supabaseAdmin, { id: row.id, channel, recipient: address, message }, settings?.sms_sender ?? null);
        summary[result]++;
      }
    }

    await supabaseAdmin
      .from("announcements")
      .update({ status: "sent", sent_by: context.userId, sent_at: new Date().toISOString() })
      .eq("id", a.id);
    return summary;
  });

// Retry a failed recipient row.
export const retryAnnouncementRecipient = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { recipientId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: r, error } = await context.supabase.from("announcement_recipients").select("*").eq("id", data.recipientId).single();
    if (error || !r) throw new Error("Delivery row not found.");
    if (!(await canManage(context.supabase, context.userId, r.school_id)))
      throw new Error("Only school management can retry deliveries.");
    if (r.status === "sent") throw new Error("This message was already delivered.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: settings } = await supabaseAdmin
      .from("notification_settings").select("sms_sender").eq("school_id", r.school_id).maybeSingle();
    const result = await deliverRecipient(
      supabaseAdmin,
      { id: r.id, channel: r.channel as AnnounceChannel, recipient: r.recipient, message: r.message },
      settings?.sms_sender ?? null,
    );
    return { status: result };
  });
