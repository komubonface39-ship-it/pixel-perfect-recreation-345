import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { LearnerPassportAvatar } from "@/components/learner-passport-photo";
import { useSchool } from "@/lib/school-context";
import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { attendanceSummary, summarizeSubject, type ProgressAssessment, type ProgressMark } from "@/lib/progress-records";
import { streamMatches, streamLabel } from "@/lib/class-match";
import { reportSchoolDetails } from "@/lib/final-report";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EditableText, ManualRows, RemarkField, useStaffNames, ReportHeader, SignOff, SourceTag, useEntries, useSaveEntry, useSubjectRemarks, type Entry, type Field } from "./entries";

type Cls = { id: string; grade: string; stream: string | null; class_teacher_id: string | null };
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; admission_number: string | null; passport_photo_path: string | null; passport_photo_url?: string | null };
const pct = (v: number | null) => (v == null ? "" : `${v}`);

const FORMATIVE: Field[] = [{ key: "date", label: "Date" }, { key: "area", label: "Learning Area" }, { key: "strand", label: "Strand & Sub-Strand" }, { key: "task", label: "Learning Activity / Task", wide: true }, { key: "level", label: "Level" }, { key: "competencies", label: "Competencies & Values" }, { key: "remarks", label: "Remarks / Intervention" }];
const PROJECT: Field[] = [{ key: "area", label: "Learning Area" }, { key: "title", label: "Project Title", wide: true }, { key: "status", label: "Duration / Status" }, { key: "rating", label: "Rating" }, { key: "skills", label: "Skills & Innovation" }, { key: "feedback", label: "Teacher's Feedback", wide: true }];
const CSL: Field[] = [{ key: "date", label: "Date" }, { key: "activity", label: "CSL Activity / Community Initiative", wide: true }, { key: "role", label: "Learner's Role" }, { key: "hours", label: "Hours" }, { key: "rating", label: "Rating" }, { key: "impact", label: "Impact & Teacher's Observation", wide: true }];
const COCURR: Field[] = [{ key: "category", label: "Category" }, { key: "name", label: "Specific Activity Name" }, { key: "role", label: "Leadership Role" }, { key: "rating", label: "Participation Rating" }, { key: "remarks", label: "Notable Achievements & Remarks", wide: true }];

