import { resolvePerformance, type PerformanceBand } from "./performance-settings";
import { levelFor, percent } from "./cbc";

type Assessment = { id: string; subject_id: string; max_score: number };
type Mark = { assessment_id: string; score: number | null };

export function summarizeSubjects(assessments: Assessment[], marks: Mark[], bands?: PerformanceBand[]) {
  const totals = new Map<string, { score: number; max: number; count: number }>();
  for (const assessment of assessments) {
    const mark = marks.find((m) => m.assessment_id === assessment.id);
    if (mark?.score == null) continue;
    const total = totals.get(assessment.subject_id) ?? { score: 0, max: 0, count: 0 };
    total.score += mark.score;
    total.max += assessment.max_score;
    total.count++;
    totals.set(assessment.subject_id, total);
  }
  return [...totals].map(([subjectId, total]) => {
    const percentage = percent(total.score, total.max);
    return { subjectId, ...total, percentage, level: bands ? resolvePerformance(percentage, bands)?.code ?? null : levelFor(percentage) };
  });
}