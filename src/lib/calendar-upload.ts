import { GRADES } from "./grades";

/** Pure rules for reviewing an uploaded academic calendar and subject list before anything is saved. */
export interface TermDraft {
  term: number;
  start_date: string;
  end_date: string;
  half_term_start: string;
  half_term_end: string;
}
export interface SubjectDraft {
  name: string;
  code: string;
  grades: string[];
}
export interface SavedTerm {
  year: number;
  term: number;
  start_date: string | null;
  end_date: string | null;
  half_term_start: string | null;
  half_term_end: string | null;
}
export interface SavedSubject {
  id: string;
  name: string;
  grades: string[];
}
export const CALENDAR_EVENT_TYPES = [
  "holiday",
  "examination",
  "staff_training",
  "school_event",
  "public_holiday",
  "other",
] as const;
export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number];
export type CalendarTeachingEffect =
  "full_closure" | "reduced_capacity" | "no_block" | "unspecified";
export interface CalendarEventDraft {
  id?: string;
  academic_year: number;
  event_type: CalendarEventType;
  title: string;
  description: string;
  shared_with_planner: boolean;
  start_date: string;
  end_date: string;
  teaching_effect: CalendarTeachingEffect;
  available_lessons_per_day: number | null;
}
export interface SavedCalendarEvent extends Omit<
  CalendarEventDraft,
  "event_type" | "teaching_effect"
