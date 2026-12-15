import { z } from "zod";
import type { SchemeContent, SchemeRow, ClEntryFields } from "./curriculum-planner";
import { SPECIAL_ENTRY_TYPES, specialEntries } from "./scheme-calendar";

export const COVERAGE_STATUSES = [
  "Covered",
  "Partially Covered",
  "Not Covered",
  "Postponed",
] as const;
export const recordLessonSchema = z.object({
  week: z.number().int().positive(),
  lesson: z.number().int().positive(),
  schedule_status: z.enum(["scheduled", "unscheduled"]).optional(),
  strand: z.string(),
  sub_strand: z.string(),
  entry_id: z.string().uuid(),
  specific_outcomes: z.string(),
  learning_experiences: z.string(),
  assessment_methods: z.string(),
  planned_content: z.string(),
  date: z
    .string()
    .refine(
      (v) => !v || (/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))),
      "Enter a valid date.",
    ),
  planned_outcomes: z.string().optional(),
  planned_activities: z.string().optional(),
  actual_work: z.string().max(12000),
  actual_activities: z.string().max(12000),
  assessment_evidence: z.string().max(12000),
  status: z.enum(COVERAGE_STATUSES),
  remarks: z.string().max(6000),
  /** AI-written short lesson phrases drawn from approved curriculum; server-written only. */
  work_covered: z.string().max(400).optional(),
  brief_outcomes: z.string().max(1200).optional(),
  brief_activities: z.string().max(1200).optional(),
  suggested_remark: z.string().max(400).optional(),
});
export type RecordLesson = z.infer<typeof recordLessonSchema>;
export const recordsContentSchema = z.object({
  scheme_version: z.number().int().positive(),
  scheme_title: z.string(),
  design_title: z.string(),
  teacher: z.string().max(200),
  class_name: z.string().max(200),
  teacher_id: z.string().uuid().optional(),
  term_start: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  term_end: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  teaching_days: z.number().int().min(1).max(7).optional(),
  daily_lesson_slots: z
    .array(
      z.object({ day: z.number().int().min(1).max(7), lessons: z.number().int().min(0).max(20) }),
    )
    .max(7)
    .optional(),
  calendar_signature: z.string().max(128).optional(),
  class_id: z.string().uuid().optional(),
  rows: z.array(recordLessonSchema).min(1).max(500),
  special_entries: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        week: z.number().int().positive(),
        after_lesson: z.number().int().nonnegative(),
        type: z.enum(
          SPECIAL_ENTRY_TYPES.map((t) => t.value) as [
            (typeof SPECIAL_ENTRY_TYPES)[number]["value"],
            ...(typeof SPECIAL_ENTRY_TYPES)[number]["value"][],
          ],
        ),
        title: z.string().max(200),
        description: z.string().max(6000),
        counts_as_lesson: z.literal(false),
        start_date: z.string().max(10).optional(),
        end_date: z.string().max(10).optional(),
        duration_value: z.number().positive().max(366).optional(),
        duration_unit: z.enum(["days", "weeks"]).optional(),
        weeks_blocked: z.number().int().nonnegative().max(52).optional(),
        school_event_id: z.string().uuid().optional(),
        teaching_effect: z.enum(["full_closure", "reduced_capacity", "no_block"]).optional(),
        available_lessons_per_day: z.number().int().min(1).max(20).optional(),
      }),
    )
    .max(200),
});
export type RecordsContent = z.infer<typeof recordsContentSchema>;

