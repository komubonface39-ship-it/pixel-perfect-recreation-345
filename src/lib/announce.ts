// Central Notifications & Communication helpers — pure functions shared by pages and tests.

export const ANNOUNCEMENT_STATUSES = ["draft", "scheduled", "approved", "sent", "cancelled"] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

export const ANNOUNCEMENT_STATUS_LABELS: Record<AnnouncementStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  approved: "Approved — ready to send",
  sent: "Sent",
  cancelled: "Cancelled",
};

export const PRIORITIES = ["routine", "emergency"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const CHANNELS = ["in_app", "email", "sms"] as const;
export type AnnounceChannel = (typeof CHANNELS)[number];

export const CHANNEL_LABELS: Record<AnnounceChannel, string> = {
  in_app: "In-app notification",
  email: "Email",
  sms: "SMS",
};

/** Audience selector stored on the announcement (jsonb). */
export type Audience = {
  all_parents?: boolean;
  grades?: string[];
  classes?: string[]; // class ids
  staff?: boolean;
  learners?: string[]; // learner ids for individual linked learners
};

/** Hard cap on recipients per send — keeps paid messaging costs bounded and visible. */
export const MAX_RECIPIENTS_PER_SEND = 500;

export function validateAnnouncement(input: {
  title: string;
  body: string;
  channels: string[];
  audience: Audience;
  scheduledFor?: string | null;
}): string[] {
  const errors: string[] = [];
  if (!input.title.trim()) errors.push("Add a title.");
  if (!input.body.trim()) errors.push("Write the message.");
  if (input.body.trim().length > 1600) errors.push("Message is too long (1600 characters max).");
  if (!input.channels.length) errors.push("Choose at least one channel.");
  for (const c of input.channels) if (!CHANNELS.includes(c as AnnounceChannel)) errors.push(`Unknown channel: ${c}`);
  const a = input.audience;
  const targeted =
    !!a.all_parents || !!a.staff || (a.grades?.length ?? 0) > 0 || (a.classes?.length ?? 0) > 0 || (a.learners?.length ?? 0) > 0;
  if (!targeted) errors.push("Choose who should receive this announcement.");
  if (input.scheduledFor) {
    const t = new Date(input.scheduledFor);
    if (Number.isNaN(t.getTime())) errors.push("Schedule time is invalid.");
    else if (t.getTime() < Date.now() - 60_000) errors.push("Schedule time is in the past.");
  }
  return errors;
}

/** Fill {{placeholders}} in a template body. */
export function renderTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

export type ResolvedRecipient = {
  kind: "parent" | "staff" | "learner";
  userId: string | null;
  learnerId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
};

/** Dedupe recipients by user id (or learner id), keeping the first occurrence. */
export function dedupeRecipients(list: ResolvedRecipient[]): ResolvedRecipient[] {
  const seen = new Set<string>();
  const out: ResolvedRecipient[] = [];
  for (const r of list) {
    const key = r.userId ?? r.learnerId ?? r.name;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

/** Apply parent contact preferences: returns the channels a parent still allows. */
export function allowedChannels(
  channels: AnnounceChannel[],
  prefs: { allow_email: boolean; allow_sms: boolean } | null | undefined,
): AnnounceChannel[] {
  return channels.filter((c) => {
    if (c === "in_app") return true;
    if (!prefs) return true; // no preference recorded = school defaults apply
    if (c === "email") return prefs.allow_email;
    if (c === "sms") return prefs.allow_sms;
    return true;
  });
}

/** A send is allowed only from approved status, or scheduled status whose time has arrived. */
export function canSendNow(status: AnnouncementStatus, scheduledFor: string | null): boolean {
  if (status === "approved") return true;
  if (status === "scheduled" && scheduledFor) return new Date(scheduledFor).getTime() <= Date.now();
  return false;
}

/** Estimated paid-message count for the cost notice (SMS + email rows). */
export function estimatePaidMessages(recipientCount: number, channels: AnnounceChannel[]): number {
  const paid = channels.filter((c) => c !== "in_app").length;
  return recipientCount * paid;
}
