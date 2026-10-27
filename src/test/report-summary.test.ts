import { describe, expect, it } from "vitest";
import { summarizeSubjects } from "@/lib/report-summary";

describe("Term report calculations", () => {
  const assessments = [
    { id: "a", subject_id: "math", max_score: 25 },
    { id: "b", subject_id: "math", max_score: 75 },
    { id: "c", subject_id: "english", max_score: 100 },
  ];
  it("combines earned marks and maximum marks in a learning area", () => {
    expect(summarizeSubjects(assessments, [{ assessment_id: "a", score: 20 }, { assessment_id: "b", score: 60 }]))
      .toEqual([{ subjectId: "math", score: 80, max: 100, count: 2, percentage: 80, level: "EE" }]);
  });
  it("excludes missing marks rather than treating them as zero", () => {
    expect(summarizeSubjects(assessments, [{ assessment_id: "a", score: 20 }, { assessment_id: "b", score: null }])[0]?.percentage).toBe(80);
  });
  it("includes a recorded zero", () => {
    expect(summarizeSubjects(assessments, [{ assessment_id: "c", score: 0 }])[0]?.level).toBe("BE");
  });
});