import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { LearnerPassportAvatar } from "@/components/learner-passport-photo";
import { useSchool } from "@/lib/school-context";
import { summarizeAttendance } from "@/lib/attendance-summary";
import { classLabel, streamMatches } from "@/lib/class-match";
import { SESSIONS, SESSION_LABEL, pct, periodRange, summarizeRegister, totalAbsent, totalPresent, type RegRow, type Tally } from "@/lib/attendance-register";
import { ReportLetterhead, ReportSignatures } from "@/components/report-letterhead";
import { Input } from "@/components/ui/input";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/attendance-report")({
  head: () => ({ meta: [{ title: brandTitle("Attendance Report") }, { name: "description", content: "Boys and girls attendance by session with daily, weekly and termly totals for a class." }, { property: "og:title", content: brandTitle("Attendance Report") }, { property: "og:description", content: "Boys and girls attendance by session with daily, weekly and termly totals for a class." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: AttendanceReport,
});

type Period = "term" | "month" | "week" | "day";
const cell = "border border-foreground px-1 py-0.5";
const six = (t: Tally | null) => (t ? [t.boysPresent, t.boysAbsent, t.girlsPresent, t.girlsAbsent, totalPresent(t), totalAbsent(t)] : ["–", "–", "–", "–", "–", "–"]);
const rate = (v: number | null) => (v == null ? "—" : `${v}%`);

function AttendanceReport() {
  const { school } = useSchool();
  const sid = school?.id;
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const [period, setPeriod] = useState<Period>("term");
  const [anchor, setAnchor] = useState(new Date().toISOString().slice(0, 10));
  const { data: base } = useQuery({
    queryKey: ["att-report-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [t, c, tr] = await Promise.all([
        supabase.from("academic_terms").select("*").eq("school_id", sid!).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("classes").select("*").eq("school_id", sid!).order("grade"),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
      ]);
      return { terms: t.data ?? [], classes: c.data ?? [], teachers: tr.data ?? [] };
    },
  });
  useEffect(() => { if (base && !termId) setTermId(base.terms.find((t) => t.is_current)?.id ?? base.terms[0]?.id ?? ""); }, [base, termId]);
  const term = base?.terms.find((t) => t.id === termId);
  const klass = base?.classes.find((c) => c.id === classId);
  const range = period === "term" ? { from: term?.start_date ?? null, to: term?.end_date ?? null } : periodRange(period, anchor);

  const { data, isLoading, error } = useQuery({
    queryKey: ["att-report", sid, termId, classId, range.from, range.to],
    enabled: !!term && !!klass,
    queryFn: async () => {
      const { data: gradeLearners } = await supabase.from("learners").select("id, first_name, last_name, admission_number, gender, stream, passport_photo_path")
        .eq("school_id", sid!).eq("grade", klass!.grade).eq("status", "active").order("last_name");
      const classLearners = (gradeLearners ?? []).filter((l) => streamMatches(l.stream, klass!.stream));
      const photoPaths = classLearners.map((l) => l.passport_photo_path).filter((path): path is string => Boolean(path));
      const signedPhotos = photoPaths.length ? await supabase.storage.from("learner-passports").createSignedUrls(photoPaths, 3600) : { data: [], error: null };
      if (signedPhotos.error) throw signedPhotos.error;
      const photoUrls = new Map((signedPhotos.data ?? []).filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl!]));
      const learners = classLearners.map((l) => ({ ...l, passport_photo_url: l.passport_photo_path ? photoUrls.get(l.passport_photo_path) ?? null : null }));
      const ids = learners.map((l) => l.id);
      const rows: RegRow[] = [];
      // A term of two daily sessions exceeds one page of results, so every chunk is read to the end.
      for (let i = 0; i < ids.length; i += 50) {
        for (let from = 0; ; from += 1000) {
          let q = supabase.from("attendance").select("learner_id, date, session, status").eq("school_id", sid!).in("learner_id", ids.slice(i, i + 50));
          if (range.from) q = q.gte("date", range.from);
          if (range.to) q = q.lte("date", range.to);
          const r = await q.order("id").range(from, from + 999);
          if (r.error) throw r.error;
          rows.push(...r.data);
          if (r.data.length < 1000) break;
        }
      }
      return { learners, rows, summary: summarizeRegister(learners, rows), perLearner: summarizeAttendance(rows.filter((r) => r.session === "morning")) };
    },
  });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const s = data?.summary;
  const teacher = base?.teachers.find((t) => t.id === klass?.class_teacher_id);
  const pmAbsent = (id: string) => data?.rows.filter((r) => r.learner_id === id && r.session === "afternoon" && r.status !== "present" && r.status !== "late").length ?? 0;
  const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const periodText = period === "term" ? "Whole term" : period === "day" ? day(anchor) : `${range.from} to ${range.to}`;
  return (
    <>
      <div className="print:hidden">
        <PageHeader title="Attendance Report" subtitle="Present and late count as attended. Only days on which the register was marked count as school days." action={<div className="flex flex-wrap gap-2"><Link to="/attendance" className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-secondary">Register</Link>{s && <Button variant="outline" onClick={() => window.print()}>Print / save as PDF</Button>}</div>} />
        <div className="mb-4 flex flex-wrap gap-3">
          <Select value={termId} onValueChange={setTermId}>
            <SelectTrigger className="w-44" aria-label="Term"><SelectValue placeholder="Term" /></SelectTrigger>
            <SelectContent>{base?.terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="w-52" aria-label="Class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
            <SelectContent>{base?.classes.map((c) => <SelectItem key={c.id} value={c.id}>{classLabel(c.grade, c.stream)}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger className="w-40" aria-label="Period"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="term">Whole term</SelectItem><SelectItem value="month">One month</SelectItem><SelectItem value="week">One week</SelectItem><SelectItem value="day">One day</SelectItem></SelectContent>
          </Select>
          {period !== "term" && <Input type="date" className="w-44" aria-label="Date in the period" value={anchor} onChange={(e) => e.target.value && setAnchor(e.target.value)} />}
        </div>
        {term && period === "term" && !term.start_date && <p className="mb-3 text-sm text-muted-foreground">This term has no opening and closing dates, so all recorded days are included.</p>}
      </div>
      {!klass ? <EmptyState>Pick a class.</EmptyState> : error ? <EmptyState>The attendance records could not be loaded. {error instanceof Error ? error.message : ""}</EmptyState> : isLoading || !data || !s ? <p className="text-muted-foreground">Loading…</p> : !data.learners.length ? <EmptyState>No active learners in this class.</EmptyState> : (
        <div className="att-report rounded-xl border bg-card p-4 print:rounded-none print:border-0 print:p-0">
          <ReportLetterhead title="Class Attendance Report" termLabel={term ? `Academic year ${term.year} · Term ${term.term} · ${periodText}` : periodText}>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
              <span><b>Grade and stream:</b> {classLabel(klass.grade, klass.stream)}</span>
              <span><b>Class teacher:</b> {teacher ? `${teacher.first_name} ${teacher.last_name}` : "________________"}</span>
              <span><b>School days marked:</b> {s.schoolDays}</span>
              <span><b>Total boys:</b> {s.boys}</span><span><b>Total girls:</b> {s.girls}</span><span><b>Total enrolment:</b> {s.enrolment}</span>
            </div>
          </ReportLetterhead>
          {s.boys + s.girls < s.enrolment && <p className="mb-2 text-xs text-warning">{s.enrolment - s.boys - s.girls} learner(s) have no gender recorded; they are included in the totals but not in the boys or girls columns.</p>}
          {!s.schoolDays ? <p className="text-sm text-muted-foreground">No register was marked for this class in this period.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-center text-xs">
                <thead>
                  <tr><th rowSpan={2} className={`${cell} text-left`}>Date</th>{SESSIONS.map((x) => <th key={x} colSpan={6} className={cell}>{SESSION_LABEL[x]}</th>)}<th rowSpan={2} className={cell}>% present</th></tr>
                  <tr>{SESSIONS.flatMap((x) => ["Boys present", "Boys absent", "Girls present", "Girls absent", "Total present", "Total absent"].map((h) => <th key={x + h} className={`${cell} font-medium`}>{h}</th>))}</tr>
                </thead>
                <tbody>
                  {s.weeks.map((w, wi) => {
                    const both = { p: totalPresent(w.morning) + totalPresent(w.afternoon), a: totalAbsent(w.morning) + totalAbsent(w.afternoon) };
                    return [
                      ...w.days.map((d) => (
                        <tr key={d.date}><td className={`${cell} whitespace-nowrap text-left`}>{day(d.date)}</td>{[...six(d.morning), ...six(d.afternoon)].map((v, i) => <td key={i} className={cell}>{v}</td>)}
                          <td className={cell}>{rate(pct((d.morning ? totalPresent(d.morning) : 0) + (d.afternoon ? totalPresent(d.afternoon) : 0), (d.morning ? totalAbsent(d.morning) : 0) + (d.afternoon ? totalAbsent(d.afternoon) : 0)))}</td></tr>
                      )),
                      <tr key={`w${w.weekStart}`} className="bg-secondary font-semibold"><td className={`${cell} whitespace-nowrap text-left`}>Week {wi + 1} total</td>{[...six(w.morning), ...six(w.afternoon)].map((v, i) => <td key={i} className={cell}>{v}</td>)}<td className={cell}>{rate(pct(both.p, both.a))}</td></tr>,
                    ];
                  })}
                  <tr className="font-bold"><td className={`${cell} text-left`}>{period === "term" ? "Term total" : "Period total"}</td>{[...six(s.morning), ...six(s.afternoon)].map((v, i) => <td key={i} className={cell}>{v}</td>)}<td className={cell}>{rate(s.overallPct)}</td></tr>
                </tbody>
              </table>
            </div>
          )}
          {!!s.schoolDays && (
            <div className="mt-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4" style={{ breakInside: "avoid" }}>
              <span>Total attendance days: <b>{s.schoolDays}</b></span>
              <span>Boys' attendances: <b>{s.all.boysPresent}</b></span>
              <span>Girls' attendances: <b>{s.all.girlsPresent}</b></span>
              <span>All learners' attendances: <b>{totalPresent(s.all)}</b></span>
              <span>Total absences: <b>{totalAbsent(s.all)}</b> (boys {s.all.boysAbsent}, girls {s.all.girlsAbsent})</span>
              <span>Boys' attendance: <b>{rate(s.boysPct)}</b></span>
              <span>Girls' attendance: <b>{rate(s.girlsPct)}</b></span>
              <span>Overall attendance: <b>{rate(s.overallPct)}</b></span>
            </div>
          )}
          {!!s.schoolDays && <p className="mt-1 text-xs text-muted-foreground">Attendances and absences count each marked session (morning and afternoon separately).</p>}
          <h2 className="mt-6 font-semibold" style={{ breakAfter: "avoid" }}>Learners</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead><tr>{["Learner", "Gender", "Days marked", "Present", "Late", "Absent", "Approved absence", "Afternoons missed", "Rate"].map((h) => <th key={h} className={`${cell} text-left`}>{h}</th>)}</tr></thead>
              <tbody>
                {data.learners.map((l) => {
                  const p = data.perLearner.get(l.id);
                  return (
                    <tr key={l.id}>
                      <td className={cell}><span className="inline-flex items-center gap-2"><LearnerPassportAvatar schoolId={sid!} learnerId={l.id} photoPath={l.passport_photo_path} photoUrl={l.passport_photo_url} name={`${l.first_name} ${l.last_name}`} size="sm" />{l.first_name} {l.last_name} <span className="text-muted-foreground">{l.admission_number}</span></span></td><td className={cell}>{l.gender}</td>
                      <td className={cell}>{p?.total ?? 0}</td><td className={cell}>{p?.present ?? 0}</td><td className={cell}>{p?.late ?? 0}</td>
                      <td className={cell}>{p?.absent ?? 0}</td><td className={cell}>{p?.authorized ?? 0}</td><td className={cell}>{pmAbsent(l.id)}</td>
                      <td className={`${cell} font-semibold ${p && p.rate < 80 ? "text-destructive" : ""}`}>{p ? `${p.rate}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ReportSignatures roles={["Class teacher's signature", "Deputy headteacher's signature", "Headteacher's signature", "Official school stamp"]} />
        </div>
      )}
    </>
  );
}
