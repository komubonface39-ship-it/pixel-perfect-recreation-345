import { summarizeSubjects } from "./report-summary";
import { resolvePerformance, type PerformanceBand } from "./performance-settings";

export interface FinalAssessment { id: string; subject_id: string; class_id: string; max_score: number; kind: string; title: string }
export interface FinalMark { learner_id: string; assessment_id: string; score: number | null }
export interface FinalExamCell { score: number; max: number; percentage: number; code: string }
export interface FinalReportRow { subject: string; teacher: string; exams: (FinalExamCell | null)[]; average: number | null; code: string; remark?: string; details?: { title:string; score:number|null; max:number; percentage:number|null; weight:number; state:string }[] }
export interface FinalReportModel {
  schoolName: string; schoolCode: string; logoUrl: string | null; photoUrl?: string | null; contacts: string;
  learnerName: string; number: string; grade: string; stream: string; classTeacher: string; headTeacher: string;
  term: number; year: number; status: string; date: string; closingDate: string;
  teacherComment: string; headComment: string; exams: string[]; rows: FinalReportRow[];
  totals: (FinalExamCell | null)[]; overall: number | null; bands: PerformanceBand[];
  strengths?: string; improvement?: string;
}

/** Recorded exam kinds remain distinct; missing marks never become zero. */
export function finalReportResults(assessments: FinalAssessment[], marks: FinalMark[], subjects: { id: string; name: string }[], bands: PerformanceBand[], teacherFor: (id: string) => string) {
  const priority = (kind: string) => /open/i.test(kind) ? 0 : /mid/i.test(kind) ? 1 : /end/i.test(kind) ? 2 : 3;
  const exams = [...new Set(assessments.map(a => a.kind))].sort((a,b) => priority(a)-priority(b) || a.localeCompare(b));
  const cell = (items: FinalAssessment[]): FinalExamCell | null => {
    const sums = summarizeSubjects(items, marks, bands);
    if (!sums.length) return null;
    const score = sums.reduce((n,s) => n+s.score,0), max = sums.reduce((n,s) => n+s.max,0);
    const percentage = max > 0 ? score / max * 100 : 0;
    return {score,max,percentage,code: resolvePerformance(percentage,bands)?.code ?? "—"};
  };
  const summary = summarizeSubjects(assessments, marks, bands);
  const rows = subjects.map(s => {
    const sum = summary.find(x => x.subjectId === s.id);
    return { subject:s.name, teacher:teacherFor(s.id), exams:exams.map(k => cell(assessments.filter(a => a.subject_id === s.id && a.kind === k))), average:sum?.percentage ?? null, code:sum?.level ?? "—" };
  });
  return {exams,rows,totals:exams.map(k => cell(assessments.filter(a => a.kind === k))),overall: summary.length ? summary.reduce((n,s)=>n+s.percentage,0)/summary.length : null};
}

/** Only structured, explicitly stored profile contact fields are displayed. */
export function reportSchoolDetails(profile: string | null) {
  try {
    const data: unknown = JSON.parse(profile ?? "null");
    if (!data || typeof data !== "object" || Array.isArray(data)) return {contacts:"",headTeacher:""};
    const p = data as Record<string,unknown>;
    const text = (key:string) => typeof p[key] === "string" ? p[key] as string : "";
    return {contacts:[text("address"),text("phone"),text("email")].filter(Boolean).join(" · "),headTeacher:text("headteacher_name")};
  } catch { return {contacts:"",headTeacher:""}; }
}

export function schoolLogoPathAllowed(schoolId: string, path: string | null) { return !!path && path.startsWith(`${schoolId}/`) && !path.split("/").includes(".."); }