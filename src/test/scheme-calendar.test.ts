import { describe, expect, it } from "vitest";
import { buildSchemeTimeline, insertBreak, removeBreak, schemeSummary, specialBanner, specialEntries, type SchemeSpecialEntry } from "@/lib/scheme-calendar";
import type { SchemeRow } from "@/lib/curriculum-planner";
import { recordsContentSchema, recordTimeline } from "@/lib/planner-records";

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
  it("accepts schema-parsed calendar entries with explicitly undefined optional fields", () => {
    const entries = recordsContentSchema.shape.special_entries.parse([sp({
      id: "00000000-0000-4000-8000-000000000001",
      start_date: undefined, end_date: undefined, duration_value: undefined,
      duration_unit: undefined, weeks_blocked: undefined,
    })]);
    const timeline = recordTimeline({ scheme_version: 1, scheme_title: "Scheme", design_title: "Design", teacher: "", class_name: "", rows: [], special_entries: entries });
    expect(buildSchemeTimeline(timeline)).toEqual([{ kind: "special", entry: entries[0] }]);
    expect(specialEntries(timeline)).toEqual(entries);
  });
  it("pushes week-only rows forward for a break and restores them on removal", () => {
    const original = { rows: [{ week: 4 }, { week: 5 }, { week: 6 }] };
    const scheduled = insertBreak(original, sp({ week: 5, weeks_blocked: 2 }));
    expect(scheduled.rows).toEqual([{ week: 4 }, { week: 7 }, { week: 8 }]);
    expect(removeBreak(scheduled, "x").rows).toEqual(original.rows);
  });
});
