// Learner Portal helpers — pure functions shared by the pages and tests.

export const LEARNER_LINK_STATUSES = ["pending", "approved", "revoked"] as const;
export type LearnerLinkStatus = (typeof LEARNER_LINK_STATUSES)[number];

export const LEARNER_LINK_STATUS_LABELS: Record<LearnerLinkStatus, string> = {
  pending: "Awaiting school approval",
  approved: "Approved",
  revoked: "Revoked",
};

/** A learner may only ever see a report card once the school has approved (published) it. */
export function canLearnerSeeReport(status: string): boolean {
  return status === "approved";
}

/** Management can approve or revoke a pending/approved link; a revoked link stays as history. */
export function nextLearnerLinkStatuses(current: LearnerLinkStatus): ("approved" | "revoked")[] {
  if (current === "pending") return ["approved", "revoked"];
  if (current === "approved") return ["revoked"];
  return [];
}

/** Career questionnaire option shape stored in career_questions.options (jsonb). */
export type CareerOption = { value: string; label: string };

export function parseCareerOptions(raw: unknown): CareerOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((o) => {
      if (typeof o === "string") return { value: o, label: o };
      if (o && typeof o === "object") {
        const r = o as Record<string, unknown>;
        const value = String(r["value"] ?? r["label"] ?? "");
        const label = String(r["label"] ?? r["value"] ?? "");
        return value ? { value, label } : null;
      }
      return null;
    })
    .filter((o): o is CareerOption => !!o);
}

/** A question is offered to a learner when grades match (or the question is open to all grades). */
export function questionAppliesToGrade(questionGrades: string[] | null | undefined, learnerGrade: string): boolean {
  if (!questionGrades || questionGrades.length === 0) return true;
  return questionGrades.includes(learnerGrade);
}

/** Attendance rate shown to learners — present and late count as attended. */
export function learnerAttendanceRate(counts: { status: string; days: number }[]): number | null {
  const get = (s: string) => counts.find((c) => c.status === s)?.days ?? 0;
  const total = get("present") + get("late") + get("absent") + get("authorized");
  if (!total) return null;
  return Math.round(((get("present") + get("late")) / total) * 100);
}

/** Validate a learner self-service link request before it reaches the server. */
export function validateLearnerLinkRequest(input: { schoolCode: string; assessmentNumber: string }): string[] {
  const errors: string[] = [];
  if (!input.schoolCode.trim()) errors.push("Enter the school code.");
  if (!input.assessmentNumber.trim()) errors.push("Enter your Assessment Number.");
  return errors;
}
