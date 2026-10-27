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
