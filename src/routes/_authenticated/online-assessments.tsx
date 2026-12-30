import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { generateOnlineExamQuestions } from "@/lib/online-assessment-ai.functions";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { brandTitle } from "@/lib/brand";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/online-assessments")({
  head: () => ({ meta: [{ title: brandTitle("Online Assessments") }] }),
  component: OnlineAssessments,
});

function OnlineAssessments() {
  const { school, userId } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const [assessmentId, setAssessmentId] = useState("");
  const [duration, setDuration] = useState("60");
  const [instructions, setInstructions] = useState("Read each question carefully. Submit before the time expires.");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState("Option A\nOption B\nOption C\nOption D");
  const [correct, setCorrect] = useState("0");
  const [points, setPoints] = useState("1");
  const [busy, setBusy] = useState(false);
  const [markInputs, setMarkInputs] = useState<Record<string, string>>({});
  const [curriculumEntryId, setCurriculumEntryId] = useState("");
  const [aiQuestionCount, setAiQuestionCount] = useState("10");
  const [aiDifficulty, setAiDifficulty] = useState("mixed");
  const [includeShortAnswer, setIncludeShortAnswer] = useState(true);
  const generateQuestions = useServerFn(generateOnlineExamQuestions);

  const { data, isLoading } = useQuery({
    queryKey: ["online-assessments-admin", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [a, e] = await Promise.all([
        supabase.from("assessments").select("id,title,kind,max_score,class_id,classes(grade,stream),subjects(name)").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("online_exams").select("id,assessment_id,status,duration_minutes,instructions,opens_at,closes_at,show_result").eq("school_id", sid!).order("created_at", { ascending: false }),
      ]);
      if (a.error) throw a.error;
      if (e.error) throw e.error;
      return { assessments: a.data ?? [], exams: e.data ?? [] };
    },
  });
  const { data: curriculumEntries = [] } = useQuery({
    queryKey: ["approved-exam-curriculum", sid],
    enabled: !!sid,
    queryFn: async () => {
      const { data: entries, error } = await supabase.from("cl_curriculum_entries").select("id,document_id,strand,sub_strand").eq("status", "approved");
      if (error) throw error;
      const { data: designs, error: designError } = await supabase.from("cl_documents").select("id,title,grade,learning_area").eq("doc_type", "curriculum_design");
      if (designError) throw designError;
      return (entries ?? []).map((entry) => ({ ...entry, design: (designs ?? []).find((d) => d.id === entry.document_id) })).filter((entry) => !!entry.design);
    },
  });
  const selected = data?.exams.find((e) => e.assessment_id === assessmentId) ?? null;
  const exam = selected ?? data?.exams.find((e) => e.id === assessmentId) ?? null;
  const currentExamId = exam?.id ?? "";

  const { data: questions = [] } = useQuery({
    queryKey: ["online-exam-questions", currentExamId],
    enabled: !!currentExamId,
    queryFn: async () => {
      const { data, error } = await supabase.from("online_exam_questions").select("id,question_text,question_type,options,points,sort_order,online_exam_answer_keys(correct_answer)").eq("exam_id", currentExamId).order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: attempts = [] } = useQuery({
    queryKey: ["online-exam-attempts", currentExamId],
    enabled: !!currentExamId,
    queryFn: async () => {
      const { data, error } = await supabase.from("online_exam_attempts")
        .select("id,status,score,max_score,started_at,submitted_at,learners(first_name,last_name,assessment_number)")
        .eq("exam_id", currentExamId).order("started_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: shortAnswers = [] } = useQuery({
    queryKey: ["online-exam-short-answers", currentExamId], enabled: !!currentExamId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("online_exam_answers")
        .select("id,answer,points_awarded,online_exam_questions!inner(question_text,question_type,points),online_exam_attempts!inner(exam_id,learners(first_name,last_name,assessment_number))")
        .eq("online_exam_attempts.exam_id", currentExamId).eq("online_exam_questions.question_type", "short_answer");
      if (error) throw error; return data ?? [];
    },
  });
  async function markShortAnswer(answerId: string, maximum: number) {
    const value = Number(markInputs[answerId]);
    if (!Number.isFinite(value) || value < 0 || value > maximum) { toast.error(`Enter a mark from 0 to ${maximum}.`); return; }
    const { error } = await (supabase as any).rpc("mark_online_exam_answer", { _answer: answerId, _points: value });
    if (error) toast.error(error.message);
    else { toast.success("Short answer marked and examination score updated."); await qc.invalidateQueries({ queryKey: ["online-exam-short-answers", currentExamId] }); await qc.invalidateQueries({ queryKey: ["online-exam-attempts", currentExamId] }); }
  }

  async function createExam() {
    if (!sid || !assessmentId) return;
    setBusy(true);
    const a = data?.assessments.find((x) => x.id === assessmentId);
    if (!a) { setBusy(false); return; }
    const { data: created, error } = await supabase.from("online_exams").insert({
      school_id: sid, assessment_id: assessmentId, duration_minutes: Number(duration),
      instructions, created_by: userId,
    }).select("id").single();
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Online examination created.");
    setAssessmentId(created.id);
    await qc.invalidateQueries({ queryKey: ["online-assessments-admin", sid] });
  }

  async function generateWithAi() {
    if (!sid || !exam || !curriculumEntryId) return;
    setBusy(true);
    try {
      const result = await generateQuestions({ data: { schoolId: sid, examId: exam.id, entryId: curriculumEntryId, questionCount: Number(aiQuestionCount), difficulty: aiDifficulty as "mixed" | "foundational" | "standard" | "challenging", includeShortAnswer } });
      if (!result.ok) toast.error(result.error);
      else { toast.success(`AI generated and saved ${result.count} questions. Review all questions and answer keys before publishing.`); await qc.invalidateQueries({ queryKey: ["online-exam-questions", currentExamId] }); }
    } catch (error) { toast.error(error instanceof Error ? error.message : "AI question generation failed."); }
    finally { setBusy(false); }
  }

  async function addQuestion() {
    if (!currentExamId || !question.trim()) return;
    const choices = options.split("\n").map((x) => x.trim()).filter(Boolean);
    if (choices.length < 2 || !choices[Number(correct)]) { toast.error("Add at least two options and select a valid correct option."); return; }
    setBusy(true);
    const { data: q, error } = await supabase.from("online_exam_questions").insert({
      exam_id: currentExamId, question_text: question.trim(), question_type: "single_choice",
      options: choices.map((label, index) => ({ value: String(index), label })),
      points: Number(points), sort_order: questions.length + 1,
    }).select("id").single();
    if (!error && q) {
      const key = await supabase.from("online_exam_answer_keys").insert({ question_id: q.id, correct_answer: String(correct) });
      if (key.error) { toast.error("Question saved but answer key failed: " + key.error.message); }
      else toast.success("Question added.");
    } else if (error) toast.error(error.message);
    setBusy(false);
    if (!error) { setQuestion(""); await qc.invalidateQueries({ queryKey: ["online-exam-questions", currentExamId] }); }
  }

  async function setStatus(status: "published" | "draft" | "closed") {
    if (!exam) return;
    if (status === "published" && questions.length === 0) { toast.error("Add at least one question before publishing."); return; }
    const { error } = await supabase.from("online_exams").update({ status, updated_at: new Date().toISOString() }).eq("id", exam.id);
    if (error) toast.error(error.message);
    else { toast.success(status === "published" ? "Examination published to eligible learner accounts." : "Examination status updated."); await qc.invalidateQueries({ queryKey: ["online-assessments-admin", sid] }); }
  }

  async function removeQuestion(id: string) {
    const { error } = await supabase.from("online_exam_questions").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Question removed."); await qc.invalidateQueries({ queryKey: ["online-exam-questions", currentExamId] }); }
  }

  if (!school) return <EmptyState>Choose a school first.</EmptyState>;
  return (
    <div className="space-y-5">
      <PageHeader title="Online Assessments" subtitle="Create timed multiple-choice examinations, publish them to linked learners and review automatically marked attempts." />
      <Card>
        <CardHeader><CardTitle className="text-base">Create an online examination</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2"><Label>Existing assessment</Label>
            <Select value={assessmentId} onValueChange={setAssessmentId}>
              <SelectTrigger><SelectValue placeholder="Choose an assessment and class" /></SelectTrigger>
              <SelectContent>{data?.assessments.filter((a) => !data.exams.some((e) => e.assessment_id === a.id)).map((a) => <SelectItem key={a.id} value={a.id}>{a.title} · {(a.classes as any)?.grade ?? "Class"} · {(a.subjects as any)?.name ?? "Learning area"}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Time allowed (minutes)</Label><Input type="number" min="1" max="600" value={duration} onChange={(e) => setDuration(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Instructions</Label><Textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} /></div>
          <div className="md:col-span-2"><Button onClick={createExam} disabled={busy || !assessmentId || Number(duration)<1}>Create examination</Button></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Examination workspace</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Select value={exam?.id ?? ""} onValueChange={setAssessmentId}>
            <SelectTrigger><SelectValue placeholder="Select an existing online examination" /></SelectTrigger>
            <SelectContent>{data?.exams.map((e) => { const a=data.assessments.find((x)=>x.id===e.assessment_id); return <SelectItem key={e.id} value={e.id}>{a?.title ?? "Online examination"} · {e.status}</SelectItem>; })}</SelectContent>
          </Select>
          {exam ? <>
            <div className="flex flex-wrap items-center gap-2"><Badge variant={exam.status==="published"?"default":"secondary"}>{exam.status}</Badge><span className="text-sm text-muted-foreground">{questions.length} questions · {exam.duration_minutes} minutes</span>
              <div className="ml-auto flex gap-2"><Button size="sm" variant="outline" onClick={()=>setStatus("draft")}>Unpublish</Button><Button size="sm" onClick={()=>setStatus("published")} disabled={!questions.length}>Publish</Button><Button size="sm" variant="destructive" onClick={()=>setStatus("closed")}>Close</Button></div>
            </div>
            <div className="grid gap-3 rounded-lg border border-violet-200 bg-violet-50/50 p-3">
              <div className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-violet-700" /><div><h3 className="font-semibold text-violet-950">AI Exam Assistant</h3><p className="text-xs text-muted-foreground">Generate questions from approved curriculum design entries.</p></div></div>
              <div className="space-y-1.5"><Label>Approved curriculum strand / sub-strand</Label>
                <Select value={curriculumEntryId} onValueChange={setCurriculumEntryId}><SelectTrigger><SelectValue placeholder="Select approved curriculum content" /></SelectTrigger><SelectContent>{curriculumEntries.filter((entry) => { const a=data?.assessments.find((item)=>item.id===exam.assessment_id); return entry.design?.grade?.toLowerCase()===String((a?.classes as any)?.grade??"").toLowerCase() && entry.design?.learning_area?.toLowerCase()===String((a?.subjects as any)?.name??"").toLowerCase(); }).map((entry)=><SelectItem key={entry.id} value={entry.id}>{entry.strand} · {entry.sub_strand}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5"><Label>Number of questions</Label><Input type="number" min="1" max="40" value={aiQuestionCount} onChange={(e)=>setAiQuestionCount(e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Difficulty</Label><Select value={aiDifficulty} onValueChange={setAiDifficulty}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mixed">Mixed</SelectItem><SelectItem value="foundational">Foundational</SelectItem><SelectItem value="standard">Standard</SelectItem><SelectItem value="challenging">Challenging</SelectItem></SelectContent></Select></div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeShortAnswer} onChange={(e)=>setIncludeShortAnswer(e.target.checked)} /> Include short-answer questions</label>
              </div>
              <Button onClick={generateWithAi} disabled={busy || exam.status!=="draft" || !curriculumEntryId || Number(aiQuestionCount)<1 || Number(aiQuestionCount)>40}><Sparkles className="mr-2 h-4 w-4" />{busy ? "Generating…" : "Generate questions with AI"}</Button>
              <p className="text-xs text-muted-foreground">AI questions are saved as drafts. Review wording, answers and marks before publishing. AI usage consumes school AI credits.</p>
            </div>
            <div className="grid gap-3 rounded-lg border p-3">
              <div className="space-y-1.5"><Label>Question</Label><Textarea value={question} onChange={(e)=>setQuestion(e.target.value)} placeholder="Enter the question..." /></div>
              <div className="space-y-1.5"><Label>Options (one per line)</Label><Textarea rows={4} value={options} onChange={(e)=>setOptions(e.target.value)} /></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5"><Label>Correct option</Label><Select value={correct} onValueChange={setCorrect}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{options.split("\n").map((o,i)=>o.trim()?<SelectItem key={i} value={String(i)}>{String.fromCharCode(65+i)} · {o}</SelectItem>:null)}</SelectContent></Select></div>
                <div className="space-y-1.5"><Label>Points</Label><Input type="number" min="0.1" step="0.1" value={points} onChange={(e)=>setPoints(e.target.value)} /></div>
              </div>
              <Button onClick={addQuestion} disabled={busy || exam.status!=="draft" || !question.trim()}>Add question</Button>
              {exam.status!=="draft" && <p className="text-xs text-muted-foreground">Unpublish the examination before editing its questions.</p>}
            </div>
            <div className="space-y-2">{questions.map((q,i)=><div key={q.id} className="flex items-start gap-3 rounded-lg border p-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{i+1}. {q.question_text}</p><p className="mt-1 text-xs text-muted-foreground">{(q.options as {label:string}[]).map(o=>o.label).join(" · ")} · {q.points} point(s)</p></div><Button size="sm" variant="ghost" onClick={()=>removeQuestion(q.id)} disabled={exam.status!=="draft"}>Remove</Button></div>)}</div>
            <div className="space-y-2 border-t pt-4">
              <h3 className="font-semibold">Short-answer marking</h3>
              {!shortAnswers.length ? <p className="text-sm text-muted-foreground">No short-answer responses submitted yet.</p> : shortAnswers.map((item: any) => { const q=item.online_exam_questions; const learner=item.online_exam_attempts?.learners; return <div key={item.id} className="space-y-2 rounded-lg border p-3"><p className="text-xs text-muted-foreground">{learner?.first_name} {learner?.last_name} · {learner?.assessment_number}</p><p className="text-sm font-medium">{q?.question_text}</p><p className="whitespace-pre-wrap rounded bg-muted/40 p-2 text-sm">{typeof item.answer==="string" ? item.answer : JSON.stringify(item.answer)}</p><div className="flex flex-wrap items-end gap-2"><div className="w-28 space-y-1"><Label className="text-xs">Mark / {q?.points}</Label><Input type="number" min="0" max={q?.points} step="0.5" value={markInputs[item.id] ?? String(item.points_awarded ?? 0)} onChange={(e)=>setMarkInputs(v=>({...v,[item.id]:e.target.value}))}/></div><Button size="sm" onClick={()=>markShortAnswer(item.id,Number(q?.points??0))}>Save mark</Button><span className="text-xs text-muted-foreground">Current: {item.points_awarded}/{q?.points}</span></div></div>; })}
            </div>
            <div className="space-y-2 border-t pt-4">
              <h3 className="font-semibold">Learner submissions</h3>
              {!attempts.length ? <p className="text-sm text-muted-foreground">No learner has started this examination yet.</p> : attempts.map((a) => <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm"><div className="min-w-0 flex-1"><p className="font-medium">{(a.learners as any)?.first_name} {(a.learners as any)?.last_name}</p><p className="text-xs text-muted-foreground">Assessment No. {(a.learners as any)?.assessment_number} · {a.submitted_at ? new Date(a.submitted_at).toLocaleString() : "In progress"}</p></div><Badge variant={a.status==="submitted"?"default":"secondary"}>{a.status}</Badge><span className="font-semibold tabular-nums">{a.score==null ? "—" : `${a.score} / ${a.max_score}`}</span></div>)}
            </div>
          </> : <EmptyState>Select an examination to manage its questions.</EmptyState>}
        </CardContent>
      </Card>
      {isLoading && <p className="text-sm text-muted-foreground">Loading assessments…</p>}
    </div>
  );
}
