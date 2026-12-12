import { describe, expect, it } from "vitest";
import { actionsFor, applicationErrors, canEditDocuments, changedSinceOriginal, confirmText, decisionError, decisionMessage, moduleBlocked, nextStatus, readDetails, resubmitStatus, unseenDecisions } from "@/lib/school-application";

const school = { name: "Hope Primary", school_code: "18300001", school_type: "Public", county: "Nairobi", levels: ["Primary"] };
const details = readDetails({ applicant_name: "Jane Doe", applicant_phone: "0700000000", applicant_email: "jane@example.com" });

describe("school application review", () => {
  it("approves only an application awaiting review, with no reason needed", () => {
    expect(nextStatus("approve", "pending")).toBe("approved");
    expect(decisionError("approve", "pending", "", true)).toBeNull();
    for (const s of ["correction_requested", "approved", "rejected", "cancelled"] as const) expect(nextStatus("approve", s)).toBeNull();
  });

  it("rejects with a reason and never without one", () => {
    expect(decisionError("reject", "pending", "  ", true)).toBe("A reason is required.");
    expect(decisionError("reject", "pending", "Not a registered school", true)).toBeNull();
    expect(nextStatus("reject", "pending")).toBe("rejected");
    expect(nextStatus("reject", "correction_requested")).toBe("rejected");
    expect(nextStatus("reject", "cancelled")).toBeNull();
  });

  it("rejects a registration that was already approved, with a reason and a warning that access ends", () => {
    expect(nextStatus("reject", "approved")).toBe("rejected");
    expect(decisionError("reject", "approved", "", true)).toBe("A reason is required.");
    expect(decisionError("reject", "approved", "Documents were forged", true)).toBeNull();
    expect(decisionError("reject", "approved", "Documents were forged", false)).toMatch(/System Administrators/);
    expect(confirmText("reject", "approved")).toContain("no longer open school pages");
    expect(nextStatus("reopen", "rejected")).toBe("pending");
  });

  it("cancels with a reason and never without one", () => {
    expect(decisionError("cancel", "pending", "", true)).toBe("A reason is required.");
    expect(decisionError("cancel", "correction_requested", "Applicant withdrew", true)).toBeNull();
    expect(nextStatus("cancel", "pending")).toBe("cancelled");
    expect(nextStatus("cancel", "approved")).toBeNull();
  });

  it("requests a correction with a reason, only while awaiting review", () => {
    expect(decisionError("request_correction", "pending", "", true)).toBe("A reason is required.");
    expect(nextStatus("request_correction", "pending")).toBe("correction_requested");
    expect(nextStatus("request_correction", "rejected")).toBeNull();
  });

  it("lets only the applicant resubmit, only after a correction request, back into review", () => {
    expect(resubmitStatus("correction_requested", "u1", "u1")).toBe("pending");
    expect(resubmitStatus("correction_requested", "u1", "u2")).toBeNull();
    for (const s of ["pending", "approved", "rejected", "cancelled"] as const) expect(resubmitStatus(s, "u1", "u1")).toBeNull();
  });

  it("reopens rejected and cancelled applications into review, and nothing else", () => {
    expect(nextStatus("reopen", "rejected")).toBe("pending");
    expect(nextStatus("reopen", "cancelled")).toBe("pending");
    expect(decisionError("reopen", "rejected", "", true)).toBeNull();
    for (const s of ["pending", "correction_requested", "approved"] as const) expect(nextStatus("reopen", s)).toBeNull();
  });

  it("offers each status only its own actions", () => {
    expect(actionsFor("pending")).toEqual(["approve", "request_correction", "reject", "cancel"]);
    expect(actionsFor("correction_requested")).toEqual(["reject", "cancel"]);
    expect(actionsFor("rejected")).toEqual(["reopen"]);
    expect(actionsFor("cancelled")).toEqual(["reopen"]);
    expect(actionsFor("approved")).toEqual(["reject"]);
  });

  it("refuses every decision from someone who is not a System Administrator", () => {
    for (const a of ["approve", "request_correction", "reject", "cancel"] as const) expect(decisionError(a, "pending", "reason", false)).toMatch(/System Administrators/);
    expect(decisionError("reopen", "rejected", "reason", false)).toMatch(/System Administrators/);
  });

  it("keeps unapproved schools out of school-management pages", () => {
    expect(moduleBlocked("/learners", "pending", false)).toBe(true);
    expect(moduleBlocked("/attendance", "pending", false)).toBe(true);
    expect(moduleBlocked("/schools", "pending", false)).toBe(false);
    expect(moduleBlocked("/dashboard", "pending", false)).toBe(false);
    expect(moduleBlocked("/learners", "active", false)).toBe(false);
    expect(moduleBlocked("/learners", "pending", true)).toBe(false);
  });

  it("requires the core details before submitting", () => {
    expect(applicationErrors(school, details)).toEqual([]);
    expect(applicationErrors({ ...school, name: " ", levels: [] }, { ...details, applicant_email: "nope" })).toHaveLength(3);
  });

  it("shows what changed since the original submission", () => {
    const original = { school, details };
    expect(changedSinceOriginal(original, school, details)).toEqual([]);
    expect(changedSinceOriginal(original, { ...school, county: "Kiambu" }, { ...details, applicant_phone: "0711111111" })).toEqual([
      { label: "County", before: "Nairobi", after: "Kiambu" },
      { label: "Phone", before: "0700000000", after: "0711111111" },
    ]);
  });

  it("allows documents to change only for the applicant while the application is open", () => {
    expect(canEditDocuments("pending", "u1", "u1")).toBe(true);
    expect(canEditDocuments("correction_requested", "u1", "u1")).toBe(true);
    expect(canEditDocuments("rejected", "u1", "u1")).toBe(false);
    expect(canEditDocuments("pending", "u1", "u2")).toBe(false);
  });

  it("notifies the applicant of decisions they have not seen", () => {
    const apps = [
      { id: "a", applicant_id: "u1", applicant_seen_at: null, decided_at: "2026-12-01", decided_by: "admin" },
      { id: "b", applicant_id: "u1", applicant_seen_at: "2026-12-02", decided_at: "2026-12-01", decided_by: "admin" },
      { id: "c", applicant_id: "u2", applicant_seen_at: null, decided_at: "2026-12-01", decided_by: "admin" },
      { id: "d", applicant_id: "u1", applicant_seen_at: null, decided_at: null, decided_by: null },
      { id: "e", applicant_id: "u1", applicant_seen_at: null, decided_at: "2026-12-01", decided_by: "u1" },
    ];
    expect(unseenDecisions(apps, "u1").map((a) => a.id)).toEqual(["a"]);
    expect(decisionMessage("approved", "Hope Primary", "WE-00020")).toContain("WE-00020");
    expect(decisionMessage("correction_requested", "Hope Primary")).toContain("resubmit");
  });
});
