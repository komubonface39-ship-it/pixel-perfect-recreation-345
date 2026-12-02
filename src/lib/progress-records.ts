import { resolvePerformance, type PerformanceBand } from "@/lib/performance-settings";

export type ExamSlot = "opener" | "mid" | "end" | "formative" | "other";
export type ProgressAssessment = { id: string; title: string; kind: string; max_score: number; subject_id: string };
export type ProgressMark = { assessment_id: string; learner_id: string; score: number | null; cbc_level: string | null };
export type SubjectSummary = { opener: number | null; mid: number | null; end: number | null; termAvg: number | null; formative: string | null; overall: string | null };

/** Which column of the reference forms an assessment belongs to (by type, then title). */
export function examSlot(kind: string, title: string): ExamSlot {
  const t = title.toLowerCase();
  if (/opener|opening|beginning of term/.test(t)) return "opener";
  if (/mid[- ]?term|\bmid\b/.test(t)) return "mid";
  if (/end[- ]?(of[- ]?)?term|final exam|end exam/.test(t)) return "end";
  if (kind === "Formative") return "formative";
  return kind === "Summative" ? "other" : "formative";
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
const LEVEL_VALUE: Record<string, number> = { EE: 4, ME: 3, AE: 2, BE: 1 };

/** One learner's term result for one learning area. Missing marks are left out, never counted as zero. */
export function summarizeSubject(assessments: ProgressAssessment[], marks: ProgressMark[], learnerId: string, bands: PerformanceBand[]): SubjectSummary {
  const pct: Record<ExamSlot, number[]> = { opener: [], mid: [], end: [], formative: [], other: [] };
  const levels: string[] = [];
  for (const a of assessments) {
    const m = marks.find((x) => x.assessment_id === a.id && x.learner_id === learnerId);
    if (!m) continue;
    const slot = examSlot(a.kind, a.title);
    if (m.score != null && a.max_score > 0) {
      const p = (Number(m.score) / Number(a.max_score)) * 100;
      pct[slot].push(p);
      if (slot === "formative") levels.push((resolvePerformance(p, bands)?.code ?? "").slice(0, 2));
    } else if (m.cbc_level && slot === "formative") levels.push(m.cbc_level);
  }
  const summative = [...pct.opener, ...pct.mid, ...pct.end, ...pct.other];
  const termAvg = avg(summative.length ? summative : pct.formative);
  const lv = levels.filter((l) => LEVEL_VALUE[l]);
  const formative = lv.length ? (["", "BE", "AE", "ME", "EE"][Math.round(lv.reduce((s, l) => s + (LEVEL_VALUE[l] ?? 0), 0) / lv.length)] ?? null) : null;
  const overall = termAvg != null ? resolvePerformance(termAvg, bands)?.code ?? null : formative;
  return { opener: avg(pct.opener), mid: avg(pct.mid), end: avg(pct.end), termAvg, formative, overall };
}

/** Attendance counts for the term; days with no register entry are not counted. */
export function attendanceSummary(rows: { status: string }[]) {
  const c = { present: 0, absent: 0, late: 0, authorized: 0 };
  for (const r of rows) if (r.status in c) c[r.status as keyof typeof c]++;
  return { ...c, recorded: rows.length };
}

export type AssessmentType = "written" | "oral" | "practical" | "project" | "group" | "individual" | "observation" | "performance" | "portfolio" | "research" | "presentation";

/** Detects the assessment type from its kind, title and activity wording; defaults to a written assessment. */
export function assessmentType(kind: string, title: string, activity = ""): AssessmentType {
  const t = `${kind} ${title} ${activity}`.toLowerCase();
  const rules: [AssessmentType, RegExp][] = [
    ["oral", /\boral|speaking|recitation|reading aloud|dictation|listening/], ["presentation", /present|demonstrat|showcase/],
    ["research", /research|investigat|inquiry|survey|field ?work/], ["portfolio", /portfolio/], ["project", /project/],
    ["group", /group|team ?work|pair work|collaborat/], ["practical", /practical|experiment|lab\b|laborator|hands-on|model making/],
    ["observation", /observ|checklist/], ["performance", /performance|perform|drama|music|sport|role play|art work|artwork/],
    ["individual", /individual|assignment|homework|class ?work/],
  ];
  return rules.find(([, r]) => r.test(t))?.[0] ?? "written";
}

type Tier = "strong" | "expected" | "developing" | "support";
const tierOf = (level: string | null): Tier | null => ({ EE: "strong", ME: "expected", AE: "developing", BE: "support" } as const)[(level ?? "").slice(0, 2) as "EE"] ?? null;

const PHRASES: Record<AssessmentType, Record<Tier, string>> = {
  written: { strong: "Demonstrated good understanding and application of {x}", expected: "Showed sound understanding of {x}", developing: "Demonstrated developing understanding of {x}", support: "Requires further practice in applying {x}" },
  oral: { strong: "Expressed ideas on {x} clearly and confidently", expected: "Expressed ideas on {x} clearly", developing: "Is developing confidence in expressing ideas on {x}", support: "Needs more guided practice speaking about {x}" },
  practical: { strong: "Demonstrated the required practical skills in {x} with accuracy", expected: "Demonstrated the required practical skills in {x}", developing: "Is developing the practical skills needed in {x}", support: "Requires guided practice of the practical skills in {x}" },
  project: { strong: "Completed the {x} project successfully and creatively", expected: "Completed the {x} project as expected", developing: "Made progress on the {x} project with some guidance", support: "Needs support to complete project tasks in {x}" },
  group: { strong: "Collaborated effectively with peers during {x}", expected: "Worked well with peers during {x}", developing: "Is developing teamwork skills during {x}", support: "Needs encouragement to participate actively in group tasks on {x}" },
  individual: { strong: "Completed the {x} task independently and accurately", expected: "Completed the {x} task as expected", developing: "Completed parts of the {x} task; is developing independence", support: "Requires support to complete individual tasks in {x}" },
  observation: { strong: "Consistently demonstrated the expected skills during {x}", expected: "Demonstrated the expected skills during {x}", developing: "Demonstrated some of the expected skills during {x}", support: "Requires further practice of the skills observed in {x}" },
  performance: { strong: "Performed {x} with skill and confidence", expected: "Performed {x} as expected", developing: "Is developing performance skills in {x}", support: "Needs more practice to improve performance in {x}" },
  portfolio: { strong: "Compiled a well-organized portfolio of work in {x}", expected: "Compiled a complete portfolio for {x}", developing: "Portfolio for {x} is developing; some pieces need completion", support: "Requires support to compile portfolio evidence for {x}" },
  research: { strong: "Collected and organized relevant information on {x} thoroughly", expected: "Collected and organized relevant information on {x}", developing: "Is developing skills in gathering information on {x}", support: "Needs guidance to collect and organize information on {x}" },
  presentation: { strong: "Presented ideas on {x} clearly and confidently", expected: "Presented ideas on {x} clearly", developing: "Is developing presentation skills in {x}", support: "Needs practice to present ideas on {x} clearly" },
};

export type RemarkEvidence = { kind: string; title: string; subject: string; activity?: string; level: string | null; percent?: number | null; competencies?: string };
/** A short remark built only from recorded evidence; returns "" when no result has been recorded, so nothing is claimed without evidence. */
export function suggestRemark(e: RemarkEvidence): string {
  const tier = tierOf(e.level);
  if (!tier) return "";
  const focus = (e.activity?.trim() || e.subject.trim() || "the concepts").replace(/\.$/, "");
  let s = PHRASES[assessmentType(e.kind, e.title, e.activity)][tier].replace("{x}", focus);
  if (e.competencies?.trim() && (tier === "strong" || tier === "expected")) s += `; showed ${e.competencies.trim().toLowerCase()}`;
  return `${s}.`;
}

/** Overall subject remark from the term's recorded results, naming the strongest and weakest assessments. */
export function suggestSubjectRemark(subject: string, overall: string | null, items: { title: string; kind: string; level: string | null }[]): string {
  const tier = tierOf(overall);
  if (!tier) return "";
  const head = { strong: `Demonstrated good understanding and application of ${subject} concepts`, expected: `Met expectations in ${subject}`, developing: `Demonstrated developing understanding in ${subject}`, support: `Requires further practice and support in ${subject}` }[tier];
  const order = { strong: 4, expected: 3, developing: 2, support: 1 };
  const ranked = items.filter((i) => tierOf(i.level)).sort((a, b) => order[tierOf(b.level)!] - order[tierOf(a.level)!]);
  const best = ranked[0]; const weak = ranked[ranked.length - 1];
  let s = head;
  if (best && weak && best !== weak && tierOf(weak.level) !== tierOf(best.level)) s += `; strongest in ${best.title}, needs more practice in ${weak.title}`;
  else if (tier === "developing" || tier === "support") s += "; regular revision is recommended";
  return `${s}.`;
}
