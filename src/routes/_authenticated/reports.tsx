import { MeritInsights } from "@/routes/-merit-insights";
import { examKey, examResults, type ExamAssessment, type ExamMark } from "@/lib/merit-analysis";
import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { BrandAttribution } from "@/components/brand-identity";
import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, Save, Send, CheckCheck, Download, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { summarizeSubjects } from "@/lib/report-summary";
import { abbrFor, bandFor, bandForAvpl, buildMerit, headRemarkFor } from "@/lib/kjsea";
import { streamMatches } from "@/lib/class-match";
import { subjectComment, overallComment } from "@/lib/report-comments";
import { weightedGuidance, PATHWAYS, pathwayRawScores, scorePathways, suggestedPathways, latestCareerResult, questionsFor, type CareerQuestion } from "@/lib/career-guidance";
import { CombinedReportCards } from "@/components/combined-report-cards";
import { WeightedGuidanceTable } from "@/components/weighted-guidance-table";
import { FinalLearnerReport } from "@/routes/-final-learner-report";
import { finalReportResults, reportSchoolDetails, schoolLogoPathAllowed, type FinalReportModel } from "@/lib/final-report";
import { finalReportsPdf } from "@/lib/final-report-pdf";
import { Input } from "@/components/ui/input";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [
    { title: brandTitle("Final Learner Reports") },
    { name: "description", content: "Preview school-branded final learner reports with recorded assessment results, remarks and printable PDFs." },
    { property: "og:title", content: brandTitle("Final Learner Reports") },
    { property: "og:description", content: "Term results and school-approved CBC learner reports." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Reports,
});

