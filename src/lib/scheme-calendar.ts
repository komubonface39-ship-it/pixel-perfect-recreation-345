// Optional school-calendar entries for Schemes of Work. Pure helpers shared by the editor, print view and tests.
import type { SchemeContent, SchemeRow } from "./curriculum-planner";

export const SPECIAL_ENTRY_TYPES = [
  { value: "half_term", label: "Half-Term Break", banner: "HALF-TERM BREAK" },
  { value: "assessment", label: "Assessment Week", banner: "ASSESSMENT WEEK" },
  { value: "closing", label: "Closing Week / Closing Day", banner: "SCHOOL CLOSING" },
  { value: "opening", label: "Opening Week", banner: "OPENING WEEK" },
  { value: "school_holiday", label: "School Holiday", banner: "SCHOOL HOLIDAY" },
  { value: "public_holiday", label: "Public Holiday", banner: "PUBLIC HOLIDAY" },
  { value: "sports_day", label: "Sports Day", banner: "SPORTS DAY" },
  { value: "school_event", label: "School Event", banner: "SCHOOL EVENT" },
  { value: "other", label: "Other (custom entry)", banner: "" },
] as const;

export type SpecialEntryType = (typeof SPECIAL_ENTRY_TYPES)[number]["value"];

export interface SchemeSpecialEntry {
  id: string;
  week: number;
  /** Number of the week's lessons that come before this entry; 0 places it at the start of the week. */
  after_lesson: number;
  type: SpecialEntryType;
  title: string;
  description: string;
  /** Only Assessment Week may count as a teaching lesson, and only when explicitly chosen. */
  counts_as_lesson: boolean;
}

export type SchemeTimelineItem = { kind: "lesson"; row: SchemeRow; index: number } | { kind: "special"; entry: SchemeSpecialEntry };

export function specialEntries(c: Pick<SchemeContent, "rows"> & { special_entries?: SchemeSpecialEntry[] }): SchemeSpecialEntry[] {
  return Array.isArray(c.special_entries) ? c.special_entries : [];
}

export function specialBanner(e: SchemeSpecialEntry): string {
  const t = e.title.trim();
  if (e.type === "other") return (t || "School calendar entry").toUpperCase();
  return t ? t.toUpperCase() : SPECIAL_ENTRY_TYPES.find((x) => x.value === e.type)?.banner ?? "";
}

export function countsAsLesson(e: SchemeSpecialEntry): boolean {
  return e.type === "assessment" && e.counts_as_lesson === true;
}

/** Merge lessons and special entries into print/edit order: by week, then by position within the week. */
export function buildSchemeTimeline(c: Pick<SchemeContent, "rows"> & { special_entries?: SchemeSpecialEntry[] }): SchemeTimelineItem[] {
  const specials = specialEntries(c);
  const weeks = [...new Set([...c.rows.map((r) => r.week), ...specials.map((s) => s.week)])].sort((a, b) => a - b);
  const out: SchemeTimelineItem[] = [];
  for (const w of weeks) {
    const lessons = c.rows.map((row, index) => ({ row, index })).filter((x) => x.row.week === w);
    const ws = specials.filter((s) => s.week === w);
    const place = (pos: number) => ws.filter((s) => Math.min(Math.max(0, s.after_lesson), lessons.length) === pos).forEach((entry) => out.push({ kind: "special", entry }));
    place(0);
    lessons.forEach((l, i) => { out.push({ kind: "lesson", ...l }); place(i + 1); });
  }
  return out;
}

export interface SchemeSummary { lessonsPlanned: number; teachingWeeks: number; calendarEntries: number; nonTeachingWeeks: number }

/** Lesson counts exclude calendar entries unless an Assessment Week is explicitly marked as a lesson. */
export function schemeSummary(c: Pick<SchemeContent, "rows"> & { special_entries?: SchemeSpecialEntry[] }): SchemeSummary {
  const specials = specialEntries(c);
  const lessonWeeks = new Set(c.rows.map((r) => r.week));
  const assessed = specials.filter(countsAsLesson);
  assessed.forEach((s) => lessonWeeks.add(s.week));
  const specialOnly = new Set(specials.filter((s) => !lessonWeeks.has(s.week)).map((s) => s.week));
  return { lessonsPlanned: c.rows.length + assessed.length, teachingWeeks: lessonWeeks.size, calendarEntries: specials.length, nonTeachingWeeks: specialOnly.size };
}
