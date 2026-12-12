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

import { addGroupLesson, expectedCompletion, lessonGroups, movedLessonPlan, removeGroupLesson, reschedule, scheduledDates, weekCapacity } from "../lib/scheme-calendar";
import { syncRecordSchedule, type RecordsContent } from "../lib/planner-records";

describe("date-aware rescheduling", () => {
  const row = (week: number, lesson: number, tag: string) => ({ week, lesson, strand: "S", sub_strand: tag, specific_outcomes: tag, learning_experiences: "", key_inquiry_questions: "", resources: "", assessment_methods: "", remarks: "" });
  // Six weeks of three lessons, term opening Monday 5 Jan 2026.
  const base = () => ({ weeks: 6, lessons_per_week: 3, term_start: "2026-01-05", rows: Array.from({ length: 18 }, (_, i) => row(Math.floor(i / 3) + 1, (i % 3) + 1, `L${i + 1}`)) });
  const brk = (start: string, end: string, type: "half_term" | "public_holiday" | "closing" = "half_term") => ({ id: crypto.randomUUID(), week: 1, after_lesson: 0, type, title: "", description: "", counts_as_lesson: false, start_date: start, end_date: end });

  it("moves Week 5's three lessons to the next teaching week when Week 5 is a half-term break", () => {
    const out = reschedule({ ...base(), special_entries: [brk("2026-02-02", "2026-02-06")] });
    expect(out.rows.map((r) => r.sub_strand)).toEqual(base().rows.map((r) => r.sub_strand));
    expect(out.rows.filter((r) => r.week === 5)).toHaveLength(0);
    expect(out.rows.slice(12, 15).map((r) => [r.week, r.lesson])).toEqual([[6, 1], [6, 2], [6, 3]]);
    expect(out.rows.at(-1)!.week).toBe(7);
    expect(out.special_entries![0]).toMatchObject({ week: 5, weeks_blocked: 1 });
    expect(weekCapacity(out, 5)).toBe(0);
  });
  it("accounts for both weeks of a two-week break and restores the sequence when it is deleted", () => {
    const withBreak = reschedule({ ...base(), special_entries: [brk("2026-01-19", "2026-01-30")] });
    expect(withBreak.rows.map((r) => r.week)).toEqual([1, 1, 1, 2, 2, 2, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8]);
    const restored = reschedule({ ...withBreak, special_entries: [] });
    expect(restored.rows).toEqual(base().rows);
  });
  it("keeps teaching on the remaining days of a week with a short break and pushes only the overflow", () => {
    // Thursday and Friday of Week 2 are off: 3 of 5 days remain, so two of the three lessons fit.
    const out = reschedule({ ...base(), special_entries: [brk("2026-01-15", "2026-01-16", "public_holiday")] });
    expect(out.rows.filter((r) => r.week === 2)).toHaveLength(2);
    expect(out.rows.length).toBe(18);
    const dates = scheduledDates(out);
    expect(dates.filter((d) => d === "2026-01-15" || d === "2026-01-16")).toHaveLength(0);
    expect(dates[0]).toBe("2026-01-05");
    expect(expectedCompletion(out) > "2026-02-13").toBe(true);
  });
  it("treats opening and closing dates as markers that do not stop teaching", () => {
    const out = reschedule({ ...base(), special_entries: [brk("2026-01-12", "2026-01-12", "closing")] });
    expect(out.rows).toEqual(base().rows);
  });
  it("recalculates when lessons per week or a sub-strand's lessons change, without losing content", () => {
    const fewer = reschedule({ ...base(), lessons_per_week: 2 });
    expect(fewer.rows.at(-1)!.week).toBe(9);
    expect(fewer.rows.map((r) => r.specific_outcomes)).toEqual(base().rows.map((r) => r.specific_outcomes));
    const g = lessonGroups(base().rows)[0]!;
    const added = addGroupLesson(base().rows, g);
    expect(added).toHaveLength(19);
    expect(removeGroupLesson(added, lessonGroups(added)[0]!)).toHaveLength(18);
    const two = [row(1, 1, "A"), row(1, 2, "A")];
    expect(removeGroupLesson(two, lessonGroups(two)[0]!)).toBeNull(); // last lesson has content
  });
  it("moves only lesson plans that have not been taught", () => {
    const before = base(); const after = reschedule({ ...base(), special_entries: [brk("2026-02-02", "2026-02-06")] });
    expect(movedLessonPlan({ week: 5, lesson: 2, date: "2026-02-04" }, before, after, "2026-01-20")).toEqual({ week: 6, lesson: 2, date: scheduledDates(after)[13] });
    expect(movedLessonPlan({ week: 5, lesson: 2, date: "2026-02-04" }, before, after, "2026-03-01")).toBeNull();
    expect(movedLessonPlan({ week: 1, lesson: 1, date: "2026-01-05" }, before, after, "2026-01-01")).toBeNull();
  });
  it("records of work keep confirmed lessons in place and move only unfinished ones", () => {
    const scheme = reschedule({ ...base(), special_entries: [brk("2026-01-12", "2026-01-16")] });
    const record: RecordsContent = { scheme_version: 1, scheme_title: "", design_title: "", teacher: "", class_name: "", special_entries: [],
      rows: base().rows.map((r, i) => ({ week: r.week, lesson: r.lesson, strand: r.strand, sub_strand: r.sub_strand, entry_id: crypto.randomUUID(), specific_outcomes: "", learning_experiences: "", assessment_methods: "", planned_content: "", date: i < 4 ? "2026-01-06" : "", actual_work: i < 4 ? "Taught" : "", actual_activities: "", assessment_evidence: "", status: i < 4 ? "Covered" as const : "Not Covered" as const, remarks: i < 4 ? "Done" : "" })) };
    const out = syncRecordSchedule(record, scheme, 2);
    expect(out.rows.slice(0, 4)).toEqual(record.rows.slice(0, 4)); // the Week 2 lesson already taught stays in Week 2
    expect(out.rows[4]).toMatchObject({ week: 3, lesson: 2, status: "Not Covered" });
    expect(out.rows.at(-1)!.week).toBe(7);
    expect(new Set(out.rows.map((r) => `${r.week}:${r.lesson}`)).size).toBe(18);
    expect(out.special_entries).toHaveLength(1);
    expect(out.term_start).toBe("2026-01-05");
  });
});
