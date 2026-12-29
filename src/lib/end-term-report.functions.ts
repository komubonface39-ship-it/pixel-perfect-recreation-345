import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { validateBands, type PerformanceSettings, type PerformanceBand } from "./performance-settings";
import { END_TERM_STAGES, endTermBands, readEndTermGrading } from "./end-term-grading";
import { approveRemarks, carryApprovals, consolidateEndTerm, emptyEndTermComments, endTermCanFinalize, type EndTermComments } from "./end-term-report";
import { reportSchoolDetails, schoolLogoPathAllowed, type FinalReportModel } from "./final-report";
import { streamMatches } from "./class-match";

const scope=z.object({schoolId:z.string().uuid(),termId:z.string().uuid().optional()});
const comments=z.object({subjects:z.record(z.string(),z.string().max(3000)),teacher:z.string().max(10000),head:z.string().max(10000),strengths:z.string().max(10000),improvement:z.string().max(10000),approvals:z.object({subjects:z.array(z.string()).max(200),teacher:z.boolean(),head:z.boolean()}).optional()});
async function pages<T>(fetchPage:(from:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>) {
 const rows:T[]=[];for(let from=0;;from+=1000){const r=await fetchPage(from);if(r.error)throw new Error(r.error.message);rows.push(...(r.data ?? []));if(!r.data || r.data.length<1000)break;}return rows;
}
async function access(db:SupabaseClient<Database>,uid:string,sid:string){
 const [admin,manager,staff,teacher]=await Promise.all([
  db.rpc("is_system_admin",{_uid:uid}),
  db.rpc("can_manage_school",{_uid:uid,_school:sid}),
  db.rpc("is_school_staff",{_uid:uid,_school:sid}),
  db.from("teachers").select("id").eq("school_id",sid).eq("auth_user_id",uid).eq("status","active").maybeSingle(),
  db.from("user_roles").select("role").eq("school_id",sid).eq("user_id",uid),
 ]);
 for(const r of [admin,manager,staff,teacher,roles])if(r.error)throw r.error;
 if(!admin.data && !staff.data)throw new Error("You are not authorized to access this school's end-term reports.");
 const manage=!!admin.data || !!manager.data;
 if(manage)return {manage,classTeacherClassIds:null as string[]|null};
 const isTeacher=(roles.data??[]).some(row=>row.role==="teacher" || row.role==="class_teacher");
 if(!teacher.data)return {manage,classTeacherClassIds:isTeacher ? [] : null as string[]|null};
 const assigned=await db.from("classes").select("id").eq("school_id",sid).eq("class_teacher_id",teacher.data.id);
 if(assigned.error)throw assigned.error;
 return {manage,classTeacherClassIds:(assigned.data??[]).map(row=>row.id)};
}
async function workspace(db:SupabaseClient<Database>,sid:string,termId?:string,allowedClassIds?:string[]|null){
 const [school,terms,classes,subjects,teachers,assignments,learners,settings,logo]=await Promise.all([
  db.from("schools").select("*").eq("id",sid).single(),
  pages(from=>db.from("academic_terms").select("*").eq("school_id",sid).order("year",{ascending:false}).order("term",{ascending:false}).range(from,from+999)),
  pages(from=>db.from("classes").select("*").eq("school_id",sid).order("id").range(from,from+999)),
  pages(from=>db.from("subjects").select("*").eq("school_id",sid).order("id").range(from,from+999)),
  pages(from=>db.from("teachers").select("id,first_name,last_name").eq("school_id",sid).order("id").range(from,from+999)),
  pages(from=>db.from("subject_assignments").select("class_id,subject_id,teacher_id").eq("school_id",sid).order("id").range(from,from+999)),
  pages(from=>db.from("learners").select("id,first_name,last_name,grade,stream,assessment_number,admission_number").eq("school_id",sid).eq("status","active").order("id").range(from,from+999)),
  db.from("performance_level_settings").select("level,bands").eq("school_id",sid),
  db.from("school_print_settings")
  .select("logo_path, headteacher_name, headteacher_signature_path, school_stamp_path, show_logo, show_signature, show_stamp, po_box, postal_code, town, physical_address, official_email, alternative_email, telephone, alternative_telephone, website")
  .eq("school_id", sid)
  .maybeSingle(),
 ]);
 if(school.error)throw school.error;if(settings.error)throw settings.error;if(logo.error)throw logo.error;
 const scopedClasses=allowedClassIds ? classes.filter(row=>allowedClassIds.includes(row.id)) : classes;
 const scopedLearners=allowedClassIds ? learners.filter(learner=>scopedClasses.some(row=>row.grade===learner.grade && streamMatches(learner.stream,row.stream))) : learners;
 const scopedClassIds=new Set(scopedClasses.map(row=>row.id));
 const term=termId ? terms.find(t=>t.id===termId):terms.find(t=>t.is_current) ?? terms[0];
 if(termId && !term)throw new Error("The selected term is not in this school.");
 const assessments=term ? await pages(from=>db.from("assessments").select("*").eq("school_id",sid).eq("term_id",term.id).order("created_at").order("id").range(from,from+999)):[];
 const ids=assessments.map(a=>a.id);
 const marks:Database["public"]["Tables"]["assessment_marks"]["Row"][]=[];
 const rules:Database["public"]["Tables"]["end_term_assessment_rules"]["Row"][]=[];
 for(let i=0;i<ids.length;i+=50){const chunk=ids.slice(i,i+50);marks.push(...await pages(from=>db.from("assessment_marks").select("*").eq("school_id",sid).in("assessment_id",chunk).order("id").range(from,from+999)));rules.push(...await pages(from=>db.from("end_term_assessment_rules").select("*").eq("school_id",sid).in("assessment_id",chunk).order("assessment_id").range(from,from+999)));}
 const saved=term ? await pages(from=>db.from("end_term_reports").select("*").eq("school_id",sid).eq("term_id",term.id).order("version",{ascending:false}).order("id").range(from,from+999)):[];
 let logoUrl:string|null=null;
 if(logo.data?.logo_path && schoolLogoPathAllowed(sid,logo.data.logo_path)){const signed=await db.storage.from("school_assets").createSignedUrl(logo.data.logo_path,3600);if(signed.error)throw signed.error;logoUrl=signed.data.signedUrl;}
 const ps=logo.data;
 const schoolContacts=[ps?.po_box ? "P.O. Box "+ps.po_box : "",ps?.postal_code,ps?.town,ps?.physical_address,ps?.telephone,ps?.alternative_telephone,ps?.official_email,ps?.alternative_email,ps?.website].filter(Boolean).join(" · ");
 const scopedLearnerIds=new Set(scopedLearners.map(row=>row.id));
 return {school:school.data,terms,term,classes:scopedClasses,subjects,teachers,assignments:allowedClassIds ? assignments.filter(row=>scopedClassIds.has(row.class_id)) : assignments,learners:scopedLearners,settings: Object.fromEntries((settings.data ?? []).map(s=>[s.level,s.bands])) as PerformanceSettings,assessments:allowedClassIds ? assessments.filter(row=>scopedClassIds.has(row.class_id)) : assessments,marks,rules,saved:allowedClassIds ? saved.filter(row=>scopedLearnerIds.has(row.learner_id)) : saved,logoUrl,schoolContacts};
}
export type EndTermWorkspace=Awaited<ReturnType<typeof workspace>>;
export type EndTermSnapshot=Omit<FinalReportModel,"rows"> & ReturnType<typeof consolidateEndTerm> & {sourceSignature:string};

export async function buildEndTermSnapshot(w:EndTermWorkspace,learnerId:string):Promise<EndTermSnapshot>{
 const l=w.learners.find(l=>l.id===learnerId);if(!l || !w.term)throw new Error("Learner or academic term is unavailable in this school.");
 const c=w.classes.find(c=>c.grade===l.grade && streamMatches(l.stream,c.stream));
 if(!c)throw new Error("Assign the learner to an existing grade and stream first.");
 const name=(id:string|null|undefined)=>{const t=w.teachers.find(t=>t.id===id);return t ? `${t.first_name} ${t.last_name}`:"";};
 const assessments=w.assessments.filter(a=>a.class_id===c.id);
 const subjectIds=new Set(assessments.map(a=>a.subject_id));
 const subjects=w.subjects.filter(s=>(s.active && (!s.grades.length || s.grades.includes(l.grade))) || subjectIds.has(s.id));
 const relevant=subjects;
 const marks=w.marks.filter(m=>m.learner_id===l.id);
 const latest=w.saved.find(s=>s.learner_id===l.id);
 const prior=latest?.snapshot as unknown as EndTermSnapshot | undefined;
 const first=w.saved.filter(s=>s.learner_id===l.id).at(-1);
 const bands=endTermBands(w.settings,readEndTermGrading(w.school.profile),l.grade,latest && prior?.bands ? {created_at:first?.created_at ?? latest.created_at,bands:prior.bands}:undefined);
 const result=consolidateEndTerm(assessments.filter(a=>relevant.some(s=>s.id===a.subject_id)),marks,w.rules,relevant,bands,id=>name(w.assignments.find(a=>a.class_id===c.id && a.subject_id===id)?.teacher_id));
 const source=JSON.stringify({assessments,marks:marks.map(m=>({assessment_id:m.assessment_id,score:m.score})).sort((a,b)=>a.assessment_id.localeCompare(b.assessment_id)),rules:w.rules.filter(r=>assessments.some(a=>a.id===r.assessment_id)).map(r=>({id:r.assessment_id,status:r.status,weight:r.weight})).sort((a,b)=>a.id.localeCompare(b.id)),bands,subjects:relevant.map(s=>s.id)});
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(source));const sourceSignature=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
 const details=reportSchoolDetails(w.school.profile);
 const contacts=w.schoolContacts || details.contacts;
 return {...result,sourceSignature,schoolName:w.school.name,schoolCode:w.school.school_code,logoUrl:w.logoUrl,contacts,headTeacher:details.headTeacher,learnerName:`${l.first_name} ${l.last_name}`,number:l.assessment_number || l.admission_number || "—",grade:l.grade,stream:l.stream ?? "",classTeacher:name(c.class_teacher_id),term:w.term.term,year:w.term.year,status:"draft",date:"",closingDate:w.term.end_date ? new Date(w.term.end_date).toLocaleDateString("en-GB"):"",teacherComment:"",headComment:"",bands,strengths:"",improvement:""};
}

