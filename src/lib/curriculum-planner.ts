// Shared, client-safe types and pure helpers for the Curriculum Library & AI Planner.

export const CL_GRADES = [
  "PP1",
  "PP2",
  ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`),
] as const;

export const CL_DOC_TYPES = [
  { value: "curriculum_design", label: "KICD curriculum design" },
  { value: "textbook", label: "Approved textbook" },
  { value: "teacher_guide", label: "Teacher reference material" },
  { value: "revision", label: "Revision material" },
  { value: "other", label: "Other resource" },
] as const;

export const CL_LEVELS = [
  "Pre-Primary",
  "Lower Primary",
  "Upper Primary",
  "Junior School",
  "Senior School",
] as const;

export function docTypeLabel(v: string): string {
  return CL_DOC_TYPES.find((d) => d.value === v)?.label ?? v;
}

/** Fields read from a curriculum design for one sub-strand. */
export interface ClEntryFields {
  strand: string;
  sub_strand: string;
  specific_outcomes: string;
  key_inquiry_questions: string;
  learning_experiences: string;
  core_competencies: string;
  values_text: string;
  pcis: string;
  resources: string;
  assessment_methods: string;
  suggested_lessons: number | null;
}

export interface SchemeRow {
  week: number;
  lesson: number;
  schedule_status?: "scheduled" | "unscheduled";
  strand: string;
  sub_strand: string;
  specific_outcomes: string;
  learning_experiences: string;
  key_inquiry_questions: string;
  resources: string;
  assessment_methods: string;
  /** Teacher-approved remark printed in REMARKS; never written by AI. */
  remarks: string;
  /** Optional AI planning-remark suggestion, kept separate until the teacher accepts it. */
  remark_suggestion?: string;
}

/** Trims an AI planning remark to one short sentence; empty when unusable. */
export function cleanRemarkSuggestion(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return "";
  const first = (t.match(/^[^.!?]*[.!?]/)?.[0] ?? t).trim();
  return first.length > 160 ? "" : first;
}

/** Replaces only suggestions by row index; teacher remarks are never touched. */
export function applySchemeRemarkSuggestions(
  rows: SchemeRow[],
  suggestions: { index: number; remark: string }[],
): SchemeRow[] {
  const map = new Map(suggestions.map((x) => [x.index, cleanRemarkSuggestion(x.remark)]));
  return rows.map((r, i) => {
    const s = map.get(i);
    return s ? { ...r, remark_suggestion: s } : r;
  });
}

export interface SchemeContent {
  rows: SchemeRow[];
  lessons_per_week: number;
  weeks: number;
  special_entries?: import("./scheme-calendar").SchemeSpecialEntry[];
  /** Registered teacher shown on the document; name and TSC number are read from the teacher's profile. */
  teacher_id?: string;
  /** First day of Week 1 (YYYY-MM-DD); when set, week dates are shown. */
  term_start?: string;
  term_end?: string;
  /** Days taught each week, counted from the term opening date (default 5). */
  teaching_days?: number;
  /** Per-week subject lesson capacity by ISO weekday (Monday=1), from the published timetable or explicit settings. */
  daily_lesson_slots?: { day: number; lessons: number }[];
  /** School class used to resolve the published weekly timetable. */
  class_id?: string;
  /** Hash of official term dates, events, and timetable capacity used for this schedule. */
  calendar_signature?: string;
  /** Length of one lesson in minutes. */
  lesson_minutes?: number;
  /** Stream or class shown beside the grade; blank when the grade has no stream. */
  stream?: string;
}

export interface LessonStage {
  stage: string;
  teacher_activities: string;
  learner_activities: string;
  assessment: string;
}

export interface LessonPlanContent {
  teacher_id?: string;
  stream?: string;
  assessment_methods?: string;
  date: string;
  duration: string;
  strand: string;
  sub_strand: string;
  specific_outcomes: string;
  key_inquiry_questions: string;
  core_competencies: string;
  values: string;
  pcis: string;
  resources: string;
  procedure: LessonStage[];
  differentiated_learning: string;
  remedial_activities: string;
  enrichment_activities: string;
  homework: string;
  teacher_reflection: string;
  lesson_evaluation: string;
}

/**
 * Assigns each teaching slot (week × lesson) to a curriculum entry, in curriculum order.
 * Entries with a suggested lesson count get that weight; others weigh 1. Every entry gets at
 * least one slot when there are enough slots; returns entry indexes, one per slot.
 */
export function allocateSlots(weights: (number | null)[], totalSlots: number): number[] {
  const n = weights.length;
  if (n === 0 || totalSlots <= 0) return [];
  if (totalSlots <= n)
    return Array.from({ length: totalSlots }, (_, i) => Math.floor((i * n) / totalSlots));
  const w = weights.map((x) => (x && x > 0 ? x : 1));
  const sum = w.reduce((a, b) => a + b, 0);
  const counts = w.map((x) => Math.max(1, Math.floor((x / sum) * totalSlots)));
  let used = counts.reduce((a, b) => a + b, 0);
  // Hand out remaining slots by largest fractional share, then trim any excess from the largest.
  const order = w
    .map((x, i) => ({ i, f: (x / sum) * totalSlots - Math.floor((x / sum) * totalSlots) }))
    .sort((a, b) => b.f - a.f);
  let k = 0;
  while (used < totalSlots) {
    counts[order[k % n]!.i]! += 1;
    used++;
    k++;
  }
  while (used > totalSlots) {
    let max = 0;
    counts.forEach((c, i) => {
      if (c > (counts[max] ?? 0)) max = i;
    });
    counts[max]! -= 1;
    used--;
  }
  return counts.flatMap((c, i) => Array.from({ length: c }, () => i));
}

/** Keeps only the selected entries (by id), in document order. No selection list means every approved entry. */
export function selectEntries<T extends { id: string }>(entries: T[], ids?: string[] | null): T[] {
  if (!ids) return entries;
  const set = new Set(ids);
  return entries.filter((e) => set.has(e.id));
}


export interface LaboratoryManualContent {
  title: string; purpose: string; curriculum_link: string; background: string;
  learning_outcomes: string[]; apparatus: string[]; materials: string[];
  hazards: string[]; safety_precautions: string[]; teacher_preparation: string[];
  procedure: string[]; observation_table: { heading: string; columns: string[]; rows: number }[];
  expected_observations: string[]; analysis_questions: string[]; conclusion_prompt: string;
  assessment: string[]; disposal: string[]; teacher_notes: string[];\n  observation_checklist: { action: string; indicator: string; ee: string; me: string; ae: string; be: string }[];
  risk_level: "low" | "moderate" | "high" | "not_assessed"; supervision: string;
  strand: string; sub_strand: string; source_entry_id: string; source_design_title: string;
  activity_type: string; generated_at: string; teacher_id?: string | null;
}
