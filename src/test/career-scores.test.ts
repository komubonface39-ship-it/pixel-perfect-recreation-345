import { describe, expect, it } from "vitest";
import { pathwayRawScores, latestCareerResult, LIKERT_OPTIONS, type CareerQuestion } from "@/lib/career-guidance";

const q = (id: string, pathway: CareerQuestion["pathway"]): CareerQuestion => ({
  id, grade: "All", term: null, pathway, category: "interest", question: id, options: LIKERT_OPTIONS, active: true, sort_order: 1,
});

describe("pathwayRawScores", () => {
  const questions = [q("s1", "STEM"), q("s2", "STEM"), q("so1", "Social Sciences"), q("a1", "Arts and Sports Science"), q("g1", null)];

  it("sums Likert values per pathway and gives the maximum possible", () => {
    const scores = pathwayRawScores(questions, [
      { question_id: "s1", answer: "Very much" }, // 5
      { question_id: "s2", answer: "Somewhat" }, // 3
      { question_id: "so1", answer: "Not at all" }, // 1
      { question_id: "g1", answer: "Very much" }, // general — not pathway-scored
    ]);
    const stem = scores.find((s) => s.pathway === "STEM")!;
    expect(stem.raw).toBe(8);
    expect(stem.max).toBe(10);
    expect(stem.answered).toBe(2);
    expect(stem.percent).toBe(80);
    const social = scores.find((s) => s.pathway === "Social Sciences")!;
    expect(social.raw).toBe(1);
    expect(social.percent).toBe(20);
    const arts = scores.find((s) => s.pathway === "Arts and Sports Science")!;
    expect(arts.answered).toBe(0);
    expect(arts.percent).toBeNull();
  });

  it("accepts numeric 1–5 answers and ignores out-of-range text", () => {
    const scores = pathwayRawScores([q("s1", "STEM")], [
      { question_id: "s1", answer: "4" },
    ]);
    expect(scores[0]!.raw).toBe(4);
    const bad = pathwayRawScores([q("s1", "STEM")], [{ question_id: "s1", answer: "hello" }]);
    expect(bad[0]!.answered).toBe(0);
  });

  it("reports zero max when a pathway has no questions", () => {
    const scores = pathwayRawScores([q("s1", "STEM")], []);
    expect(scores.find((s) => s.pathway === "Arts and Sports Science")!.max).toBe(0);
  });
});

describe("latestCareerResult", () => {
  it("returns null when nothing is completed", () => {
    expect(latestCareerResult([])).toBeNull();
    expect(latestCareerResult([{ completed_at: null, updated_at: "2026-01-01" }])).toBeNull();
  });

  it("picks the most recent completed result and ignores incomplete ones", () => {
    const rows = [
      { id: "old", completed_at: "2025-10-01T00:00:00Z", updated_at: "2025-10-01T00:00:00Z" },
      { id: "draft", completed_at: null, updated_at: "2026-03-01T00:00:00Z" },
      { id: "new", completed_at: "2026-02-01T00:00:00Z", updated_at: "2026-02-01T00:00:00Z" },
    ];
    expect(latestCareerResult(rows)?.id).toBe("new");
  });
});