function Reports() {
  const { school, canManage, isSystemAdmin } = useSchool();
  const canEdit = canManage || isSystemAdmin;
  const qc = useQueryClient();
  const sid = school?.id;
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const [learnerId, setLearnerId] = useState("");
  const [teacherComment, setTeacherComment] = useState("");
  const [headComment, setHeadComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [exam, setExam] = useState("");
  const [previousExam, setPreviousExam] = useState("");
  const [view, setView] = useState<"form" | "merit">("form");
  useEffect(() => { setTermId(""); setClassId(""); setLearnerId(""); setExam(""); setPreviousExam(""); }, [sid]);
  const { data: base, error: baseError } = useQuery({
    queryKey: ["report-base", sid], enabled: !!sid,
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");
      const [t, c, s, teachers, assignments, printSettings] = await Promise.all([
        supabase.from("academic_terms").select("*").eq("school_id", sid).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("classes").select("*").eq("school_id", sid).order("grade"),
        supabase.from("subjects").select("*").eq("school_id", sid).order("name"),
        supabase.from("teachers").select("id,first_name,last_name").eq("school_id", sid),
        supabase.from("subject_assignments").select("class_id,subject_id,teacher_id").eq("school_id", sid),
        supabase.from("school_print_settings").select("*").eq("school_id", sid).maybeSingle(),
      ]);
      for (const result of [t, c, s, teachers, assignments, printSettings]) if (result.error) throw result.error;
      let logoUrl: string | null = null;
      if (schoolLogoPathAllowed(sid, printSettings.data?.logo_path ?? null) && printSettings.data?.logo_path) {
        const signed = await supabase.storage.from("school_assets").createSignedUrl(printSettings.data.logo_path,3600);
        if(signed.error) throw signed.error; logoUrl=signed.data.signedUrl;
      }
      return { terms: t.data ?? [], classes: c.data ?? [], subjects: s.data ?? [], teachers:teachers.data ?? [], assignments:assignments.data ?? [], logoUrl };
    },
  });
  useEffect(() => { if (base && !termId) setTermId(base.terms.find((t) => t.is_current)?.id ?? base.terms[0]?.id ?? ""); }, [base, termId]);
  const selectedGrade = classId.startsWith("grade:") ? classId.slice(6) : "";
  const selectedClasses = base?.classes.filter(c => selectedGrade ? c.grade === selectedGrade : c.id === classId) ?? [];
  const klass = selectedGrade ? {id:classId,grade:selectedGrade,stream:"",class_teacher_id:null} : selectedClasses[0];
  const { data, error, isFetching } = useQuery({
    queryKey: ["report-data", sid, termId, classId], enabled: !!sid && !!termId && !!klass,
    queryFn: async () => {
      if (!sid || !klass) throw new Error("Choose a class first.");
      const [l, a, r] = await Promise.all([
        supabase.from("learners").select("id, first_name, last_name, admission_number, assessment_number, grade, stream").eq("school_id", sid).eq("grade", klass.grade).eq("status", "active").order("last_name"),
        supabase.from("assessments").select("*").eq("school_id", sid).eq("term_id", termId).in("class_id", selectedClasses.map(c=>c.id)),
        supabase.from("report_cards").select("*").eq("school_id", sid).eq("term_id", termId),
      ]);
      for (const result of [l, a, r]) if (result.error) throw result.error;
      const marks: {learner_id:string;assessment_id:string;score:number|null}[] = [];
      const ids=(a.data ?? []).map(x=>x.id);
      for(let i=0;i<ids.length;i+=50) for(let from=0;;from+=1000){
        const page=await supabase.from("assessment_marks").select("learner_id,assessment_id,score").eq("school_id",sid).in("assessment_id",ids.slice(i,i+50)).order("id").range(from,from+999);
        if(page.error) throw page.error; marks.push(...(page.data ?? [])); if(!page.data || page.data.length<1000)break;
      }
      return { learners: (l.data ?? []).filter((x) => selectedGrade || streamMatches(x.stream, klass.stream)), assessments: a.data ?? [], marks, reports: r.data ?? [] };
    },
  });
  const performance = usePerformanceSettings(sid);
  const bands = performance.forGrade(klass?.grade ?? "");
  const { data: examData, error: examError } = useQuery({
    queryKey: ["merit-exams", sid], enabled: !!sid && view === "merit",
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school.");
      const assessments: ExamAssessment[] = [], marks: ExamMark[] = [];
      const learners: {id:string;first_name:string;last_name:string;assessment_number:string | null;grade:string;stream:string}[] = [];
      for (let from=0;;from+=1000) {
        const {data,error}=await supabase.from("assessments").select("id,class_id,subject_id,title,kind,term_id,max_score,created_at").eq("school_id",sid).order("id").range(from,from+999);
        if(error) throw error; assessments.push(...(data??[])); if(!data||data.length<1000) break;
      }
      for (let from=0;;from+=1000) {
        const {data,error}=await supabase.from("assessment_marks").select("learner_id,assessment_id,score").eq("school_id",sid).order("id").range(from,from+999);
        if(error) throw error; marks.push(...(data??[])); if(!data||data.length<1000) break;
      }
      for (let from=0;;from+=1000) {
        const {data,error}=await supabase.from("learners").select("id,first_name,last_name,assessment_number,grade,stream").eq("school_id",sid).eq("status","active").order("id").range(from,from+999);
        if(error) throw error; learners.push(...(data??[])); if(!data||data.length<1000) break;
      }
      return {assessments,marks,learners};
    },
  });
  const exams=[...new Map((examData?.assessments??[]).filter((a)=>a.class_id===classId).sort((a,b)=>b.created_at.localeCompare(a.created_at)).map((a)=>[examKey(a),a])).values()];
  const latestExam=exams.find((a)=>a.term_id===termId);
  const currentExam=exam || (latestExam ? examKey(latestExam) : "");
  const currentIndex=exams.findIndex((a)=>examKey(a)===currentExam);
  const priorExam=exams[currentIndex+1];
  const previousKey=previousExam || (priorExam ? examKey(priorExam) : "");
  const examLearners=(examData?.learners??[]).flatMap((l)=>{const c=base?.classes.find((c)=>c.grade===l.grade && streamMatches(c.stream,l.stream));return c?[{id:l.id,classId:c.id,name:`${l.first_name} ${l.last_name}`}]:[];});
  const schoolExamResults=examResults(examData?.assessments??[],examData?.marks??[],examLearners,currentExam);
  const currentResults=schoolExamResults.filter((r)=>r.classId===classId);
  const previousResults=examResults(examData?.assessments??[],examData?.marks??[],examLearners,previousKey).filter((r)=>r.classId===classId);
  const selectedExam=exams.find((a)=>examKey(a)===currentExam);
  const displayedAssessments=view==="merit" ? (examData?.assessments??[]).filter((a)=>a.class_id===classId && examKey(a)===currentExam) : data?.assessments??[];
  const displayedMarks=view==="merit" ? examData?.marks??[] : data?.marks??[];
  const displayedLearners=view==="merit" ? (examData?.learners??[]).filter((l)=>klass && l.grade===klass.grade && streamMatches(l.stream,klass.stream)) : data?.learners??[];
  const learner = data?.learners.find((l) => l.id === learnerId);
  const report = learner ? data?.reports.find((r) => r.learner_id === learner.id) : undefined;
  useEffect(() => { setTeacherComment(report?.teacher_comment ?? ""); setHeadComment(report?.head_comment ?? ""); }, [learnerId, report]);
  const term = base?.terms.find((t) => t.id === termId);
  const learnerClass = base?.classes.find(c=>c.grade===learner?.grade && streamMatches(learner?.stream,c.stream));
  const learnerAssessments = (data?.assessments ?? []).filter(a=>a.class_id===learnerClass?.id);
  const summary = summarizeSubjects(learnerAssessments, data?.marks.filter((m) => m.learner_id === learnerId) ?? [], bands);
  const locked = report?.status === "approved";
  const subjectCols = (base?.subjects ?? []).filter((x) => x.active && (!klass || !x.grades?.length || x.grades.includes(klass.grade)) && displayedAssessments.some((a) => a.subject_id === x.id));
  const merit = buildMerit(displayedLearners.map((l) => {
    const sums = summarizeSubjects(displayedAssessments, displayedMarks.filter((m) => m.learner_id === l.id), bands);
    return { learnerId: l.id, scores: Object.fromEntries(sums.map((x) => [x.subjectId, Math.round(x.percentage)])) };
  }), bands).filter((r) => Object.keys(r.scores).length);
  const myMerit = merit.find((r) => r.learnerId === learnerId);
  const autoHead = headRemarkFor(myMerit?.scores, bands);
  const headManual = headComment.trim() !== "" && headComment.trim() !== autoHead.text;
  const schoolCode = (school as { school_code?: string } | null)?.school_code ?? "";
  const abbr = abbrFor;

  // Career assessment results for the selected learner (same school only).
  const { data: career } = useQuery({
    queryKey: ["report-career", sid, learnerId, termId],
    enabled: !!sid && !!learnerId && !!termId && view === "form",
    queryFn: async () => {
      if(!sid) throw new Error("Choose a school.");
      const [res, resp, qs, st] = await Promise.all([
        supabase.from("career_assessment_results").select("*").eq("school_id", sid).eq("learner_id", learnerId),
        supabase.from("career_responses").select("question_id, answer, updated_at").eq("learner_id", learnerId).eq("term_id", termId),
        supabase.from("career_questions").select("*").eq("school_id", sid).eq("active", true),
        supabase.from("career_settings").select("*").eq("school_id", sid).maybeSingle(),
      ]);
      for (const r of [res, resp, qs]) if (r.error) throw r.error;
      return { results: res.data ?? [], responses: resp.data ?? [], questions: (qs.data ?? []) as CareerQuestion[], settings: st.data };
    },
  });

  // Normalised career view: prefer a saved result for this term, then the latest
  // completed saved result from any term, then a live calculation from this term's
  // answers using the existing scoring logic. Null = not yet completed.
  const careerView = useMemo(() => {
    if (!career || !learner || !term) return null;
    const saved = latestCareerResult(career.results.filter((r) => r.term_id === termId)) ?? latestCareerResult(career.results);
    if (saved) {
      const cells = [
        { pathway: "STEM", raw: saved.stem_raw, max: saved.stem_max, pct: saved.stem_pct != null ? Number(saved.stem_pct) : null },
        { pathway: "Social Sciences", raw: saved.social_raw, max: saved.social_max, pct: saved.social_pct != null ? Number(saved.social_pct) : null },
        { pathway: "Arts & Sports", raw: saved.arts_raw, max: saved.arts_max, pct: saved.arts_pct != null ? Number(saved.arts_pct) : null },
      ];
      const order = [...cells].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
      const savedTerm = base?.terms.find((t) => t.id === saved.term_id);
      return {
        cells: cells.map((c) => { const i = order.findIndex((o) => o.pathway === c.pathway); return { ...c, rank: c.pct != null ? i + 1 : null }; }),
        recommended: saved.recommended_pathway, secondary: saved.secondary_pathway, note: saved.guidance_note,
        when: saved.completed_at, termLabel: savedTerm ? `${savedTerm.year} · Term ${savedTerm.term}` : "another term",
      };
    }
    if (!career.responses.length) return null;
    const qs = questionsFor(career.questions, learner.grade, term.term);
    const raws = pathwayRawScores(qs, career.responses);
    const scores = scorePathways({ questions: qs, responses: career.responses, academicByPathway: {}, academicWeight: career.settings?.academic_weight ?? 40, interestWeight: career.settings?.interest_weight ?? 60 });
    const ranked = suggestedPathways(scores);
    const when = career.responses.reduce((l, r) => (r.updated_at > l ? r.updated_at : l), career.responses[0]?.updated_at ?? "");
    const labels = ["STEM", "Social Sciences", "Arts & Sports"];
    return {
      cells: raws.map((r, i) => ({ pathway: labels[i] ?? "", raw: r.answered ? r.raw : null, max: r.max || null, pct: r.percent, rank: ranked.findIndex((x) => x.pathway === r.pathway) + 1 || null })),
      recommended: ranked[0]?.pathway ?? null, secondary: ranked[1]?.pathway ?? null,
      note: ranked.length ? "Suggested from this term's questionnaire answers using the school-configured guidance model." : null,
      when, termLabel: `${term.year} · Term ${term.term}`,
    };
  }, [career, learner, term, termId, base]);
  function exportCsv() {
    const head = ["LEARNER NAME", "ASSESSMENT NO", ...subjectCols.flatMap((x) => [abbr(x.name, x.code), abbr(x.name, x.code) + " PL"]), "TOT", "AVPL", "POS"];
    const lines = merit.map((r) => { const l = displayedLearners.find((x) => x.id === r.learnerId); return [`${l?.first_name} ${l?.last_name}`, l?.assessment_number, ...subjectCols.flatMap((x) => { const v = r.scores[x.id]; return v == null ? ["", ""] : [String(v), String(bandFor(v, bands).pl)]; }), r.total, bandForAvpl(r.avpl, bands).code, r.position]; });
    const csv = [head, ...lines].map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = `Merit_List_${schoolCode}_${klass?.grade}_Term_${term?.term}_${term?.year}.csv`; a.click();
  }

  async function save(status: "draft" | "submitted" | "approved") {
    if (!sid || !learner || busy) return;
    if (status !== "draft" && !summary.length) { toast.error("Enter assessment marks before submitting a report."); return; }
    setBusy(true);
    try {
      const values = { teacher_comment: teacherComment.trim() || null, ...(canEdit ? { head_comment: headManual ? headComment.trim() : null } : {}), status };
      const result = report
        ? await supabase.from("report_cards").update(values).eq("id", report.id).eq("school_id", sid).select().single()
        : await supabase.from("report_cards").insert({ ...values, school_id: sid, learner_id: learner.id, term_id: termId }).select().single();
      if (result.error) throw result.error;
      await Promise.all([qc.invalidateQueries({ queryKey: ["report-data", sid] }), qc.invalidateQueries({ queryKey: ["stats", sid] })]);
      toast.success(status === "approved" ? "Report approved" : status === "submitted" ? "Report submitted for approval" : "Draft saved");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save this report."); }
    finally { setBusy(false); }
  }


  function makeReport(l: NonNullable<typeof data>["learners"][number], useEdits=false): FinalReportModel {
    const c=base?.classes.find(c=>c.grade===l.grade && streamMatches(l.stream,c.stream));
    const teacherName=(id:string|null|undefined)=>{const t=base?.teachers.find(t=>t.id===id);return t ? `${t.first_name} ${t.last_name}`:"";};
    const record=data?.reports.find(r=>r.learner_id===l.id);
    const details=reportSchoolDetails(school?.profile ?? null);
    const assessments=(data?.assessments ?? []).filter(a=>a.class_id===c?.id);
    const subjects=(base?.subjects ?? []).filter(s=>s.active && (!s.grades.length || s.grades.includes(l.grade)));
    const result=finalReportResults(assessments,(data?.marks ?? []).filter(m=>m.learner_id===l.id),subjects,performance.forGrade(l.grade),id=>teacherName(base?.assignments.find(a=>a.class_id===c?.id && a.subject_id===id)?.teacher_id));
    return {...result,schoolName:school?.name ?? "",schoolCode,logoUrl:base?.logoUrl ?? null,contacts:details.contacts,headTeacher:details.headTeacher,learnerName:`${l.first_name} ${l.last_name}`,number:l.assessment_number || l.admission_number || "—",grade:l.grade,stream:l.stream,classTeacher:teacherName(c?.class_teacher_id),term:term?.term ?? 0,year:term?.year ?? 0,status:record?.status ?? "draft",date:record?.approved_at ? new Date(record.approved_at).toLocaleDateString("en-GB"):"",closingDate:term?.end_date ? new Date(term.end_date).toLocaleDateString("en-GB"):"",teacherComment:useEdits ? teacherComment:record?.teacher_comment ?? "",headComment:useEdits ? (headManual ? headComment:autoHead.code ? autoHead.text:"") : record?.head_comment ?? "",bands:performance.forGrade(l.grade)};
  }
  async function downloadIndividual() {
    if(!learner || busy)return;setBusy(true);
    try {const blob=await finalReportsPdf([makeReport(learner,true)]);const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`Final_Report_${learner.assessment_number || learner.id}_${term?.year}_Term_${term?.term}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){toast.error(e instanceof Error ? e.message:"Could not export report.");}finally{setBusy(false);}
  }
  async function uploadLogo(file:File){
    if(!sid || !canEdit)return;
    if(!["image/png","image/jpeg"].includes(file.type) || file.size>2*1024*1024){toast.error("Choose a PNG or JPG logo under 2 MB.");return;}
    setBusy(true);try{const path=`${sid}/logo-${Date.now()}.${file.type==="image/png"?"png":"jpg"}`;const uploaded=await supabase.storage.from("school_assets").upload(path,file,{contentType:file.type});if(uploaded.error)throw uploaded.error;const saved=await supabase.from("school_print_settings").upsert({school_id:sid,logo_path:path,show_logo:true,updated_at:new Date().toISOString()});if(saved.error)throw saved.error;await Promise.all([qc.invalidateQueries({queryKey:["report-base",sid]}),qc.invalidateQueries({queryKey:["tt-logo",sid]}),qc.invalidateQueries({queryKey:["print-settings",sid]})]);toast.success("School logo saved.");}catch(e){toast.error(e instanceof Error?e.message:"Could not save logo.");}finally{setBusy(false);}
  }
  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  if (baseError || error || performance.error) return <EmptyState>Could not load report cards. <Button variant="outline" onClick={() => qc.invalidateQueries({ queryKey: ["report-data"] })}>Retry</Button></EmptyState>;
  return <>
    <div className="print:hidden"><PageHeader title="Final Learner Reports" subtitle={`${school.name} · Term reports`} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-center">
        <div className="flex rounded-md border p-1 sm:col-span-2 lg:col-span-1"><Button size="sm" variant={view === "form" ? "default" : "ghost"} onClick={() => setView("form")}>Report form</Button><Button size="sm" variant={view === "merit" ? "default" : "ghost"} onClick={() => setView("merit")}>Merit list</Button></div>
        <Select value={termId} onValueChange={(v) => { setTermId(v); setLearnerId(""); setExam(""); setPreviousExam(""); }}><SelectTrigger className="h-9 w-full lg:w-44" aria-label="Report term"><SelectValue placeholder="Choose term" /></SelectTrigger><SelectContent>{base?.terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent></Select>
        <Select value={classId} onValueChange={(v) => { setClassId(v); setLearnerId(""); setExam(""); setPreviousExam(""); }}><SelectTrigger className="h-9 w-full lg:w-52" aria-label="Report class"><SelectValue placeholder="Choose class" /></SelectTrigger><SelectContent>{view === "form" && [...new Set(base?.classes.map(c=>c.grade))].map(grade=><SelectItem key={grade} value={`grade:${grade}`}>{grade} · All streams</SelectItem>)}{base?.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.grade} · {c.stream}</SelectItem>)}</SelectContent></Select>
        <Select value={learnerId} onValueChange={setLearnerId} disabled={!data?.learners.length || view === "merit"}><SelectTrigger className="h-9 w-full sm:col-span-2 lg:w-64" aria-label="Report learner"><SelectValue placeholder="Choose learner" /></SelectTrigger><SelectContent>{data?.learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name} · {data.reports.find((r) => r.learner_id === l.id)?.status ?? "Not started"}</SelectItem>)}</SelectContent></Select>
        {view==="merit" && <><Select value={currentExam} onValueChange={setExam}><SelectTrigger className="w-full lg:w-64" aria-label="Current exam"><SelectValue placeholder="Current exam" /></SelectTrigger><SelectContent>{exams.filter((a)=>a.term_id===termId).map((a)=><SelectItem key={examKey(a)} value={examKey(a)}>{a.title} · {a.kind}</SelectItem>)}</SelectContent></Select><Select value={previousKey || "none"} onValueChange={setPreviousExam}><SelectTrigger className="w-full lg:w-64" aria-label="Previous exam"><SelectValue placeholder="Previous exam" /></SelectTrigger><SelectContent><SelectItem value="none">No previous exam</SelectItem>{exams.filter((a)=>examKey(a)!==currentExam).map((a)=><SelectItem key={examKey(a)} value={examKey(a)}>{a.title} · {base?.terms.find((t)=>t.id===a.term_id)?.year} Term {base?.terms.find((t)=>t.id===a.term_id)?.term}</SelectItem>)}</SelectContent></Select></>}
      </div>
    </div>
    {sid && klass && data && view === "form" && <CombinedReportCards key={`${sid}:${termId}:${classId}`} models={data.learners.map(l=>makeReport(l,l.id===learnerId))} grade={klass.grade} stream={klass.stream} />}
    {!base || performance.isPending ? <EmptyState>Loading…</EmptyState> : !base.terms.length ? <EmptyState>Add an academic term first. <Button variant="outline" asChild><Link to="/academics">Add terms</Link></Button> <Button variant="outline" asChild><Link to="/assessments">Enter / scan exam marks</Link></Button></EmptyState> : !klass ? <EmptyState>Choose a class. <Button variant="outline" asChild><Link to="/classes">Add classes</Link></Button></EmptyState> : view === "merit" && examError ? <EmptyState>Could not load exam scores. <Button variant="outline" onClick={() => qc.invalidateQueries({queryKey:["merit-exams",sid]})}>Retry</Button></EmptyState> : view === "merit" && !examData ? <EmptyState>Loading exam scores…</EmptyState> : isFetching && !data ? <EmptyState>Loading reports…</EmptyState> : !(view==="merit"?displayedLearners.length:data?.learners.length) ? <EmptyState>No active learners in this class.</EmptyState> : view === "merit" ? <article className="merit-print w-full space-y-2 font-serif" style={{ "--merit-rows": Math.max(merit.length + 2, 3) } as CSSProperties}>
      <div className="text-center"><h2 className="text-lg font-bold uppercase">School Merit List</h2><p className="font-bold uppercase">{school.name}</p><p className="text-sm">School ID: {schoolCode}</p><p className="text-sm">{klass.grade} | Stream: {klass.stream?.trim() || "None"} | Term {term?.term} | Year {term?.year} | Exam: {selectedExam?.title ?? "Not selected"}</p></div>
      {!merit.length ? <EmptyState>No recorded marks for this class this term.</EmptyState> : <div className="overflow-x-auto"><table className="merit-table w-full border-collapse text-xs"><thead><tr><th className="border border-foreground px-2 py-1 text-left">LEARNER NAME</th><th className="border border-foreground px-2 py-1">ASSESSMENT NO</th>{subjectCols.map((x) => <Fragment key={x.id}><th className="border border-foreground px-2 py-1">{abbr(x.name, x.code)}</th><th className="border border-foreground px-2 py-1">{abbr(x.name, x.code)} PL</th></Fragment>)}<th className="border border-foreground px-2 py-1">TOT</th><th className="border border-foreground px-2 py-1">AVPL</th><th className="border border-foreground px-2 py-1">POS</th></tr></thead>
      <tbody>{merit.map((r) => { const l = displayedLearners.find((x) => x.id === r.learnerId); return <tr key={r.learnerId}><td className="border border-foreground px-2 py-1 font-semibold uppercase">{l?.first_name} {l?.last_name}</td><td className="border border-foreground px-2 py-1 text-center tabular-nums">{l?.assessment_number ?? "–"}</td>{subjectCols.map((x) => <Fragment key={x.id}><td className="border border-foreground px-2 py-1 text-center tabular-nums">{r.scores[x.id] ?? "–"}</td><td className="border border-foreground px-2 py-1 text-center tabular-nums">{(() => { const v = r.scores[x.id]; return v == null ? "–" : bandFor(v, bands).pl; })()}</td></Fragment>)}<td className="border border-foreground px-2 py-1 text-center font-semibold tabular-nums">{r.total}</td><td className="border border-foreground px-2 py-1 text-center">{bandForAvpl(r.avpl, bands).code}</td><td className="border border-foreground px-2 py-1 text-center font-semibold">{r.position}</td></tr>; })}</tbody></table></div>}
      <p className="text-xs text-muted-foreground print:hidden">Scores are each learning area's recorded marks as a percentage. Missing marks show “–” and are not counted as zero. Position ranks by total; equal totals share a position.</p>
      <div className="flex flex-wrap gap-3 print:hidden"><Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Download PDF</Button><Button variant="outline" onClick={exportCsv} disabled={!merit.length}><Download className="mr-2 h-4 w-4" />Export CSV</Button></div>
      {examError && <p role="alert" className="text-destructive print:hidden">Could not load exam analysis. Please retry.</p>}
      <MeritInsights current={currentResults} previous={previousResults} schoolResults={schoolExamResults} classId={classId} classSize={displayedLearners.length} classes={base.classes} subjects={Object.fromEntries(base.subjects.map((s)=>[s.id,s.name]))} bands={bands} />
      <p className="text-xs text-muted-foreground print:hidden">Printing includes the full merit table. Large classes continue onto additional pages rather than using unreadable text; analysis stays on screen.</p>
      <BrandAttribution />
    </article> : !learner ? <EmptyState>Choose a learner.</EmptyState> : <div className="report-form-print mx-auto max-w-4xl space-y-3">
      <FinalLearnerReport report={makeReport(learner,true)} />
      <div className="print:hidden">
      {!base.logoUrl && canEdit && <div className="my-3"><Label htmlFor="report-logo">Upload official school logo</Label><Input id="report-logo" type="file" accept="image/png,image/jpeg" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void uploadLogo(f);}} /></div>}
      <div><p className="mb-1 text-xs font-bold uppercase">Career Assessment &amp; Guidance</p>
        {!careerView ? (
          <p className="border border-foreground px-2 py-2 text-xs">Career assessment not yet completed.</p>
        ) : (
          <WeightedGuidanceTable g={weightedGuidance(myMerit && Object.keys(myMerit.scores).length ? Math.round((myMerit.total / Object.keys(myMerit.scores).length) * 10) / 10 : null, Object.fromEntries(PATHWAYS.map((p, i) => [p, careerView.cells[i]?.pct ?? null])))} meta={`Career assessment: ${careerView.termLabel}${careerView.when ? ` · completed ${new Date(careerView.when).toLocaleDateString()}` : ""}`} />
        )}
      </div>
      <div className="grid gap-3">
        <div className="space-y-1"><div className="flex items-center justify-between"><Label htmlFor="teacher-comment">Class teacher’s remarks</Label>{!locked && <Button type="button" variant="ghost" size="sm" className="h-7 text-xs print:hidden" onClick={() => {
          const suggestion = overallComment(summary, new Map((base?.subjects ?? []).map((s) => [s.id, s.name])), bands);
          if (!suggestion) { toast.warning("No recorded marks yet — cannot suggest a comment."); return; }
          if (teacherComment.trim() && !window.confirm("Replace the current facilitator remarks with the suggested comment?")) return;
          setTeacherComment(suggestion);
        }}><Sparkles className="mr-1 h-3 w-3" />Suggest remarks</Button>}</div><Textarea id="teacher-comment" value={teacherComment} onChange={(e) => setTeacherComment(e.target.value)} disabled={locked || busy} className="min-h-20 print:hidden" /><p className="hidden whitespace-pre-wrap print:block">{teacherComment || "—"}</p></div>
      </div>
      <section className="report-signoff space-y-3 break-inside-avoid print:break-inside-avoid">
        <div className="space-y-1 border border-foreground p-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><Label htmlFor="head-comment" className="text-xs font-bold uppercase">Head Teacher’s Remarks</Label>
            <span className="text-[10px] italic">{headManual ? "Edited by head teacher" : autoHead.code ? `Auto-generated from overall level ${autoHead.code} (school-configured wording)` : "Auto-generated"}</span></div>
          <Textarea id="head-comment" value={headManual ? headComment : autoHead.text} onChange={(e) => setHeadComment(e.target.value)} disabled={!canEdit || locked || busy} className="min-h-16 print:hidden" />
          {headManual && canEdit && !locked && <Button type="button" variant="ghost" size="sm" className="h-7 text-xs print:hidden" onClick={() => setHeadComment("")}>Use generated remark</Button>}
          <p className="hidden whitespace-pre-wrap text-xs print:block">{headManual ? headComment : autoHead.text}</p>
        </div>
      </section>
      {locked && <p className="text-sm text-muted-foreground">Approved {report?.approved_at ? new Date(report.approved_at).toLocaleDateString() : ""}</p>}
      <div className="flex flex-wrap gap-2 border-t pt-3 print:hidden">
        {!locked && <><Button variant="outline" disabled={busy} onClick={() => save("draft")}><Save className="mr-2 h-4 w-4" />Save draft</Button><Button disabled={busy || !summary.length} onClick={() => save("submitted")}><Send className="mr-2 h-4 w-4" />Submit for approval</Button>{canEdit && report?.status === "submitted" && <Button disabled={busy} onClick={() => save("approved")}><CheckCheck className="mr-2 h-4 w-4" />Approve report</Button>}</>}
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print report</Button><Button variant="outline" disabled={busy} onClick={downloadIndividual}><Download className="mr-2 h-4 w-4" />Download PDF</Button><Button variant="outline" onClick={()=>qc.invalidateQueries({queryKey:["report-data",sid]})}>Refresh results</Button>
      </div>
      </div>
    </div>}
  </>;
}