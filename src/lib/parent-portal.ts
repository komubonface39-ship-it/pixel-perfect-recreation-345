// Parent & Guardian Portal helpers — pure functions shared by the pages and tests.

export const LINK_STATUSES = ["pending", "approved", "revoked"] as const;
export type LinkStatus = (typeof LINK_STATUSES)[number];

export const LINK_STATUS_LABELS: Record<LinkStatus, string> = {
  pending: "Awaiting school approval",
  approved: "Approved",
  revoked: "Revoked",
};

export const RELATIONSHIPS = ["parent", "guardian", "other"] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

export const RELATIONSHIP_LABELS: Record<Relationship, string> = {
  parent: "Parent",
  guardian: "Guardian",
  other: "Other authorised adult",
};

export const MESSAGE_STATUSES = ["open", "replied", "closed"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const MESSAGE_STATUS_LABELS: Record<MessageStatus, string> = {
  open: "Awaiting school reply",
  replied: "Replied",
  closed: "Closed",
};

export const CONTACT_UPDATE_STATUSES = ["pending", "approved", "rejected"] as const;
export type ContactUpdateStatus = (typeof CONTACT_UPDATE_STATUSES)[number];

/** A parent may only ever see a report card once the school has approved (published) it. */
export function canParentSeeReport(status: string): boolean {
  return status === "approved";
}

/** Staff may approve or revoke a pending/approved link; a revoked link stays as history. */
export function nextLinkStatuses(current: LinkStatus): ("approved" | "revoked")[] {
  if (current === "pending") return ["approved", "revoked"];
  if (current === "approved") return ["revoked"];
  return [];
}

export type AttendanceCount = { status: string; days: number };
export type AttendanceSummary = {
  present: number;
  late: number;
  absent: number;
  authorized: number;
  total: number;
  attended: number;
  rate: number | null;
};

/** Present and late count as attended; authorised absences count toward the total but not attendance. */
export function summarizeAttendance(counts: AttendanceCount[]): AttendanceSummary {
  const get = (s: string) => counts.find((c) => c.status === s)?.days ?? 0;
  const present = get("present");
  const late = get("late");
  const absent = get("absent");
  const authorized = get("authorized");
  const total = present + late + absent + authorized;
  const attended = present + late;
  return { present, late, absent, authorized, total, attended, rate: total ? Math.round((attended / total) * 100) : null };
}

/** Fields a linked parent may see — deliberately excludes guardian contacts, date of birth and enrolment internals. */
export function projectLearnerForParent(row: Record<string, unknown>): Record<string, unknown> {
  const allowed = ["id", "school_id", "assessment_number", "first_name", "last_name", "gender", "grade", "stream", "status"];
  const out: Record<string, unknown> = {};
  for (const k of allowed) if (k in row) out[k] = row[k];
  return out;
}

export type ContactUpdateInput = { phone: string; email: string };

/** A contact update needs at least one reachable detail, each well-formed when given. */
export function validateContactUpdate(input: ContactUpdateInput): string[] {
  const errors: string[] = [];
  const phone = input.phone.trim();
  const email = input.email.trim();
  if (!phone && !email) errors.push("Provide a phone number, an email address, or both.");
  if (phone && !/^[+\d][\d\s-]{6,19}$/.test(phone)) errors.push("Phone number looks invalid.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Email address looks invalid.");
  return errors;
}

/** An announcement is visible to parents only once published. */
export function announcementVisibleToParent(a: { published: boolean; school_id: string }, parentSchoolIds: string[]): boolean {
  return a.published && parentSchoolIds.includes(a.school_id);
}

/** Staff can reply to (or close) a message that is not closed yet. */
export function canReplyToMessage(status: MessageStatus): boolean {
  return status !== "closed";
}