> {
  event_type: string;
  teaching_effect: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const cleanDate = (v: string | null | undefined) =>
  v && ISO.test(v) && !Number.isNaN(Date.parse(v)) ? v : "";

export function calendarEventIssues(e: CalendarEventDraft): string[] {
  const issues: string[] = [];
  if (!Number.isInteger(e.academic_year) || e.academic_year < 2000 || e.academic_year > 2100)
    issues.push("Enter a valid academic year.");
  if (!e.title.trim()) issues.push("Enter an event name.");
  if (!cleanDate(e.start_date) || !cleanDate(e.end_date))
    issues.push("Enter valid start and end dates.");
  else if (e.end_date < e.start_date) issues.push("Event end date is before its start date.");
  if (e.teaching_effect === "unspecified")
    issues.push("Choose whether teaching is closed, reduced, or continues.");
  if (
    e.teaching_effect === "reduced_capacity" &&
    (typeof e.available_lessons_per_day !== "number" ||
      !Number.isInteger(e.available_lessons_per_day) ||
      e.available_lessons_per_day < 1 ||
      e.available_lessons_per_day > 20)
  ) {
    issues.push("Enter the actual available lessons per day (1–20).");
  }
  if (e.teaching_effect !== "reduced_capacity" && e.available_lessons_per_day !== null)
    issues.push("Only reduced-capacity events may set lessons per day.");
  return issues;
}

export function calendarEventPatch(e: CalendarEventDraft) {
  if (calendarEventIssues(e).length)
    throw new Error("Correct the calendar event before publishing.");
  return {
    academic_year: e.academic_year,
    event_type: e.event_type,
    title: e.title.trim(),
    description: e.description.trim(),
    shared_with_planner: e.shared_with_planner,
    start_date: e.start_date,
    end_date: e.end_date,
    teaching_effect: e.teaching_effect as Exclude<CalendarTeachingEffect, "unspecified">,
    available_lessons_per_day:
      e.teaching_effect === "reduced_capacity" ? e.available_lessons_per_day : null,
  };
}

/** "grade 4", "G4", "4", "Std 4" → "Grade 4"; "PP 1" → "PP1"; "Grade 4-6" → all three. Unknown text is dropped. */
export function normalizeGrades(values: string[]): string[] {
  const out = new Set<string>();
  for (const raw of values.flatMap((v) => v.split(/[,;&]|\band\b/i))) {
    const v = raw.trim().toLowerCase();
    if (!v) continue;
    if (/^all/.test(v)) {
      GRADES.forEach((g) => out.add(g));
      continue;
    }
    const pp = /^pp\s*([12])$/.exec(v);
    if (pp) {
      out.add(`PP${pp[1]}`);
      continue;
    }
    const range = /(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/.exec(v);
    const single = /(\d{1,2})/.exec(v);
    const from = range ? +range[1]! : single ? +single[1]! : NaN,
      to = range ? +range[2]! : from;
    for (let n = from; n <= to; n++) if (GRADES.includes(`Grade ${n}`)) out.add(`Grade ${n}`);
  }
  return GRADES.filter((g) => out.has(g));
}

/** Problems the user must see before publishing; an empty list means the term is consistent. */
export function termIssues(
  year: number,
  t: TermDraft,
  all: TermDraft[],
  saved: SavedTerm[],
): string[] {
  const issues: string[] = [];
  if (!t.start_date) issues.push("Opening date is missing");
  if (!t.end_date) issues.push("Closing date is missing");
  if (t.start_date && t.end_date && t.end_date < t.start_date)
    issues.push("Closing date is before the opening date");
  if (!!t.half_term_start !== !!t.half_term_end)
    issues.push("Half-term needs both a start and an end date");
  if (t.half_term_start && t.half_term_end) {
    if (t.half_term_end < t.half_term_start) issues.push("Half-term ends before it starts");
    else if (
      (t.start_date && t.half_term_start < t.start_date) ||
      (t.end_date && t.half_term_end > t.end_date)
    )
      issues.push("Half-term falls outside the term");
  }
  for (const d of [t.start_date, t.end_date])
    if (
      d &&
      +d.slice(0, 4) !== year &&
      !(t.term === 3 && d === t.end_date) &&
      !(t.term === 1 && d === t.start_date)
    ) {
      issues.push(`A date is not in ${year}`);
      break;
    }
  for (const o of all) {
    if (o.term === t.term || !t.start_date || !t.end_date || !o.start_date || !o.end_date) continue;
    if (t.start_date <= o.end_date && o.start_date <= t.end_date)
      issues.push(`Overlaps Term ${o.term}`);
    else if (
      (o.term < t.term && o.start_date > t.start_date) ||
      (o.term > t.term && o.start_date < t.start_date)
    )
      issues.push(`Is out of order with Term ${o.term}`);
  }
  if (all.filter((o) => o.term === t.term).length > 1)
    issues.push("This term appears more than once");
  const old = saved.find((s) => s.year === year && s.term === t.term);
  if (old) {
    const changes = (
      ["start_date", "end_date", "half_term_start", "half_term_end"] as const
    ).filter((k) => t[k] && old[k] && old[k] !== t[k]);
    if (changes.length)
      issues.push(
        `Already saved with different dates (${changes.map((k) => `${old[k]} → ${t[k]}`).join(", ")}); saving replaces them`,
      );
  }
  return issues;
}

/** Only dates present in the upload are written, so a blank never erases a saved date. */
export function termPatch(t: TermDraft) {
  return Object.fromEntries(
    (["start_date", "end_date", "half_term_start", "half_term_end"] as const)
      .filter((k) => t[k])
      .map((k) => [k, t[k]]),
  ) as Partial<Record<"start_date" | "end_date" | "half_term_start" | "half_term_end", string>>;
}

/** New subjects are added; existing ones (same name, any letter case) only gain grades and never lose any. */
export function planSubjects(drafts: SubjectDraft[], saved: SavedSubject[]) {
  const key = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ");
  const byName = new Map(saved.map((s) => [key(s.name), s]));
  const insert: SubjectDraft[] = [];
  const update: { id: string; name: string; grades: string[]; added: string[] }[] = [];
  const unchanged: string[] = [];
  const seen = new Set<string>();
  for (const d of drafts) {
    const k = key(d.name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const old = byName.get(k);
    if (!old) {
      insert.push({ ...d, name: d.name.trim().replace(/\s+/g, " ") });
      continue;
    }
    const added = d.grades.filter((g) => !old.grades.includes(g));
    if (added.length)
      update.push({
        id: old.id,
        name: old.name,
        grades: GRADES.filter((g) => old.grades.includes(g) || added.includes(g)).concat(
          old.grades.filter((g) => !GRADES.includes(g)),
        ),
        added,
      });
    else unchanged.push(old.name);
  }
  return { insert, update, unchanged };
}