export const getEndTermWorkspace=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(scope).handler(async({data,context})=>{
 const permission=await access(context.supabase,context.userId,data.schoolId);
 const w=await workspace(context.supabase,data.schoolId,data.termId,permission.classTeacherClassIds);
 const previews: {learnerId:string;snapshot:EndTermSnapshot}[]=[];
 for(const l of w.learners){if(!w.term || !w.classes.some(c=>c.grade===l.grade && streamMatches(l.stream,c.stream)))continue;previews.push({learnerId:l.id,snapshot:await buildEndTermSnapshot(w,l.id)});}
 return {...w,previews,canManage:permission.manage};
});

export const saveEndTermReports=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(scope.extend({termId:z.string().uuid(),learnerIds:z.array(z.string().uuid()).min(1).max(500),status:z.enum(["draft","submitted","approved"]),comments:comments.optional(),expectedSignature:z.string().optional()})).handler(async({data,context})=>{
 const permission=await access(context.supabase,context.userId,data.schoolId);
 if(data.status==="approved" && !permission.manage)throw new Error("Only authorized school administrators can approve final reports.");
 const w=await workspace(context.supabase,data.schoolId,data.termId);
 const prepared=[];
 for(const id of [...new Set(data.learnerIds)]){
  const snapshot=await buildEndTermSnapshot(w,id);
  if(data.expectedSignature && data.expectedSignature!==snapshot.sourceSignature)throw new Error("Assessment results changed. Refresh and review the report before saving.");
  if(data.status!=="draft" && !endTermCanFinalize(snapshot))throw new Error(`${snapshot.learnerName}: resolve pending approvals, missing marks and unassessed learning areas before finalizing.`);
  const latest=w.saved.find(s=>s.learner_id===id);
  const prior=latest ? comments.safeParse(latest.comments):null;
  const selected:EndTermComments=data.comments && data.learnerIds.length===1 ? data.comments:prior?.success ? prior.data:emptyEndTermComments();
  if(!permission.manage)selected.head=prior?.success ? prior.data.head:"";
  // Approval marks are derived here, never trusted from the browser: only unchanged, previously approved remarks keep them.
  selected.approvals=carryApprovals(prior?.success ? prior.data as EndTermComments:null,selected);
  snapshot.teacherComment=selected.teacher;snapshot.headComment=selected.head;snapshot.strengths=selected.strengths;snapshot.improvement=selected.improvement;
  snapshot.rows=snapshot.rows.map(r=>({...r,remark:selected.subjects[r.subjectId] ?? ""}));
  snapshot.status=data.status;snapshot.date=data.status==="approved" ? new Date().toLocaleDateString("en-GB"):"";
  // Expiring signed URLs are not persisted; reopening always resolves the school's current logo.
  prepared.push({school_id:data.schoolId,term_id:data.termId,learner_id:id,version:(latest?.version ?? 0)+1,status:data.status,snapshot:{...snapshot,logoUrl:null} as unknown as NonNullable<Json>,comments:selected as unknown as NonNullable<Json>,source_signature:snapshot.sourceSignature,created_by:context.userId,approved_by:data.status==="approved" ? context.userId:null,approved_at:data.status==="approved" ? new Date().toISOString():null});
 }
 // Privileged snapshot write is necessary: client RLS grants read-only access, preventing forged grades or approvals.
 const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
 const saved=await supabaseAdmin.from("end_term_reports").insert(prepared).select("id,learner_id,version,status");
 if(saved.error)throw new Error(saved.error.code==="23505" ? "Another version was saved. Refresh before saving again.":saved.error.message);
 return saved.data;
});

