
// Career Guidance helpers — shared by learner and teacher modules.

export const PATHWAYS = [
  "STEM",
  "Social Sciences",
  "Arts and Sports Science",
] as const;

export type Pathway = (typeof PATHWAYS)[number];

export const QUESTION_CATEGORIES = [
  "interest",
  "subject",
  "activity",
  "strength",
  "pathway",
] as const;

export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const LIKERT_OPTIONS = [
  "Not at all",
  "A little",
  "Somewhat",
  "Quite a lot",
  "Very much",
];

export type CareerQuestion = {
  id: string;
  grade: string;
  term: number | null;
  pathway: Pathway | null;
  category: QuestionCategory;
  question: string;
  options: string[];
  active: boolean;
  sort_order: number;
};

export type CareerResponse = {
  question_id: string;
  answer: string;
};

export function validateWeights(
  academicWeight: number,
  interestWeight: number,
): string | null {
  if (!Number.isInteger(academicWeight) || !Number.isInteger(interestWeight)) {
    return "Weights must be whole numbers.";
  }

  if (academicWeight < 0 || interestWeight < 0) {
    return "Weights cannot be negative.";
  }

  if (academicWeight + interestWeight !== 100) {
    return "Academic and interest weights must add up to 100%.";
  }

  return null;
}

export function isGradeEligible(
  grade: string,
  eligibleGrades: string[],
): boolean {
  return eligibleGrades.includes(grade);
}

