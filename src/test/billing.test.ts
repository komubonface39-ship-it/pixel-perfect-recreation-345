import { describe, expect, it, vi } from "vitest";
import { canViewBilling, combinedForInfo, invoiceToShow, paymentStatus, aiAllowed, aiRemaining, aiState, billingBlocked, currentAiSubscription, invoiceBalance, managementAmount, managementState, outstanding, type AiSubscriptionLike } from "@/lib/billing";

const ai = (o: Partial<AiSubscriptionLike> = {}): AiSubscriptionLike => ({
  status: "active", starts_on: "2027-01-05", expires_on: "2027-04-09",
  schemes_quota: 20, lesson_plans_quota: 100, uploads_quota: 50, schemes_used: 0, lesson_plans_used: 0, uploads_used: 0, ...o,
});

describe("school management fee", () => {
  it("charges active learners and teachers at their rates", () => {
    expect(managementAmount({ plan: "per_head", learners: 300, teachers: 12, learnerRate: 50, teacherRate: 100 })).toEqual({ subtotal: 16200, discount: 0, total: 16200 });
  });
  it("applies a discount", () => {
    expect(managementAmount({ plan: "per_head", learners: 300, teachers: 12, learnerRate: 50, teacherRate: 100, discountPercent: 10 }).total).toBe(14580);
  });
  it("uses the fixed package amount instead of head counts", () => {
    expect(managementAmount({ plan: "package", learners: 300, teachers: 12, learnerRate: 50, teacherRate: 100, packageAmount: 9000 }).total).toBe(9000);
  });
});

describe("invoices and payments", () => {
  const inv = { id: "a", total: 1000, status: "issued" };
  it("tracks part payment, ignoring reversed payments and other invoices", () => {
    const b = invoiceBalance(inv, [{ invoice_id: "a", amount: 400, status: "confirmed" }, { invoice_id: "a", amount: 300, status: "reversed" }, { invoice_id: "b", amount: 900, status: "confirmed" }]);
    expect(b).toEqual({ paid: 400, balance: 600, state: "Part paid" });
  });
  it("is paid at the full amount and a cancelled invoice owes nothing", () => {
    expect(invoiceBalance(inv, [{ invoice_id: "a", amount: 1000, status: "confirmed" }]).state).toBe("Paid");
    expect(outstanding([inv, { id: "v", total: 500, status: "void" }], [])).toBe(1000);
  });
});

describe("school management subscription status", () => {
  it("is suspended only when suspended; expiry alone does not close pages", () => {
    expect(managementState(null, "2027-02-01")).toBe("none");
    expect(managementState({ status: "active", starts_on: "2027-01-01", expires_on: "2027-01-31" }, "2027-02-01")).toBe("expired");
    expect(managementState({ status: "suspended", starts_on: null, expires_on: null }, "2027-02-01")).toBe("suspended");
    expect(billingBlocked("/learners", false, false)).toBe(false);
  });
  it("suspension closes school pages but not Billing, and never for the System Administrator", () => {
    expect(billingBlocked("/learners", true, false)).toBe(true);
    expect(billingBlocked("/billing", true, false)).toBe(false);
    expect(billingBlocked("/learners", true, true)).toBe(false);
  });
});

describe("AI Planner credits", () => {
  it("keeps separate limits for schemes, lesson plans and uploads", () => {
    const s = ai({ schemes_used: 20, lesson_plans_used: 40 });
    expect(aiRemaining(s, "schemes")).toBe(0);
    expect(aiRemaining(s, "lesson_plans")).toBe(60);
    expect(aiAllowed(s, "schemes", "2027-02-01")).toBe(false);
    expect(aiAllowed(s, "lesson_plans", "2027-02-01")).toBe(true);
    expect(aiAllowed(s, "uploads", "2027-02-01")).toBe(true);
  });
  it("stops when expired, suspended, not started or missing", () => {
    expect(aiState(ai(), "2027-04-10")).toBe("expired");
    expect(aiAllowed(ai(), "uploads", "2027-04-10")).toBe(false);
    expect(aiAllowed(ai({ status: "suspended" }), "uploads", "2027-02-01")).toBe(false);
    expect(aiAllowed(ai(), "uploads", "2027-01-01")).toBe(false);
    expect(aiAllowed(null, "uploads", "2027-02-01")).toBe(false);
    expect(aiAllowed(ai(), "uploads", "2027-04-09")).toBe(true);
  });
  it("uses the latest package that has not been replaced", () => {
    const old = ai({ status: "ended", expires_on: "2027-12-01" }); const cur = ai({ expires_on: "2027-08-01" });
    expect(currentAiSubscription([old, cur])).toBe(cur);
    expect(currentAiSubscription([old])).toBeNull();
  });
});

