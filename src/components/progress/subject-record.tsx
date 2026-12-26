import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { LearnerPassportAvatar } from "@/components/learner-passport-photo";
import { useSchool } from "@/lib/school-context";
import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { summarizeSubject, suggestRemark, suggestSubjectRemark, type ProgressAssessment, type ProgressMark } from "@/lib/progress-records";
import { streamMatches, streamLabel } from "@/lib/class-match";
import { reportSchoolDetails } from "@/lib/final-report";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EditableText, ManualRows, RemarkField, useStaffNames, ReportHeader, SignOff, SourceTag, useEntries, useSaveEntry, type Field } from "./entries";

type Cls = { id: string; grade: string; stream: string | null };
const pctText = (v: number | null) => (v == null ? "" : `${v}`);

const ACTIVITY: Field[] = [{ key: "date", label: "Date / Week" }, { key: "strand", label: "Strand & Sub-Strand" }, { key: "task", label: "Learning Activity / Practical / Project Task", wide: true }, { key: "competencies", label: "Core Competencies & Values" }, { key: "mastery", label: "Class Mastery (EE/ME/AE/BE)" }, { key: "support", label: "Learners Needing Support & Remedial Action", wide: true }];
const COCURR: Field[] = [{ key: "category", label: "Category (CSL / Club / Society / Sport)" }, { key: "name", label: "Activity / Club / Team Name" }, { key: "learners", label: "Key Learners Involved & Leadership Roles", wide: true }, { key: "hours", label: "Participation / Hours" }, { key: "rating", label: "Overall Rating" }, { key: "remarks", label: "Achievements, Skills Observed & Remarks", wide: true }];

