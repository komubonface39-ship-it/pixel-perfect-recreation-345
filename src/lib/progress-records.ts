import { resolvePerformance, type PerformanceBand } from "@/lib/performance-settings";

export type ExamSlot = "opener" | "mid" | "end" | "formative" | "other";
export type ProgressAssessment = { id: string; title: string; kind: string; max_score: number; subject_id: string };
export type ProgressMark = { assessment_id: string; learner_id: string; score: number | null; cbc_level: string | null };
export type SubjectSummary = { opener: number | null; mid: number | null; end: number | null; termAvg: number | null; formative: string | null; overall: string | null };

/** Which column of the reference forms an assessment belongs to (by type, then title). */
export function examSlot(kind: string, title: string): ExamSlot {
  const t = title.toLowerCase();
  if (/opener|opening|beginning of term/.test(t)) return "opener";
  if (/mid[- ]?term|\bmid\b/.test(t)) return "mid";
  if (/end[- ]?(of[- ]?)?term|final exam|end exam/.test(t)) return "end";
  if (kind === "Formative") return "formative";
  return kind === "Summative" ? "other" : "formative";
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const LEVEL_VALUE: Record<string, number> = { EE: 4, ME: 3, AE: 2, BE: 1 };

/** One learner's term result for one learning area. Missing marks are left out, never counted as zero. */
export function summarizeSubject(assessments: ProgressAssessment[], marks: ProgressMark[], learnerId: string, bands: PerformanceBand[]): SubjectSummary {
  const pct: Record<ExamSlot, number[]> = { opener: [], mid: [], end: [], formative: [], other: [] };
  const levels: string[] = [];
  for (const a of assessments) {
    const m = marks.find((x) => x.assessment_id === a.id && x.learner_id === learnerId);
    if (!m) continue;
    const slot = examSlot(a.kind, a.title);
    if (m.score != null && a.max_score > 0) {
      const p = (Number(m.score) / Number(a.max_score)) * 100;
      pct[slot].push(p);
      if (slot === "formative") levels.push((resolvePerformance(p, bands)?.code ?? "").slice(0, 2));
    } else if (m.cbc_level && slot === "formative") levels.push(m.cbc_level);
  }
  const summative = [...pct.opener, ...pct.mid, ...pct.end, ...pct.other];
  const termAvg = avg(summative.length ? summative : pct.formative);
  const lv = levels.filter((l) => LEVEL_VALUE[l]);
  const formative = lv.length ? (["", "BE", "AE", "ME", "EE"][Math.round(lv.reduce((s, l) => s + (LEVEL_VALUE[l] ?? 0), 0) / lv.length)] ?? null) : null;
  const overall = termAvg != null ? resolvePerformance(termAvg, bands)?.code ?? null : formative;
  return { opener: avg(pct.opener), mid: avg(pct.mid), end: avg(pct.end), termAvg, formative, overall };
}

/** Attendance counts for the term; days with no register entry are not counted. */
export function attendanceSummary(rows: { status: string }[]) {
  const c = { present: 0, absent: 0, late: 0, authorized: 0 };
  for (const r of rows) if (r.status in c) c[r.status as keyof typeof c]++;
  return { ...c, recorded: rows.length };
}
