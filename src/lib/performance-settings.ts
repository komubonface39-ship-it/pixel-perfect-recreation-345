export const EDUCATION_LEVELS = ["Lower Primary", "Upper Primary", "Junior", "Senior"] as const;
export type EducationLevel = typeof EDUCATION_LEVELS[number];
export interface PerformanceBand {
  label: string;
  code: string;
  min: number;
  max: number;
  points: number;
  descriptor: string;
  color: string;
}
export type PerformanceSettings = Partial<Record<EducationLevel, PerformanceBand[]>>;
const names = ["Exceeding Expectations", "Meeting Expectations", "Approaching Expectations", "Below Expectations"];
const colors = ["#15803d", "#2563eb", "#a16207", "#b91c1c"];
export function defaultBands(level: EducationLevel): PerformanceBand[] {
  const primary = level === "Lower Primary" || level === "Upper Primary";
  const ranges = primary ? [[75, 100], [41, 74], [21, 40], [0, 20]] : [[90, 100], [75, 89], [58, 74], [41, 57], [31, 40], [21, 30], [11, 20], [0, 10]];
  return ranges.map(([min = 0, max = 100], i) => {
    const group = primary ? i : Math.floor(i / 2);
    const label = `${names[group]}${primary ? "" : ` ${i % 2 + 1}`}`;
    return { label, code: `${["EE", "ME", "AE", "BE"][group]}${primary ? "" : i % 2 + 1}`, min, max, points: ranges.length - i, descriptor: label, color: colors[group] ?? colors[0] ?? "#15803d" };
  });
}
/** PP1/PP2 use Lower Primary; Grades 1–3, 4–6, 7–9 and 10–12 map respectively. */
export function educationLevelForGrade(grade: string): EducationLevel | null {
  if (/^PP[12]$/i.test(grade.trim())) return "Lower Primary";
  const n = Number(grade.trim().match(/^(?:Grade\s*)?(\d+)$/i)?.[1]);
  return n >= 1 && n <= 3 ? "Lower Primary" : n <= 6 && n >= 4 ? "Upper Primary" : n >= 7 && n <= 9 ? "Junior" : n >= 10 && n <= 12 ? "Senior" : null;
}
export function bandsForGrade(settings: PerformanceSettings, grade: string): PerformanceBand[] {
  const level = educationLevelForGrade(grade);
  return level ? settings[level] ?? defaultBands(level) : [];
}
/** Whole-percent inclusive ranges: 74.9 belongs to 74's band, not an uncovered gap. */
export function resolvePerformance(score: number | null | undefined, bands: PerformanceBand[]): PerformanceBand | null {
  if (score == null || !Number.isFinite(score) || score < 0 || score > 100) return null;
  const pct = Math.floor(score);
  return bands.find((b) => pct >= b.min && pct <= b.max) ?? null;
}
export function validateBands(bands: PerformanceBand[]): string[][] {
  const errors = bands.map(() => [] as string[]);
  if (!bands.length) return [["Add bands covering 0–100."]];
  const labels = new Set<string>(), codes = new Set<string>();
  bands.forEach((b, i) => {
    const e = errors[i]; if (!e) return;
    for (const [value, set, field] of [[b.label, labels, "Label"], [b.code, codes, "Code"]] as const) {
      const key = value.trim().toLowerCase();
      if (!key) e.push(`${field} is required.`);
      else if (set.has(key)) e.push(`${field} must be unique.`);
      set.add(key);
    }
    if (![b.min, b.max].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) e.push("Min and Max must be whole percentages from 0 to 100.");
    if (b.min > b.max) e.push("Min must be less than or equal to Max.");
    if (!Number.isFinite(b.points) || b.points < 0) e.push("Points must be a non-negative number.");
    if (!/^#[0-9a-f]{6}$/i.test(b.color)) e.push("Choose a valid color.");
  });
  const sorted = bands.map((b, i) => ({ ...b, i })).sort((a, b) => a.min - b.min);
  sorted.forEach((b, i) => {
    const prev = sorted[i - 1];
    if (!prev && b.min !== 0) errors[b.i]?.push("Coverage must start at 0%.");
    if (prev && b.min <= prev.max) errors[b.i]?.push("This band overlaps another band.");
    if (prev && b.min > prev.max + 1) errors[b.i]?.push(`Gap: cover ${prev.max + 1}–${b.min - 1}%.`);
    if (i === sorted.length - 1 && b.max !== 100) errors[b.i]?.push("Coverage must end at 100%.");
  });
  return errors;
}