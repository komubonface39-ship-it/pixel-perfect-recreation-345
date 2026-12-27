import { streamMatches } from "@/lib/class-match";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCheck, Download, Eye, Printer, RefreshCw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { approveEndTerm, getEndTermWorkspace, saveEndTermReports, type EndTermSnapshot } from "@/lib/end-term-report.functions";
import { emptyEndTermComments, endTermCommentSuggestions, endTermCanFinalize, readApprovals, type EndTermComments } from "@/lib/end-term-report";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { finalReportsPdf, finalReportsZip } from "@/lib/final-report-pdf";
import { FinalLearnerReport } from "@/routes/-final-learner-report";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { endTermDisplaySnapshot } from "@/lib/end-term-grading";
import { EndTermGradingEditor } from "@/routes/-end-term-grading-editor";

const description="Consolidated end-term learner reports from approved school assessments, with configurable weights, teacher-selected comments and school-branded PDFs.";
export const Route=createFileRoute("/_authenticated/end-term-reports")({head:()=>({meta:[{title:brandTitle("End-Term Final Report")},{name:"description",content:description},{property:"og:title",content:brandTitle("End-Term Final Report")},{property:"og:description",content:description},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary_large_image"}]}),component:EndTermReports});

function EndTermReports(){
 const {school}=useSchool();const sid=school?.id;const qc=useQueryClient();
 const load=useServerFn(getEndTermWorkspace),save=useServerFn(saveEndTermReports),approve=useServerFn(approveEndTerm);
 const [termId,setTermId]=useState("");const [grade,setGrade]=useState("");const [classId,setClassId]=useState("all");const [learnerId,setLearnerId]=useState("");const [version,setVersion]=useState("latest");
 const [busy,setBusy]=useState(false);const [draft,setDraft]=useState<EndTermComments>(emptyEndTermComments);const [dirty,setDirty]=useState(false);const [pdf,setPdfUrl]=useState("");const [fileName,setFileName]=useState("");const [progress,setProgress]=useState("");
 const [confirm,setConfirm]=useState<{title:string;lines:string[];skipped:{learner:string;reason:string}[];run:()=>Promise<void>}|null>(null);
 const setPdf=(url:string,name="")=>{setPdfUrl(url);setFileName(name);};
 const query=useQuery({queryKey:["end-term-workspace",sid,termId],enabled:!!sid,refetchInterval:5000,refetchOnWindowFocus:"always",queryFn:()=>{if(!sid)throw new Error("Choose a school.");return load({data:{schoolId:sid,...(termId?{termId}:{})}});}});
 const w=query.data;
 useEffect(()=>{
  if(!sid || typeof BroadcastChannel==="undefined")return;
  const channel=new BroadcastChannel("end-term-marks-saved");
  channel.onmessage=e=>{if(e.data===sid)void qc.invalidateQueries({queryKey:["end-term-workspace",sid]});};
  return ()=>channel.close();
 },[sid,qc]);
 useEffect(()=>{setTermId("");setGrade("");setClassId("all");setLearnerId("");},[sid]);
 useEffect(()=>()=>{if(pdf)URL.revokeObjectURL(pdf);},[pdf]);
 const savedApprovals=readApprovals((version==="latest" ? w?.saved.find(r=>r.learner_id===learnerId):w?.saved.find(r=>r.id===version))?.comments as unknown as EndTermComments | undefined);
 const selectedClass=w?.classes.find(c=>c.id===classId);
 const learners=useMemo(()=>w?.learners.filter(l=>(!grade || l.grade===grade) && (classId==="all" || (l.grade===selectedClass?.grade && streamMatches(l.stream,selectedClass?.stream)))).sort((a,b)=>`${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`)) ?? [],[w,grade,classId,selectedClass]);
 const live=w?.previews.find(p=>p.learnerId===learnerId)?.snapshot;
 const versions=w?.saved.filter(r=>r.learner_id===learnerId) ?? [];
 const selectedSaved=version==="latest" ? versions[0]:versions.find(r=>r.id===version);
 const stored=selectedSaved?.snapshot as unknown as EndTermSnapshot | undefined;
 const base=endTermDisplaySnapshot(live,stored,version==="latest");
 const editable=base?.status!=="approved" && version==="latest";
 useEffect(()=>{
   setVersion("latest");setPdf("");
 },[learnerId,termId,grade,classId]);
 useEffect(()=>{
   const savedComments=selectedSaved?.comments as unknown as EndTermComments | undefined;
   const generatedHead=live ? endTermCommentSuggestions(live.rows).head : "";
   setDraft(savedComments ? {...emptyEndTermComments(),...savedComments,subjects:savedComments.subjects ?? {},head:savedComments.head?.trim() ? savedComments.head : generatedHead} : {...emptyEndTermComments(),head:generatedHead});
   setDirty(false);setPdf("");
 },[learnerId,selectedSaved?.id,version,live?.sourceSignature]);
 const model=base ? {...base,logoUrl:w?.logoUrl ?? null,teacherComment:draft.teacher,headComment:draft.head,strengths:draft.strengths,improvement:draft.improvement,rows:base.rows.map(r=>({...r,remark:draft.subjects[r.subjectId] ?? ""}))}:null;
 const stale=!!selectedSaved && !editable && selectedSaved.source_signature!==live?.sourceSignature;
 useEffect(()=>{setPdf("");},[live?.sourceSignature]);
 const relevantAssessments=w?.assessments.filter(a=>classId!=="all" ? a.class_id===classId : !grade || w.classes.find(c=>c.id===a.class_id)?.grade===grade) ?? [];
 const change=(key:Exclude<keyof EndTermComments,"subjects">,value:string)=>{setDraft(d=>({...d,[key]:value}));setDirty(true);};
 const changeSubject=(id:string,value:string)=>{setDraft(d=>({...d,subjects:{...d.subjects,[id]:value}}));setDirty(true);};
 const permitChange=()=>!dirty || window.confirm("Discard unsaved end-term report remarks?");
 async function refresh(){await qc.invalidateQueries({queryKey:["end-term-workspace",sid]});}
 async function persist(status:"draft"|"submitted"|"approved",bulk=false,regenerate=false){
   if(!sid || !w?.term || (!bulk && (!model || !live)))return;
   if(bulk && !window.confirm(`Generate new draft versions for ${learners.length} learners? Existing versions and selected remarks will be preserved.`))return;
   if(regenerate && !window.confirm("Regenerate a new draft from current approved results? Existing report versions and remarks will be preserved."))return;
   setBusy(true);try{
     const ids=bulk ? learners.map(l=>l.id):[learnerId];
     const expectedSignature=regenerate ? live?.sourceSignature:model?.sourceSignature;
     for(let i=0;i<ids.length;i+=500)await save({data:{schoolId:sid,termId:w.term.id,learnerIds:ids.slice(i,i+500),status,...(!bulk ? {comments:draft,...(expectedSignature ? {expectedSignature}: {})}: {})}});
     await refresh();setVersion("latest");setDirty(false);toast.success(status==="approved" ? "End-term report approved and saved.":`${ids.length} end-term report(s) saved.`);
   }catch(e){toast.error(e instanceof Error ? e.message:"Could not save reports.");}finally{setBusy(false);}
 }
 async function exportPdf(bulk=false,zip=false,downloadNow=false){
   if(!w || (!bulk && !model))return;setBusy(true);setProgress("Checking the latest results…");try{
     const fresh=await query.refetch();if(fresh.error || !fresh.data)throw fresh.error ?? new Error("Could not check the latest saved results.");
     const current=fresh.data;
     const reportFor=(id:string,history=false)=>{
      const s=history && version!=="latest" ? current.saved.find(r=>r.id===version):current.saved.find(r=>r.learner_id===id);
      const p=current.previews.find(p=>p.learnerId===id)?.snapshot;
      const snapshot=s?.snapshot as unknown as EndTermSnapshot | undefined;
      const source=endTermDisplaySnapshot(p,snapshot,!history || version==="latest");if(!source)return [];
      const comments=history ? draft:(s?.comments as unknown as EndTermComments | undefined) ?? emptyEndTermComments();
      const generatedHead=endTermCommentSuggestions(source.rows).head;
      return [{...source,logoUrl:current.logoUrl,teacherComment:comments.teacher,headComment:comments.head?.trim() ? comments.head : generatedHead,strengths:comments.strengths,improvement:comments.improvement,rows:source.rows.map(r=>({...r,remark:comments.subjects?.[r.subjectId] ?? ""}))}];
     };
     const models=bulk ? learners.flatMap(l=>reportFor(l.id)):reportFor(learnerId,true);
     if(!models.length)throw new Error(bulk ? "None of these learners has a report yet. Check that each learner is in a class with recorded assessments.":"No report is available for this learner.");
     const step=(done:number,total:number)=>setProgress(`Preparing report ${Math.min(done+1,total)} of ${total}…`);
     const {data:officialSettings,error:officialError}=await supabase.from("school_print_settings").select("headteacher_name,headteacher_signature_path,school_stamp_path,show_signature,show_stamp").eq("school_id",sid!).maybeSingle();
     if(officialError)throw officialError;
     const officialUrl=async(path:string|null|undefined,enabled:boolean)=>{if(!enabled || !path)return null;const {data,error}=await supabase.storage.from("school-official-assets").createSignedUrl(path,3600);if(error){console.error("Official school asset could not be signed:",error);throw error;}return data.signedUrl;};
     const [signatureUrl,stampUrl]=await Promise.all([officialUrl(officialSettings?.headteacher_signature_path,!!officialSettings?.show_signature),officialUrl(officialSettings?.school_stamp_path,!!officialSettings?.show_stamp)]);
     const imageData=async(url:string|null)=>{if(!url)return null;try{const response=await fetch(url);if(!response.ok)return null;const objectUrl=URL.createObjectURL(await response.blob());try{const img=new Image();img.src=objectUrl;await img.decode();const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const ctx=canvas.getContext("2d");if(!ctx)return null;ctx.drawImage(img,0,0);return {data:canvas.toDataURL("image/png"),ratio:canvas.width/canvas.height};}finally{URL.revokeObjectURL(objectUrl);}}catch{return null;}};
     const [signature,stamp]=await Promise.all([imageData(signatureUrl),imageData(stampUrl)]);
     const official={headteacherName:officialSettings?.headteacher_name ?? "",signature,stamp};
     const blob=zip ? await finalReportsZip(models,step,official):await finalReportsPdf(models,{onProgress:step,official});
     const label=bulk ? `End_Term_${(selectedClass ? `${selectedClass.grade}_${selectedClass.stream ?? ""}`:grade || "All").replace(/[^A-Za-z0-9]+/g,"_")}_${w.term?.year}_Term_${w.term?.term}`:`End_Term_${models[0]!.learnerName.replace(/[^A-Za-z0-9]+/g,"_")}_${w.term?.year}_Term_${w.term?.term}`;
     if(pdf)URL.revokeObjectURL(pdf);
     const outputName=`${label}.${zip ? "zip":"pdf"}`;
     setPdf(URL.createObjectURL(blob),outputName);
     if(downloadNow){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=outputName;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}
     const missing=bulk ? learners.length-models.length:0;
     toast.success(`${models.length} report${models.length===1 ? "":"s"} ready.${missing ? ` ${missing} learner(s) have no report and were left out.`:""}${models[0]?.logoUrl ? "":" No school logo is saved, so the school name is used."}`);
   }catch(e){toast.error(e instanceof Error?e.message:"Could not export reports.");}finally{setBusy(false);setProgress("");}
 }
 function downloadFile(){
   if(!pdf)return;const a=document.createElement("a");a.href=pdf;a.download=fileName || "End_Term_Reports.pdf";document.body.appendChild(a);a.click();a.remove();
 }
 const filteredIds=()=>learners.map(l=>l.id);
 async function runApproval(action:"report"|"subject_remarks"|"teacher_remark"|"head_remark"|"all_remarks",ids:string[],title:string,subjectId?:string){
   if(!sid || !w?.term || !ids.length)return;
   if(dirty){toast.error("Save the remarks you have typed before approving.");return;}
   const termId=w.term.id;setBusy(true);
   try{
     const call=async(dryRun:boolean)=>{const total={learners:0,records:0,skipped:[] as {learner:string;reason:string}[]};
       for(let i=0;i<ids.length;i+=500){const r=await approve({data:{schoolId:sid,termId,learnerIds:ids.slice(i,i+500),action,dryRun,...(subjectId ? {subjectId}:{})}});total.learners+=r.learners;total.records+=r.records;total.skipped.push(...r.skipped);}
       return total;};
     const plan=await call(true);
     const what=action==="report" ? "report(s)":"remark(s)";
     setConfirm({title,lines:[`${ids.length} learner(s) checked.`,`${plan.records} ${what} for ${plan.learners} learner(s) will be approved.`,`${plan.skipped.length} learner(s) will be skipped because they are incomplete, already approved or have nothing to approve.`,"Learners outside the current filter are not affected."],skipped:plan.skipped,run:async()=>{
       const done=await call(false);await refresh();setVersion("latest");
       toast.success(`Approved ${done.records} ${what} for ${done.learners} learner(s); ${done.skipped.length} skipped.`);
     }});
   }catch(e){toast.error(e instanceof Error ? e.message:"Could not check what can be approved.");}finally{setBusy(false);}
 }
 function approveAssessments(list:typeof relevantAssessments,title:string){
   if(!sid || !w?.canManage)return;
   const pending=list.filter(a=>(w.rules.find(r=>r.assessment_id===a.id)?.status ?? "pending")==="pending");
   const classes=new Set(pending.map(a=>a.class_id)).size;
   setConfirm({title,lines:[`${pending.length} assessment(s) awaiting approval in ${classes} class(es) will be approved for end-term reports.`,"Assessment approval applies to every learner in those classes.",`${list.length-pending.length} assessment(s) are already approved or excluded and stay as they are.`],skipped:[],run:async()=>{
     if(!pending.length){toast.info("There is nothing waiting for approval.");return;}
     const r=await supabase.from("end_term_assessment_rules").upsert(pending.map(a=>({school_id:sid,assessment_id:a.id,status:"approved",weight:Number(w.rules.find(r=>r.assessment_id===a.id)?.weight ?? 1)})),{onConflict:"assessment_id"});
     if(r.error)throw r.error;await refresh();toast.success(`${pending.length} assessment(s) approved for end-term reports.`);
   }});
 }
 async function printLatest(){
  setBusy(true);try{
   const fresh=await query.refetch();if(fresh.error || !fresh.data)throw fresh.error ?? new Error("Could not check the latest saved results.");
   await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
   window.print();
  }catch(e){toast.error(e instanceof Error?e.message:"Could not check results before printing.");}finally{setBusy(false);}
 }
 async function updateRule(id:string,status:string,weight:number){
   if(!sid || !w?.canManage)return;
   if(!Number.isFinite(weight) || weight<=0 || weight>1000){toast.error("Weight must be greater than 0 and no more than 1000.");return;}
   setBusy(true);try{const r=await supabase.from("end_term_assessment_rules").upsert({school_id:sid,assessment_id:id,status,weight},{onConflict:"assessment_id"});if(r.error)throw r.error;await refresh();toast.success("End-term assessment rule saved.");}catch(e){toast.error(e instanceof Error?e.message:"Could not save rule.");}finally{setBusy(false);}
 }
 async function uploadLogo(file:File){
   if(!sid || !w?.canManage)return;
   if(!["image/png","image/jpeg"].includes(file.type) || file.size>2*1024*1024){toast.error("Choose a PNG or JPG logo under 2 MB.");return;}
   setBusy(true);try{const path=`${sid}/logo-${Date.now()}.${file.type==="image/png" ? "png":"jpg"}`;const uploaded=await supabase.storage.from("school_assets").upload(path,file,{contentType:file.type});if(uploaded.error)throw uploaded.error;const saved=await supabase.from("school_print_settings").upsert({school_id:sid,logo_path:path,show_logo:true,updated_at:new Date().toISOString()});if(saved.error)throw saved.error;await refresh();await qc.invalidateQueries({queryKey:["tt-logo",sid]});toast.success("Official school logo saved.");}catch(e){toast.error(e instanceof Error ? e.message:"Could not save school logo.");}finally{setBusy(false);}
 }
 if(!school)return <EmptyState>Choose or register a school first.</EmptyState>;
 return <>
  <div className="print:hidden"><PageHeader title="End-Term Final Report" subtitle={school.name} action={<Button variant="outline" asChild><Link to="/reports">Individual report cards</Link></Button>}/>
   {query.error ? <EmptyState>{query.error instanceof Error ? query.error.message:"Could not load reports."}<Button variant="outline" onClick={()=>query.refetch()}>Retry</Button></EmptyState>:!w ? <EmptyState>Loading end-term reports…</EmptyState>:<>
    <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
     <Select value={String(w.term?.year ?? "")} onValueChange={v=>{if(permitChange()){setTermId(w.terms.find(t=>t.year===Number(v))?.id ?? "");setLearnerId("");}}}><SelectTrigger aria-label="End-term academic year"><SelectValue placeholder="Academic year"/></SelectTrigger><SelectContent>{[...new Set(w.terms.map(t=>t.year))].map(y=><SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent></Select>
     <Select value={w.term?.id ?? ""} onValueChange={v=>{if(permitChange()){setTermId(v);setLearnerId("");}}}><SelectTrigger aria-label="End-term term"><SelectValue placeholder="Term"/></SelectTrigger><SelectContent>{w.terms.filter(t=>t.year===w.term?.year).map(t=><SelectItem key={t.id} value={t.id}>Term {t.term}</SelectItem>)}</SelectContent></Select>
     <Select value={grade || "all"} onValueChange={v=>{if(permitChange()){setGrade(v==="all"?"":v);setClassId("all");setLearnerId("");}}}><SelectTrigger aria-label="End-term grade"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All grades</SelectItem>{[...new Set(w.classes.map(c=>c.grade))].map(g=><SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select>
     <Select value={classId} onValueChange={v=>{if(permitChange()){setClassId(v);setLearnerId("");}}}><SelectTrigger aria-label="End-term class or stream"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All classes / streams</SelectItem>{w.classes.filter(c=>!grade || c.grade===grade).map(c=><SelectItem key={c.id} value={c.id}>{c.grade} · {c.stream || "No stream"}</SelectItem>)}</SelectContent></Select>
    </div>
    <div className="mb-4 flex flex-wrap gap-2"><Select value={learnerId} onValueChange={v=>{if(permitChange())setLearnerId(v);}}><SelectTrigger className="w-full sm:w-80" aria-label="End-term learner"><SelectValue placeholder="Choose learner"/></SelectTrigger><SelectContent>{learners.map(l=><SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name}</SelectItem>)}</SelectContent></Select><Button variant="outline" disabled={busy} onClick={refresh}><RefreshCw className="mr-2 size-4"/>Refresh results</Button><Button disabled={busy || !w.term || !learners.length} onClick={()=>persist("draft",true)}><Save className="mr-2 size-4"/>Generate {learners.length} reports</Button><Button variant="outline" disabled={busy || !w.term || !learners.length} onClick={()=>exportPdf(true)}><Eye className="mr-2 size-4"/>Preview all {learners.length} learners (one PDF)</Button><Button variant="outline" disabled={busy || !w.term || !learners.length} onClick={()=>exportPdf(true,false,true)}><Download className="mr-2 size-4"/>Download all final reports (PDF)</Button><Button variant="outline" disabled={busy || !w.term || !learners.length} onClick={()=>exportPdf(true,true,true)}><Download className="mr-2 size-4"/>Download all as ZIP</Button></div>
    {progress && <p role="status" className="mb-3 text-sm font-medium">{progress}</p>}
    {w.canManage && !!learners.length && w.term && <details className="mb-4 border-b pb-3"><summary className="cursor-pointer font-semibold">Bulk approval · {learners.length} learner(s) in the current filter</summary><p className="mt-2 text-sm text-muted-foreground">Each button first shows how many records will be approved and which learners will be skipped. Incomplete reports and empty remarks are never approved.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={()=>runApproval("report",filteredIds(),"Approve all learners' reports")}><CheckCheck className="mr-2 size-4"/>Approve all learners' reports</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>approveAssessments(relevantAssessments,"Approve all subjects for all learners")}>Approve all subjects</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>runApproval("subject_remarks",filteredIds(),"Approve all subject remarks")}>Approve all subject remarks</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>runApproval("teacher_remark",filteredIds(),"Approve all class teacher remarks")}>Approve all class teacher remarks</Button><Button size="sm" variant="outline" disabled={busy} onClick={()=>runApproval("head_remark",filteredIds(),"Approve all headteacher remarks")}>Approve all headteacher remarks</Button></div></details>}
    {!w.logoUrl && w.canManage && <div className="mb-3 max-w-sm space-y-1"><Label htmlFor="end-term-school-logo">Upload official school logo</Label><Input id="end-term-school-logo" type="file" accept="image/png,image/jpeg" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void uploadLogo(f);}}/></div>}
    {!w.terms.length && <EmptyState>Add an academic term first.</EmptyState>}
    {w.canManage && <EndTermGradingEditor key={sid} workspace={w} onSaved={refresh}/>}
    <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-sm"><span>Learners: <strong>{learners.length}</strong></span><span>With eligible results: <strong>{w.previews.filter(p=>learners.some(l=>l.id===p.learnerId) && p.snapshot.overall!=null).length}</strong></span><span>Mean term score: <strong>{(()=>{const scored=w.previews.filter(p=>learners.some(l=>l.id===p.learnerId) && p.snapshot.overall!=null);return scored.length ? `${(scored.reduce((sum,p)=>sum+(p.snapshot.overall ?? 0),0)/scored.length).toFixed(1)}%`:"—";})()}</strong></span></div>
    {w.canManage && !!relevantAssessments.length && <details className="mb-4 border-b pb-3"><summary className="cursor-pointer font-semibold">Assessment inclusion &amp; weightings · {relevantAssessments.length}</summary><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr>{["Assessment","Class","Learning area","End-term approval","Relative weight"].map(h=><th key={h} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{relevantAssessments.map(a=>{const r=w.rules.find(r=>r.assessment_id===a.id);return <tr key={a.id} className="border-t"><td className="p-2">{a.title}<div className="text-xs text-muted-foreground">Out of {a.max_score}</div></td><td className="p-2">{w.classes.find(c=>c.id===a.class_id)?.grade} {w.classes.find(c=>c.id===a.class_id)?.stream}</td><td className="p-2">{w.subjects.find(s=>s.id===a.subject_id)?.name}</td><td className="p-2"><Select value={r?.status ?? "pending"} disabled={busy} onValueChange={v=>updateRule(a.id,v,Number(r?.weight ?? 1))}><SelectTrigger aria-label={`Approval for ${a.title} ${a.id}`}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="pending">Awaiting approval</SelectItem><SelectItem value="approved">Approved for end-term</SelectItem><SelectItem value="excluded">Excluded</SelectItem></SelectContent></Select></td><td className="p-2"><Input key={`${a.id}:${r?.weight}`} type="number" min="0.01" max="1000" step="0.01" defaultValue={Number(r?.weight ?? 1)} aria-label={`Weight for ${a.title} ${a.id}`} disabled={busy} onBlur={e=>{const value=Number(e.target.value);if(value!==Number(r?.weight ?? 1))void updateRule(a.id,r?.status ?? "pending",value);}}/></td></tr>;})}</tbody></table></div></details>}
    {model && <><div className="mb-3 flex flex-wrap items-center gap-2"><Badge>{model.status}</Badge>{selectedSaved && <span className="text-sm">Version {selectedSaved.version}</span>}{dirty && <Badge variant="secondary">Unsaved remarks</Badge>}{stale && <p role="status" className="text-sm text-warning">Saved results or grading have changed. This finalized or historical version is unchanged; create and review a new draft.</p>}<Select value={version} onValueChange={v=>{if(permitChange())setVersion(v);}}><SelectTrigger className="w-56" aria-label="Saved end-term report version"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="latest">Latest report</SelectItem>{versions.map(v=><SelectItem key={v.id} value={v.id}>Version {v.version} · {v.status}</SelectItem>)}</SelectContent></Select></div>
     {(model.pending>0 || model.missing>0 || model.unassessed.length>0) && <p role="alert" className="mb-3 border-l-2 border-warning pl-3 text-sm">{model.included} included · {model.pending} awaiting approval · {model.missing} missing / incomplete.{model.unassessed.length>0 ? ` No assessments recorded: ${model.unassessed.join(", ")}.`:""} Draft preview only until resolved.</p>}
    </>}
   </>}
  </div>
  {model && w && <><FinalLearnerReport report={model}/><div className="mx-auto mt-5 max-w-4xl space-y-4 print:hidden">
    {editable && <><h2 className="text-lg font-semibold">Teacher-selected remarks</h2><div className="grid gap-3 sm:grid-cols-2">{model.rows.map(r=><div key={r.subjectId} className="space-y-1"><Label htmlFor={`remark-${r.subjectId}`}>{r.subject}{savedApprovals.subjects.includes(r.subjectId) && !dirty && <Badge variant="secondary" className="ml-2">Approved</Badge>}</Label><Textarea id={`remark-${r.subjectId}`} value={draft.subjects[r.subjectId] ?? ""} disabled={busy} onChange={e=>changeSubject(r.subjectId,e.target.value)}/><Button size="sm" variant="ghost" disabled={busy || r.average==null} onClick={()=>{const suggestion=endTermCommentSuggestions(model.rows).subjects[r.subjectId];if(suggestion && (!draft.subjects[r.subjectId] || window.confirm("Replace this remark with the suggested text?")))changeSubject(r.subjectId,suggestion);}}><Sparkles className="mr-1 size-3"/>Use result-based suggestion</Button>{w.canManage && !!selectedSaved && !!(draft.subjects[r.subjectId] ?? "").trim() && !savedApprovals.subjects.includes(r.subjectId) && <Button size="sm" variant="ghost" disabled={busy || dirty} onClick={()=>runApproval("subject_remarks",[learnerId],`Approve the ${r.subject} remark`,r.subjectId)}><CheckCheck className="mr-1 size-3"/>Approve this remark</Button>}</div>)}</div>
     <div className="grid gap-3 sm:grid-cols-2">{([['teacher',"Class teacher's general remarks"],['head',"Headteacher's remarks"],['strengths',"Areas of strength"],['improvement',"Areas requiring improvement"]] as const).map(([key,label])=><div key={key} className="space-y-1"><Label htmlFor={`end-term-${key}`}>{label}{((key==="teacher" && savedApprovals.teacher) || (key==="head" && savedApprovals.head)) && !dirty && <Badge variant="secondary" className="ml-2">Approved</Badge>}</Label><Textarea id={`end-term-${key}`} value={draft[key]} disabled={busy || (key==='head' && !w.canManage)} onChange={e=>change(key,e.target.value)}/>{key!=='head' && <Button size="sm" variant="ghost" disabled={busy} onClick={()=>{const suggestion=endTermCommentSuggestions(model.rows)[key];if(suggestion && (!draft[key] || window.confirm("Replace this comment with the suggested text?")))change(key,suggestion);}}><Sparkles className="mr-1 size-3"/>Use result-based suggestion</Button>}</div>)}</div>
    </>}
    {editable && w.canManage && <div className="flex flex-wrap gap-2 border-t pt-3"><span className="w-full text-sm font-semibold">One-click approval for this learner</span><Button size="sm" variant="outline" disabled={busy} onClick={()=>approveAssessments(w.assessments.filter(a=>model.rows.some(r=>r.details.some(d=>d.id===a.id))),"Approve all subjects")}>Approve all subjects</Button><Button size="sm" variant="outline" disabled={busy || dirty || !selectedSaved} onClick={()=>runApproval("all_remarks",[learnerId],"Approve all remarks")}>Approve all remarks</Button><Button size="sm" variant="outline" disabled={busy || dirty || !selectedSaved} onClick={()=>runApproval("teacher_remark",[learnerId],"Approve the class teacher's remarks")}>Approve class teacher's remarks</Button><Button size="sm" variant="outline" disabled={busy || dirty || !selectedSaved} onClick={()=>runApproval("head_remark",[learnerId],"Approve the headteacher's remarks")}>Approve headteacher's remarks</Button>{(dirty || !selectedSaved) && <span className="w-full text-xs text-muted-foreground">Save the remarks as a draft first; then they can be approved.</span>}</div>}
    <div className="flex flex-wrap gap-2 border-t pt-3">{editable && <><Button disabled={busy || stale} variant="outline" onClick={()=>persist("draft")}><Save className="mr-2 size-4"/>Save draft</Button><Button disabled={busy || stale || !endTermCanFinalize(model)} onClick={()=>persist("submitted")}>Submit for approval</Button>{w.canManage && <Button disabled={busy || stale || !endTermCanFinalize(model)} onClick={()=>{if(window.confirm("Approve and finalize this reviewed end-term report?"))void persist("approved");}}><CheckCheck className="mr-2 size-4"/>Approve final report</Button>}</>}<Button disabled={busy} variant="outline" onClick={()=>persist("draft",false,true)}><RefreshCw className="mr-2 size-4"/>Regenerate new draft</Button><Button variant="outline" onClick={()=>printLatest()}><Printer className="mr-2 size-4"/>Print report</Button><Button disabled={busy} variant="outline" onClick={()=>exportPdf()}><Eye className="mr-2 size-4"/>Preview this learner's PDF</Button><Button disabled={busy} onClick={()=>exportPdf(false,false,true)}><Download className="mr-2 size-4"/>Download this learner's final report</Button></div>
  </div></>}
  {pdf && w && <div className="mt-4 space-y-3 print:hidden"><div className="flex flex-wrap items-center gap-2"><Button onClick={downloadFile}><Download className="mr-2 size-4"/>Download {fileName.endsWith(".zip") ? "ZIP":"PDF"}</Button>{!fileName.endsWith(".zip") && <Button variant="outline" asChild><a href={pdf} target="_blank" rel="noreferrer"><Eye className="mr-2 size-4"/>Open preview in a new tab</a></Button>}<span className="break-all text-sm text-muted-foreground">{fileName}</span></div>{fileName.endsWith(".zip") ? <p className="text-sm">The ZIP holds one PDF per learner.</p>:<iframe title="End-term report PDF preview" src={pdf} className="h-[550px] w-full border"/>}</div>}
  <AlertDialog open={!!confirm} onOpenChange={o=>{if(!o)setConfirm(null);}}><AlertDialogContent className="max-h-[85vh] overflow-y-auto"><AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription asChild><div className="space-y-1 text-sm">{confirm?.lines.map(l=><p key={l}>{l}</p>)}{!!confirm?.skipped.length && <details className="pt-1"><summary className="cursor-pointer font-medium">Skipped learners and reasons</summary><ul className="mt-1 max-h-48 overflow-y-auto text-xs">{confirm.skipped.map((x,i)=><li key={i}>{x.learner}: {x.reason}</li>)}</ul></details>}</div></AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={async e=>{e.preventDefault();const c=confirm;if(!c)return;setBusy(true);try{await c.run();setConfirm(null);}catch(err){toast.error(err instanceof Error ? err.message:"Approval could not be completed.");}finally{setBusy(false);}}}>Confirm approval</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </>;
}