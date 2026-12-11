import { resolvePerformance, type PerformanceBand } from "./performance-settings";
export interface ExamAssessment { id: string; class_id: string; subject_id: string; title: string; kind: string; term_id: string; max_score: number; created_at: string }
export interface ExamMark { learner_id: string; assessment_id: string; score: number | null }
export interface ExamLearner { id: string; classId: string; name: string }
export interface ExamResult { learnerId: string; name: string; classId: string; scores: Record<string, number>; mean: number }
export function examKey(a: Pick<ExamAssessment, "term_id" | "title" | "kind">): string { return JSON.stringify([a.term_id, a.title.trim().toLowerCase(), a.kind]); }
export function examResults(assessments: ExamAssessment[], marks: ExamMark[], learners: ExamLearner[], exam: string): ExamResult[] {
  return learners.flatMap((l) => {
    const totals: Record<string, {score: number; max: number}> = {};
    for (const a of assessments.filter((a) => examKey(a) === exam && a.class_id === l.classId)) {
      const m = marks.find((m) => m.assessment_id === a.id && m.learner_id === l.id);
      if (m?.score == null || a.max_score <= 0) continue;
      const t = totals[a.subject_id] ?? {score:0,max:0}; t.score+=m.score; t.max+=a.max_score; totals[a.subject_id]=t;
    }
    const scores=Object.fromEntries(Object.entries(totals).map(([s,t])=>[s,t.score/t.max*100]));
    const values=Object.values(scores);
    return values.length ? [{learnerId:l.id,name:l.name,classId:l.classId,scores,mean:values.reduce((a,b)=>a+b,0)/values.length}] : [];
  });
}
export interface Improvement { id: string; name: string; previous: number; current: number; difference: number }
/** Compare only the same learner + same recorded learning areas in both exams. */
export function learnerImprovements(previous: ExamResult[], current: ExamResult[]): Improvement[] {
  return current.flatMap((c)=>{
    const p=previous.find((p)=>p.learnerId===c.learnerId); if (!p) return [];
    const common=Object.keys(c.scores).filter((s)=>p.scores[s]!=null); if (!common.length) return [];
    const avg=(r:ExamResult)=>common.reduce((sum,s)=>sum+(r.scores[s]??0),0)/common.length;
    const before=avg(p),after=avg(c);
    return [{id:c.learnerId,name:c.name,previous:before,current:after,difference:Math.round((after-before)*1000000)/1000000}];
  }).sort((a,b)=>b.difference-a.difference || a.name.localeCompare(b.name));
}
export function subjectImprovements(previous: ExamResult[], current: ExamResult[], names: Record<string,string>): Improvement[] {
  const subjects=[...new Set(current.flatMap((c)=>Object.keys(c.scores)))];
  return subjects.flatMap((s)=>{
    const pairs=current.flatMap((c)=>{const p=previous.find((p)=>p.learnerId===c.learnerId);return p?.scores[s]!=null && c.scores[s]!=null ? [{before:p.scores[s],after:c.scores[s]}]:[];});
    if (!pairs.length) return [];
    const previousMean=pairs.reduce((a,p)=>a+p.before,0)/pairs.length,currentMean=pairs.reduce((a,p)=>a+p.after,0)/pairs.length;
    return [{id:s,name:names[s]??s,previous:previousMean,current:currentMean,difference:Math.round((currentMean-previousMean)*1000000)/1000000}];
  }).sort((a,b)=>b.difference-a.difference || a.name.localeCompare(b.name));
}
export function rankClasses(results: ExamResult[], classes: {id:string;grade:string;stream:string | null}[], subjectId?: string) {
  const rows=classes.filter((c)=>/^Grade\s+\d+$/i.test(c.grade)).flatMap((c)=>{
    const scores=results.filter((r)=>r.classId===c.id).flatMap((r)=>subjectId ? r.scores[subjectId]==null?[]:[r.scores[subjectId]] : [r.mean]);
    return scores.length ? [{...c,mean:scores.reduce((a,b)=>a+b,0)/scores.length,assessed:scores.length,position:0}]:[];
  }).sort((a,b)=>b.mean-a.mean);
  rows.forEach((r,i)=>{const previous=rows[i-1];r.position=previous && Math.abs(previous.mean-r.mean)<1e-9?previous.position:i+1;});
  return rows;
}
export function performanceCounts(results: {mean:number}[], bands:PerformanceBand[], classSize:number) {
  return ["EE","ME","AE","BE"].map((code)=>{const count=results.filter((r)=>resolvePerformance(r.mean,bands)?.code.toUpperCase().startsWith(code)).length;return {code,count,percentage:classSize?count/classSize*100:0};});
}