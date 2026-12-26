import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { autoEvaluate, nextComment } from "@/lib/cbc";
import { streamMatches, streamLabel, learnersOutsideScope, normStream } from "@/lib/class-match";
import { PageHeader, EmptyState } from "@/components/page-header";
import { MarksUpload } from "@/components/marks-upload";
import { LearnerPassportAvatar } from "@/components/learner-passport-photo";
import { ScanImageButton } from "@/components/scan-image-dialog";
import { matchScannedMarks } from "@/lib/ocr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/assessments")({
  head: () => ({ meta: [{ title: brandTitle("Assessments & Marks") }, { name: "description", content: "Create school assessments and record whole-class CBC marks." }, { property: "og:title", content: brandTitle("Assessments & Marks") }, { property: "og:description", content: "Create school assessments and record whole-class CBC marks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Assessments,
});

function Assessments() {
  const { school, userId } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const [termId, setTermId] = useState("");
  const [grade, setGrade] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject_id: "", title: "", kind: "Formative", max_score: "100" });

  const { data: base } = useQuery({
    queryKey: ["assess-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");
      const [t, c, s] = await Promise.all([
        supabase.from("academic_terms").select("*").eq("school_id", sid).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("classes").select("*").eq("school_id", sid).order("grade"),
        supabase.from("subjects").select("*").eq("school_id", sid).eq("active", true).order("name"),
      ]);
      for (const result of [t, c, s]) if (result.error) throw result.error;
      return { terms: t.data ?? [], classes: c.data ?? [], subjects: s.data ?? [] };
    },
  });
  useEffect(() => {
    if (base && !termId) setTermId(base.terms.find((t) => t.is_current)?.id ?? base.terms[0]?.id ?? "");
  }, [base, termId]);
  useEffect(() => { setGrade(""); setClassId(""); setSubjectId(""); setActive(null); setTermId(""); }, [sid]);
  const klass = base?.classes.find((c) => c.id === classId);

  const { data: list = [] } = useQuery({
    queryKey: ["assessments", termId, classId],
    enabled: !!termId && !!classId,
    queryFn: async () => (await supabase.from("assessments").select("*").eq("term_id", termId).eq("class_id", classId).order("created_at", { ascending: false })).data ?? [],
  });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!sid || !termId || !classId) return;
    const { data, error } = await supabase.from("assessments").insert({
      school_id: sid, term_id: termId, class_id: classId, subject_id: form.subject_id, title: form.title, kind: form.kind, max_score: +form.max_score, created_by: userId,
    }).select().single();
    if (error) { toast.error(error.message); return; }
    setOpen(false);
    setForm({ ...form, title: "" });
    qc.invalidateQueries({ queryKey: ["assessments"] });
    setActive(data.id);
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  if (base && !base.terms.length) return <EmptyState>Add an academic term first on the Subjects & Terms page.</EmptyState>;
  const grades = [...new Set((base?.classes ?? []).map((c) => c.grade.trim()))];
  const gradeClasses = (base?.classes ?? []).filter((c) => c.grade.trim() === grade);
  const unstreamedOnly = gradeClasses.length > 0 && gradeClasses.every((c) => normStream(c.stream) === "");
  const subjectName = (id: string) => base?.subjects.find((s) => s.id === id)?.name ?? "—";
  const classSubjects = base?.subjects.filter((s) => klass && s.grades.includes(klass.grade)) ?? [];

  return (
    <>
      <PageHeader
        title="Assessments & Marks"
        subtitle="Create an assessment, then enter marks for the whole class at once."
        action={klass && (
          <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (v && subjectId) setForm((f) => ({ ...f, subject_id: subjectId })); }}>
            <DialogTrigger asChild><Button>New assessment</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New assessment · {klass.grade} {klass.stream ?? ""}</DialogTitle></DialogHeader>
              <form onSubmit={create} className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Learning area</Label>
                  <Select value={form.subject_id} onValueChange={(v) => setForm({ ...form, subject_id: v })}>
                    <SelectTrigger><SelectValue placeholder={classSubjects.length ? "Choose" : "No learning areas for this grade"} /></SelectTrigger>
                    <SelectContent>{classSubjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Title</Label><Input required placeholder="e.g. Mid-term test" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Type</Label>
                    <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{["Formative", "Summative", "Project", "Practical"].map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Out of</Label><Input type="number" min={1} required value={form.max_score} onChange={(e) => setForm({ ...form, max_score: e.target.value })} /></div>
                </div>
                <Button type="submit" className="w-full" disabled={!form.subject_id}>Create & enter marks</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <Select value={termId} onValueChange={(v) => { setTermId(v); setActive(null); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Term" /></SelectTrigger>
          <SelectContent>{base?.terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={grade} onValueChange={(v) => { setGrade(v); setClassId(""); setSubjectId(""); setActive(null); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Choose grade" /></SelectTrigger>
          <SelectContent>{grades.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={classId} disabled={!grade} onValueChange={(v) => { setClassId(v); setActive(null); }}>
          <SelectTrigger className="w-56"><SelectValue placeholder={grade ? "Choose one stream" : "Choose grade first"} /></SelectTrigger>
          <SelectContent>{gradeClasses.map((c) => <SelectItem key={c.id} value={c.id}>{streamLabel(c.stream)}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={subjectId} disabled={!klass} onValueChange={(v) => { setSubjectId(v); setActive(null); }}>
          <SelectTrigger className="w-56" aria-label="Select Subject"><SelectValue placeholder={klass ? "Select Subject" : "Choose a stream first"} /></SelectTrigger>
          <SelectContent>{classSubjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {grade && unstreamedOnly && !klass && (
        <p className="mb-4 text-sm text-muted-foreground">{grade} has no streams configured in Classes, so it is one single class. Choose "No streams (single class)" to load only learners without a stream.</p>
      )}
      {!grade ? <EmptyState>Pick a grade, then exactly one stream.</EmptyState> : !gradeClasses.length ? <EmptyState>No classes are configured for {grade}. Add its streams on the Classes page first.</EmptyState> : !klass ? <EmptyState>Pick exactly one stream for {grade} to load learners.</EmptyState> : !classSubjects.length ? <EmptyState>No learning areas are assigned to {klass.grade}. Add them on the Subjects & Terms page first.</EmptyState> : !subjectId ? <EmptyState>Select one subject to enter marks for this class.</EmptyState> : (
        <>
        <div className="mb-4 rounded-lg border-2 border-primary bg-secondary p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Entering marks for</p>
          <p className="text-xl font-semibold">{klass.grade} · Stream: {streamLabel(klass.stream)} · {subjectName(subjectId)}</p>
          <p className="text-sm text-muted-foreground">Only active learners of {school.name} in this grade and stream are listed. One subject per marks-entry session.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-2">
            {!list.filter((a) => a.subject_id === subjectId).length && <EmptyState>No {subjectName(subjectId)} assessments yet this term. Create one with “New assessment”.</EmptyState>}
            {list.filter((a) => a.subject_id === subjectId).map((a) => (
              <Button variant="outline" key={a.id} onClick={() => setActive(a.id)}
                className={`h-auto w-full flex-col items-start whitespace-normal rounded-lg border p-4 text-left ${active === a.id ? "border-primary bg-secondary" : "bg-card"}`}>
                <p className="font-medium">{a.title}</p>
                <p className="text-sm text-muted-foreground">{subjectName(a.subject_id)} · {a.kind} · out of {a.max_score}</p>
              </Button>
            ))}
          </div>
          <div className="min-w-0 lg:col-span-2">
            {active && sid ? <MarksGrid key={active} assessmentId={active} classId={klass.id} grade={klass.grade} stream={klass.stream} schoolId={sid} /> : <EmptyState>Select an assessment to enter marks.</EmptyState>}
          </div>
        </div>
        </>
      )}
    </>
  );
}

function MarksGrid({ assessmentId, classId, grade, stream, schoolId }: { assessmentId: string; classId: string; grade: string; stream: string | null; schoolId: string }) {
  const qc = useQueryClient();
  const performance = usePerformanceSettings(schoolId);
  const bands = performance.forGrade(grade);
  const [vals, setVals] = useState<Record<string, { score: string; comment: string }>>({});
  const [busy, setBusy] = useState(false);
  const { data } = useQuery({
    queryKey: ["marks", assessmentId],
    queryFn: async () => {
      const [a, l, m] = await Promise.all([
        supabase.from("assessments").select("*").eq("id", assessmentId).single(),
        supabase.from("learners").select("id, first_name, last_name, admission_number, assessment_number, stream, passport_photo_path").eq("school_id", schoolId).eq("grade", grade).eq("status", "active").order("last_name"),
        supabase.from("assessment_marks").select("*").eq("assessment_id", assessmentId),
      ]);
      for (const result of [a, l, m]) if (result.error) throw result.error;
      if (!a.data) throw new Error("Assessment not found.");
      if (a.data.class_id !== classId || a.data.school_id !== schoolId) throw new Error("This assessment belongs to a different class.");
      const classLearners = (l.data ?? []).filter((learner) => streamMatches(learner.stream, stream));
      const photoPaths = classLearners.map((learner) => learner.passport_photo_path).filter((path): path is string => Boolean(path));
      const signedPhotos = photoPaths.length ? await supabase.storage.from("learner-passports").createSignedUrls(photoPaths, 3600) : { data: [], error: null };
      if (signedPhotos.error) throw signedPhotos.error;
      const photoUrls = new Map((signedPhotos.data ?? []).filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl!]));
      const learners = classLearners.map((learner) => ({ ...learner, passport_photo_url: learner.passport_photo_path ? photoUrls.get(learner.passport_photo_path) ?? null : null }));
      return { a: a.data, learners, marks: m.data ?? [] };
    },
  });
  useEffect(() => {
    if (!data) return;
    const v: typeof vals = {};
    data.learners.forEach((l) => {
      const m = data.marks.find((x) => x.learner_id === l.id);
      v[l.id] = { score: m?.score != null ? String(m.score) : "", comment: m?.comment ?? "" };
    });
    setVals(v);
  }, [data]);

  if (performance.error) return <EmptyState>Could not load performance settings.</EmptyState>;
  if (!data || performance.isPending) return <p className="text-muted-foreground">Loading…</p>;
  const max = Number(data.a.max_score);

  async function save() {
    const bad = Object.values(vals).find((v) => v.score !== "" && (isNaN(+v.score) || +v.score < 0 || +v.score > max));
    if (bad) { toast.error(`Scores must be between 0 and ${max}.`); return; }
    setBusy(true);
    if (!data) { setBusy(false); return; }
    const ids = data.learners.map((l) => l.id);
    const check = await supabase.from("learners").select("id, school_id, grade, stream, status").in("id", ids);
    if (check.error) { setBusy(false); toast.error(check.error.message); return; }
    const outside = learnersOutsideScope(check.data ?? [], { schoolId, grade, stream });
    if (outside.length || (check.data ?? []).length !== ids.length) {
      setBusy(false);
      toast.error(`Not saved: ${outside.length || ids.length - (check.data ?? []).length} learner(s) no longer belong to ${grade} · ${streamLabel(stream)}. Reload and try again.`);
      qc.invalidateQueries({ queryKey: ["marks", assessmentId] });
      return;
    }
    const rows = data.learners.flatMap((l) => {
      const value = vals[l.id];
      if (!value) return [];
      return [{ assessment_id: assessmentId, learner_id: l.id, school_id: schoolId, score: value.score === "" ? null : +value.score, comment: value.comment || null }];
    });
    const { error } = await supabase.from("assessment_marks").upsert(rows, { onConflict: "assessment_id,learner_id" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Saved ${rows.length} mark${rows.length === 1 ? "" : "s"}`);
    qc.invalidateQueries({ queryKey: ["marks", assessmentId] });
    void qc.invalidateQueries({ queryKey: ["end-term-workspace", schoolId] });
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("end-term-marks-saved");
      channel.postMessage(schoolId);
      channel.close();
    }
  }

  if (!data.learners.length) return <EmptyState>No active learners registered in this grade and stream.</EmptyState>;
  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
        <div>
          <p className="font-semibold">{data.a.title} <span className="text-sm font-normal text-muted-foreground">· out of {max} · {data.learners.length} learners</span></p>
          <p className="text-xs text-muted-foreground">Level and comment fill in automatically as you type a mark using this school’s saved performance settings. Edit any comment to personalise it — edited comments are kept.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ScanImageButton schoolId={schoolId} kind="marks" applyLabel="Fill marks grid" onApply={(r) => {
            const { matched, unmatched } = matchScannedMarks(r.rows, data.learners);
            setVals((v) => { const n = { ...v }; for (const [id, score] of Object.entries(matched)) n[id] = { ...(n[id] ?? { comment: "" }), score }; return n; });
            toast.info(`Filled ${Object.keys(matched).length} mark(s). Review, then press Save All Marks.${unmatched.length ? ` Not matched to this class: ${unmatched.slice(0, 5).join(", ")}${unmatched.length > 5 ? "…" : ""}` : ""}`);
          }} />
          <MarksUpload schoolId={schoolId} grade={grade} stream={stream} assessment={{ id: assessmentId, title: data.a.title, max_score: max }} learners={data.learners} saved={data.marks} />
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save All Marks"}</Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th className="w-10 p-2 font-medium">#</th>
              <th className="p-2 font-medium">Learner</th>
              <th className="w-24 p-2 font-medium">Mark /{max}</th>
              <th className="w-44 p-2 font-medium">Performance level</th>
              <th className="p-2 font-medium">Comment (editable)</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.learners.map((l, i) => {
              const v = vals[l.id] ?? { score: "", comment: "" };
              const ev = autoEvaluate(v.score, max, bands);
              const invalid = v.score !== "" && !ev;
              return (
                <tr key={l.id} className="align-top">
                  <td className="p-2 text-muted-foreground">{i + 1}</td>
                  <td className="p-2">
                    <div className="flex items-center gap-2"><LearnerPassportAvatar schoolId={schoolId} learnerId={l.id} photoPath={l.passport_photo_path} photoUrl={l.passport_photo_url} name={`${l.first_name} ${l.last_name}`} size="sm" /><div><p className="font-medium">{l.first_name} {l.last_name}</p><p className="text-xs text-muted-foreground">Assess. No. {l.assessment_number}</p></div></div>
                  </td>
                  <td className="p-2">
                    <Input inputMode="decimal" aria-label={`Mark for ${l.first_name} ${l.last_name}`} value={v.score} aria-invalid={invalid}
                      className={invalid ? "border-destructive" : ""}
                      onKeyDown={(e) => { if (e.key === "Enter") (document.querySelectorAll<HTMLInputElement>("[data-score]")[i + 1])?.focus(); }}
                      data-score onChange={(e) => { const score = e.target.value; setVals((prev) => ({ ...prev, [l.id]: { score, comment: nextComment(v.comment, score, max, bands) } })); }} />
                  </td>
                  <td className="p-2">
                    {ev ? <Badge variant="secondary">{ev.level} · {ev.label}</Badge> : invalid ? <span className="text-xs text-destructive">0–{max} only</span> : <span className="text-xs text-muted-foreground">—</span>}
                  </td>
                  <td className="p-2">
                    <Textarea rows={2} aria-label={`Comment for ${l.first_name} ${l.last_name}`} placeholder="Comment" value={v.comment}
                      onChange={(e) => { const comment = e.target.value; setVals((prev) => ({ ...prev, [l.id]: { ...v, comment } })); }} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end border-t p-4"><Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save All Marks"}</Button></div>
    </div>
  );
}
