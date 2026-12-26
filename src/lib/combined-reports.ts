export type CombinedLearner = { id: string; first_name: string; last_name: string; admission_number?: string | null; assessment_number?: string | null; passport_photo_path?: string | null };

/** One entry per learner (no duplicate report cards), sorted by name or admission number. */
export function orderLearners<T extends CombinedLearner>(learners: T[], sort: "name" | "admission"): T[] {
  const seen = new Set<string>();
  const unique = learners.filter((l) => (seen.has(l.id) ? false : (seen.add(l.id), true)));
  const name = (l: T) => `${l.first_name} ${l.last_name}`.trim().toLowerCase();
  return unique.sort((a, b) => sort === "admission"
    ? (a.admission_number ?? "").localeCompare(b.admission_number ?? "", undefined, { numeric: true }) || name(a).localeCompare(name(b))
    : name(a).localeCompare(name(b)));
}

export function combinedFilename(grade: string, stream: string | null | undefined, term: number | string, year: number | string) {
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "");
  const st = (stream ?? "").trim();
  const streamPart = st && st.toUpperCase() !== "NONE" ? `_${clean(st)}` : "";
  return `Class_${clean(grade)}${streamPart}_Term${term}_${year}_Report_Cards.pdf`;
}
