import { daysBetween, reschedule, weekOfDate, type SchemeSpecialEntry } from "./scheme-calendar";
import type { SchemeContent } from "./curriculum-planner";

export interface SavedSchemeTerm {
  start_date: string | null;
  end_date: string | null;
  half_term_start: string | null;
  half_term_end: string | null;
}

export interface SavedSchoolCalendarEvent {
  id: string;
  event_type: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string;
  teaching_effect: "full_closure" | "reduced_capacity" | "no_block";
  available_lessons_per_day: number | null;
}

const eventSchemeType = (type: string): SchemeSpecialEntry["type"] => {
  switch (type) {
    case "holiday":
      return "school_holiday";
    case "examination":
      return "assessment";
    case "staff_training":
    case "other":
      return "other";
    case "public_holiday":
      return "public_holiday";
    default:
      return "school_event";
  }
};

/** Seed a new scheme only; saved documents and confirmed teaching records are never rewritten. */
export function applySavedTermDates(
  content: SchemeContent,
  term: SavedSchemeTerm | null,
  events: SavedSchoolCalendarEvent[] = [],
  options: {
    dailyLessonSlots?: { day: number; lessons: number }[];
    calendarSignature?: string;
  } = {},
): SchemeContent {
  if (!term) return content;
  const start = term.start_date || content.term_start;
  const entries: SchemeSpecialEntry[] = (content.special_entries ?? []).filter(
    (e) => !e.school_event_id && !e.id.startsWith("school-term-"),
  );
  const add = (type: SchemeSpecialEntry["type"], date: string | null, end?: string | null) => {
    if (!date) return;
    entries.push({
      id: `school-term-${type}`,
      type,
      week: weekOfDate(start, date) ?? 1,
      after_lesson: 0,
      title: "",
      description: "",
      counts_as_lesson: false,
      start_date: date,
      end_date: end || date,
      ...(type === "half_term" ? { teaching_effect: "full_closure" as const } : {}),
      ...(type === "half_term"
        ? { duration_value: daysBetween(date, end || date), duration_unit: "days" as const }
        : {}),
    });
  };
  add("opening", term.start_date);
  add("closing", term.end_date);
  add("half_term", term.half_term_start, term.half_term_end);
  for (const event of events)
    entries.push({
      id: `school-event-${event.id}`,
      school_event_id: event.id,
      type: eventSchemeType(event.event_type),
      week: weekOfDate(start, event.start_date) ?? 1,
      after_lesson: 0,
      title: event.title,
      description: event.description,
      counts_as_lesson: false,
      start_date: event.start_date,
      end_date: event.end_date,
      teaching_effect: event.teaching_effect,
      ...(event.available_lessons_per_day !== null
        ? { available_lessons_per_day: event.available_lessons_per_day }
        : {}),
    });
  const next: SchemeContent = {
    ...content,
    ...(start ? { term_start: start } : {}),
    ...(term.end_date ? { term_end: term.end_date } : {}),
    ...(options.dailyLessonSlots ? { daily_lesson_slots: options.dailyLessonSlots } : {}),
    ...(options.calendarSignature ? { calendar_signature: options.calendarSignature } : {}),
    special_entries: entries,
  };
  return reschedule(next);
}
