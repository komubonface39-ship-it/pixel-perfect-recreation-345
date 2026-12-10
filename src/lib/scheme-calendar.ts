// Optional school-calendar entries for Schemes of Work. Pure helpers shared by the editor, print view and tests.
import type { SchemeContent, SchemeRow } from "./curriculum-planner";

export const SPECIAL_ENTRY_TYPES = [
  { value: "half_term", label: "Half-term break", banner: "HALF-TERM BREAK" },
  { value: "mid_term", label: "Mid-term break", banner: "MID-TERM BREAK" },
  { value: "closing", label: "Closing date", banner: "SCHOOL CLOSING" },
  { value: "opening", label: "Opening date", banner: "SCHOOL OPENING" },
  { value: "school_holiday", label: "School holidays", banner: "SCHOOL HOLIDAY" },
  { value: "public_holiday", label: "Public holiday", banner: "PUBLIC HOLIDAY" },
  { value: "assessment", label: "Assessment or examination period", banner: "ASSESSMENT / EXAMINATION PERIOD" },
  { value: "sports_day", label: "Sports day", banner: "SPORTS DAY" },
  { value: "school_event", label: "Custom school event", banner: "SCHOOL EVENT" },
  { value: "other", label: "Other (specify)", banner: "" },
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
  /** Optional break dates (YYYY-MM-DD) and the duration the teacher chose. */
  start_date?: string | undefined;
  end_date?: string | undefined;
  duration_value?: number | undefined;
  duration_unit?: "days" | "weeks" | undefined;
  /** Whole weeks with no teaching, starting at `week`; lessons from that week onward are pushed forward by this many weeks. */
  weeks_blocked?: number | undefined;
}

export type SchemeTimelineItem = { kind: "lesson"; row: SchemeRow; index: number } | { kind: "special"; entry: SchemeSpecialEntry };

/** Only calendar entries are needed here; scheduling callers may carry minimal week-only rows. */
export function specialEntries(c: { special_entries?: SchemeSpecialEntry[] }): SchemeSpecialEntry[] {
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
  const specialOnly = new Set<number>();
  specials.forEach((s) => { for (let w = s.week; w < s.week + Math.max(1, blockedWeeks(s)); w++) if (!lessonWeeks.has(w)) specialOnly.add(w); });
  return { lessonsPlanned: c.rows.length + assessed.length, teachingWeeks: lessonWeeks.size, calendarEntries: specials.length, nonTeachingWeeks: specialOnly.size };
}

// ---- Breaks that push teaching work forward ----

