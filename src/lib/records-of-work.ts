export interface WorkLesson {
  id: string; week: number; lesson: number; strand: string; sub_strand: string | null;
  status: string; taught_at: string | null; reflection: string | null;
}
export interface WorkRecord {
  id: string; lesson_plan_id: string; taught_at: string; reflections: string | null;
}
export interface WorkPrintRow {
  id: string; weekLesson: string; strand: string; status: string;
  taughtAt: string | null; cbcRemark: string; comments: string;
}

/** Translate existing saved status names only; preserve any unknown status verbatim. */
export function coverageLabel(status: string): string {
  const key = status.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  switch (key) {
    case "taught": case "completed": case "covered": return "Covered";
    case "partially covered": case "partially taught": return "Partially Covered";
    case "planned": case "not taught": case "not covered": return "Not Covered";
    case "postponed": return "Postponed";
    default: return status || "Not Covered";
  }
}

/** Use current lesson data rather than inferring coverage from an older teaching log. */
export function recordsOfWorkRows(lessons: WorkLesson[], records: WorkRecord[]): WorkPrintRow[] {
  const byLesson = new Map(records.map((r) => [r.lesson_plan_id, r]));
  const lessonIds = new Set(lessons.map((l) => l.id));
  const rows = lessons.map((l) => {
    const record = byLesson.get(l.id);
    return {
      id: l.id, weekLesson: `${l.week}/${l.lesson}`,
      strand: `${l.strand}${l.sub_strand ? ` — ${l.sub_strand}` : ""}`,
      status: coverageLabel(l.status), taughtAt: l.taught_at ?? record?.taught_at ?? null,
      cbcRemark: l.reflection ?? "", comments: record?.reflections ?? "",
    };
  });
  // Preserve existing log rows even if their lesson is unavailable in the result.
  return [...rows, ...records.filter((r) => !lessonIds.has(r.lesson_plan_id)).map((r) => ({
    id: r.id, weekLesson: "", strand: "", status: "Covered", taughtAt: r.taught_at,
    cbcRemark: "", comments: r.reflections ?? "",
  }))];
}