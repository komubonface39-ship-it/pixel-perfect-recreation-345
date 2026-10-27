// Educational trips helpers — pure functions shared by the page and tests.

export const TRIP_STATUSES = ["draft", "pending_approval", "approved", "confirmed", "completed", "cancelled"] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];

export const TRIP_STATUS_LABELS: Record<TripStatus, string> = {
  draft: "Draft",
  pending_approval: "Pending approval",
  approved: "Approved",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** A trip can only be confirmed after management approval (also enforced by a database trigger). */
export function canConfirm(status: TripStatus, approvedAt: string | null): boolean {
  return status === "approved" && approvedAt != null;
}

/** Allowed next statuses from the current one. */
export function nextStatuses(status: TripStatus, approvedAt: string | null): TripStatus[] {
  switch (status) {
    case "draft": return ["pending_approval", "cancelled"];
    case "pending_approval": return ["approved", "cancelled"];
    case "approved": return canConfirm(status, approvedAt) ? ["confirmed", "cancelled"] : ["cancelled"];
    case "confirmed": return ["completed", "cancelled"];
    default: return [];
  }
}

export type Participant = {
  consent: "none" | "given" | "declined";
  payment_status: "not_required" | "unpaid" | "paid";
  attended: boolean;
  returned: boolean;
};

export type ConsentSummary = { total: number; given: number; declined: number; pending: number; unpaid: number; attended: number; returned: number };

export function summarizeParticipants(rows: Participant[]): ConsentSummary {
  return {
    total: rows.length,
    given: rows.filter((r) => r.consent === "given").length,
    declined: rows.filter((r) => r.consent === "declined").length,
    pending: rows.filter((r) => r.consent === "none").length,
    unpaid: rows.filter((r) => r.payment_status === "unpaid").length,
    attended: rows.filter((r) => r.attended).length,
    returned: rows.filter((r) => r.returned).length,
  };
}

export const DEFAULT_RISK_ITEMS = [
  "Venue/route assessed for hazards",
  "Supervision ratio confirmed (enough adults for the group)",
  "First-aid kit and trained first-aider assigned",
  "Emergency contacts collected for all participants",
  "Transport provider vetted and insured",
  "Parent/guardian consent collected for all participants",
  "Medical and accessibility needs reviewed",
  "Emergency procedures shared with all supervisors",
];
