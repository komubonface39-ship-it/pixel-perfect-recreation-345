// Community Service Learning helpers — pure functions shared by the page and tests.

export const CSL_STATUSES = ["draft", "pending_approval", "approved", "active", "completed", "cancelled"] as const;
export type CslStatus = (typeof CSL_STATUSES)[number];

export const CSL_STATUS_LABELS: Record<CslStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending approval",
  approved: "Approved",
  active: "Active",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** A project can only start (or be completed) after management approval (also enforced by a database trigger). */
export function canStart(status: CslStatus, approvedAt: string | null): boolean {
  return status === "approved" && approvedAt != null;
}

/** Allowed next statuses from the current one. */
export function nextStatuses(status: CslStatus, approvedAt: string | null): CslStatus[] {
  switch (status) {
    case "draft": return ["pending_approval", "cancelled"];
    case "pending_approval": return ["approved", "cancelled"];
    case "approved": return canStart(status, approvedAt) ? ["active", "cancelled"] : ["cancelled"];
    case "active": return ["completed", "cancelled"];
    default: return [];
  }
}

// School-approved rubric levels for CSL assessment. These are the school's own
// guidance descriptors — not an official curriculum grading scale.
export const CSL_LEVELS = ["exceeds", "meets", "approaching", "below"] as const;
export type CslLevel = (typeof CSL_LEVELS)[number];

export const CSL_LEVEL_LABELS: Record<CslLevel, string> = {
  exceeds: "Exceeds expectation",
  meets: "Meets expectation",
  approaching: "Approaching expectation",
  below: "Below expectation",
};

/** Default school rubric criteria; schools can add their own via the rubric settings. */
export const DEFAULT_RUBRIC = [
  { criterion: "Participation & commitment", description: "Attends sessions and completes assigned tasks reliably." },
  { criterion: "Collaboration & teamwork", description: "Works well with the group and the community." },
  { criterion: "Community impact", description: "Contribution addresses the identified community need." },
  { criterion: "Reflection & learning", description: "Reflections connect the service to the learning objectives." },
] as const;

export type AttendanceRow = { learner_id: string; status: "present" | "absent" };
export type AttendanceSummary = { learner_id: string; present: number; absent: number; total: number; rate: number };

/** Per-learner attendance totals across project sessions; rate is present/total as a percentage. */
export function summarizeAttendance(rows: AttendanceRow[]): AttendanceSummary[] {
  const map = new Map<string, { present: number; absent: number }>();
  for (const r of rows) {
    const cur = map.get(r.learner_id) ?? { present: 0, absent: 0 };
    if (r.status === "present") cur.present += 1; else cur.absent += 1;
    map.set(r.learner_id, cur);
  }
  return [...map.entries()].map(([learner_id, v]) => {
    const total = v.present + v.absent;
    return { learner_id, present: v.present, absent: v.absent, total, rate: total ? Math.round((v.present / total) * 100) : 0 };
  });
}

export type EvidenceFileCheck = { ok: true } | { ok: false; reason: string };

const EVIDENCE_TYPES: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WEBP",
};
export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;

/** Evidence files: photos and PDFs only, up to 10 MB, never empty. */
export function checkEvidenceFile(file: { name: string; size: number; type: string }): EvidenceFileCheck {
  if (!file.size) return { ok: false, reason: "The file is empty." };
  if (file.size > EVIDENCE_MAX_BYTES) return { ok: false, reason: "The file is larger than 10 MB." };
  if (!EVIDENCE_TYPES[file.type]) return { ok: false, reason: "Only photos (JPG, PNG, WEBP) and PDF files are allowed." };
  return { ok: true };
}