export function coverageProgress(rows: Pick<RecordLesson, "status">[]) {
  const count = (status: RecordLesson["status"]) => rows.filter((r) => r.status === status).length;
  const covered = count("Covered");
  return {
    total: rows.length,
    covered,
    partial: count("Partially Covered"),
    notCovered: count("Not Covered"),
    postponed: count("Postponed"),
    remaining: rows.length - covered,
    percentage: rows.length ? Math.round((covered / rows.length) * 10000) / 100 : 0,
  };
}
export function createRecordRows(
  scheme: SchemeContent,
  entries: (ClEntryFields & { id: string })[],
): RecordLesson[] {
  const keys = new Set<string>();
  return scheme.rows.map((r) => {
    const key = `${r.week}:${r.lesson}`;
    if (keys.has(key))
      throw new Error(
        "The scheme has duplicate lesson numbers. Correct it before creating records.",
      );
    keys.add(key);
    const entry = entries.find((e) => e.strand === r.strand && e.sub_strand === r.sub_strand);
    if (!entry)
      throw new Error(
        `Week ${r.week}, lesson ${r.lesson} has no matching approved curriculum entry.`,
      );
    return {
      week: r.week,
      lesson: r.lesson,
      ...(r.schedule_status ? { schedule_status: r.schedule_status } : {}),
      strand: entry.strand,
      sub_strand: entry.sub_strand,
      entry_id: entry.id,
      specific_outcomes: entry.specific_outcomes,
      learning_experiences: entry.learning_experiences,
      assessment_methods: entry.assessment_methods,
      planned_content: [r.specific_outcomes, r.learning_experiences].filter(Boolean).join("\n\n"),
      planned_outcomes: r.specific_outcomes,
      planned_activities: r.learning_experiences,
      date: "",
      actual_work: "",
      actual_activities: "",
      assessment_evidence: "",
      status: "Not Covered",
      remarks: "",
    };
  });
}
/** Keep planned curriculum separate from reported teaching; old records retain their original content. */
export function recordLessonContent(row: RecordLesson) {
  // Legacy creation joined the scheme's lesson outcomes and experiences with a blank line.
  const [legacyOutcomes = "", ...legacyExperiences] = row.planned_content.split("\n\n");
  const outcomes = row.planned_outcomes || legacyOutcomes || row.specific_outcomes;
  const plannedActivities =
    row.planned_activities || legacyExperiences.join("\n\n") || row.learning_experiences;
  return {
    plannedWork: outcomes,
    outcomes,
    plannedActivities,
    activities: row.actual_activities || row.brief_activities || plannedActivities,
    briefOutcomes: row.brief_outcomes || outcomes,
    work: row.actual_work || row.work_covered || outcomes,
    hasActualWork: Boolean(row.actual_work),
    hasGeneratedWork: Boolean(row.work_covered),
  };
}
export function recordsCalendar(scheme: SchemeContent): RecordsContent["special_entries"] {
  return specialEntries(scheme).map((e) => ({ ...e, counts_as_lesson: false }));
}
export function recordTimeline(content: RecordsContent) {
  // The existing calendar merger carries row indices, keeping actual teaching data separate from planned content.
  const rows: SchemeRow[] = content.rows.map((r) => {
    const { schedule_status, ...row } = r;
    return {
      ...row,
      ...(schedule_status ? { schedule_status } : {}),
      resources: "",
      key_inquiry_questions: "",
    };
  });
  return {
    rows,
    weeks: Math.max(1, ...rows.map((r) => r.week)),
    lessons_per_week: 1,
    special_entries: content.special_entries,
    ...(content.term_start ? { term_start: content.term_start } : {}),
    ...(content.term_end ? { term_end: content.term_end } : {}),
    ...(content.teaching_days ? { teaching_days: content.teaching_days } : {}),
    ...(content.daily_lesson_slots ? { daily_lesson_slots: content.daily_lesson_slots } : {}),
  };
}
/** Without reported assessment evidence, never let AI assert attainment or learner participation. */
export function safeRemark(
  row: Pick<RecordLesson, "status" | "actual_work" | "assessment_evidence">,
): string | null {
  if (row.status === "Postponed")
    return "The lesson was postponed; the planned content remains to be taught.";
  if (row.status === "Not Covered")
    return "The planned lesson was not covered and remains pending.";
  if (row.status === "Partially Covered")
    return "The lesson was partially covered; outstanding activities and learning outcomes require follow-up.";
  if (!row.assessment_evidence.trim())
    return "The lesson is recorded as covered. Achievement of the intended learning outcomes has not yet been verified by recorded assessment evidence.";
  if (!row.actual_work.trim())
    return "The lesson is marked covered, but actual work covered has not been recorded. Verify coverage and learning outcomes before reporting achievement.";
  return null;
}
/** Fixed curriculum snapshots and slot identity cannot be rewritten by a coverage save. */
export function preserveRecordSources(
  original: RecordsContent,
  next: RecordsContent,
): RecordsContent {
  if (next.rows.length !== original.rows.length)
    throw new Error("Coverage edits cannot add or remove planned lessons.");
  // Weeks and lesson numbers follow the scheme; a coverage save can never move, reorder or renumber lessons.
  const rows = original.rows.map((source, i) => {
    const edit = next.rows[i];
    if (!edit || edit.lesson !== source.lesson || edit.week !== source.week)
      throw new Error("Planned lesson order changed. Reload before saving.");
    return {
      ...source,
      date: edit.date,
      actual_work: edit.actual_work,
      actual_activities: edit.actual_activities,
      assessment_evidence: edit.assessment_evidence,
      status: edit.status,
      remarks: edit.remarks,
      ...(edit.suggested_remark === "" ? { suggested_remark: "" } : {}),
    };
  });
  const isOfficialCalendarEntry = (entry: RecordsContent["special_entries"][number]) =>
    !!entry.school_event_id || entry.id.startsWith("school-term-");
  const special_entries = [
    ...original.special_entries.filter(isOfficialCalendarEntry),
    ...next.special_entries.filter((entry) => !isOfficialCalendarEntry(entry)),
  ];
  const { teacher_id: _t, term_start: _s, ...base } = original;
  return {
    ...base,
    teacher: next.teacher,
    class_name: next.class_name,
    ...(next.teacher_id ? { teacher_id: next.teacher_id } : {}),
    ...(next.term_start ? { term_start: next.term_start } : {}),
    rows,
    special_entries,
  };
}

