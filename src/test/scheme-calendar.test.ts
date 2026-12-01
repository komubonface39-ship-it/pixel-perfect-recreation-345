import { describe, expect, it } from "vitest";
import { buildSchemeTimeline, schemeSummary, specialBanner, type SchemeSpecialEntry } from "@/lib/scheme-calendar";
import type { SchemeRow } from "@/lib/curriculum-planner";

const row = (week: number, lesson: number): SchemeRow => ({ week, lesson, strand: "S", sub_strand: "SS", specific_outcomes: "", learning_experiences: "", key_inquiry_questions: "", resources: "", assessment_methods: "", remarks: "" });
const sp = (p: Partial<SchemeSpecialEntry>): SchemeSpecialEntry => ({ id: "x", week: 1, after_lesson: 0, type: "half_term", title: "", description: "", counts_as_lesson: false, ...p });

describe("scheme calendar entries", () => {
  it("places entries in the chosen week and position", () => {
    const t = buildSchemeTimeline({ rows: [row(1, 1), row(1, 2), row(3, 1)], special_entries: [sp({ id: "a", week: 1, after_lesson: 1, type: "public_holiday" }), sp({ id: "b", week: 2 })] });
    expect(t.map((x) => (x.kind === "lesson" ? `L${x.row.week}.${x.row.lesson}` : x.entry.id))).toEqual(["L1.1", "a", "L1.2", "b", "L3.1"]);
  });
  it("does not count breaks or events as lessons", () => {
    const s = schemeSummary({ rows: [row(1, 1), row(3, 1)], special_entries: [sp({ week: 2 }), sp({ week: 3, type: "sports_day" })] });
    expect(s).toEqual({ lessonsPlanned: 2, teachingWeeks: 2, calendarEntries: 2, nonTeachingWeeks: 1 });
  });
  it("counts Assessment Week as a lesson only when explicitly chosen", () => {
    expect(schemeSummary({ rows: [row(1, 1)], special_entries: [sp({ week: 2, type: "assessment" })] }).lessonsPlanned).toBe(1);
    expect(schemeSummary({ rows: [row(1, 1)], special_entries: [sp({ week: 2, type: "assessment", counts_as_lesson: true })] }).lessonsPlanned).toBe(2);
    expect(schemeSummary({ rows: [row(1, 1)], special_entries: [sp({ type: "half_term", counts_as_lesson: true })] }).lessonsPlanned).toBe(1);
  });
  it("uses custom titles for Other and default banners otherwise", () => {
    expect(specialBanner(sp({ type: "other", title: "Prize giving" }))).toBe("PRIZE GIVING");
    expect(specialBanner(sp({ type: "closing" }))).toBe("SCHOOL CLOSING");
  });
  it("keeps older schemes without entries working", () => {
    expect(buildSchemeTimeline({ rows: [row(1, 1)] })).toHaveLength(1);
  });
});
