import { resolvePerformance, type PerformanceBand } from "./performance-settings";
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

export function bandFor(score: number, bands?: PerformanceBand[]) {
  if (bands) {
    const b = resolvePerformance(score, bands);
    return b ? { ...b, pl: b.points, label: b.descriptor || b.label } : { pl: 0, min: 0, code: "—", label: "Performance settings unavailable" };
  }
  return PL_BANDS.find((b) => score >= b.min) ?? PL_BANDS[7];
}

/** Band for an average performance level (e.g. 6.4 → ME1). */
export function bandForAvpl(avpl: number, bands?: PerformanceBand[]) {
  if (bands) {
    const b = [...bands].sort((a, b) => Math.abs(a.points - avpl) - Math.abs(b.points - avpl) || b.points - a.points)[0];
    return b ? { ...b, pl: b.points } : { pl: 0, min: 0, code: "—", label: "Performance settings unavailable" };
  }
  const r = Math.max(1, Math.min(8, Math.round(avpl)));
  return PL_BANDS.find((b) => b.pl === r)!;
}

export type MeritRow = { learnerId: string; scores: Record<string, number>; total: number; avpl: number; position: number };

/** Build merit rows from per-subject scores (out of 100). Missing subjects are left out, not counted as zero. Positions are competition-ranked by total (ties share). */
export function buildMerit(entries: { learnerId: string; scores: Record<string, number> }[], bands?: PerformanceBand[]): MeritRow[] {
  const rows = entries.map((e) => {
    const vals: number[] = Object.values(e.scores);
    const total = vals.reduce((a, b) => a + b, 0);
    const avpl = vals.length ? vals.reduce((a, v) => a + bandFor(v, bands).pl, 0) / vals.length : 0;
    return { learnerId: e.learnerId, scores: e.scores, total, avpl, position: 0 };
  }).sort((a, b) => b.total - a.total);
  rows.forEach((r, i) => { r.position = i > 0 && rows[i - 1]!.total === r.total ? rows[i - 1]!.position : i + 1; });
  return rows;
}

/** Merit-list column abbreviations keyed by normalised subject name. Display only — stored subject names are unchanged. */
const SUBJECT_ABBR: Record<string, string> = {
  "creative arts & sports": "CAS",
  "creative arts and sports": "CAS",
  "creative arts": "CAS",
  kiswahili: "KISW",
  "kiswahili language": "KISW",
  english: "ENG",
  "english language": "ENG",
  "religious education": "CRE",
  cre: "CRE",
  ire: "IRE",
  "christian religious education": "CRE",
  "pre-technical studies": "PRET",
  "pre technical studies": "PRET",
  pretechnical: "PRET",
  "integrated science": "INT/SC",
  "social studies": "SST",
  mathematics: "MATH",
  maths: "MATH",
};

/** Merit-list heading for a subject: fixed abbreviation where known, else the stored code, else initials (max 5). */
export function abbrFor(name: string, code?: string | null): string {
  const key = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (SUBJECT_ABBR[key]) return SUBJECT_ABBR[key];
  if (code?.trim()) return code.trim().toUpperCase();
  return name.split(/\s+/).map((w) => w[0]).join("").slice(0, 5).toUpperCase();
}

/** School-configured head teacher remarks per overall level (not official KICD wording). */
export const HEAD_REMARKS: Record<string, string> = {
  EE1: "Excellent achievement. Maintain this outstanding performance and continue developing your competencies.",
  EE2: "Very good achievement. Keep up the good work and continue striving for excellence.",
  ME1: "Good achievement. Continue working hard to strengthen your competencies.",
  ME2: "Satisfactory achievement. Continue practising and improving your performance.",
  AE1: "Progressing towards the expected level. More practice and consistent effort are encouraged.",
  AE2: "Developing the required competencies. Additional practice and teacher support are recommended.",
  BE1: "Requires additional support to develop the expected competencies. Work closely with teachers and parents to improve.",
  BE2: "Requires intensive support and regular practice. A collaborative support plan involving teachers and parents is recommended.",
};
export const HEAD_REMARK_PENDING = "Overall performance remark will be available when sufficient assessment data is recorded.";

/** Remark from the learner's overall AVPL across all recorded subjects (missing marks excluded, never zero). */
export function headRemarkFor(scores: Record<string, number> | null | undefined, bands?: PerformanceBand[]): { code: string | null; text: string } {
  const vals = Object.values(scores ?? {});
  if (!vals.length) return { code: null, text: HEAD_REMARK_PENDING };
  const avpl = vals.reduce((a, v) => a + bandFor(v, bands).pl, 0) / vals.length;
  const code = bandForAvpl(avpl, bands).code;
  const b = bands?.find((b) => b.code === code);
  return { code, text: b && b.descriptor !== b.label ? b.descriptor : HEAD_REMARKS[code] ?? b?.descriptor ?? HEAD_REMARK_PENDING };
}