export interface GeneratedLessonContent {
  work_covered: string;
  outcomes: string;
  activities: string;
  suggested_remark: string;
}
/** Applies AI lesson content without ever touching teacher remarks, dates, status or actual work. */
export function applyGeneratedContent(
  rows: RecordLesson[],
  start: number,
  generated: GeneratedLessonContent[],
): RecordLesson[] {
  return rows.map((r, i) => {
    const g = i >= start ? generated[i - start] : undefined;
    return g
      ? {
          ...r,
          work_covered: g.work_covered,
          brief_outcomes: g.outcomes,
          brief_activities: g.activities,
          suggested_remark: g.suggested_remark,
        }
      : r;
  });
}

/** A lesson the teacher has already confirmed: its week, lesson number and recorded work are history and never move. */
export function isConfirmedLesson(
  r: Pick<RecordLesson, "status" | "date" | "actual_work">,
): boolean {
  return (
    r.status === "Covered" || r.status === "Partially Covered" || !!r.date || !!r.actual_work.trim()
  );
}
/** Brings a record in line with its rescheduled scheme. Only lessons not yet taught move; everything the teacher recorded stays. */
export function syncRecordSchedule(
  record: RecordsContent,
  scheme: SchemeContent,
  schemeVersion: number,
): RecordsContent {
  if (scheme.rows.length !== record.rows.length)
    throw new Error(
      "The scheme now has a different number of lessons, so this record cannot follow it automatically. Your record is unchanged.",
    );
  const {
    term_start: _s,
    term_end: _e,
    teaching_days: _d,
    daily_lesson_slots: _slots,
    ...base
  } = record;
  const taken = new Set(record.rows.filter(isConfirmedLesson).map((r) => `${r.week}:${r.lesson}`));
  const slots = scheme.rows.filter((r) => r.schedule_status !== "unscheduled");
  let slotIndex = 0;
  const lastWeek = Math.max(1, ...scheme.rows.map((r) => r.week));
  let overflowLesson = Math.max(
    0,
    ...scheme.rows.filter((r) => r.week === lastWeek).map((r) => r.lesson),
  );
  const rows = record.rows.map((r, i) => {
    if (isConfirmedLesson(r)) return r;
    let slot = slots[slotIndex++];
    while (slot && taken.has(`${slot.week}:${slot.lesson}`)) slot = slots[slotIndex++];
    if (slot) {
      taken.add(`${slot.week}:${slot.lesson}`);
      return { ...r, week: slot.week, lesson: slot.lesson, schedule_status: "scheduled" as const };
    }
    do {
      overflowLesson++;
    } while (taken.has(`${lastWeek}:${overflowLesson}`));
    taken.add(`${lastWeek}:${overflowLesson}`);
    return {
      ...r,
      week: lastWeek,
      lesson: overflowLesson,
      schedule_status: "unscheduled" as const,
    };
  });
  return {
    ...base,
    scheme_version: schemeVersion,
    ...(!record.teacher_id && scheme.teacher_id ? { teacher_id: scheme.teacher_id } : {}),
    ...(scheme.term_start ? { term_start: scheme.term_start } : {}),
    ...(scheme.term_end ? { term_end: scheme.term_end } : {}),
    ...(scheme.teaching_days ? { teaching_days: scheme.teaching_days } : {}),
    ...(scheme.daily_lesson_slots ? { daily_lesson_slots: scheme.daily_lesson_slots } : {}),
    ...(scheme.calendar_signature ? { calendar_signature: scheme.calendar_signature } : {}),
    ...(scheme.class_id ? { class_id: scheme.class_id } : {}),
    class_name: record.class_name || scheme.stream || "",
    rows,
    special_entries: recordsCalendar(scheme),
  };
}
