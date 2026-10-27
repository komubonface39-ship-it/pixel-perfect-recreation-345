import { describe, it, expect } from "vitest";
import {
  validateWeights,
  isGradeEligible,
  questionsFor,
  subjectPathway,
  scorePathways,
  academicByPathway,
  suggestedPathways,
  DEFAULT_QUESTIONS,
  DEFAULT_CAREERS,
  PATHWAYS,
  type CareerQuestion,
} from "@/lib/career-guidance";

const q = (partial: Partial<CareerQuestion> & { id: string }): CareerQuestion => ({
  grade: "All",
  term: null,
  pathway: null,
  category: "interest",
  question: "Q",
  options: [],
  active: true,
  sort_order: 0,
  ...partial,
});

describe("validateWeights", () => {
  it("accepts 40/60 and rejects weights that do not sum to 100", () => {
    expect(validateWeights(40, 60)).toBeNull();
    expect(validateWeights(50, 50)).toBeNull();
    expect(validateWeights(40, 50)).toMatch(/100/);
    expect(validateWeights(-10, 110)).toMatch(/negative/);
  });
});

describe("grade eligibility and question filtering", () => {
  it("only eligible grades take questionnaires", () => {
    const eligible = ["Grade 4", "Grade 5", "Grade 6"];
    expect(isGradeEligible("Grade 5", eligible)).toBe(true);
    expect(isGradeEligible("PP1", eligible)).toBe(false);
  });

  it("questions apply by grade (or All) and term, and skip inactive", () => {
    const qs = [
      q({ id: "a", grade: "All" }),
      q({ id: "b", grade: "Grade 7" }),
      q({ id: "c", grade: "Grade 9" }),
      q({ id: "d", grade: "All", term: 2 }),
      q({ id: "e", grade: "All", active: false }),
    ];
    expect(questionsFor(qs, "Grade 7", 1).map((x) => x.id)).toEqual(["a", "b"]);
    expect(questionsFor(qs, "Grade 7", 2).map((x) => x.id)).toEqual(["a", "b", "d"]);
    expect(questionsFor(qs, "Grade 5", 1).map((x) => x.id)).toEqual(["a"]);
  });
});

describe("subjectPathway", () => {
  it("maps CBC learning areas to pathways", () => {
    expect(subjectPathway("Mathematics")).toBe("STEM");
    expect(subjectPathway("Integrated Science")).toBe("STEM");
    expect(subjectPathway("Pre-Technical Studies")).toBe("STEM");
    expect(subjectPathway("Social Studies")).toBe("Social Sciences");
    expect(subjectPathway("Kiswahili")).toBe("Social Sciences");
    expect(subjectPathway("Creative Arts & Sports")).toBe("Arts and Sports Science");
    expect(subjectPathway("Physical Education")).toBe("Arts and Sports Science");
    expect(subjectPathway("Something Unmapped")).toBeNull();
  });
});

describe("scorePathways — school-configured guidance model", () => {
  const questions = [
    q({ id: "s1", pathway: "STEM" }),
    q({ id: "s2", pathway: "STEM" }),
    q({ id: "a1", pathway: "Arts and Sports Science" }),
  ];

  it("blends 60% interests and 40% academics and explains the derivation", () => {
    const scores = scorePathways({
      questions,
      responses: [
        { question_id: "s1", answer: "Very much" }, // 100
        { question_id: "s2", answer: "Somewhat" }, // 60
      ],
      academicByPathway: { STEM: 70 },
      academicWeight: 40,
      interestWeight: 60,
    });
    const stem = scores.find((s) => s.pathway === "STEM")!;
    expect(stem.interestPercent).toBe(80); // (100+60)/2
    expect(stem.academicPercent).toBe(70);
    expect(stem.combined).toBe(76); // 80*0.6 + 70*0.4
    expect(stem.explanation).toMatch(/questionnaire/);
    expect(stem.explanation).toMatch(/60% interests \+ 40% academic/);
  });

  it("falls back to interests only when no marks exist, and reports empty pathways honestly", () => {
    const scores = scorePathways({
      questions,
      responses: [{ question_id: "a1", answer: "Quite a lot" }], // 80
      academicByPathway: {},
      academicWeight: 40,
      interestWeight: 60,
    });
    const arts = scores.find((s) => s.pathway === "Arts and Sports Science")!;
    expect(arts.combined).toBe(80);
    const stem = scores.find((s) => s.pathway === "STEM")!;
    expect(stem.combined).toBeNull();
    expect(stem.explanation).toMatch(/No questionnaire answers/);
  });

  it("ranks suggestions highest first and excludes pathways with no data", () => {
    const scores = scorePathways({
      questions,
      responses: [
        { question_id: "s1", answer: "Very much" },
        { question_id: "s2", answer: "Very much" },
        { question_id: "a1", answer: "Not at all" },
      ],
      academicByPathway: {},
      academicWeight: 40,
      interestWeight: 60,
    });
    const ranked = suggestedPathways(scores);
    expect(ranked.map((r) => r.pathway)).toEqual(["STEM", "Arts and Sports Science"]);
    expect(ranked[0]!.combined).toBe(100);
  });
});

describe("academicByPathway", () => {
  it("averages subject percentages per pathway using subject names", () => {
    const names = new Map([
      ["m", "Mathematics"],
      ["s", "Integrated Science"],
      ["e", "English"],
    ]);
    const out = academicByPathway(
      [
        { subjectId: "m", percentage: 80 },
        { subjectId: "s", percentage: 60 },
        { subjectId: "e", percentage: 50 },
      ],
      names,
    );
    expect(out.STEM).toBe(70);
    expect(out["Social Sciences"]).toBe(50);
    expect(out["Arts and Sports Science"]).toBeUndefined();
  });
});

describe("default content", () => {
  it("covers all three pathways and every question category", () => {
    for (const p of PATHWAYS) expect(DEFAULT_QUESTIONS.some((q) => q.pathway === p)).toBe(true);
    for (const p of PATHWAYS) expect(DEFAULT_CAREERS.some((c) => c.pathway === p)).toBe(true);
    expect(DEFAULT_QUESTIONS.some((q) => q.category === "strength")).toBe(true);
    expect(DEFAULT_QUESTIONS.some((q) => q.category === "pathway")).toBe(true);
  });
});
