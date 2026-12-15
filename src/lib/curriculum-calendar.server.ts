import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { SavedSchemeTerm, SavedSchoolCalendarEvent } from "./scheme-term-dates";
import { levelOf } from "./timetable-engine";

type Client = SupabaseClient<Database>;
type CapacityRequest = {
  schoolId: string;
  academicYear: number;
  termNumber: number;
  grade: string;
  learningArea: string;
  classId?: string;
  mode: "timetable" | "manual";
  manualTeachingDays?: number;
  manualLessonsPerDay?: number;
  dailyLessonSlots?: { day: number; lessons: number }[];
};

export interface CurriculumCalendar {
  term: SavedSchemeTerm;
  events: SavedSchoolCalendarEvent[];
  dailyLessonSlots: { day: number; lessons: number }[];
  classId?: string;
  stream?: string;
  lessonsPerWeek: number;
  signature: string;
}

const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
const EVENT_EFFECTS = new Set(["full_closure", "reduced_capacity", "no_block"]);

export async function loadCurriculumCalendar(
  sb: Client,
  request: CapacityRequest,
): Promise<CurriculumCalendar> {
  const { data: term, error: termError } = await sb
    .from("academic_terms")
    .select("id, start_date, end_date, half_term_start, half_term_end")
    .eq("school_id", request.schoolId)
    .eq("year", request.academicYear)
    .eq("term", request.termNumber)
    .maybeSingle();
  if (termError) throw new Error("The school term dates could not be loaded.");
  if (!term?.start_date || !term.end_date || term.end_date < term.start_date) {
    throw new Error(
      "Save valid opening and closing dates for this school term before generating a dated scheme.",
    );
  }
  const startDate = term.start_date;
  const endDate = term.end_date;
  const halfTermStart = term.half_term_start;
  const halfTermEnd = term.half_term_end;
  if (
    (halfTermStart || halfTermEnd) &&
    (!halfTermStart ||
      !halfTermEnd ||
      halfTermEnd < halfTermStart ||
      halfTermStart < startDate ||
      halfTermEnd > endDate)
  ) {
    throw new Error("Correct the saved half-term dates before generating a scheme.");
  }

  const { data: rows, error: eventsError } = await sb
    .from("school_calendar_events")
    .select("*")
    .eq("school_id", request.schoolId)
    .eq("shared_with_planner", true)
    .eq("academic_year", request.academicYear)
    .lte("start_date", endDate)
    .gte("end_date", startDate)
    .order("start_date")
    .order("id");
  if (eventsError) throw new Error("School calendar events could not be loaded.");
  const events: SavedSchoolCalendarEvent[] = (rows ?? []).map((event) => {
    if (
      !EVENT_EFFECTS.has(event.teaching_effect) ||
      event.end_date < event.start_date ||
      (event.teaching_effect === "reduced_capacity" &&
        (!event.available_lessons_per_day || event.available_lessons_per_day < 1))
    ) {
      throw new Error(
        `Correct the saved calendar event “${event.title}” before generating a scheme.`,
      );
    }
    return {
      id: event.id,
      event_type: event.event_type,
      title: event.title,
      description: event.description,
      start_date: event.start_date < startDate ? startDate : event.start_date,
      end_date: event.end_date > endDate ? endDate : event.end_date,
      teaching_effect: event.teaching_effect as SavedSchoolCalendarEvent["teaching_effect"],
      available_lessons_per_day: event.available_lessons_per_day,
    };
  });

  let classId: string | undefined;
  let stream: string | undefined;
  let dailyLessonSlots: { day: number; lessons: number }[];
  if (request.mode === "manual") {
    if (request.dailyLessonSlots?.length) {
      if (
        request.dailyLessonSlots.length > 7 ||
        request.dailyLessonSlots.some(
          (slot) =>
            !Number.isInteger(slot.day) ||
            slot.day < 1 ||
            slot.day > 7 ||
            !Number.isInteger(slot.lessons) ||
            slot.lessons < 1 ||
            slot.lessons > 20,
        ) ||
        new Set(request.dailyLessonSlots.map((slot) => slot.day)).size !==
          request.dailyLessonSlots.length
      ) {
        throw new Error(
          "The saved manual teaching capacity is invalid. Correct it before synchronizing Records of Work.",
        );
      }
      dailyLessonSlots = [...request.dailyLessonSlots].sort((a, b) => a.day - b.day);
    } else {
      const days = request.manualTeachingDays;
      const lessons = request.manualLessonsPerDay;
      if (!days || days < 1 || days > 7 || !lessons || lessons < 1 || lessons > 20) {
        throw new Error("Enter the school's actual teaching days and lessons per day.");
      }
      dailyLessonSlots = Array.from({ length: days }, (_, i) => ({ day: i + 1, lessons }));
    }
  } else {
    if (!request.classId) throw new Error("Choose a class to use its published timetable.");
    const { data: klass, error: classError } = await sb
      .from("classes")
      .select("id, grade, stream")
      .eq("id", request.classId)
      .eq("school_id", request.schoolId)
      .maybeSingle();
    if (classError || !klass || klass.grade.trim() !== request.grade.trim()) {
      throw new Error("The selected class does not belong to this school or curriculum grade.");
    }
    classId = klass.id;
    stream = klass.stream || undefined;

    const { data: subjects, error: subjectError } = await sb
      .from("subjects")
      .select("id, name, code")
      .eq("school_id", request.schoolId)
      .eq("active", true);
    if (subjectError) throw new Error("School learning areas could not be loaded.");
    const matches = (subjects ?? []).filter(
      (subject) =>
        normalize(subject.name) === normalize(request.learningArea) ||
        (!!subject.code && normalize(subject.code) === normalize(request.learningArea)),
    );
    if (matches.length !== 1)
      throw new Error(
        "Match the curriculum learning area to exactly one active school subject before using its timetable.",
      );

    const level = levelOf(request.grade);
    if (!level) throw new Error("This grade has no matching published timetable level.");
    const { data: timetables, error: timetableError } = await sb
      .from("timetables")
      .select("id")
      .eq("school_id", request.schoolId)
      .eq("academic_year", request.academicYear)
      .eq("term", request.termNumber)
      .eq("level", level)
      .eq("status", "published");
    if (timetableError) throw new Error("Published school timetables could not be loaded.");
    if (!timetables?.length)
      throw new Error(
        "No published timetable exists for this school level, year, and term. Select manual capacity and enter the actual lessons per day.",
      );
    const timetableIds = timetables.map((item) => item.id);
    const { data: slots, error: slotsError } = await sb
      .from("timetable_slots")
      .select("timetable_id, day, period")
      .eq("school_id", request.schoolId)
      .eq("class_id", klass.id)
      .eq("subject_id", matches[0]!.id)
      .in("timetable_id", timetableIds)
      .order("day")
      .order("period");
    if (slotsError) throw new Error("Published subject periods could not be loaded.");
    const populated = timetables.filter((table) =>
      (slots ?? []).some((slot) => slot.timetable_id === table.id),
    );
    if (populated.length !== 1) {
      throw new Error(
        populated.length
          ? "More than one published timetable schedules this class and subject. Leave one published timetable for this class, then retry."
          : "The selected class and subject have no published teaching periods. Select manual capacity and enter the actual lessons per day.",
      );
    }
    const perDay = new Map<number, Set<number>>();
    for (const slot of slots ?? []) {
      if (slot.timetable_id !== populated[0]!.id) continue;
      const periods = perDay.get(slot.day) ?? new Set<number>();
      periods.add(slot.period);
      perDay.set(slot.day, periods);
    }
    dailyLessonSlots = [...perDay]
      .map(([day, periods]) => ({ day, lessons: periods.size }))
      .sort((a, b) => a.day - b.day);
    if (!dailyLessonSlots.length || dailyLessonSlots.some((day) => day.lessons <= 0)) {
      throw new Error("The published timetable has no usable subject periods.");
    }
  }

  const lessonsPerWeek = dailyLessonSlots.reduce((total, day) => total + day.lessons, 0);
  const signature = createHash("sha256")
    .update(
      JSON.stringify({
        term: {
          id: term.id,
          start_date: startDate,
          end_date: endDate,
          half_term_start: halfTermStart,
          half_term_end: halfTermEnd,
        },
        events,
        dailyLessonSlots,
        classId,
        mode: request.mode,
      }),
    )
    .digest("hex");
  return {
    term: {
      start_date: startDate,
      end_date: endDate,
      half_term_start: halfTermStart,
      half_term_end: halfTermEnd,
    },
    events,
    dailyLessonSlots,
    ...(classId ? { classId } : {}),
    ...(stream ? { stream } : {}),
    lessonsPerWeek,
    signature,
  };
}
