import { describe, expect, it } from "vitest";
import { subjectComment, overallComment, COMMENT_STRONG, COMMENT_DEVELOPING, COMMENT_SUPPORT } from "@/lib/report-comments";

describe("subjectComment", () => {
  it("returns null when there are no recorded marks", () => {
    expect(subjectComment(null)).toBeNull();
    expect(subjectComment(NaN)).toBeNull();
  });

  it("gives the strong comment for Meeting/Exceeding Expectations (PL 5+)", () => {
    expect(subjectComment(90)).toBe(COMMENT_STRONG); // EE1
    expect(subjectComment(75)).toBe(COMMENT_STRONG); // EE2
    expect(subjectComment(58)).toBe(COMMENT_STRONG); // ME1
    expect(subjectComment(41)).toBe(COMMENT_STRONG); // ME2
  });

  it("gives the developing comment for Approaching Expectations (PL 3-4)", () => {
    expect(subjectComment(31)).toBe(COMMENT_DEVELOPING); // AE1
    expect(subjectComment(21)).toBe(COMMENT_DEVELOPING); // AE2
  });

  it("gives the support comment for Below Expectations (PL 1-2)", () => {
    expect(subjectComment(11)).toBe(COMMENT_SUPPORT); // BE1
    expect(subjectComment(0)).toBe(COMMENT_SUPPORT); // BE2 — a true zero still gets a comment
  });
});

describe("overallComment", () => {
  const names = new Map([
    ["m", "Mathematics"],
    ["e", "English"],
    ["s", "Science"],
  ]);

  it("returns null when no marks are recorded", () => {
    expect(overallComment([], names)).toBeNull();
  });

  it("names strengths and areas needing support from actual marks", () => {
    const comment = overallComment(
      [
        { subjectId: "m", percentage: 80 },
        { subjectId: "e", percentage: 55 },
        { subjectId: "s", percentage: 15 },
      ],
      names,
    );
    expect(comment).toContain("Mathematics");
    expect(comment).toContain("Science");
    expect(comment).toMatch(/strength/i);
    expect(comment).toMatch(/support/i);
  });

  it("encourages steady progress when nothing is below expectations", () => {
    const comment = overallComment(
      [
        { subjectId: "m", percentage: 70 },
        { subjectId: "e", percentage: 60 },
      ],
      names,
    );
    expect(comment).toContain("Mathematics");
    expect(comment).toMatch(/steady progress/i);
    expect(comment).not.toMatch(/needs additional support/i);
  });
});