export function ClassRecord({ sid, cls, termId, termLabel, logoUrl }: { sid: string; cls: Cls; termId: string; termLabel: string; logoUrl: string | null }) {
  const { school, canManage, email } = useSchool();
  const bands = usePerformanceSettings(sid).forGrade(cls.grade);
  const [pick, setPick] = useState("");
  const base = useQuery({
    queryKey: ["progress-class", sid, cls.id, termId],
    refetchInterval: 15000,
    queryFn: async () => {
      const [l, a, subs, term, ct] = await Promise.all([
        supabase.from("learners").select("id, first_name, last_name, assessment_number, admission_number, stream, passport_photo_path").eq("school_id", sid).eq("grade", cls.grade).eq("status", "active").order("last_name"),
        supabase.from("assessments").select("id, title, kind, max_score, subject_id").eq("school_id", sid).eq("class_id", cls.id).eq("term_id", termId),
        supabase.from("subjects").select("id, name").eq("school_id", sid).order("name"),
        supabase.from("academic_terms").select("start_date, end_date").eq("id", termId).maybeSingle(),
        cls.class_teacher_id ? supabase.from("teachers").select("first_name, last_name, email").eq("id", cls.class_teacher_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const classLearners = (l.data ?? []).filter((x) => streamMatches(x.stream, cls.stream)) as Learner[];
      const photoPaths = classLearners.map((x) => x.passport_photo_path).filter((path): path is string => Boolean(path));
      const signedPhotos = photoPaths.length ? await supabase.storage.from("learner-passports").createSignedUrls(photoPaths, 3600) : { data: [], error: null };
      if (signedPhotos.error) throw signedPhotos.error;
      const photoUrls = new Map((signedPhotos.data ?? []).filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl!]));
      const learners = classLearners.map((x) => ({ ...x, passport_photo_url: x.passport_photo_path ? photoUrls.get(x.passport_photo_path) ?? null : null }));
      const lids = learners.map((x) => x.id);
      const assessments = (a.data ?? []) as ProgressAssessment[];
      const ids = assessments.map((x) => x.id);
      const none = Promise.resolve({ data: [] as never[] });
      const [marks, att, clubs, teams, csl] = await Promise.all([
        ids.length ? supabase.from("assessment_marks").select("assessment_id, learner_id, score, cbc_level").in("assessment_id", ids) : none,
        lids.length && term.data ? supabase.from("attendance").select("learner_id, status").eq("school_id", sid).eq("session", "morning").in("learner_id", lids).gte("date", term.data.start_date).lte("date", term.data.end_date) : none,
        lids.length ? supabase.from("club_memberships").select("learner_id, role, status, clubs(name, category)").eq("school_id", sid).in("learner_id", lids) : none,
        lids.length ? supabase.from("team_rosters").select("learner_id, position, sport_teams(name)").eq("school_id", sid).in("learner_id", lids) : none,
        lids.length ? supabase.from("csl_participants").select("learner_id, role, csl_projects(title, status, start_date)").eq("school_id", sid).in("learner_id", lids) : none,
      ]);
      const used = new Set(assessments.map((x) => x.subject_id));
      return {
        learners, assessments, marks: (marks.data ?? []) as ProgressMark[], subjects: (subs.data ?? []).filter((s) => used.has(s.id)),
        attendance: (att.data ?? []) as { learner_id: string; status: string }[],
        clubs: (clubs.data ?? []) as unknown as { learner_id: string; role: string | null; status: string; clubs: { name: string; category: string | null } | null }[],
        teams: (teams.data ?? []) as unknown as { learner_id: string; position: string | null; sport_teams: { name: string } | null }[],
        csl: (csl.data ?? []) as unknown as { learner_id: string; role: string | null; csl_projects: { title: string; status: string; start_date: string | null } | null }[],
        classTeacher: ct.data as { first_name: string; last_name: string; email: string | null } | null,
      };
    },
  });
  const scope = { sid, termId, kind: "class" as const, classId: cls.id };
  const entries = useEntries(scope);
  const remarks = useSubjectRemarks(sid, termId, cls.id);
  const actions = useSaveEntry(scope);
  const names = useStaffNames((entries.data ?? []).flatMap((e) => [e.created_by, e.updated_by]));
  const d = base.data;
  if (!d || !entries.data || !remarks.data) return <p className="text-muted-foreground">Loading…</p>;
  if (!d.learners.length) return <EmptyState>No active learners in this class.</EmptyState>;
  const isMine = !!d.classTeacher?.email && d.classTeacher.email.toLowerCase() === email.toLowerCase();
  const selected = pick === "all" ? d.learners : d.learners.filter((l) => l.id === (pick || d.learners[0]!.id));
  const forLearner = (lid: string) => entries.data.filter((e) => e.learner_id === lid);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        <Select value={pick || d.learners[0]!.id} onValueChange={setPick}><SelectTrigger className="w-72"><SelectValue placeholder="Learner" /></SelectTrigger>
          <SelectContent><SelectItem value="all">All learners in this class</SelectItem>{d.learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name}, {l.first_name} · {l.assessment_number}</SelectItem>)}</SelectContent></Select>
        <Button onClick={() => window.print()}>{pick === "all" ? "Print class records / Save as PDF" : "Print Individual Learner Report"}</Button>
      </div>
      <div className="space-y-8">
        {selected.map((l) => <LearnerSheet key={l.id} learner={l} d={d} rows={forLearner(l.id)} remarks={remarks.data} bands={bands} canEdit={canManage || isMine} canManage={canManage} names={names}
          actions={actions} meta={{ schoolId: sid, schoolName: school?.name ?? "", contacts: reportSchoolDetails(school?.profile ?? null).contacts, logoUrl, termLabel, grade: `${cls.grade} ${streamLabel(cls.stream)}`, teacher: d.classTeacher ? `${d.classTeacher.first_name} ${d.classTeacher.last_name}` : "" }} />)}
      </div>
    </div>
  );
}

