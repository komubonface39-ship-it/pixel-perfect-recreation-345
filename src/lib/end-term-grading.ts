import { educationLevelForGrade, validateBands, type PerformanceBand, type PerformanceSettings } from "./performance-settings";

export const END_TERM_STAGES = ["ECDE", "Lower Primary", "Upper Primary", "Junior", "Senior"] as const;
export type EndTermStage = typeof END_TERM_STAGES[number];
export interface EndTermScale { bands: PerformanceBand[]; changedAt: string; recalculateExisting: boolean }
export type EndTermGrading = Partial<Record<EndTermStage, EndTermScale>>;
export function endTermDefaults(): PerformanceBand[] {
  return [
    { code: "EE", label: "Exceeding Expectation", min: 80, max: 100, points: 4, descriptor: "Exceeding Expectation", color: "#15803d" },
    { code: "ME", label: "Meeting Expectation", min: 50, max: 79, points: 3, descriptor: "Meeting Expectation", color: "#2563eb" },
    { code: "AE", label: "Approaching Expectation", min: 30, max: 49, points: 2, descriptor: "Approaching Expectation", color: "#a16207" },
    { code: "BE", label: "Below Expectation", min: 0, max: 29, points: 1, descriptor: "Below Expectation", color: "#b91c1c" },
  ];
}
export function endTermStage(grade: string): EndTermStage | null {
  return /^PP[12]$/i.test(grade.trim()) ? "ECDE" : educationLevelForGrade(grade);
}
export function readEndTermGrading(profile: unknown): EndTermGrading {
  if (typeof profile === "string") {
    try { return readEndTermGrading(JSON.parse(profile)); } catch { return {}; }
  }
  if (!profile || typeof profile !== "object" || !("endTermGrading" in profile)) return {};
  const raw = profile.endTermGrading;
  if (!raw || typeof raw !== "object") return {};
  const result: EndTermGrading = {};
  for (const stage of END_TERM_STAGES) {
    const scale = (raw as Record<string, unknown>)[stage];
    if (!scale || typeof scale !== "object" || !("bands" in scale) || !Array.isArray(scale.bands)) continue;
    const bands = scale.bands as PerformanceBand[];
    try {
      if (validateBands(bands).some(e => e.length)) continue;
      if (!("changedAt" in scale) || typeof scale.changedAt !== "string" || !("recalculateExisting" in scale) || typeof scale.recalculateExisting !== "boolean") continue;
      result[stage] = { bands, changedAt: scale.changedAt, recalculateExisting: scale.recalculateExisting };
    } catch { /* Invalid legacy metadata never replaces validated school bands. */ }
  }
  return result;
}
export function endTermBands(settings: PerformanceSettings, grading: EndTermGrading, grade: string, saved?: { created_at: string; bands: PerformanceBand[] }): PerformanceBand[] {
  const stage = endTermStage(grade);
  const scale = stage ? grading[stage] : undefined;
  if (scale && !scale.recalculateExisting && saved && saved.created_at < scale.changedAt) return saved.bands;
  const schoolStage = educationLevelForGrade(grade);
  return scale?.bands ?? (schoolStage ? settings[schoolStage] : undefined) ?? endTermDefaults();
}

/** Historical/finalized versions are immutable; only the latest working report follows live marks. */
export function endTermDisplaySnapshot<T extends { status: string }>(live: T | undefined, stored: T | undefined, latest: boolean): T | undefined {
  return !latest || stored?.status === "approved" ? stored ?? live : live ?? stored;
}