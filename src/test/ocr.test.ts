import { describe, it, expect } from "vitest";
import { matchScannedMarks, isLowConfidence } from "@/lib/ocr";

const row = (no: string, score: string) => ({ cells: [{ key: "assessment_number", value: no, confidence: 0.9 }, { key: "score", value: score, confidence: 0.9 }] });

describe("scanned marks", () => {
  it("matches by assessment number ignoring spaces/case and never guesses unknown learners", () => {
    const r = matchScannedMarks([row("a 001", "45"), row("Z999", "60"), row("A002", "")], [{ id: "1", assessment_number: "A001" }, { id: "2", assessment_number: "A002" }]);
    expect(r.matched).toEqual({ "1": "45" });
    expect(r.unmatched).toEqual(["Z999", "A002"]);
  });
  it("flags confidence below 0.75", () => {
    expect(isLowConfidence(0.74)).toBe(true);
    expect(isLowConfidence(0.75)).toBe(false);
  });
});
