import { daysBetween, reschedule, weekOfDate, type SchemeSpecialEntry } from "./scheme-calendar";
import type { SchemeContent } from "./curriculum-planner";

export interface SavedSchemeTerm {
  start_date: string | null;
  end_date: string | null;
  half_term_start: string | null;
  half_term_end: string | null;
}

/** Seed a new scheme only; saved documents and confirmed teaching records are never rewritten. */
export function applySavedTermDates(content: SchemeContent, term: SavedSchemeTerm | null): SchemeContent {
  if (!term) return content;
  const start = term.start_date || content.term_start;
  const entries: SchemeSpecialEntry[] = [];
  const add = (type: SchemeSpecialEntry["type"], date: string | null, end?: string | null) => {
    if (!date) return;
    entries.push({ id: `school-term-${type}`, type, week: weekOfDate(start, date) ?? 1,
      after_lesson: 0, title: "", description: "", counts_as_lesson: false,
      start_date: date, end_date: end || date,
      ...(type === "half_term" ? { duration_value: daysBetween(date, end || date), duration_unit: "days" as const } : {}) });
  };
  add("opening", term.start_date);
  add("closing", term.end_date);
  add("half_term", term.half_term_start, term.half_term_end);
  const next: SchemeContent = { ...content, ...(start ? { term_start: start } : {}),
    special_entries: [...(content.special_entries ?? []), ...entries] };
  return reschedule(next);
}