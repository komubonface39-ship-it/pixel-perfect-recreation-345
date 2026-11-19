/** Shared types and helpers for uploaded KICD curriculum designs (strands & sub-strands). */

export type CurriculumEntry = {
  strand: string;
  sub_strand: string;
  specific_outcomes: string;
  key_inquiry_questions: string;
  learning_experiences: string;
  resources: string;
  assessment_methods: string;
  /** 0-1 AI reading confidence; entries below LOW_CONFIDENCE are highlighted for review. */
  confidence: number;
};

export type CurriculumDesign = {
  id: string;
  school_id: string;
  learning_area: string;
  grade: string;
  file_name: string;
  entries: CurriculumEntry[];
  created_by: string;
  created_at: string;
};

export const LOW_CONFIDENCE = 0.6;

/** Normalise for matching: case/space-insensitive so "Grade 7" matches "grade 7 ". */
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Find the design matching a learning area and grade, preferring the most recently uploaded. */
export function findDesign(designs: CurriculumDesign[], learningArea: string, grade: string): CurriculumDesign | null {
  const matches = designs.filter((d) => norm(d.learning_area) === norm(learningArea) && norm(d.grade) === norm(grade));
  if (!matches.length) return null;
  return matches.sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
}

/** Distinct strand names in a design, in document order. */
export function strandsOf(design: CurriculumDesign | null): string[] {
  if (!design) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of design.entries) {
    const key = norm(e.strand);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(e.strand);
  }
  return out;
}

/** Selectable entries for one strand, in document order, with safe unique dropdown values. */
export function subStrandsOf(design: CurriculumDesign | null, strand: string): CurriculumEntry[] {
  if (!design) return [];
  const key = norm(strand);
  const seen = new Set<string>();
  return design.entries.filter((e) => {
    if (norm(e.strand) !== key) return false;
    const subStrand = norm(e.sub_strand);
    if (!subStrand || seen.has(subStrand)) return false;
    seen.add(subStrand);
    return true;
  });
}

/** Parse the jsonb entries column defensively — old or malformed rows must not crash the page. */
export function parseEntries(raw: unknown): CurriculumEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is Record<string, unknown> => !!e && typeof e === "object")
    .map((e) => ({
      strand: String(e["strand"] ?? ""),
      sub_strand: String(e["sub_strand"] ?? ""),
      specific_outcomes: String(e["specific_outcomes"] ?? ""),
      key_inquiry_questions: String(e["key_inquiry_questions"] ?? ""),
      learning_experiences: String(e["learning_experiences"] ?? ""),
      resources: String(e["resources"] ?? ""),
      assessment_methods: String(e["assessment_methods"] ?? ""),
      confidence: typeof e["confidence"] === "number" ? e["confidence"] : 0,
    }))
    .filter((e) => e.strand.trim() !== "");
}