export function SubjectRecord({ sid, cls, termId, termLabel, logoUrl }: { sid: string; cls: Cls; termId: string; termLabel: string; logoUrl: string | null }) {
  const { school, canManage, email } = useSchool();
  const bands = usePerformanceSettings(sid).forGrade(cls.grade);
  const [subjectId, setSubjectId] = useState("");
  const [assessmentPick, setAssessmentPick] = useState("");
  const base = useQuery({
    queryKey: ["progress-subject", sid, cls.id, termId],
    queryFn: async () => {
      const [l, a, sa] = await Promise.all([
        supabase.from("learners").select("id, first_name, last_name, assessment_number, stream, passport_photo_path").eq("school_id", sid).eq("grade", cls.grade).eq("status", "active").order("last_name"),
        supabase.from("assessments").select("id, title, kind, max_score, subject_id").eq("school_id", sid).eq("class_id", cls.id).eq("term_id", termId).order("created_at"),
        supabase.from("subject_assignments").select("subject_id, subjects(name), teachers(first_name, last_name, tsc_number, email)").eq("school_id", sid).eq("class_id", cls.id),
      ]);
      const classLearners = (l.data ?? []).filter((x) => streamMatches(x.stream, cls.stream));
      const photoPaths = classLearners.map((x) => x.passport_photo_path).filter((path): path is string => Boolean(path));
      const signedPhotos = photoPaths.length ? await supabase.storage.from("learner-passports").createSignedUrls(photoPaths, 3600) : { data: [], error: null };
      if (signedPhotos.error) throw signedPhotos.error;
      const photoUrls = new Map((signedPhotos.data ?? []).filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl!]));
      const learners = classLearners.map((x) => ({ ...x, passport_photo_url: x.passport_photo_path ? photoUrls.get(x.passport_photo_path) ?? null : null }));
      const assessments = (a.data ?? []) as ProgressAssessment[];
      const ids = assessments.map((x) => x.id);
      const marks = ids.length ? ((await supabase.from("assessment_marks").select("assessment_id, learner_id, score, cbc_level").in("assessment_id", ids)).data ?? []) as ProgressMark[] : [];
      const subjIds = [...new Set([...assessments.map((x) => x.subject_id), ...(sa.data ?? []).map((x) => x.subject_id)])];
      const subjects = subjIds.length ? (await supabase.from("subjects").select("id, name").in("id", subjIds).order("name")).data ?? [] : [];
      type Asg = { subject_id: string; teachers: { first_name: string; last_name: string; tsc_number: string | null; email: string | null } | null };
      return { learners, assessments, marks, subjects, assignments: (sa.data ?? []) as unknown as Asg[] };
    },
    refetchInterval: 15000,
  });
  const subject = subjectId || base.data?.subjects[0]?.id || "";
  const scope = { sid, termId, kind: "subject" as const, classId: cls.id, subjectId: subject };
  const entries = useEntries(scope);
  const { save, remove, setFinal } = useSaveEntry(scope);
  const d = base.data;
  const subjAssessments = useMemo(() => (d?.assessments ?? []).filter((a) => a.subject_id === subject), [d, subject]);
  const names = useStaffNames((entries.data ?? []).flatMap((e) => [e.created_by, e.updated_by]));
  if (!d || !entries.data) return <p className="text-muted-foreground">Loading…</p>;
  if (!d.subjects.length) return <EmptyState>No learning areas are assigned or assessed in this class yet.</EmptyState>;
  const teacher = d.assignments.find((x) => x.subject_id === subject)?.teachers ?? null;
  const isMine = !!teacher?.email && teacher.email.toLowerCase() === email.toLowerCase();
  const finalized = entries.data.some((e) => e.finalized);
  const canEdit = (canManage || isMine) && (!finalized || canManage);
  const of = (section: string) => entries.data.filter((e) => e.section === section);
  const remarkOf = (lid: string) => of("remark").find((e) => e.learner_id === lid);
  const reflection = of("reflection")[0];
  const levelOf = (a: (typeof subjAssessments)[number], lid: string) => summarizeSubject([{ ...a, kind: "Summative" }], d.marks, lid, bands).overall;
  const activeAssessment = subjAssessments.find((a) => a.id === assessmentPick) ?? subjAssessments[0];
  const assessmentRemarkOf = (aid: string, lid: string) => of("assessment_remark").find((e) => e.learner_id === lid && e.payload["assessment_id"] === aid);
  const subjName = d.subjects.find((s) => s.id === subject)?.name ?? "";
  const details = reportSchoolDetails(school?.profile ?? null);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        <Select value={subject} onValueChange={setSubjectId}><SelectTrigger className="w-56"><SelectValue placeholder="Learning area" /></SelectTrigger>
          <SelectContent>{d.subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
        <Button onClick={() => window.print()}>Print / Save as PDF</Button>
        {canManage && <Button variant="outline" onClick={() => setFinal(entries.data.map((e) => e.id), !finalized)}>{finalized ? "Reopen record" : "Finalize record"}</Button>}
        {finalized && <span className="text-sm font-medium text-muted-foreground">Finalized</span>}
        {!canEdit && !finalized && <span className="text-sm text-muted-foreground">View only — only the assigned subject teacher or a school manager can type here.</span>}
      </div>
      <article className="progress-print progress-subject-print">
        <ReportHeader logoUrl={logoUrl} schoolName={school?.name ?? ""} contacts={details.contacts} title="COMPETENCY-BASED CURRICULUM (CBC) — SUBJECT TEACHER'S PROGRESS RECORD" subtitle="Multi-Grade Learner Assessment, Exams, Projects & Co-Curricular Register" />
        <table className="progress-table progress-meta"><tbody>
          <tr><td><b>School Name:</b> {school?.name}</td><td><b>Subject Teacher:</b> {teacher ? `${teacher.first_name} ${teacher.last_name}` : "Not assigned"}</td><td><b>TSC No.:</b> {teacher?.tsc_number ?? ""}</td></tr>
          <tr><td><b>Learning Area(s):</b> {subjName}</td><td><b>Grade / Stream:</b> {cls.grade} {streamLabel(cls.stream)}</td><td><b>Term & Year:</b> {termLabel}</td></tr>
        </tbody></table>
        <p className="progress-key"><b>CBC Performance Rubric Key:</b> {bands.map((b) => `${b.code} = ${b.label} (${b.min}–${b.max}%)`).join(" | ")}</p>
        <section className="progress-section">
          <h3 className="progress-section-title">1. SUBJECT EXAMINATIONS & FORMATIVE ASSESSMENT RECORD (CLASS / GRADE REGISTER)</h3>
          <div className="overflow-x-auto"><table className="progress-table">
            <thead><tr><th>#</th><th className="min-w-40">Learner's Full Name</th><th>Assessment No.</th><th>Opener (%)</th><th>Mid-Term (%)</th><th>End-Term (%)</th><th>Term Avg (%)</th><th>Formative Rubric</th><th>Overall Level</th><th className="min-w-56">Subject Teacher's Remarks & Intervention</th></tr></thead>
            <tbody>{d.learners.map((l, i) => {
              const s = summarizeSubject(subjAssessments, d.marks, l.id, bands); const r = remarkOf(l.id);
              const sugg = suggestSubjectRemark(subjName, s.overall, subjAssessments.map((a) => ({ title: a.title, kind: a.kind, level: levelOf(a, l.id) })));
              return <tr key={l.id}><td>{i + 1}</td><td><span className="inline-flex items-center gap-2"><LearnerPassportAvatar schoolId={sid} learnerId={l.id} photoPath={l.passport_photo_path} photoUrl={l.passport_photo_url} name={`${l.first_name} ${l.last_name}`} size="sm" />{l.first_name} {l.last_name}</span></td><td className="whitespace-nowrap">{l.assessment_number}</td>
                <td>{pctText(s.opener)}</td><td>{pctText(s.mid)}</td><td>{pctText(s.end)}</td><td>{pctText(s.termAvg)}</td><td>{s.formative ?? ""}</td><td className="font-semibold">{s.overall ?? ""}</td>
                <td><RemarkField label={`Remarks for ${l.first_name} ${l.last_name}`} entry={r} suggestion={sugg} names={names} disabled={!canEdit} onSave={(payload) => save({ id: r?.id, section: "remark", learner_id: l.id, payload })} /></td></tr>;
            })}</tbody>
          </table></div>
          <p className="text-xs text-muted-foreground print:hidden">Marks columns come from Assessments & Marks and update automatically; blank means no mark recorded.<SourceTag>auto</SourceTag></p>
        </section>
        {activeAssessment && <section className="progress-section">
          <h3 className="progress-section-title">1B. REMARKS PER ASSESSMENT ACTIVITY</h3>
          <div className="mb-1 print:hidden"><Select value={activeAssessment.id} onValueChange={setAssessmentPick}><SelectTrigger className="w-72"><SelectValue /></SelectTrigger>
            <SelectContent>{subjAssessments.map((a) => <SelectItem key={a.id} value={a.id}>{a.title} · {a.kind}</SelectItem>)}</SelectContent></Select></div>
          <p className="text-xs"><b>Assessment:</b> {activeAssessment.title} ({activeAssessment.kind}, out of {activeAssessment.max_score})</p>
          <div className="overflow-x-auto"><table className="progress-table">
            <thead><tr><th>#</th><th className="min-w-40">Learner's Full Name</th><th>Score</th><th>Level</th><th className="min-w-64">Remark for this activity</th></tr></thead>
            <tbody>{d.learners.map((l, i) => {
              const m = d.marks.find((x) => x.assessment_id === activeAssessment.id && x.learner_id === l.id);
              const level = m?.score != null ? levelOf(activeAssessment, l.id) : m?.cbc_level ?? null;
              const r = assessmentRemarkOf(activeAssessment.id, l.id);
              return <tr key={l.id}><td>{i + 1}</td><td>{l.first_name} {l.last_name}</td><td>{m?.score ?? ""}</td><td className="font-semibold">{level ?? ""}</td>
                <td><RemarkField label={`${activeAssessment.title} remark for ${l.first_name} ${l.last_name}`} entry={r} names={names} disabled={!canEdit}
                  suggestion={suggestRemark({ kind: activeAssessment.kind, title: activeAssessment.title, subject: subjName, level })}
                  onSave={(payload) => save({ id: r?.id, section: "assessment_remark", learner_id: l.id, payload: { ...payload, assessment_id: activeAssessment.id } })} /></td></tr>;
            })}</tbody>
          </table></div>
          <p className="text-xs text-muted-foreground print:hidden">Suggestions use the assessment type and the learner's recorded result; no suggestion appears where no mark is recorded.</p>
        </section>}
        <ManualRows title="2. SUBJECT LEARNING ACTIVITIES, PRACTICAL TASKS & PROJECTS LOG" fields={ACTIVITY} rows={of("activity")} canEdit={canEdit} onRemove={remove} onSave={(id, payload) => save({ id, section: "activity", payload })} />
        <ManualRows title="3. COMMUNITY SERVICE LEARNING (CSL), CLUBS, SOCIETIES & SPORTS SUPERVISED" fields={COCURR} rows={of("cocurricular")} canEdit={canEdit} onRemove={remove} onSave={(id, payload) => save({ id, section: "cocurricular", payload })} />
        <section className="progress-section">
          <h3 className="progress-section-title">Subject Teacher's Termly Reflection & Syllabus Coverage Summary:</h3>
          <EditableText label="Termly reflection" rows={3} value={reflection?.payload["text"] ?? ""} disabled={!canEdit} onSave={(v) => save({ id: reflection?.id, section: "reflection", payload: { text: v } })} />
        </section>
        <SignOff rows={["Subject Teacher", "HOD / Senior Teacher", "Headteacher / Principal"]} />
      </article>
    </div>
  );
}