export function questionsFor(
  questions: CareerQuestion[],
  grade: string,
  term: number | null,
): CareerQuestion[] {
  return questions
    .filter((q) => q.active)
    .filter((q) => q.grade === "All" || q.grade === grade)
    .filter((q) => q.term == null || term == null || q.term === term)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Indicative subject-to-pathway mapping.
 * Pre-Technical and Business Studies are deliberately excluded.
 */
export function subjectPathway(subjectName: string): Pathway | null {
  const n = subjectName.toLowerCase();

  if (
    /math|science|computer|agricultur|home science|physics|chemistry|biology/.test(
      n,
    )
  ) {
    return "STEM";
  }

  if (
    /social|history|geograph|religio|cre\b|ire\b|citizen|language|english|kiswahili|french|german|arabic|literature/.test(
      n,
    )
  ) {
    return "Social Sciences";
  }

  if (
    /art|sport|music|drama|pe\b|physical|creative|dance|film|media/.test(n)
  ) {
    return "Arts and Sports Science";
  }

  return null;
}

export type PathwayScore = {
  pathway: Pathway;
  interestPercent: number | null;
  academicPercent: number | null;
  combined: number | null;
  answeredQuestions: number;
  explanation: string;
};

function likertValue(answer: string): number | null {
  const i = LIKERT_OPTIONS.indexOf(answer);

  if (i >= 0) {
    return ((i + 1) / LIKERT_OPTIONS.length) * 100;
  }

  const n = Number(answer);

  if (Number.isFinite(n) && n >= 1 && n <= 5) {
    return (n / 5) * 100;
  }

  return null;
}

export function scorePathways(args: {
  questions: CareerQuestion[];
  responses: CareerResponse[];
  academicByPathway: Partial<Record<Pathway, number>>;
  academicWeight: number;
  interestWeight: number;
}): PathwayScore[] {
  const {
    questions,
    responses,
    academicByPathway,
    academicWeight,
    interestWeight,
  } = args;

  const answerByQuestion = new Map(
    responses.map((r) => [r.question_id, r.answer]),
  );

  return PATHWAYS.map((pathway) => {
    const tagged = questions.filter((q) => q.pathway === pathway);

    const values = tagged
      .map((q) => answerByQuestion.get(q.id))
      .filter((a): a is string => a != null)
      .map(likertValue)
      .filter((v): v is number => v != null);

    const interestPercent = values.length
      ? Math.round(
          (values.reduce((s, v) => s + v, 0) / values.length) * 10,
        ) / 10
      : null;

    const academicPercent = academicByPathway[pathway] ?? null;

    let combined: number | null = null;

    if (interestPercent != null && academicPercent != null) {
      combined =
        Math.round(
          ((interestPercent * interestWeight +
            academicPercent * academicWeight) /
            100) *
            10,
        ) / 10;
    } else if (interestPercent != null) {
      combined = interestPercent;
    } else if (academicPercent != null) {
      combined = academicPercent;
    }

    const parts: string[] = [];

    if (interestPercent != null) {
      parts.push(
        `${values.length} questionnaire answers about ${pathway} (interest score ${interestPercent}%)`,
      );
    }

    if (academicPercent != null) {
      parts.push(
        `recorded marks in ${pathway}-related learning areas (average ${academicPercent}%)`,
      );
    }

    const explanation = parts.length
      ? `Suggested from ${parts.join(" and ")}.`
      : "No questionnaire answers or recorded marks yet for this pathway.";

    return {
      pathway,
      interestPercent,
      academicPercent,
      combined,
      answeredQuestions: values.length,
      explanation,
    };
  });
}

export function academicByPathway(
  subjectSummaries: {
    subjectId: string;
    percentage: number;
  }[],
  subjectNames: Map<string, string>,
): Partial<Record<Pathway, number>> {
  const buckets = new Map<Pathway, number[]>();

  for (const s of subjectSummaries) {
    const name = subjectNames.get(s.subjectId);

    if (!name) continue;

    const pathway = subjectPathway(name);

    if (!pathway) continue;

    (buckets.get(pathway) ?? buckets.set(pathway, []).get(pathway)!).push(
      s.percentage,
    );
  }

  const out: Partial<Record<Pathway, number>> = {};

  for (const [pathway, values] of buckets) {
    out[pathway] =
      Math.round(
        (values.reduce((a, b) => a + b, 0) / values.length) * 10,
      ) / 10;
  }

  return out;
}

export function suggestedPathways(
  scores: PathwayScore[],
): PathwayScore[] {
  return scores
    .filter((s) => s.combined != null)
    .sort((a, b) => (b.combined ?? 0) - (a.combined ?? 0));
}

export type PathwayRawScore = {
  pathway: Pathway;
  raw: number;
  max: number;
  answered: number;
  percent: number | null;
};

export function pathwayRawScores(
  questions: CareerQuestion[],
  responses: CareerResponse[],
): PathwayRawScore[] {
  const answerByQuestion = new Map(
    responses.map((r) => [r.question_id, r.answer]),
  );

  return PATHWAYS.map((pathway) => {
    const tagged = questions.filter((q) => q.pathway === pathway);

    let raw = 0;
    let answered = 0;

    for (const q of tagged) {
      const answer = answerByQuestion.get(q.id);

      if (answer == null) continue;

      const i = LIKERT_OPTIONS.indexOf(answer);

      const n =
        i >= 0
          ? i + 1
          : Number(answer) >= 1 && Number(answer) <= 5
            ? Number(answer)
            : null;

      if (n == null) continue;

      raw += n;
      answered++;
    }

    const max = tagged.length * LIKERT_OPTIONS.length;

    const percent = answered
      ? Math.round((raw / (answered * LIKERT_OPTIONS.length)) * 1000) / 10
      : null;

    return {
      pathway,
      raw,
      max,
      answered,
      percent,
    };
  });
}

export type CareerResultLike = {
  completed_at: string | null;
  updated_at: string;
};

export function latestCareerResult<T extends CareerResultLike>(
  rows: T[],
): T | null {
  const done = rows.filter((r) => r.completed_at);

  if (!done.length) return null;

  return (
    done.sort((a, b) =>
      (b.completed_at ?? b.updated_at).localeCompare(
        a.completed_at ?? a.updated_at,
      ),
    )[0] ?? null
  );
}

// Default CBC-oriented learner reflection questions.
export const DEFAULT_QUESTIONS: Omit<CareerQuestion, "id">[] = [
  {
    grade: "All",
    term: null,
    pathway: "STEM",
    category: "interest",
    question:
      "I enjoy investigating how things work and finding answers through experiments or observation.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 1,
  },
  {
    grade: "All",
    term: null,
    pathway: "STEM",
    category: "activity",
    question:
      "I enjoy designing, making, repairing or improving practical things, including using digital technology.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 2,
  },
  {
    grade: "All",
    term: null,
    pathway: "STEM",
    category: "subject",
    question:
      "I am interested in mathematics, science, computing, agriculture or related learning areas.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 3,
  },
  {
    grade: "All",
    term: null,
    pathway: "Social Sciences",
    category: "interest",
    question:
      "I enjoy understanding people, communities, cultures, languages and how society works.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 4,
  },
  {
    grade: "All",
    term: null,
    pathway: "Social Sciences",
    category: "activity",
    question:
      "I enjoy communicating, debating respectfully, helping others, researching or organising community activities.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 5,
  },
  {
    grade: "All",
    term: null,
    pathway: "Social Sciences",
    category: "subject",
    question:
      "I am interested in languages, humanities, religious education or social studies.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 6,
  },
  {
    grade: "All",
    term: null,
    pathway: "Arts and Sports Science",
    category: "interest",
    question:
      "I enjoy expressing ideas through visual arts, music, dance, drama, design or media.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 7,
  },
  {
    grade: "All",
    term: null,
    pathway: "Arts and Sports Science",
    category: "activity",
    question:
      "I enjoy physical activity, sport, movement, coaching or improving my performance through practice.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 8,
  },
  {
    grade: "All",
    term: null,
    pathway: "Arts and Sports Science",
    category: "strength",
    question:
      "I can use creativity, performance or sporting skills to produce something or contribute to a team.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 9,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "strength",
    question:
      "I can communicate my ideas clearly and listen to other people's views.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 10,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "strength",
    question:
      "I can work with others, share responsibilities and contribute to a team.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 11,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "strength",
    question:
      "I can think critically, solve problems and try different ways when something is difficult.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 12,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "activity",
    question:
      "I take initiative, show creativity and try to turn useful ideas into action.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 13,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "strength",
    question:
      "I act honestly, respect others and take responsibility for my actions.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 14,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "interest",
    question:
      "I would like my future work to help solve a problem in my community or improve people's lives.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 15,
  },
  {
    grade: "All",
    term: null,
    pathway: null,
    category: "activity",
    question:
      "I am willing to learn new skills, accept feedback and keep improving.",
    options: LIKERT_OPTIONS,
    active: true,
    sort_order: 16,
  },
  {
    grade: "Grade 7",
    term: null,
    pathway: null,
    category: "pathway",
    question:
      "Which senior-school pathway would you like to learn more about at this stage?",
    options: [...PATHWAYS, "I would like help exploring all pathways"],
    active: true,
    sort_order: 17,
  },
  {
    grade: "Grade 8",
    term: null,
    pathway: null,
    category: "pathway",
    question:
      "Which pathway would you currently like to explore further? You can change your mind as you learn more.",
    options: [...PATHWAYS, "I am still exploring"],
    active: true,
    sort_order: 18,
  },
  {
    grade: "Grade 9",
    term: null,
    pathway: null,
    category: "pathway",
    question:
      "Which senior-school pathway would you like to discuss with your teachers and parent or guardian?",
    options: [...PATHWAYS, "I need more guidance"],
    active: true,
    sort_order: 19,
  },
  {
    grade: "Grade 10",
    term: null,
    pathway: null,
    category: "pathway",
    question:
      "Does your current pathway and subject combination still reflect your interests and strengths?",
    options: ["Yes", "Partly", "Not yet", "I would like guidance"],
    active: true,
    sort_order: 20,
  },
  {
    grade: "Grade 11",
    term: null,
    pathway: null,
    category: "pathway",
    question:
      "Which learning experiences, projects or career areas would you like to explore before completing senior school?",
    options: [
      "Workplace exposure",
      "Community project",
      "Research or innovation",
      "Creative or sporting experience",
      "Further study and training information",
      "I need guidance",
    ],
    active: true,
    sort_order: 21,
  },
  {
    grade: "Grade 12",
    term: null,
    pathway: null,
    category: "pathway",
    question:
      "Which next step would you like help planning?",
    options: [
      "University",
      "TVET or other technical training",
      "Apprenticeship or work-based learning",
      "Employment",
      "Entrepreneurship",
      "I need career counselling",
    ],
    active: true,
    sort_order: 22,
  },
];

export const DEFAULT_CAREERS: {
  title: string;
  pathway: Pathway;
  description: string;
  subjects: string[];
}[] = [
  {
    title: "Doctor / Nurse",
    pathway: "STEM",
    description: "Diagnose and treat patients in hospitals and clinics.",
    subjects: ["Biology", "Chemistry", "Mathematics"],
  },
  {
    title: "Engineer",
    pathway: "STEM",
    description: "Design and build machines, structures, roads and systems.",
    subjects: ["Mathematics", "Physics", "Computer Studies"],
  },
  {
    title: "Software Developer",
    pathway: "STEM",
    description: "Create computer programs, apps and websites.",
    subjects: ["Mathematics", "Computer Studies"],
  },
  {
    title: "Agricultural Scientist",
    pathway: "STEM",
    description: "Improve farming, food production and animal health.",
    subjects: ["Agriculture & Nutrition", "Biology"],
  },
  {
    title: "Teacher / Lecturer",
    pathway: "Social Sciences",
    description: "Educate learners in schools, colleges and universities.",
    subjects: ["English", "Kiswahili", "Social Studies"],
  },
  {
    title: "Lawyer",
    pathway: "Social Sciences",
    description: "Advise people and represent them in legal matters.",
    subjects: ["English", "History", "Social Studies"],
  },
  {
    title: "Journalist",
    pathway: "Social Sciences",
    description: "Research and report news for TV, radio, print and online media.",
    subjects: ["English", "Kiswahili"],
  },
  {
    title: "Professional Athlete / Coach",
    pathway: "Arts and Sports Science",
    description: "Compete in sports or train and mentor athletes.",
    subjects: ["Physical Education", "Creative Arts & Sports"],
  },
  {
    title: "Musician / Performing Artist",
    pathway: "Arts and Sports Science",
    description: "Create and perform music, drama or dance.",
    subjects: ["Music", "Creative Arts & Sports"],
  },
  {
    title: "Graphic Designer / Animator",
    pathway: "Arts and Sports Science",
    description: "Design visuals, animations and media content.",
    subjects: ["Art & Design", "Computer Studies"],
  },
  {
    title: "Chef / Hospitality Professional",
    pathway: "Arts and Sports Science",
    description: "Prepare food and manage hotels and restaurants.",
    subjects: ["Home Science", "Agriculture & Nutrition"],
  },
];

// Legacy defaults retained for compatibility with existing imports.
export const ACADEMIC_WEIGHT = 0.4;
export const INTEREST_WEIGHT = 0.6;
export const CLOSE_MARGIN = 3;

export type WeightedPathwayRow = {
  pathway: Pathway;
  academicPercent: number | null;
  academicContribution: number | null;
  interestPercent: number | null;
  interestContribution: number | null;
  finalScore: number | null;
};

export type WeightedGuidance = {
  academicPercent: number | null;
  academicContribution: number | null;
  rows: WeightedPathwayRow[];
  recommended: Pathway | null;
  tied: Pathway[];
  close: boolean;
  missing: string[];
  explanation: string;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

export function overallAcademicPercent(
  percentages: number[],
): number | null {
  const values = percentages.filter((p) => Number.isFinite(p));

  return values.length
    ? r1(values.reduce((a, b) => a + b, 0) / values.length)
    : null;
}

/**
 * Uses configurable school weights for an internal guidance discussion.
 * This is not a government pathway placement formula.
 *
 * Each pathway receives its own academic percentage and contribution.
 * A pathway without mapped academic marks is left unscored rather than
 * assigning it a zero or borrowing another pathway's average.
 */
export function weightedGuidance(
  academicInput: number | null | Partial<Record<Pathway, number | null>>,
  interest: Partial<Record<Pathway, number | null>>,
  academicWeight = 40,
  interestWeight = 60,
): WeightedGuidance {
  const pathwayAcademic: Partial<Record<Pathway, number | null>> =
    typeof academicInput === "number" || academicInput === null
      ? Object.fromEntries(
          PATHWAYS.map((p) => [p, academicInput]),
        ) as Partial<Record<Pathway, number | null>>
      : academicInput;

  const availableAcademic = PATHWAYS
    .map((p) => pathwayAcademic[p])
    .filter((v): v is number => v != null && Number.isFinite(v));

  const academicPercent = availableAcademic.length
    ? r1(
        availableAcademic.reduce((a, b) => a + b, 0) /
          availableAcademic.length,
      )
    : null;

  const academicContribution =
    academicPercent == null
      ? null
      : r1(academicPercent * (academicWeight / 100));

  const rows: WeightedPathwayRow[] = PATHWAYS.map((pathway) => {
    const ap = pathwayAcademic[pathway] ?? null;
    const ip = interest[pathway] ?? null;

    const ac =
      ap == null ? null : r1(ap * (academicWeight / 100));

    const ic =
      ip == null ? null : r1(ip * (interestWeight / 100));

    return {
      pathway,
      academicPercent: ap,
      academicContribution: ac,
      interestPercent: ip,
      interestContribution: ic,
      finalScore:
        ac != null && ic != null ? r1(ac + ic) : null,
    };
  });

  const missing: string[] = [];

  const noAcademic = rows
    .filter((r) => r.academicPercent == null)
    .map((r) => r.pathway);

  if (noAcademic.length) {
    missing.push(
      `recorded academic marks for ${noAcademic.join(", ")}`,
    );
  }

  const noInterest = rows
    .filter((r) => r.interestPercent == null)
    .map((r) => r.pathway);

  if (noInterest.length) {
    missing.push(
      `completed career assessment answers for ${noInterest.join(", ")}`,
    );
  }

  if (missing.length) {
    return {
      academicPercent,
      academicContribution,
      rows,
      recommended: null,
      tied: [],
      close: false,
      missing,
      explanation: `No recommendation yet — still needed: ${missing.join("; ")}.`,
    };
  }

  const sorted = [...rows].sort(
    (a, b) => b.finalScore! - a.finalScore!,
  );

  const top = sorted[0]!.finalScore!;

  const tied = sorted
    .filter((r) => r.finalScore === top)
    .map((r) => r.pathway);

  const close =
    tied.length === 1 &&
    top - sorted[1]!.finalScore! <= CLOSE_MARGIN;

  let explanation: string;

  if (tied.length > 1) {
    explanation =
      `${tied.join(" and ")} are tied at ${top}%. ` +
      "No single pathway is recommended — a career discussion " +
      "with the learner, parents and teachers is advised.";
  } else {
    const winner = sorted[0]!;

    explanation =
      `${winner.pathway} has the highest guidance score (${top}%), ` +
      `combining its academic information (${winner.academicPercent}% × ${academicWeight}%) ` +
      `with learner interest (${winner.interestPercent}% × ${interestWeight}%).`;

    if (close) {
      explanation +=
        ` The scores are close, so ${sorted[1]!.pathway} is also worth exploring.`;
    }
  }

  explanation +=
    " This is a school guidance aid, not a fixed decision about the learner's future.";

  return {
    academicPercent,
    academicContribution,
    rows,
    recommended: tied.length === 1 ? tied[0]! : null,
    tied: tied.length > 1 ? tied : [],
    close,
    missing: [],
    explanation,
  };
}
