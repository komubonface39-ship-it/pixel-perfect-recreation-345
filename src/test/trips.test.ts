import { describe, it, expect } from "vitest";
import { canConfirm, nextStatuses, summarizeParticipants, DEFAULT_RISK_ITEMS } from "@/lib/trips";

describe("trip approval flow", () => {
  it("never allows confirming an unapproved trip", () => {
    expect(canConfirm("draft", null)).toBe(false);
    expect(canConfirm("pending_approval", null)).toBe(false);
    expect(canConfirm("approved", null)).toBe(false);
    expect(canConfirm("approved", "2026-10-27T10:00:00Z")).toBe(true);
  });
  it("walks the status ladder in order", () => {
    expect(nextStatuses("draft", null)).toEqual(["pending_approval", "cancelled"]);
    expect(nextStatuses("pending_approval", null)).toEqual(["approved", "cancelled"]);
    expect(nextStatuses("approved", "2026-10-27T10:00:00Z")).toEqual(["confirmed", "cancelled"]);
    expect(nextStatuses("confirmed", "2026-10-27T10:00:00Z")).toEqual(["completed", "cancelled"]);
    expect(nextStatuses("completed", "2026-10-27T10:00:00Z")).toEqual([]);
  });
});

describe("summarizeParticipants", () => {
  it("tallies consent, payment, attendance and return", () => {
    const s = summarizeParticipants([
      { consent: "given", payment_status: "paid", attended: true, returned: true },
      { consent: "given", payment_status: "unpaid", attended: true, returned: false },
      { consent: "none", payment_status: "not_required", attended: false, returned: false },
      { consent: "declined", payment_status: "not_required", attended: false, returned: false },
    ]);
    expect(s).toEqual({ total: 4, given: 2, declined: 1, pending: 1, unpaid: 1, attended: 2, returned: 1 });
  });
});

describe("risk checklist", () => {
  it("covers supervision, first aid, consent and emergencies", () => {
    const text = DEFAULT_RISK_ITEMS.join(" ").toLowerCase();
    for (const word of ["supervision", "first-aid", "consent", "emergency", "transport", "medical"]) {
      expect(text).toContain(word);
    }
  });
});