type Data = {
  assessments: ProgressAssessment[]; marks: ProgressMark[]; subjects: { id: string; name: string }[]; attendance: { learner_id: string; status: string }[];
  clubs: { learner_id: string; role: string | null; status: string; clubs: { name: string; category: string | null } | null }[];
  teams: { learner_id: string; position: string | null; sport_teams: { name: string } | null }[];
  csl: { learner_id: string; role: string | null; csl_projects: { title: string; status: string; start_date: string | null } | null }[];
};

const GENERAL: { key: string; label: string }[] = [
  { key: "academic", label: "Overall academic progress" }, { key: "participation", label: "Participation" }, { key: "behaviour", label: "Behaviour" },
  { key: "social", label: "Social development" }, { key: "leadership", label: "Leadership" }, { key: "cocurricular", label: "Co-curricular activities" },
  { key: "strengths", label: "Strengths" }, { key: "support", label: "Areas requiring support" }, { key: "recommendations", label: "General recommendations" },
];

function LearnerSheet({ learner: l, d, rows, remarks, bands, canEdit: canEditBase, canManage, actions, meta, names }: {
  learner: Learner; d: Data; rows: Entry[]; remarks: { subject_id: string; learner_id: string; section: string; payload: { text?: string; assessment_id?: string } }[]; names: Record<string, string>;
  bands: ReturnType<ReturnType<typeof usePerformanceSettings>["forGrade"]>; canEdit: boolean; canManage: boolean;
  actions: ReturnType<typeof useSaveEntry>; meta: { schoolId: string; schoolName: string; contacts: string; logoUrl: string | null; termLabel: string; grade: string; teacher: string };
}) {
  const finalized = rows.some((r) => r.finalized);
  const canEdit = canEditBase && (!finalized || canManage);
  const of = (s: string) => rows.filter((r) => r.section === s);
  const single = (s: string) => of(s)[0];
  const save = (section: string) => (id: string | undefined, payload: Record<string, string>) => actions.save({ id, section, learner_id: l.id, payload });
  const att = attendanceSummary(d.attendance.filter((a) => a.learner_id === l.id));
  const formative = d.assessments.filter((a) => a.kind !== "Summative").flatMap((a) => {
    const m = d.marks.find((x) => x.assessment_id === a.id && x.learner_id === l.id);
    if (!m || (m.score == null && !m.cbc_level)) return [];
    const level = m.score != null && a.max_score > 0 ? summarizeSubject([{ ...a, kind: "Summative" }], [m], l.id, bands).overall : m.cbc_level;
    const remark = remarks.find((x) => x.section === "assessment_remark" && x.learner_id === l.id && x.payload.assessment_id === a.id)?.payload.text ?? "";
    return [{ id: a.id, area: d.subjects.find((s) => s.id === a.subject_id)?.name ?? "", title: `${a.title} (${a.kind})`, level: level ?? "", remark }];
  });
  const levels = d.subjects.map((s) => ({ name: s.name, level: summarizeSubject(d.assessments.filter((a) => a.subject_id === s.id), d.marks, l.id, bands).overall }));
  const general = (key: string) => of("general").find((r) => r.payload["area"] === key);
  const clubs = d.clubs.filter((c) => c.learner_id === l.id && c.status !== "ended");
  const teams = d.teams.filter((t) => t.learner_id === l.id);
  const csl = d.csl.filter((c) => c.learner_id === l.id);
  return (
    <article className="progress-print progress-class-print">
      <div className="mb-2 flex flex-wrap items-center gap-2 print:hidden">
        {canManage && <Button size="sm" variant="outline" onClick={() => actions.setFinal(rows.map((r) => r.id), !finalized)}>{finalized ? "Reopen record" : "Finalize record"}</Button>}
        {finalized && <span className="text-sm font-medium text-muted-foreground">Finalized</span>}
        {!canEditBase && <span className="text-sm text-muted-foreground">View only — only this class's class teacher or a school manager can type here.</span>}
      </div>
      <ReportHeader logoUrl={meta.logoUrl} schoolName={meta.schoolName} contacts={meta.contacts} title="COMPETENCY-BASED CURRICULUM (CBC)" subtitle="Learner's Holistic Progress & Assessment Record" />
      <table className="progress-table progress-meta"><tbody>
        <tr><td colSpan={2}><b>SCHOOL NAME:</b> {meta.schoolName}</td><td><b>TERM / YEAR:</b> {meta.termLabel}</td></tr>
        <tr><td><b>LEARNER'S FULL NAME:</b> <span className="inline-flex items-center gap-2 align-middle"><LearnerPassportAvatar schoolId={meta.schoolId} learnerId={l.id} photoPath={l.passport_photo_path} photoUrl={l.passport_photo_url} name={`${l.first_name} ${l.last_name}`} size="sm" />{l.first_name} {l.last_name}</span></td><td><b>KNEC ASSESSMENT NO.:</b> {l.assessment_number}</td><td><b>GRADE / STREAM:</b> {meta.grade}</td></tr>
        <tr><td colSpan={2}><b>CLASS TEACHER:</b> {meta.teacher}</td><td><b>ADM NO.:</b> {l.admission_number ?? ""}</td></tr>
      </tbody></table>
      <p className="progress-key"><b>PERFORMANCE RUBRIC KEY:</b> {bands.map((b) => `${b.code} = ${b.label}`).join(" | ")}</p>
      <section className="progress-section">
        <h3 className="progress-section-title">1. SUMMATIVE & SCHOOL-BASED EXAMINATIONS (OPENER, MID-TERM & END-TERM)</h3>
        <div className="overflow-x-auto"><table className="progress-table">
          <thead><tr><th className="min-w-32">Learning Area</th><th>Opener (Score / %)</th><th>Mid-Term (Score / %)</th><th>End-Term (Score / %)</th><th>Term Avg. (Score / %)</th><th>Overall Level (EE/ME/AE/BE)</th><th className="min-w-48">Subject Teacher's Exam Remarks</th></tr></thead>
          <tbody>{d.subjects.map((s) => {
            const r = summarizeSubject(d.assessments.filter((a) => a.subject_id === s.id), d.marks, l.id, bands);
            return <tr key={s.id}><td>{s.name}</td><td>{pct(r.opener)}</td><td>{pct(r.mid)}</td><td>{pct(r.end)}</td><td>{pct(r.termAvg)}</td><td className="font-semibold">{r.overall ?? ""}</td>
              <td className="whitespace-pre-wrap">{remarks.find((x) => x.section === "remark" && x.subject_id === s.id && x.learner_id === l.id)?.payload["text"] ?? ""}</td></tr>;
          })}
          {!d.subjects.length && <tr><td colSpan={7} className="text-muted-foreground">No assessments recorded this term.</td></tr>}</tbody>
        </table></div>
        <p className="mt-1 text-xs"><b>Attendance this term:</b> {att.recorded ? `${att.present} present, ${att.late} late, ${att.absent} absent, ${att.authorized} authorized absence (${att.recorded} days recorded)` : "No attendance recorded."}<SourceTag>auto</SourceTag></p>
      </section>
      <ManualRows title="2. FORMATIVE ASSESSMENTS & CLASSROOM LEARNING ACTIVITIES" fields={FORMATIVE} rows={of("formative")} canEdit={canEdit} onRemove={actions.remove} onSave={save("formative")}
        auto={formative.map((f) => <tr key={f.id}><td /><td>{f.area}</td><td /><td>{f.title}<SourceTag>auto</SourceTag></td><td className="font-semibold">{f.level}</td><td /><td className="whitespace-pre-wrap">{f.remark}{f.remark && <SourceTag>subject teacher</SourceTag>}</td><td className="print:hidden" /></tr>)} />
      <ManualRows title="3. EXTENDED PROJECTS & PRACTICAL TASKS" fields={PROJECT} rows={of("project")} canEdit={canEdit} onRemove={actions.remove} onSave={save("project")} />
      <ManualRows title="4. COMMUNITY SERVICE LEARNING (CSL)" fields={CSL} rows={of("csl")} canEdit={canEdit} onRemove={actions.remove} onSave={save("csl")}
        auto={csl.map((c, i) => <tr key={i}><td>{c.csl_projects?.start_date ?? ""}</td><td>{c.csl_projects?.title}<SourceTag>auto</SourceTag></td><td>{c.role ?? ""}</td><td /><td /><td>{c.csl_projects?.status ?? ""}</td><td className="print:hidden" /></tr>)} />
      <ManualRows title="5. CO-CURRICULAR ACTIVITIES (SPORTS, CLUBS & SOCIETIES)" fields={COCURR} rows={of("cocurricular")} canEdit={canEdit} onRemove={actions.remove} onSave={save("cocurricular")}
        auto={<>{teams.map((t, i) => <tr key={`t${i}`}><td>Sports</td><td>{t.sport_teams?.name}<SourceTag>auto</SourceTag></td><td>{t.position ?? ""}</td><td /><td /><td className="print:hidden" /></tr>)}
          {clubs.map((c, i) => <tr key={`c${i}`}><td>{c.clubs?.category || "Club"}</td><td>{c.clubs?.name}<SourceTag>auto</SourceTag></td><td>{c.role ?? ""}</td><td /><td /><td className="print:hidden" /></tr>)}</>} />
      <section className="progress-section">
        <h3 className="progress-section-title">6. TERMLY SUMMARY & OFFICIAL SIGN-OFF</h3>
        <p className="text-sm font-semibold">Class Teacher's General Observations <span className="font-normal text-muted-foreground">(separate from the subject teachers' remarks above)</span></p>
        <table className="progress-table mb-2"><tbody>{GENERAL.map((g) => {
          const entry = general(g.key);
          return <tr key={g.key}><td className="w-48 font-medium">{g.label}</td><td><RemarkField label={g.label} entry={entry} names={names} disabled={!canEdit}
            suggestion={generalSuggestion(g.key, levels, att, clubs.length + teams.length + csl.length)}
            onSave={(payload) => actions.save({ id: entry?.id, section: "general", learner_id: l.id, payload: { ...payload, area: g.key } })} /></td></tr>;
        })}</tbody></table>
        <p className="text-sm font-semibold">General Conduct, Core Values & Discipline:</p>
        <EditableText label="General conduct" rows={3} value={single("conduct")?.payload["text"] ?? ""} disabled={!canEdit} onSave={(v) => actions.save({ id: single("conduct")?.id, section: "conduct", learner_id: l.id, payload: { text: v } })} />
        <p className="mt-2 text-sm font-semibold">Class Teacher's Overall Comment & Recommended Next Steps:</p>
        <EditableText label="Class teacher's comment" rows={3} value={single("comment")?.payload["text"] ?? ""} disabled={!canEdit} onSave={(v) => actions.save({ id: single("comment")?.id, section: "comment", learner_id: l.id, payload: { text: v } })} />
      </section>
      <SignOff rows={["Class Teacher's Name", "Headteacher's Name", "Parent/Guardian's Name"]} />
    </article>
  );
}

