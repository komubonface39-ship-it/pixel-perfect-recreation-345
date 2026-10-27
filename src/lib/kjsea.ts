/** 8-point CBC performance levels used on the Summary Assessment Report and Merit List. */
export const PL_BANDS = [
  { pl: 8, min: 90, code: "EE1", label: "Exceeding Expectations 1" },
  { pl: 7, min: 75, code: "EE2", label: "Exceeding Expectations 2" },
  { pl: 6, min: 58, code: "ME1", label: "Meeting Expectations 1" },
  { pl: 5, min: 41, code: "ME2", label: "Meeting Expectations 2" },
  { pl: 4, min: 31, code: "AE1", label: "Approaching Expectations 1" },
  { pl: 3, min: 21, code: "AE2", label: "Approaching Expectations 2" },
  { pl: 2, min: 11, code: "BE1", label: "Below Expectations 1" },
  { pl: 1, min: 0, code: "BE2", label: "Below Expectations 2" },
] as const;

export function bandFor(score: number) {
  return PL_BANDS.find((b) => score >= b.min) ?? PL_BANDS[PL_BANDS.length - 1];
}

/** Band for an average performance level (e.g. 6.4 → ME1). */
export function bandForAvpl(avpl: number) {
  const r = Math.max(1, Math.min(8, Math.round(avpl)));
  return PL_BANDS.find((b) => b.pl === r)!;
}

export type MeritRow = { learnerId: string; scores: Record<string, number>; total: number; avpl: number; position: number };

/** Build merit rows from per-subject scores (out of 100). Missing subjects are left out, not counted as zero. Positions are competition-ranked by total (ties share). */
export function buildMerit(entries: { learnerId: string; scores: Record<string, number> }[]): MeritRow[] {
  const rows = entries.map((e) => {
    const vals: number[] = Object.values(e.scores);
    const total = vals.reduce((a, b) => a + b, 0);
    const avpl = vals.length ? vals.reduce((a, v) => a + bandFor(v).pl, 0) / vals.length : 0;
    return { learnerId: e.learnerId, scores: e.scores, total, avpl, position: 0 };
  }).sort((a, b) => b.total - a.total);
  rows.forEach((r, i) => { r.position = i > 0 && rows[i - 1]!.total === r.total ? rows[i - 1]!.position : i + 1; });
  return rows;
}
