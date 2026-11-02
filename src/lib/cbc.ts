import { resolvePerformance, type PerformanceBand } from "./performance-settings";
export type Level = "EE" | "ME" | "AE" | "BE";

export const LEVELS: Record<Level, { label: string; points: number }> = {
  EE: { label: "Exceeding Expectations", points: 4 },
  ME: { label: "Meeting Expectations", points: 3 },
  AE: { label: "Approaching Expectations", points: 2 },
  BE: { label: "Below Expectations", points: 1 },
};

/** CBC performance level from a percentage: EE ≥ 80, ME 50–79, AE 30–49, BE < 30. */
export function levelFor(percent: number): Level {
  if (percent >= 80) return "EE";
  if (percent >= 50) return "ME";
  if (percent >= 30) return "AE";
  return "BE";
}

export function percent(score: number, max: number) {
  return max > 0 ? Math.round((score / max) * 1000) / 10 : 0;
}

/** School-suggested comment per CBC level (editable by teachers; not official KICD wording). */
export const LEVEL_COMMENTS: Record<Level, string> = {
  EE: "Demonstrates exceptional understanding, original creativity, and outstanding leadership skills in all tasks.",
  ME: "Displays a clear understanding of core concepts and completes tasks accurately and independently.",
  AE: "Shows steady progress but requires occasional guidance to fully master core concepts.",
  BE: "Requires regular individual guidance, remedial learning support, and close supervision to achieve core competencies.",
};

/** Level + suggested comment for a raw score, or null when the score is blank/invalid. */
export function autoEvaluate(score: string, max: number, bands?: PerformanceBand[]): { level: string; label: string; color?: string; comment: string } | null {
  if (max <= 0 || !Number.isFinite(max) || score.trim() === "" || isNaN(+score) || +score < 0 || +score > max) return null;
  if (bands) {
    const b = resolvePerformance(percent(+score, max), bands);
    return b ? { level: b.code, label: b.label, color: b.color, comment: b.descriptor } : null;
  }
  const level = levelFor(percent(+score, max));
  return { level, label: LEVELS[level].label, comment: LEVEL_COMMENTS[level] };
}

/** Replace the comment only when it is empty or still an untouched auto-generated one. */
export function nextComment(current: string, score: string, max: number, bands?: PerformanceBand[]): string {
  const isAuto = current.trim() === "" || Object.values(LEVEL_COMMENTS).includes(current) || !!bands?.some((b) => b.descriptor === current);
  if (!isAuto) return current;
  return autoEvaluate(score, max, bands)?.comment ?? "";
}
