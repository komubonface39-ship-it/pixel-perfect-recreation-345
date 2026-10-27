// Career Guidance helpers — pure functions shared by the page and tests.

export const PATHWAYS = ["STEM", "Social Sciences", "Arts and Sports Science"] as const;
export type Pathway = (typeof PATHWAYS)[number];

export const QUESTION_CATEGORIES = ["interest", "subject", "activity", "strength", "pathway"] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const LIKERT_OPTIONS = ["Not at all", "A little", "Somewhat", "Quite a lot", "Very much"];

export type CareerQuestion = {
  id: string;
  grade: string; // "All" or a specific grade
  term: number | null;
  pathway: Pathway | null; // null = general question
  category: QuestionCategory;
  question: string;
  options: string[];
  active: boolean;
  sort_order: number;
};

export type CareerResponse = { question_id: string; answer: string };

/** Weights must sum to 100 — enforced in the database too. */
export function validateWeights(academicWeight: number, interestWeight: number): string | null {
  if (!Number.isInteger(academicWeight) || !Number.isInteger(interestWeight)) return "Weights must be whole numbers.";
  if (academicWeight < 0 || interestWeight < 0) return "Weights cannot be negative.";
  if (academicWeight + interestWeight !== 100) return "Academic and interest weights must add up to 100%.";
  return null;
}

export function isGradeEligible(grade: string, eligibleGrades: string[]): boolean {
  return eligibleGrades.includes(grade);
}

