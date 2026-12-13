import { describe, expect, it } from "vitest";
import { applySavedTermDates } from "@/lib/scheme-term-dates";
import { scheduledDates } from "@/lib/scheme-calendar";
import type { SchemeContent } from "@/lib/curriculum-planner";

const content: SchemeContent = { weeks: 2, lessons_per_week: 5, teaching_days: 5, term_start: "2027-02-01",
  rows: Array.from({ length: 10 }, (_, i) => ({ week: Math.floor(i / 5) + 1, lesson: i % 5 + 1,
    strand: "S", sub_strand: "SS", specific_outcomes: `Outcome ${i}`, learning_experiences: "Discuss",
    key_inquiry_questions: "Why?", resources: "Charts", assessment_methods: "Observe", remarks: "" })) };
const term = { start_date: "2027-01-04", end_date: "2027-04-02", half_term_start: "2027-01-11", half_term_end: "2027-01-15" };

describe("saved school term dates for new schemes", () => {
  it("uses the saved opening date rather than a submitted date", () => {
    expect(applySavedTermDates(content, term).term_start).toBe("2027-01-04");
  });
  it("carries the saved closing date into the scheme calendar", () => {
    expect(applySavedTermDates(content, term).special_entries?.find(e => e.type === "closing")?.start_date).toBe("2027-04-02");
  });
  it("excludes the saved half-term dates without losing or changing lesson content", () => {
    const result = applySavedTermDates(content, term);
    expect(scheduledDates(result)).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-18", "2027-01-19", "2027-01-20", "2027-01-21", "2027-01-22"]);
    expect(result.rows.map(r => r.specific_outcomes)).toEqual(content.rows.map(r => r.specific_outcomes));
    expect(content.rows[5]?.week).toBe(2);
  });
  it("keeps manual dates when no saved term exists", () => {
    expect(applySavedTermDates(content, null)).toEqual(content);
  });
  it("handles incomplete term dates without inventing dates", () => {
    const result = applySavedTermDates(content, { start_date: null, end_date: null, half_term_start: null, half_term_end: null });
    expect(result.term_start).toBe("2027-02-01");
    expect(result.special_entries).toEqual([]);
  });
});