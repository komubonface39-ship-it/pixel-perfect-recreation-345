import { describe, expect, it } from "vitest";
import { coverageLabel, recordsOfWorkRows, type WorkLesson } from "@/lib/records-of-work";

const lesson: WorkLesson = { id: "lesson-1", week: 2, lesson: 3, strand: "Christian Living Today", sub_strand: "Human Sexuality", status: "Taught", taught_at: "2026-12-01T08:00:00Z", reflection: "Learners identified changes.\nRepeat the practical task." };
const record = { id: "record-1", lesson_plan_id: lesson.id, taught_at: "2026-11-30T08:00:00Z", reflections: "Additional comment: group two needs support." };

describe("Records of Work saved data", () => {
  it("prints Covered for completed lessons including existing Taught records", () => {
    expect(coverageLabel("Taught")).toBe("Covered"); expect(coverageLabel("Covered")).toBe("Covered");
  });
  it("prints Partially Covered", () => { expect(coverageLabel("partially_covered")).toBe("Partially Covered"); });
  it("prints Not Covered for untaught lessons", () => { expect(coverageLabel("Not Covered")).toBe("Not Covered"); expect(coverageLabel("Planned")).toBe("Not Covered"); });
  it("prints Postponed", () => { expect(coverageLabel("Postponed")).toBe("Postponed"); });
  it("keeps current edited status instead of inferring Covered from an older log", () => {
    expect(recordsOfWorkRows([{ ...lesson, status: "Partially Covered" }], [record])[0]?.status).toBe("Partially Covered");
  });
  it("prints the current saved teaching date rather than the old log date", () => {
    expect(recordsOfWorkRows([lesson], [record])[0]?.taughtAt).toBe("2026-12-01T08:00:00Z");
  });
  it("preserves edited CBC remarks and additional comments separately and exactly", () => {
    const row = recordsOfWorkRows([lesson], [record])[0];
    expect(row?.cbcRemark).toBe("Learners identified changes.\nRepeat the practical task.");
    expect(row?.comments).toBe("Additional comment: group two needs support.");
  });
  it("does not replace an intentionally cleared CBC remark with comments", () => {
    expect(recordsOfWorkRows([{ ...lesson, reflection: "" }], [record])[0]?.cbcRemark).toBe("");
  });
  it("includes untaught and postponed lessons without teaching logs", () => {
    expect(recordsOfWorkRows([{ ...lesson, status: "Not Covered", taught_at: null }, { ...lesson, id: "lesson-2", status: "Postponed", taught_at: null }], []).map((r) => [r.status, r.taughtAt])).toEqual([["Not Covered", null], ["Postponed", null]]);
  });
  it("preserves unknown saved status instead of silently reclassifying it", () => {
    expect(coverageLabel("Awaiting review")).toBe("Awaiting review");
  });
});