describe("AI document reading is charged to AI credits only", () => {
  it("refuses before any AI work when the school has no credits, and returns the credit when reading fails", async () => {
    vi.resetModules();
    const rpc = vi.fn();
    vi.doMock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
    const { meteredAi } = await import("@/lib/ai-billing.server");
    const charge = { schoolId: "s", kind: "uploads" as const, userId: "u", detail: "x" };
    const work = vi.fn().mockResolvedValue({ ok: true as const });

    rpc.mockResolvedValueOnce({ data: { ok: false, error: "This school has used all 50 AI document uploads for this term." }, error: null });
    expect(await meteredAi(charge, work)).toEqual({ ok: false, error: "This school has used all 50 AI document uploads for this term." });
    expect(work).not.toHaveBeenCalled();

    rpc.mockResolvedValueOnce({ data: { ok: true, usage_id: "use-1" }, error: null });
    expect(await meteredAi(charge, work)).toEqual({ ok: true });
    expect(rpc).toHaveBeenLastCalledWith("ai_consume", { _school: "s", _kind: "uploads", _user: "u", _detail: "x" });

    rpc.mockResolvedValueOnce({ data: { ok: true, usage_id: "use-2" }, error: null }).mockResolvedValueOnce({ data: null, error: null });
    expect(await meteredAi(charge, async () => ({ ok: false as const, error: "unreadable" }))).toEqual({ ok: false, error: "unreadable" });
    expect(rpc).toHaveBeenLastCalledWith("ai_refund", { _usage: "use-2" });
  });
});

describe("school dashboard billing summary", () => {
  it("is hidden from teachers and shown to school administrators, head teachers and the System Administrator", () => {
    expect(canViewBilling(["teacher", "class_teacher"], false)).toBe(false);
    expect(canViewBilling(["librarian"], false)).toBe(false);
    expect(canViewBilling(["school_admin"], false)).toBe(true);
    expect(canViewBilling(["teacher", "deputy_headteacher"], false)).toBe(true);
    expect(canViewBilling([], true)).toBe(true);
  });
  it("gives each subscription its own payment status", () => {
    const inv = { id: "a", total: 1000, status: "issued" };
    expect(paymentStatus([], [])).toBe("No invoice yet");
    expect(paymentStatus([{ ...inv, status: "void" }], [])).toBe("No invoice yet");
    expect(paymentStatus([inv], [])).toBe("Unpaid");
    expect(paymentStatus([inv], [{ invoice_id: "a", amount: 400, status: "confirmed" }])).toBe("Part paid");
    expect(paymentStatus([inv], [{ invoice_id: "a", amount: 1000, status: "confirmed" }])).toBe("Paid");
    expect(paymentStatus([inv], [{ invoice_id: "a", amount: 1000, status: "reversed" }])).toBe("Unpaid");
  });
  it("opens the oldest invoice still owing, otherwise the newest", () => {
    const newest = { id: "n", total: 500, status: "issued" }; const old = { id: "o", total: 800, status: "issued" };
    expect(invoiceToShow([newest, old], [])?.id).toBe("o");
    expect(invoiceToShow([newest, old], [{ invoice_id: "o", amount: 800, status: "confirmed" }, { invoice_id: "n", amount: 500, status: "confirmed" }])?.id).toBe("n");
    expect(invoiceToShow([], [])).toBeNull();
  });
  it("adds the two subscriptions only for the information total", () => {
    expect(combinedForInfo({ amount: 16200, outstanding: 6200 }, { amount: 5500, outstanding: 5500 })).toEqual({ amount: 21700, outstanding: 11700 });
  });
});