/**
 * One-click and bulk approval. Managers only; every learner is recalculated from current school records and
 * anything incomplete is skipped with a reason instead of being approved or failing the batch.
 * dryRun reports what would happen so the screen can ask for confirmation first.
 */
export const approveEndTerm=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(scope.extend({termId:z.string().uuid(),learnerIds:z.array(z.string().uuid()).min(1).max(500),action:z.enum(["report","subject_remarks","teacher_remark","head_remark","all_remarks"]),subjectId:z.string().uuid().optional(),dryRun:z.boolean()})).handler(async({data,context})=>{
 const permission=await access(context.supabase,context.userId,data.schoolId);
 if(!permission.manage)throw new Error("Only authorized school administrators can approve end-term reports and remarks.");
 const w=await workspace(context.supabase,data.schoolId,data.termId);
 const prepared=[];const skipped:{learner:string;reason:string}[]=[];let records=0;
 for(const id of [...new Set(data.learnerIds)]){
  const l=w.learners.find(l=>l.id===id);
  if(!l){skipped.push({learner:"Unknown learner",reason:"Not an active learner of this school"});continue;}
  const learner=`${l.first_name} ${l.last_name}`;
  let snapshot:EndTermSnapshot;
  try{snapshot=await buildEndTermSnapshot(w,id);}catch(e){skipped.push({learner,reason:e instanceof Error ? e.message:"Report could not be calculated"});continue;}
  const latest=w.saved.find(s=>s.learner_id===id);
  const parsed=latest ? comments.safeParse(latest.comments):null;
  const selected:EndTermComments=parsed?.success ? {...parsed.data,approvals:carryApprovals(parsed.data as EndTermComments,parsed.data as EndTermComments)}:emptyEndTermComments();
  let status:"draft"|"submitted"|"approved";
  if(data.action==="report"){
   if(latest?.status==="approved" && latest.source_signature===snapshot.sourceSignature){skipped.push({learner,reason:"Already approved"});continue;}
   if(!endTermCanFinalize(snapshot)){skipped.push({learner,reason:[snapshot.pending ? `${snapshot.pending} assessment(s) awaiting approval`:"",snapshot.missing ? `${snapshot.missing} missing mark(s)`:"",snapshot.unassessed.length ? `not assessed: ${snapshot.unassessed.join(", ")}`:"",!snapshot.included ? "no approved results":""].filter(Boolean).join("; ") || "Incomplete"});continue;}
   status="approved";records++;
  }else{
   if(!latest || !parsed?.success){skipped.push({learner,reason:"No saved remarks yet"});continue;}
   if(latest.status==="approved"){skipped.push({learner,reason:"Report already finalized"});continue;}
   const result=approveRemarks(selected,data.action,data.subjectId);
   if(!result.added){skipped.push({learner,reason:"No written remarks waiting for approval"});continue;}
   selected.approvals=result.approvals;records+=result.added;
   status=latest.status==="submitted" && endTermCanFinalize(snapshot) ? "submitted":"draft";
  }
  snapshot.teacherComment=selected.teacher;snapshot.headComment=selected.head;snapshot.strengths=selected.strengths;snapshot.improvement=selected.improvement;
  snapshot.rows=snapshot.rows.map(r=>({...r,remark:selected.subjects[r.subjectId] ?? ""}));
  snapshot.status=status;snapshot.date=status==="approved" ? new Date().toLocaleDateString("en-GB"):"";
  prepared.push({school_id:data.schoolId,term_id:data.termId,learner_id:id,version:(latest?.version ?? 0)+1,status,snapshot:{...snapshot,logoUrl:null} as unknown as NonNullable<Json>,comments:selected as unknown as NonNullable<Json>,source_signature:snapshot.sourceSignature,created_by:context.userId,approved_by:status==="approved" ? context.userId:null,approved_at:status==="approved" ? new Date().toISOString():null});
 }
 if(!data.dryRun && prepared.length){
  // One insert statement: either every eligible learner in this batch gets the new version, or none does.
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const saved=await supabaseAdmin.from("end_term_reports").insert(prepared);
  if(saved.error)throw new Error(saved.error.code==="23505" ? "Another version was saved meanwhile. Refresh and try again.":saved.error.message);
 }
 return {learners:prepared.length,records,skipped,applied:!data.dryRun};
});