export function blockedWeeks(e: Pick<SchemeSpecialEntry, "weeks_blocked">): number {
  const n = Math.floor(e.weeks_blocked ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const DAY = 86_400_000;
const parseDay = (iso?: string) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(`${iso}T00:00:00Z`) : NaN);
export function addDays(iso: string, days: number): string {
  const t = parseDay(iso);
  return Number.isNaN(t) ? "" : new Date(t + days * DAY).toISOString().slice(0, 10);
}
/** Inclusive number of calendar days between two dates; 0 when either is missing or the range is reversed. */
export function daysBetween(start?: string, end?: string): number {
  const a = parseDay(start), b = parseDay(end);
  return Number.isNaN(a) || Number.isNaN(b) || b < a ? 0 : Math.round((b - a) / DAY) + 1;
}
/** A break of five or more days takes whole teaching weeks; shorter ones sit inside their week without moving lessons. */
export function weeksForDuration(value: number, unit: "days" | "weeks"): number {
  if (!(value > 0)) return 0;
  if (unit === "weeks") return Math.max(1, Math.round(value));
  return value >= 5 ? Math.max(1, Math.round(value / 7)) : 0;
}
/** Monday-to-Friday dates of a teaching week, counted from the term opening date. */
export function weekDates(termStart: string | undefined, week: number): { start: string; end: string } | null {
  if (!termStart || Number.isNaN(parseDay(termStart))) return null;
  const start = addDays(termStart, (week - 1) * 7);
  return { start, end: addDays(start, 4) };
}
/** The calendar week a date falls in, counted from the term opening date. */
export function weekOfDate(termStart: string | undefined, date: string | undefined): number | null {
  const a = parseDay(termStart), b = parseDay(date);
  return Number.isNaN(a) || Number.isNaN(b) || b < a ? null : Math.floor((b - a) / DAY / 7) + 1;
}
export function formatDay(iso?: string): string {
  const t = parseDay(iso);
  return Number.isNaN(t) ? "" : new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
export function formatRange(start?: string, end?: string): string {
  const a = formatDay(start), b = formatDay(end);
  return a && b && a !== b ? `${a} – ${b}` : a || b;
}

/** Text shown on a break row: week span, dates and duration. */
export function breakDetails(e: SchemeSpecialEntry, termStart?: string): { weekLabel: string; dates: string; duration: string } {
  const n = blockedWeeks(e);
  const weekLabel = n > 1 ? `${e.week}–${e.week + n - 1}` : String(e.week);
  const derived = n ? weekDates(termStart, e.week) : null;
  const start = e.start_date || derived?.start;
  const end = e.end_date || (derived ? addDays(derived.start, (n - 1) * 7 + 4) : undefined);
  const v = e.duration_value && e.duration_value > 0 ? e.duration_value : n || daysBetween(e.start_date, e.end_date);
  const unit = e.duration_value && e.duration_unit ? e.duration_unit : n ? "weeks" : "days";
  const duration = v ? `${v} ${unit === "weeks" ? (v === 1 ? "week" : "weeks") : v === 1 ? "day" : "days"}` : "";
  return { weekLabel, dates: formatRange(start, end), duration };
}

type Schedule<R extends { week: number }> = { rows: R[]; special_entries?: SchemeSpecialEntry[] };

function shiftFrom<T extends Schedule<{ week: number }>>(c: T, fromWeek: number, by: number): T {
  return { ...c, rows: c.rows.map((r) => (r.week >= fromWeek ? { ...r, week: r.week + by } : r)), special_entries: specialEntries(c).map((e) => (e.week >= fromWeek ? { ...e, week: e.week + by } : e)) };
}

/** Removes a break and pulls the later work back, restoring the original teaching sequence. Lesson content is untouched. */
export function removeBreak<T extends Schedule<{ week: number }>>(c: T, id: string): T {
  const entry = specialEntries(c).find((e) => e.id === id);
  if (!entry) return c;
  const n = blockedWeeks(entry);
  const without = { ...c, special_entries: specialEntries(c).filter((e) => e.id !== id) };
  return n ? shiftFrom(without, entry.week + n, -n) : without;
}

/** Inserts a break. Work in or after its first week moves to the next available teaching weeks, in the same order. */
export function insertBreak<T extends Schedule<{ week: number }>>(c: T, entry: SchemeSpecialEntry): T {
  const clash = specialEntries(c).find((x) => blockedWeeks(x) > 0 && entry.week > x.week && entry.week < x.week + blockedWeeks(x));
  if (clash) throw new Error(`Week ${entry.week} is already inside “${specialBanner(clash) || "another break"}”. Choose a different week or edit that break.`);
  const n = blockedWeeks(entry);
  const shifted = n ? shiftFrom(c, entry.week, n) : c;
  return { ...shifted, special_entries: [...specialEntries(shifted), n ? { ...entry, after_lesson: 0, counts_as_lesson: false } : entry] };
}

/** Adds or edits a break and recalculates the weeks after it. */
export function upsertBreak<T extends Schedule<{ week: number }>>(c: T, entry: SchemeSpecialEntry): T {
  return insertBreak(removeBreak(c, entry.id), entry);
}

/** How lesson slots moved between two versions of the same lesson list, for keeping linked lesson plans in step. */
export function weekMoves(before: { week: number; lesson: number }[], after: { week: number; lesson: number }[]): Map<string, { week: number; lesson: number }> {
  const moves = new Map<string, { week: number; lesson: number }>();
  if (before.length !== after.length) return moves;
  before.forEach((b, i) => { const a = after[i]!; if (a.week !== b.week || a.lesson !== b.lesson) moves.set(`${b.week}:${b.lesson}`, { week: a.week, lesson: a.lesson }); });
  return moves;
}
