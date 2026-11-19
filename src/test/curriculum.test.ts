import { describe, expect, it } from "vitest";
import { findDesign, parseEntries, strandsOf, subStrandsOf, type CurriculumDesign } from "@/lib/curriculum";

const design = (over: Partial<CurriculumDesign> = {}): CurriculumDesign => ({
  id: "d1", school_id: "s1", learning_area: "Pre-Technical Studies", grade: "Grade 7",
  file_name: "pts-g7.pdf", created_by: "u1", created_at: "2026-01-01T00:00:00Z",
  entries: [
    { strand: "Safety", sub_strand: "Workshop safety", specific_outcomes: "a", key_inquiry_questions: "q", learning_experiences: "e", resources: "r", assessment_methods: "m", confidence: 0.9 },
    { strand: "Safety", sub_strand: "Protective gear", specific_outcomes: "b", key_inquiry_questions: "", learning_experiences: "", resources: "", assessment_methods: "", confidence: 0.8 },
    { strand: "Materials", sub_strand: "Metals", specific_outcomes: "c", key_inquiry_questions: "", learning_experiences: "", resources: "", assessment_methods: "", confidence: 0.95 },
  ],
  ...over,
});

describe("curriculum design helpers", () => {
  it("matches design by learning area and grade, ignoring case and extra spaces", () => {
    const d = design();
    expect(findDesign([d], "pre-technical studies", "Grade 7")?.id).toBe("d1");
    expect(findDesign([d], "Pre-Technical Studies", " grade 7 ")?.id).toBe("d1");
    expect(findDesign([d], "Mathematics", "Grade 7")).toBeNull();
    expect(findDesign([d], "Pre-Technical Studies", "Grade 8")).toBeNull();
  });

  it("prefers the most recently uploaded design for the same area and grade", () => {
    const older = design({ id: "old", created_at: "2025-01-01T00:00:00Z" });
    const newer = design({ id: "new", created_at: "2026-06-01T00:00:00Z" });
    expect(findDesign([older, newer], "Pre-Technical Studies", "Grade 7")?.id).toBe("new");
  });

  it("lists distinct strands in document order", () => {
    expect(strandsOf(design())).toEqual(["Safety", "Materials"]);
    expect(strandsOf(null)).toEqual([]);
  });

  it("lists sub-strands for one strand only", () => {
    const subs = subStrandsOf(design(), "safety");
    expect(subs.map((s) => s.sub_strand)).toEqual(["Workshop safety", "Protective gear"]);
    expect(subStrandsOf(design(), "Unknown")).toEqual([]);
  });

  it("omits blank sub-strands so they cannot become empty dropdown values", () => {
    const d = design({
      entries: [
        ...design().entries,
        { strand: "Safety", sub_strand: "", specific_outcomes: "blank", key_inquiry_questions: "", learning_experiences: "", resources: "", assessment_methods: "", confidence: 0.4 },
        { strand: "Safety", sub_strand: "   ", specific_outcomes: "spaces", key_inquiry_questions: "", learning_experiences: "", resources: "", assessment_methods: "", confidence: 0.4 },
      ],
    });
    expect(subStrandsOf(d, "Safety").map((s) => s.sub_strand)).toEqual(["Workshop safety", "Protective gear"]);
  });

  it("keeps only the first entry when sub-strand names repeat", () => {
    const first = design().entries[0]!;
    const d = design({
      entries: [
        first,
        { ...first, sub_strand: "  workshop   SAFETY ", specific_outcomes: "duplicate" },
      ],
    });
    const subs = subStrandsOf(d, "Safety");
    expect(subs).toHaveLength(1);
    expect(subs[0]?.specific_outcomes).toBe("a");
  });

  it("parseEntries tolerates malformed jsonb and drops strand-less entries", () => {
    expect(parseEntries(null)).toEqual([]);
    expect(parseEntries("junk")).toEqual([]);
    const parsed = parseEntries([{ strand: "Safety", sub_strand: "Gear" }, { sub_strand: "No strand" }, null]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ strand: "Safety", sub_strand: "Gear", confidence: 0 });
  });
});
