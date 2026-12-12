import { resolvePerformance, type PerformanceBand } from "./performance-settings";
import type { FinalAssessment, FinalMark, FinalReportRow } from "./final-report";

export interface EndTermRule { assessment_id: string; status: string; weight: number }
export interface EndTermAssessmentDetail { id: string; title: string; score: number | null; max: number; percentage: number | null; weight: number; state: string }
export interface EndTermRow extends FinalReportRow { subjectId: string; remark: string; details: EndTermAssessmentDetail[] }
export interface EndTermApprovals { subjects: string[]; teacher: boolean; head: boolean }
export interface EndTermComments { subjects: Record<string,string>; teacher: string; head: string; strengths: string; improvement: string; approvals?: EndTermApprovals | undefined }
export const readApprovals = (c: Pick<EndTermComments,"approvals"> | null | undefined): EndTermApprovals => ({subjects:[...(c?.approvals?.subjects ?? [])],teacher:!!c?.approvals?.teacher,head:!!c?.approvals?.head});

/** Approval marks survive a save only for remarks whose wording is unchanged and not empty; edited remarks need approving again. */
export function carryApprovals(prior: EndTermComments | null | undefined, next: EndTermComments): EndTermApprovals {
  const a=readApprovals(prior);
  return {
    subjects:a.subjects.filter(id=>!!next.subjects[id]?.trim() && next.subjects[id]===prior?.subjects[id]),
    teacher:a.teacher && !!next.teacher.trim() && next.teacher===prior?.teacher,
    head:a.head && !!next.head.trim() && next.head===prior?.head,
  };
}

export type RemarkScope = "subject_remarks" | "teacher_remark" | "head_remark" | "all_remarks";
/** Marks every written, not-yet-approved remark in scope as approved. Empty remarks are never approved. */
export function approveRemarks(comments: EndTermComments, scope: RemarkScope, onlySubjectId?: string) {
  const a=readApprovals(comments);let added=0;
  if(scope==="subject_remarks" || scope==="all_remarks"){
    for(const [id,text] of Object.entries(comments.subjects)){
      if(onlySubjectId && id!==onlySubjectId)continue;
      if(text.trim() && !a.subjects.includes(id)){a.subjects.push(id);added++;}
    }
  }
  if((scope==="teacher_remark" || scope==="all_remarks") && comments.teacher.trim() && !a.teacher){a.teacher=true;added++;}
  if((scope==="head_remark" || scope==="all_remarks") && comments.head.trim() && !a.head){a.head=true;added++;}
  return {approvals:a,added};
}
export const emptyEndTermComments = (): EndTermComments => ({subjects:{},teacher:"",head:"",strengths:"",improvement:""});

/** Normalize each approved, recorded score before averaging; default weights are equal. */
export function consolidateEndTerm(assessments: FinalAssessment[], marks: FinalMark[], rules: EndTermRule[], subjects: {id:string;name:string}[], bands: PerformanceBand[], teacherFor: (id:string)=>string) {
  const unique=[...new Map(assessments.map(a=>[a.id,a])).values()];
  const byRule=new Map(rules.map(r=>[r.assessment_id,r]));
  const byMark=new Map(marks.map(m=>[m.assessment_id,m]));
  const labels=[...new Set(unique.map(a=>a.title))];
  let pending=0,missing=0,included=0;
  const rows: EndTermRow[]=subjects.map(s=>{
    const details=unique.filter(a=>a.subject_id===s.id).map(a=>{
      const rule=byRule.get(a.id);const mark=byMark.get(a.id);
      const valid=mark?.score!=null && Number.isFinite(mark.score) && a.max_score>0 && mark.score>=0 && mark.score<=a.max_score;
      const state=rule?.status==="excluded" ? "Excluded" : rule?.status!=="approved" ? "Awaiting approval" : !valid ? "Missing / incomplete" : "Included";
      if(state==="Awaiting approval")pending++;if(state==="Missing / incomplete")missing++;if(state==="Included")included++;
      return {id:a.id,title:a.title,score:valid ? mark?.score ?? null:null,max:a.max_score,percentage:valid && mark?.score!=null ? mark.score/a.max_score*100:null,weight:Number(rule?.weight ?? 1),state};
    });
    const eligible=details.filter(d=>d.state==="Included" && d.percentage!=null);
    const totalWeight=eligible.reduce((n,d)=>n+d.weight,0);
    const average=totalWeight>0 ? eligible.reduce((n,d)=>n+(d.percentage ?? 0)*d.weight,0)/totalWeight:null;
    const exams=labels.map(label=>{const items=eligible.filter(d=>d.title===label);if(!items.length)return null;const score=items.reduce((n,d)=>n+(d.score ?? 0),0),max=items.reduce((n,d)=>n+d.max,0);const percentage=items.reduce((n,d)=>n+(d.percentage ?? 0)*d.weight,0)/items.reduce((n,d)=>n+d.weight,0);return {score,max,percentage,code:resolvePerformance(percentage,bands)?.code ?? "—"};});
    return {subjectId:s.id,subject:s.name,teacher:teacherFor(s.id),remark:"",details,average,code:resolvePerformance(average,bands)?.code ?? "—",exams};
  });
  const recorded=rows.filter(r=>r.average!=null);
  const overall=recorded.length ? recorded.reduce((n,r)=>n+(r.average ?? 0),0)/recorded.length:null;
  const totals=labels.map((_,i)=>{const cells=rows.flatMap(r=>r.exams[i] ? [r.exams[i]]:[]);if(!cells.length)return null;const score=cells.reduce((n,c)=>n+c.score,0),max=cells.reduce((n,c)=>n+c.max,0),percentage=cells.reduce((n,c)=>n+c.percentage,0)/cells.length;return {score,max,percentage,code:resolvePerformance(percentage,bands)?.code ?? "—"};});
  return {rows,exams:labels,overall,totals,pending,missing,included,unassessed:rows.filter(r=>!r.details.length).map(r=>r.subject)};
}

export function endTermCanFinalize(result:{pending:number;missing:number;included:number;unassessed:string[]}) { return result.included>0 && result.pending===0 && result.missing===0 && result.unassessed.length===0; }
export function endTermCommentSuggestions(rows:EndTermRow[]) {
  const recorded=rows.filter(r=>r.average!=null).sort((a,b)=>(b.average ?? 0)-(a.average ?? 0));
  const highest=recorded[0],lowest=recorded[recorded.length-1];
  return {subjects:Object.fromEntries(recorded.map(r=>[r.subjectId,`${r.subject}: ${r.average?.toFixed(1)}% across ${r.details.filter(d=>d.state==="Included").length} approved assessment(s), ${r.code}.`])),teacher:recorded.length ? `Recorded term results cover ${recorded.length} learning area(s). Discuss the results and next learning goals with the learner.`:"",head:"",strengths:highest ? `Highest recorded term result: ${highest.subject} (${highest.average?.toFixed(1)}%).`:"",improvement:lowest && recorded.length>1 && lowest.average!==highest?.average ? `Lowest recorded term result: ${lowest.subject} (${lowest.average?.toFixed(1)}%); review areas needing support.`:""};
}