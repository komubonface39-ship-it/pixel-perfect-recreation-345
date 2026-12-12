// Pure rules for the school application review workflow. The database functions
// (review_school_application, resubmit_school_application) enforce the same rules.

export type ApplicationStatus = "pending" | "correction_requested" | "approved" | "rejected" | "cancelled";
export type ReviewAction = "approve" | "request_correction" | "reject" | "cancel" | "reopen";

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  pending: "Awaiting review",
  correction_requested: "Correction requested",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

type ActionRule = { label: string; from: ApplicationStatus[]; to: ApplicationStatus; reason: "required" | "optional" | "none"; confirm: string; done: string };

export const REVIEW_ACTIONS: Record<ReviewAction, ActionRule> = {
  approve: { label: "Approve application", from: ["pending"], to: "approved", reason: "none", confirm: "The school account will be activated and given its Worshipper Edu school code.", done: "Application approved" },
  request_correction: { label: "Request correction", from: ["pending"], to: "correction_requested", reason: "required", confirm: "The applicant will be asked to update the details below and resubmit this same application.", done: "Correction requested" },
  reject: { label: "Reject application", from: ["pending", "correction_requested", "approved"], to: "rejected", reason: "required", confirm: "The application will be rejected. Its details and history are kept and it can be reopened later.", done: "Application rejected" },
  cancel: { label: "Cancel application", from: ["pending", "correction_requested"], to: "cancelled", reason: "required", confirm: "The application will be cancelled. Its details and history are kept and it can be reopened later.", done: "Application cancelled" },
  reopen: { label: "Reopen application", from: ["rejected", "cancelled"], to: "pending", reason: "optional", confirm: "The application will return to the list awaiting review.", done: "Application reopened" },
};

/** The confirmation wording; rejecting an approved school also takes away its access. */
export function confirmText(action: ReviewAction, from: ApplicationStatus): string {
  if (action === "reject" && from === "approved") return "This school is already approved. Rejecting it now stops the school being active, so its staff can no longer open school pages. Its records, details and history are kept, and the application can be reopened and approved again later.";
  return REVIEW_ACTIONS[action].confirm;
}

export const ACTION_ORDER: ReviewAction[] = ["approve", "request_correction", "reject", "cancel", "reopen"];

export function nextStatus(action: ReviewAction, from: ApplicationStatus): ApplicationStatus | null {
  const rule = REVIEW_ACTIONS[action];
  return rule.from.includes(from) ? rule.to : null;
}

export function actionsFor(status: ApplicationStatus): ReviewAction[] {
  return ACTION_ORDER.filter((a) => nextStatus(a, status) !== null);
}

/** Why a decision cannot be made, or null when it can. */
export function decisionError(action: ReviewAction, from: ApplicationStatus, reason: string, isSystemAdmin: boolean): string | null {
  if (!isSystemAdmin) return "Only System Administrators can review school applications.";
  if (nextStatus(action, from) === null) return `This action is not available for an application that is ${STATUS_LABELS[from].toLowerCase()}.`;
  if (REVIEW_ACTIONS[action].reason === "required" && !reason.trim()) return "A reason is required.";
  return null;
}

/** Only the applicant may resubmit, and only when a correction was requested; the same application returns to review. */
export function resubmitStatus(status: ApplicationStatus, applicantId: string, userId: string): ApplicationStatus | null {
  return status === "correction_requested" && !!userId && applicantId === userId ? "pending" : null;
}

export function canEditDocuments(status: ApplicationStatus, applicantId: string, userId: string): boolean {
  return applicantId === userId && (status === "pending" || status === "correction_requested");
}

export const DETAIL_GROUPS = [
  { title: "Applicant", fields: [["applicant_name", "Full name"], ["applicant_position", "Position at the school"], ["applicant_phone", "Phone"], ["applicant_email", "Email"]] },
  { title: "Official registration identifiers", fields: [["registration_number", "Ministry of Education registration number"], ["knec_code", "KNEC centre code"], ["nemis_code", "NEMIS / KEMIS code"]] },
  { title: "School contacts", fields: [["school_phone", "School phone"], ["school_email", "School email"], ["postal_address", "Postal address"], ["website", "Website"]] },
  { title: "Location", fields: [["sub_county", "Sub-county"], ["ward", "Ward"], ["physical_location", "Physical location"]] },
] as const;