/** Questions that apply to a learner: matching grade (or "All") and term (or any term). */
export function questionsFor(questions: CareerQuestion[], grade: string, term: number | null): CareerQuestion[] {
  return questions
    .filter((q) => q.active)
    .filter((q) => q.grade === "All" || q.grade === grade)
    .filter((q) => q.term == null || term == null || q.term === term)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/** Map a learning area name to a senior-school pathway (heuristic, school-adjustable). */
export function subjectPathway(subjectName: string): Pathway | null {
  const n = subjectName.toLowerCase();
  if (/math|science|pre-?technical|computer|agricultur|home science|physics|chemistry|biology/.test(n)) return "STEM";
  if (/social|history|geograph|religio|cre\b|ire\b|business|citizen|language|english|kiswahili|french|german|arabic|literature/.test(n)) return "Social Sciences";
  if (/art|sport|music|drama|pe\b|physical|creative|dance|film|media/.test(n)) return "Arts and Sports Science";
  return null;
}

export type PathwayScore = {
  pathway: Pathway;
  interestPercent: number | null; // null when no pathway-tagged answers exist
  academicPercent: number | null; // null when no recorded marks map to this pathway
  combined: number | null; // weighted blend; null when both inputs are missing
  answeredQuestions: number;
  explanation: string;
};

function likertValue(answer: string): number | null {
  const i = LIKERT_OPTIONS.indexOf(answer);
  if (i >= 0) return ((i + 1) / LIKERT_OPTIONS.length) * 100;
  const n = Number(answer);
  if (Number.isFinite(n) && n >= 1 && n <= 5) return (n / 5) * 100;
  return null;
}

/**
 * Blend interest answers with recorded academic performance per pathway using the
 * school-configured weights. This is a school guidance model, NOT an official
 * government placement formula.
 */
export function scorePathways(args: {
  questions: CareerQuestion[];
  responses: CareerResponse[];
  academicByPathway: Partial<Record<Pathway, number>>; // average % per pathway from recorded marks
  academicWeight: number;
  interestWeight: number;
}): PathwayScore[] {
  const { questions, responses, academicByPathway, academicWeight, interestWeight } = args;
  const answerByQuestion = new Map(responses.map((r) => [r.question_id, r.answer]));

  return PATHWAYS.map((pathway) => {
    const tagged = questions.filter((q) => q.pathway === pathway);
    const values = tagged
      .map((q) => answerByQuestion.get(q.id))
      .filter((a): a is string => a != null)
      .map(likertValue)
      .filter((v): v is number => v != null);
    const interestPercent = values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null;
    const academicPercent = academicByPathway[pathway] ?? null;

    let combined: number | null = null;
    if (interestPercent != null && academicPercent != null) {
      combined = Math.round(((interestPercent * interestWeight + academicPercent * academicWeight) / 100) * 10) / 10;
    } else if (interestPercent != null) {
      combined = interestPercent;
    } else if (academicPercent != null) {
      combined = academicPercent;
    }

    const parts: string[] = [];
    if (interestPercent != null)
      parts.push(`${values.length} questionnaire answer${values.length === 1 ? "" : "s"} about ${pathway} (interest score ${interestPercent}%)`);
    if (academicPercent != null) parts.push(`recorded marks in ${pathway}-related learning areas (average ${academicPercent}%)`);
    if (interestPercent != null && academicPercent != null)
      parts.push(`blended with the school-configured model: ${interestWeight}% interests + ${academicWeight}% academic performance`);
    const explanation = parts.length
      ? `Suggested from ${parts.join(" and ")}.`
      : "No questionnaire answers or recorded marks yet for this pathway.";

    return { pathway, interestPercent, academicPercent, combined, answeredQuestions: values.length, explanation };
  });
}

/** Average academic percentage per pathway from subject summaries (subjectId → pathway via name). */
export function academicByPathway(
  subjectSummaries: { subjectId: string; percentage: number }[],
  subjectNames: Map<string, string>,
): Partial<Record<Pathway, number>> {
  const buckets = new Map<Pathway, number[]>();
  for (const s of subjectSummaries) {
    const name = subjectNames.get(s.subjectId);
    if (!name) continue;
    const pathway = subjectPathway(name);
    if (!pathway) continue;
    (buckets.get(pathway) ?? buckets.set(pathway, []).get(pathway)!).push(s.percentage);
  }
  const out: Partial<Record<Pathway, number>> = {};
  for (const [p, vals] of buckets) out[p] = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  return out;
}

/** Ranked suggestions: pathways with a combined score, highest first. */
export function suggestedPathways(scores: PathwayScore[]): PathwayScore[] {
  return scores.filter((s) => s.combined != null).sort((a, b) => (b.combined ?? 0) - (a.combined ?? 0));
}

export type PathwayRawScore = {
  pathway: Pathway;
  raw: number; // sum of Likert values (1–5) for answered pathway questions
  max: number; // 5 × number of pathway-tagged questions (maximum possible)
  answered: number;
  percent: number | null; // average over answered questions; null when none answered
};

/**
 * Raw questionnaire scores per pathway from the existing responses.
 * Uses the same Likert values as scorePathways — no new scoring formula.
 */
export function pathwayRawScores(questions: CareerQuestion[], responses: CareerResponse[]): PathwayRawScore[] {
  const answerByQuestion = new Map(responses.map((r) => [r.question_id, r.answer]));
  return PATHWAYS.map((pathway) => {
    const tagged = questions.filter((q) => q.pathway === pathway);
    let raw = 0;
    let answered = 0;
    for (const q of tagged) {
      const answer = answerByQuestion.get(q.id);
      if (answer == null) continue;
      const i = LIKERT_OPTIONS.indexOf(answer);
      const n = i >= 0 ? i + 1 : Number(answer) >= 1 && Number(answer) <= 5 ? Number(answer) : null;
      if (n == null) continue;
      raw += n;
      answered++;
    }
    const max = tagged.length * LIKERT_OPTIONS.length;
    const percent = answered ? Math.round((raw / (answered * LIKERT_OPTIONS.length)) * 1000) / 10 : null;
    return { pathway, raw, max, answered, percent };
  });
}

export type CareerResultLike = { completed_at: string | null; updated_at: string };

/**
 * Pick the latest eligible COMPLETED career assessment result.
 * Incomplete results (no completed_at) are never treated as completed.
 */
export function latestCareerResult<T extends CareerResultLike>(rows: T[]): T | null {
  const done = rows.filter((r) => r.completed_at);
  if (!done.length) return null;
  return done.sort((a, b) => (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at))[0] ?? null;
}

// ---- Default content schools can load and then edit ----

export const DEFAULT_QUESTIONS: Omit<CareerQuestion, "id">[] = [
  { grade: "All", term: null, pathway: "STEM", category: "interest", question: "I enjoy solving puzzles, numbers and figuring out how things work.", options: LIKERT_OPTIONS, active: true, sort_order: 1 },
  { grade: "All", term: null, pathway: "STEM", category: "activity", question: "I like experiments, building things, or using computers and technology.", options: LIKERT_OPTIONS, active: true, sort_order: 2 },
  { grade: "All", term: null, pathway: "Social Sciences", category: "interest", question: "I enjoy learning about people, communities, history and how society works.", options: LIKERT_OPTIONS, active: true, sort_order: 3 },
  { grade: "All", term: null, pathway: "Social Sciences", category: "activity", question: "I like debating, writing, reading stories or discussing current events.", options: LIKERT_OPTIONS, active: true, sort_order: 4 },
  { grade: "All", term: null, pathway: "Arts and Sports Science", category: "interest", question: "I enjoy drawing, music, drama, dance or other creative activities.", options: LIKERT_OPTIONS, active: true, sort_order: 5 },
  { grade: "All", term: null, pathway: "Arts and Sports Science", category: "activity", question: "I enjoy sports, physical activities and teamwork games.", options: LIKERT_OPTIONS, active: true, sort_order: 6 },
  { grade: "All", term: null, pathway: null, category: "strength", question: "What school activity are you most proud of, and why?", options: [], active: true, sort_order: 7 },
  { grade: "All", term: null, pathway: null, category: "subject", question: "Which learning areas do you enjoy most?", options: [], active: true, sort_order: 8 },
  { grade: "All", term: null, pathway: null, category: "strength", question: "What do your teachers and friends say you are good at?", options: [], active: true, sort_order: 9 },
  { grade: "Grade 7", term: null, pathway: null, category: "pathway", question: "Which of these would you like to explore more: science and technology, people and society, or arts and sports?", options: ["Science and technology", "People and society", "Arts and sports", "Not sure yet"], active: true, sort_order: 10 },
  { grade: "Grade 9", term: null, pathway: null, category: "pathway", question: "As you approach senior school, which pathway interests you most right now?", options: [...PATHWAYS, "Not sure yet"], active: true, sort_order: 11 },
];

export const DEFAULT_CAREERS: { title: string; pathway: Pathway; description: string; subjects: string[] }[] = [
  { title: "Doctor / Nurse", pathway: "STEM", description: "Diagnose and treat patients in hospitals and clinics.", subjects: ["Biology", "Chemistry", "Mathematics"] },
  { title: "Engineer", pathway: "STEM", description: "Design and build machines, structures, roads and systems.", subjects: ["Mathematics", "Physics", "Pre-Technical Studies"] },
  { title: "Software Developer", pathway: "STEM", description: "Create computer programs, apps and websites.", subjects: ["Mathematics", "Computer Studies"] },
  { title: "Agricultural Scientist", pathway: "STEM", description: "Improve farming, food production and animal health.", subjects: ["Agriculture & Nutrition", "Biology"] },
  { title: "Teacher / Lecturer", pathway: "Social Sciences", description: "Educate learners in schools, colleges and universities.", subjects: ["English", "Kiswahili", "Social Studies"] },
  { title: "Lawyer", pathway: "Social Sciences", description: "Advise people and represent them in legal matters.", subjects: ["English", "History", "Social Studies"] },
  { title: "Journalist", pathway: "Social Sciences", description: "Research and report news for TV, radio, print and online media.", subjects: ["English", "Kiswahili"] },
  { title: "Accountant / Economist", pathway: "Social Sciences", description: "Manage money, budgets and business records.", subjects: ["Mathematics", "Business Studies"] },
  { title: "Professional Athlete / Coach", pathway: "Arts and Sports Science", description: "Compete in sports or train and mentor athletes.", subjects: ["Physical Education", "Creative Arts & Sports"] },
  { title: "Musician / Performing Artist", pathway: "Arts and Sports Science", description: "Create and perform music, drama or dance.", subjects: ["Music", "Creative Arts & Sports"] },
  { title: "Graphic Designer / Animator", pathway: "Arts and Sports Science", description: "Design visuals, animations and media content.", subjects: ["Art & Design", "Computer Studies"] },
  { title: "Chef / Hospitality Professional", pathway: "Arts and Sports Science", description: "Prepare food and manage hotels and restaurants.", subjects: ["Home Science", "Agriculture & Nutrition"] },
];

// ---------------------------------------------------------------------------
// Fixed 40% academic / 60% interest pathway guidance (school guidance model,
// not an official placement formula). Kept separate from academic totals.
export const ACADEMIC_WEIGHT = 0.4;
export const INTEREST_WEIGHT = 0.6;
export const CLOSE_MARGIN = 3; // percentage points

export type WeightedPathwayRow = {
  pathway: Pathway; interestPercent: number | null; interestContribution: number | null; finalScore: number | null;
};
export type WeightedGuidance = {
  academicPercent: number | null; academicContribution: number | null; rows: WeightedPathwayRow[];
  recommended: Pathway | null; tied: Pathway[]; close: boolean; missing: string[]; explanation: string;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Overall academic % = mean of recorded learning-area percentages (missing marks excluded). */
export function overallAcademicPercent(percentages: number[]): number | null {
  const v = percentages.filter((p) => Number.isFinite(p));
  return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

export function weightedGuidance(academicPercent: number | null, interest: Partial<Record<Pathway, number | null>>): WeightedGuidance {
  const ac = academicPercent == null ? null : r1(academicPercent * ACADEMIC_WEIGHT);
  const rows: WeightedPathwayRow[] = PATHWAYS.map((pathway) => {
    const ip = interest[pathway] ?? null;
    const ic = ip == null ? null : r1(ip * INTEREST_WEIGHT);
    return { pathway, interestPercent: ip, interestContribution: ic, finalScore: ac != null && ic != null ? r1(ac + ic) : null };
  });
  const missing: string[] = [];
  if (academicPercent == null) missing.push("recorded academic marks for this term");
  const noInterest = rows.filter((r) => r.interestPercent == null).map((r) => r.pathway);
  if (noInterest.length) missing.push(`completed career assessment answers for ${noInterest.join(", ")}`);
  if (missing.length) {
    return { academicPercent, academicContribution: ac, rows, recommended: null, tied: [], close: false, missing,
      explanation: `No recommendation yet — still needed: ${missing.join("; ")}.` };
  }
  const sorted = [...rows].sort((a, b) => b.finalScore! - a.finalScore!);
  const top = sorted[0]!.finalScore!;
  const tied = sorted.filter((r) => r.finalScore === top).map((r) => r.pathway);
  const close = tied.length === 1 && top - sorted[1]!.finalScore! <= CLOSE_MARGIN;
  let explanation: string;
  if (tied.length > 1) explanation = `${tied.join(" and ")} are tied at ${top}%. No single pathway is recommended — a career discussion with the learner, parents and teachers is advised.`;
  else {
    explanation = `${tied[0]} has the highest final score (${top}%), combining academic performance (${academicPercent}% × 0.40) with interest in ${tied[0]} (${sorted[0]!.interestPercent}% × 0.60).`;
    if (close) explanation += ` The scores are close, so ${sorted[1]!.pathway} is also worth exploring.`;
  }
  explanation += " This is guidance from the school's model, not a fixed decision about the learner's future.";
  return { academicPercent, academicContribution: ac, rows, recommended: tied.length === 1 ? tied[0]! : null, tied: tied.length > 1 ? tied : [], close, missing: [], explanation };
}