const bandSchema=z.object({label:z.string().trim().min(1).max(200),code:z.string().trim().min(1).max(30),min:z.number().int().min(0).max(100),max:z.number().int().min(0).max(100),points:z.number().finite().min(0),descriptor:z.string().max(1000),color:z.string().regex(/^#[0-9a-f]{6}$/i)});
export const saveEndTermGrading=createServerFn({method:"POST"}).middleware([requireSupabaseAuth]).inputValidator(z.object({schoolId:z.string().uuid(),stage:z.enum(END_TERM_STAGES),bands:z.array(bandSchema).min(1).max(101),recalculateExisting:z.boolean(),expectedProfile:z.unknown()})).handler(async({data,context})=>{
 const permission=await access(context.supabase,context.userId,data.schoolId);
 if(!permission.manage)throw new Error("Only authorized administrators can change the grading scale.");
 const errors=validateBands(data.bands as PerformanceBand[]).flat();
 if(errors.length)throw new Error(errors.join(" "));
 const current=await context.supabase.from("schools").select("profile").eq("id",data.schoolId).single();
 if(current.error)throw current.error;
 if(JSON.stringify(current.data.profile)!==JSON.stringify(data.expectedProfile))throw new Error("School settings changed. Reopen the grading settings before saving.");
 let profile:Record<string,unknown>={};
 if(current.data.profile){
  try{const value:unknown=JSON.parse(current.data.profile);profile=value && typeof value==="object" && !Array.isArray(value) ? value as Record<string,unknown>:{legacyProfile:current.data.profile};}
  catch{profile={legacyProfile:current.data.profile};}
 }
 const next={...profile,endTermGrading:{...readEndTermGrading(profile),[data.stage]:{bands:data.bands,changedAt:new Date().toISOString(),recalculateExisting:data.recalculateExisting}}};
 let update=context.supabase.from("schools").update({profile:JSON.stringify(next)}).eq("id",data.schoolId);
 update=current.data.profile===null ? update.is("profile",null):update.eq("profile",current.data.profile);
 const result=await update.select("id");
 if(result.error)throw result.error;
 if(!result.data?.length)throw new Error("School settings changed. Reopen the grading settings before saving.");
 // Existing audit_schools trigger records this authenticated, RLS-scoped change.
 return {saved:true};
});