export type DetailKey = (typeof DETAIL_GROUPS)[number]["fields"][number][0] | "notes";
export type ApplicationDetails = Record<DetailKey, string>;
export type SchoolFields = { name: string; school_code: string; school_type: string; county: string; levels: string[] };

const DETAIL_KEYS: DetailKey[] = [...DETAIL_GROUPS.flatMap((g) => g.fields.map((f) => f[0])), "notes"];

export function readDetails(value: unknown): ApplicationDetails {
  const source = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const out = {} as ApplicationDetails;
  for (const key of DETAIL_KEYS) {
    const v = source[key];
    out[key] = typeof v === "string" ? v : "";
  }
  return out;
}

export function readSchoolFields(value: unknown): SchoolFields {
  const s = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const text = (k: string) => (typeof s[k] === "string" ? (s[k] as string) : "");
  return { name: text("name"), school_code: text("school_code"), school_type: text("school_type") || "Public", county: text("county"), levels: Array.isArray(s["levels"]) ? (s["levels"] as unknown[]).filter((x): x is string => typeof x === "string") : [] };
}

/** Missing or invalid entries that stop an application being submitted or resubmitted. */
export function applicationErrors(school: SchoolFields, details: ApplicationDetails): string[] {
  const errors: string[] = [];
  if (!school.name.trim()) errors.push("Enter the school's official name.");
  if (!school.school_code.trim()) errors.push("Enter the official school code.");
  if (!school.county.trim()) errors.push("Enter the county.");
  if (school.levels.length === 0) errors.push("Choose at least one education level.");
  if (!details.applicant_name.trim()) errors.push("Enter the applicant's full name.");
  if (!details.applicant_phone.trim()) errors.push("Enter the applicant's phone number.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.applicant_email.trim())) errors.push("Enter a valid applicant email.");
  return errors;
}

const SCHOOL_LABELS: [keyof SchoolFields, string][] = [["name", "Official name"], ["school_code", "School code"], ["school_type", "Type"], ["county", "County"], ["levels", "Education levels"]];

/** What the applicant changed since the first submission, so the original details stay visible. */
export function changedSinceOriginal(original: unknown, school: SchoolFields, details: ApplicationDetails): { label: string; before: string; after: string }[] {
  if (!original || typeof original !== "object") return [];
  const o = original as { school?: unknown; details?: unknown };
  const os = readSchoolFields(o.school);
  const od = readDetails(o.details);
  const show = (v: string | string[]) => (Array.isArray(v) ? v.join(", ") : v).trim();
  const out: { label: string; before: string; after: string }[] = [];
  for (const [key, label] of SCHOOL_LABELS) if (show(os[key]) !== show(school[key])) out.push({ label, before: show(os[key]), after: show(school[key]) });
  for (const group of DETAIL_GROUPS) for (const [key, label] of group.fields) if (od[key].trim() !== details[key].trim()) out.push({ label, before: od[key].trim(), after: details[key].trim() });
  return out;
}

const OPEN_PATHS = ["/dashboard", "/schools"];

/** A school that has not been approved (awaiting review, correction, rejected or cancelled) cannot open school-management pages. */
export function moduleBlocked(pathname: string, schoolStatus: string | null | undefined, isSystemAdmin: boolean): boolean {
  if (isSystemAdmin || schoolStatus !== "pending") return false;
  return !OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** Decisions the applicant has not yet been shown. */
export function unseenDecisions<T extends { applicant_id: string; applicant_seen_at: string | null; decided_at: string | null; decided_by: string | null }>(apps: T[], userId: string): T[] {
  return apps.filter((a) => a.applicant_id === userId && a.decided_at !== null && a.applicant_seen_at === null && a.decided_by !== userId);
}

export function decisionMessage(status: ApplicationStatus, schoolName: string, platformCode?: string | null): string {
  switch (status) {
    case "approved": return `${schoolName} has been approved and is now active${platformCode ? `. Worshipper Edu school code: ${platformCode}` : ""}.`;
    case "correction_requested": return `A correction is needed on the application for ${schoolName}. Update the details and resubmit.`;
    case "rejected": return `The application for ${schoolName} was rejected.`;
    case "cancelled": return `The application for ${schoolName} was cancelled.`;
    case "pending": return `The application for ${schoolName} has been reopened and is awaiting review.`;
  }
}

export function safeFileName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || "file";
}