/** Suggestions only where the record holds evidence; behaviour, social and leadership stay teacher-typed. */
function generalSuggestion(key: string, levels: { name: string; level: string | null }[], att: ReturnType<typeof attendanceSummary>, activities: number): string {
  const rec = levels.filter((x) => x.level);
  const strong = rec.filter((x) => x.level!.startsWith("EE") || x.level!.startsWith("ME")).map((x) => x.name);
  const weak = rec.filter((x) => x.level!.startsWith("AE") || x.level!.startsWith("BE")).map((x) => x.name);
  if (key === "academic" && rec.length) {
    if (!weak.length) return `Met or exceeded expectations in all ${rec.length} assessed learning areas.`;
    if (!strong.length) return "Is developing across the assessed learning areas and needs continued support.";
    return `Met expectations in ${strong.length} of ${rec.length} assessed learning areas.`;
  }
  if (key === "strengths" && strong.length) return `Performing well in ${strong.slice(0, 3).join(", ")}.`;
  if (key === "support" && weak.length) return `Requires further practice in ${weak.slice(0, 3).join(", ")}.`;
  if (key === "participation" && att.recorded) { const r = Math.round(((att.present + att.late) / att.recorded) * 100); return `Attended ${r}% of recorded school days this term.`; }
  if (key === "cocurricular" && activities) return `Took part in ${activities} recorded co-curricular ${activities === 1 ? "activity" : "activities"}.`;
  return "";
}
