import { describe, it, expect } from "vitest";
import { weightedGuidance, overallAcademicPercent } from "@/lib/career-guidance";

describe("40/60 pathway guidance", () => {
  it("75% academic + 80% STEM interest = 78%", () => {
    const g = weightedGuidance(75, { STEM: 80, "Social Sciences": 50, "Arts and Sports Science": 40 });
    const stem = g.rows.find((r) => r.pathway === "STEM")!;
    expect(g.academicContribution).toBe(30);
    expect(stem.interestContribution).toBe(48);
    expect(stem.finalScore).toBe(78);
    expect(g.recommended).toBe("STEM");
  });
  it("each pathway uses its own interest", () => {
    const g = weightedGuidance(50, { STEM: 20, "Social Sciences": 90, "Arts and Sports Science": 60 });
    expect(g.rows.map((r) => r.finalScore)).toEqual([32, 74, 56]);
    expect(g.recommended).toBe("Social Sciences");
  });
  it("tie gives no recommendation", () => {
    const g = weightedGuidance(60, { STEM: 70, "Social Sciences": 70, "Arts and Sports Science": 10 });
    expect(g.recommended).toBeNull();
    expect(g.tied).toEqual(["STEM", "Social Sciences"]);
  });
  it("missing marks gives no recommendation", () => {
    const g = weightedGuidance(null, { STEM: 70, "Social Sciences": 60, "Arts and Sports Science": 10 });
    expect(g.recommended).toBeNull();
    expect(g.missing[0]).toMatch(/academic/);
  });
  it("missing interest gives no recommendation", () => {
    const g = weightedGuidance(70, { STEM: 70, "Social Sciences": null, "Arts and Sports Science": 10 });
    expect(g.recommended).toBeNull();
    expect(g.missing.join()).toMatch(/Social Sciences/);
  });
  it("academic % excludes missing marks", () => {
    expect(overallAcademicPercent([80, 70])).toBe(75);
    expect(overallAcademicPercent([])).toBeNull();
  });
});
