import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, Save, Send, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { summarizeSubjects } from "@/lib/report-summary";
import { LEVELS } from "@/lib/cbc";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [
    { title: "CBC Report Cards — ElimLink" },
    { name: "description", content: "Review term learning-area results, write comments, submit and approve CBC report cards." },
    { property: "og:title", content: "CBC Report Cards — ElimLink" },
    { property: "og:description", content: "Term results and school-approved CBC learner reports." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Reports,
});

function Reports() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const [learnerId, setLearnerId] = useState("");
  const [teacherComment, setTeacherComment] = useState("");
  const [headComment, setHeadComment] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setTermId(""); setClassId(""); setLearnerId(""); }, [sid]);
  const { data: base, error: baseError } = useQuery({
    queryKey: ["report-base", sid], enabled: !!sid,
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");
      const [t, c, s] = await Promise.all([
        supabase.from("academic_terms").select("*").eq("school_id", sid).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("classes").select("*").eq("school_id", sid).order("grade"),
        supabase.from("subjects").select("*").eq("school_id", sid).order("name"),
      ]);
      for (const result of [t, c, s]) if (result.error) throw result.error;
      return { terms: t.data ?? [], classes: c.data ?? [], subjects: s.data ?? [] };
    },
  });
  useEffect(() => { if (base && !termId) setTermId(base.terms.find((t) => t.is_current)?.id ?? base.terms[0]?.id ?? ""); }, [base, termId]);
  const klass = base?.classes.find((c) => c.id === classId);
  const { data, error, isFetching } = useQuery({
    queryKey: ["report-data", sid, termId, classId], enabled: !!sid && !!termId && !!klass,
    queryFn: async () => {
      if (!sid || !klass) throw new Error("Choose a class first.");
      const [l, a, m, r] = await Promise.all([
        supabase.from("learners").select("id, first_name, last_name, admission_number, assessment_number").eq("school_id", sid).eq("grade", klass.grade).eq("stream", klass.stream).eq("status", "active").order("last_name"),
        supabase.from("assessments").select("*").eq("school_id", sid).eq("term_id", termId).eq("class_id", classId),
        supabase.from("assessment_marks").select("*").eq("school_id", sid),
        supabase.from("report_cards").select("*").eq("school_id", sid).eq("term_id", termId),
      ]);
      for (const result of [l, a, m, r]) if (result.error) throw result.error;
      return { learners: l.data ?? [], assessments: a.data ?? [], marks: m.data ?? [], reports: r.data ?? [] };
    },
  });
  const learner = data?.learners.find((l) => l.id === learnerId);
  const report = learner ? data?.reports.find((r) => r.learner_id === learner.id) : undefined;
  useEffect(() => { setTeacherComment(report?.teacher_comment ?? ""); setHeadComment(report?.head_comment ?? ""); }, [learnerId, report]);
  const term = base?.terms.find((t) => t.id === termId);
  const summary = summarizeSubjects(data?.assessments ?? [], data?.marks.filter((m) => m.learner_id === learnerId) ?? []);
  const locked = report?.status === "approved";

  async function save(status: "draft" | "submitted" | "approved") {
    if (!sid || !learner || busy) return;
    if (status !== "draft" && !summary.length) { toast.error("Enter assessment marks before submitting a report."); return; }
    setBusy(true);
    try {
      const values = { teacher_comment: teacherComment.trim() || null, ...(canManage ? { head_comment: headComment.trim() || null } : {}), status };
      const result = report
        ? await supabase.from("report_cards").update(values).eq("id", report.id).eq("school_id", sid).select().single()
        : await supabase.from("report_cards").insert({ ...values, school_id: sid, learner_id: learner.id, term_id: termId }).select().single();
      if (result.error) throw result.error;
      await Promise.all([qc.invalidateQueries({ queryKey: ["report-data", sid] }), qc.invalidateQueries({ queryKey: ["stats", sid] })]);
      toast.success(status === "approved" ? "Report approved" : status === "submitted" ? "Report submitted for approval" : "Draft saved");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save this report."); }
    finally { setBusy(false); }
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  if (baseError || error) return <EmptyState>Could not load report cards. <Button variant="outline" onClick={() => qc.invalidateQueries({ queryKey: ["report-data"] })}>Retry</Button></EmptyState>;
  return <>
    <div className="print:hidden"><PageHeader title="CBC Report Cards" subtitle={`${school.name} · Term reports`} />
      <div className="mb-6 flex flex-wrap gap-3">
        <Select value={termId} onValueChange={(v) => { setTermId(v); setLearnerId(""); }}><SelectTrigger className="w-44" aria-label="Report term"><SelectValue placeholder="Choose term" /></SelectTrigger><SelectContent>{base?.terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent></Select>
        <Select value={classId} onValueChange={(v) => { setClassId(v); setLearnerId(""); }}><SelectTrigger className="w-52" aria-label="Report class"><SelectValue placeholder="Choose class" /></SelectTrigger><SelectContent>{base?.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.grade} · {c.stream}</SelectItem>)}</SelectContent></Select>
        <Select value={learnerId} onValueChange={setLearnerId} disabled={!data?.learners.length}><SelectTrigger className="w-64" aria-label="Report learner"><SelectValue placeholder="Choose learner" /></SelectTrigger><SelectContent>{data?.learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name} · {data.reports.find((r) => r.learner_id === l.id)?.status ?? "Not started"}</SelectItem>)}</SelectContent></Select>
      </div>
    </div>
    {!base ? <EmptyState>Loading…</EmptyState> : !base.terms.length ? <EmptyState>Add an academic term first.</EmptyState> : !klass ? <EmptyState>Choose a class.</EmptyState> : isFetching && !data ? <EmptyState>Loading reports…</EmptyState> : !data?.learners.length ? <EmptyState>No active learners in this class.</EmptyState> : !learner ? <EmptyState>Choose a learner.</EmptyState> : <article className="mx-auto max-w-4xl space-y-6">
      <header className="border-b-2 border-primary pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-2xl font-bold">{school.name}</h2><p className="text-sm text-muted-foreground">CBC Progress Report · {term?.year} · Term {term?.term}</p></div><Badge variant={locked ? "default" : "secondary"} className="capitalize">{report?.status ?? "draft"}</Badge></div>
        <h3 className="mt-5 text-xl font-semibold">{learner.first_name} {learner.last_name}</h3>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground"><span>{klass.grade} · {klass.stream}</span><span>Admission: {learner.admission_number}</span><span>Assessment: {learner.assessment_number}</span></div>
      </header>
      {!summary.length ? <EmptyState>No recorded marks for this learner this term.</EmptyState> : <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted text-left"><tr><th className="p-3">Learning area</th><th className="p-3 text-right">Marks</th><th className="p-3 text-right">%</th><th className="p-3">CBC level</th></tr></thead><tbody className="divide-y">{summary.map((s) => <tr key={s.subjectId}><td className="p-3 font-medium">{base.subjects.find((x) => x.id === s.subjectId)?.name ?? "Learning area"}</td><td className="p-3 text-right tabular-nums">{s.score} / {s.max}</td><td className="p-3 text-right tabular-nums">{s.percentage}</td><td className="p-3"><span className="font-semibold">{s.level}</span><span className="ml-2 hidden text-muted-foreground sm:inline">{LEVELS[s.level].label}</span></td></tr>)}</tbody></table></div>}
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="teacher-comment">Class teacher’s comment</Label><Textarea id="teacher-comment" value={teacherComment} onChange={(e) => setTeacherComment(e.target.value)} disabled={locked || busy} className="min-h-28 print:hidden" /><p className="hidden whitespace-pre-wrap print:block">{teacherComment || "—"}</p></div>
        <div className="space-y-2"><Label htmlFor="head-comment">Headteacher’s comment</Label><Textarea id="head-comment" value={headComment} onChange={(e) => setHeadComment(e.target.value)} disabled={!canManage || locked || busy} className="min-h-28 print:hidden" /><p className="hidden whitespace-pre-wrap print:block">{headComment || "—"}</p></div>
      </div>
      {locked && <p className="text-sm text-muted-foreground">Approved {report?.approved_at ? new Date(report.approved_at).toLocaleDateString() : ""}</p>}
      <div className="flex flex-wrap gap-3 border-t pt-5 print:hidden">
        {!locked && <><Button variant="outline" disabled={busy} onClick={() => save("draft")}><Save className="mr-2 h-4 w-4" />Save draft</Button><Button disabled={busy || !summary.length} onClick={() => save("submitted")}><Send className="mr-2 h-4 w-4" />Submit for approval</Button>{canManage && report?.status === "submitted" && <Button disabled={busy} onClick={() => save("approved")}><CheckCheck className="mr-2 h-4 w-4" />Approve report</Button>}</>}
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print report</Button>
      </div>
    </article>}
  </>;
}