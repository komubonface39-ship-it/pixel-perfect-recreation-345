import { describe, it, expect } from "vitest";
import {
  nextStatuses, canStart, summarizeAttendance, checkEvidenceFile,
  CSL_LEVELS, CSL_LEVEL_LABELS, DEFAULT_RUBRIC, EVIDENCE_MAX_BYTES,
} from "@/lib/csl";

describe("CSL project approval flow", () => {
  it("a draft can only be submitted or cancelled", () => {
    expect(nextStatuses("draft", null)).toEqual(["pending_approval", "cancelled"]);
  });
  it("a pending project can be approved or cancelled, never started directly", () => {
    expect(nextStatuses("pending_approval", null)).toEqual(["approved", "cancelled"]);
  });
  it("an approved project can start only once approval is recorded", () => {
    expect(canStart("approved", null)).toBe(false);
    expect(nextStatuses("approved", null)).toEqual(["cancelled"]);
    expect(nextStatuses("approved", "2026-10-27T09:00:00Z")).toEqual(["active", "cancelled"]);
  });
  it("an active project can be completed or cancelled", () => {
    expect(nextStatuses("active", "2026-10-27T09:00:00Z")).toEqual(["completed", "cancelled"]);
  });
  it("completed and cancelled projects are final", () => {
    expect(nextStatuses("completed", "2026-10-27T09:00:00Z")).toEqual([]);
    expect(nextStatuses("cancelled", null)).toEqual([]);
  });
});

describe("CSL attendance summary", () => {
  it("counts present and absent sessions per learner with a percentage rate", () => {
    const rows = [
      { learner_id: "a", status: "present" as const },
      { learner_id: "a", status: "present" as const },
      { learner_id: "a", status: "absent" as const },
      { learner_id: "b", status: "absent" as const },
    ];
    const summary = summarizeAttendance(rows);
    const a = summary.find((s) => s.learner_id === "a")!;
    expect(a).toEqual({ learner_id: "a", present: 2, absent: 1, total: 3, rate: 67 });
    const b = summary.find((s) => s.learner_id === "b")!;
    expect(b.rate).toBe(0);
  });
  it("returns an empty summary for no sessions", () => {
    expect(summarizeAttendance([])).toEqual([]);
  });
});

describe("CSL evidence file validation", () => {
  it("accepts photos and PDFs up to 10 MB", () => {
    expect(checkEvidenceFile({ name: "photo.jpg", size: 1024, type: "image/jpeg" }).ok).toBe(true);
    expect(checkEvidenceFile({ name: "report.pdf", size: EVIDENCE_MAX_BYTES, type: "application/pdf" }).ok).toBe(true);
  });
  it("rejects files over 10 MB", () => {
    const r = checkEvidenceFile({ name: "big.png", size: EVIDENCE_MAX_BYTES + 1, type: "image/png" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/10 MB/);
  });
  it("rejects empty files", () => {
    expect(checkEvidenceFile({ name: "empty.pdf", size: 0, type: "application/pdf" }).ok).toBe(false);
  });
  it("rejects executables and other types", () => {
    const r = checkEvidenceFile({ name: "virus.exe", size: 100, type: "application/x-msdownload" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/photos|PDF/i);
  });
});

describe("CSL rubric", () => {
  it("offers four school rubric levels with labels", () => {
    expect(CSL_LEVELS).toEqual(["exceeds", "meets", "approaching", "below"]);
    for (const l of CSL_LEVELS) expect(CSL_LEVEL_LABELS[l]).toBeTruthy();
  });
  it("ships default criteria covering participation, collaboration, impact and reflection", () => {
    const names = DEFAULT_RUBRIC.map((c) => c.criterion.toLowerCase());
    expect(names.some((n) => n.includes("participation"))).toBe(true);
    expect(names.some((n) => n.includes("collaboration"))).toBe(true);
    expect(names.some((n) => n.includes("impact"))).toBe(true);
    expect(names.some((n) => n.includes("reflection"))).toBe(true);
  });
});
