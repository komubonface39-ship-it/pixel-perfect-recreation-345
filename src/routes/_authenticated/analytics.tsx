import { ReportLetterhead } from "@/components/report-letterhead";
import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, GRADES } from "@/lib/school-context";
import {
  attendanceTrend,
  classAverage,
  compareSubjects,
  enrolmentByGrade,
  learnerProgress,
  learnersForContext,
  participationSummary,
  summarizeClassPerformance,
  toCsv,
  type LearnerInfo,
  type MarkRow,
} from "@/lib/analytics";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({ meta: [{ title: brandTitle("Reports & Analytics") }, { name: "description", content: "Class performance, learning-area comparisons, learner progress, attendance trends, enrolment and co-curricular reports." }, { property: "og:title", content: brandTitle("Reports & Analytics") }, { property: "og:description", content: "Class performance, learning-area comparisons, learner progress, attendance trends, enrolment and co-curricular reports." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: AnalyticsPage,
});

type Term = { id: string; year: number; term: number; is_current: boolean; start_date: string | null; end_date: string | null };
type Subject = { id: string; name: string };
type RawMark = {
  learner_id: string; score: number | null;
  assessments: { kind: string; max_score: number; term_id: string; class_id: string; subjects: { name: string } | null; classes: { grade: string; stream: string } | null } | null;
};
type AttRow = { date: string; status: string; learner_id: string };
type ReportRow = { id: string; status: string; term_id: string; learner_id: string };
type ClubMembership = { club_id: string; status: string };
type Club = { id: string; name: string };
type Registration = { event_id: string; status: string };
type SportEvent = { id: string; name: string };

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function AnalyticsPage() {
  const { school } = useSchool();
  const sid = school?.id;
  const performance = usePerformanceSettings(sid);

  const [year, setYear] = useState("all");
  const [termId, setTermId] = useState("all");
  const [grade, setGrade] = useState("all");
  const [stream, setStream] = useState("all");
  const [subject, setSubject] = useState("all");
  const [kind, setKind] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [context, setContext] = useState<"current" | "historical">("current");

  const { data } = useQuery({
    queryKey: ["analytics", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [learners, terms, subjects, marks, attendance, reports, memberships, clubs, registrations, events] = await Promise.all([
        supabase.from("learners").select("id, first_name, last_name, grade, stream, status").eq("school_id", sid!),
        supabase.from("academic_terms").select("id, year, term, is_current, start_date, end_date").eq("school_id", sid!).order("year").order("term"),
        supabase.from("subjects").select("id, name").eq("school_id", sid!).eq("active", true).order("name"),
        supabase.from("assessment_marks").select("learner_id, score, assessments(kind, max_score, term_id, class_id, subjects(name), classes(grade, stream))").eq("school_id", sid!),
        supabase.from("attendance").select("date, status, learner_id").eq("school_id", sid!).eq("session", "morning"),
        supabase.from("report_cards").select("id, status, term_id, learner_id").eq("school_id", sid!),
        supabase.from("club_memberships").select("club_id, status").eq("school_id", sid!),
        supabase.from("clubs").select("id, name").eq("school_id", sid!),
        supabase.from("event_registrations").select("event_id, status").eq("school_id", sid!),
        supabase.from("competition_events").select("id, name").eq("school_id", sid!),
      ]);
      for (const r of [learners, terms, subjects, marks, attendance, reports, memberships, clubs, registrations, events])
        if (r.error) toast.error(r.error.message);
      return {
        learners: (learners.data ?? []) as LearnerInfo[],
        terms: (terms.data ?? []) as Term[],
        subjects: (subjects.data ?? []) as Subject[],
        marks: (marks.data ?? []) as unknown as RawMark[],
        attendance: (attendance.data ?? []) as AttRow[],
        reports: (reports.data ?? []) as ReportRow[],
        memberships: (memberships.data ?? []) as ClubMembership[],
        clubs: (clubs.data ?? []) as Club[],
        registrations: (registrations.data ?? []) as Registration[],
        events: (events.data ?? []) as SportEvent[],
      };
    },
  });

  const terms = data?.terms ?? [];
  const termById = useMemo(() => new Map(terms.map((t) => [t.id, t])), [terms]);
  const years = useMemo(() => [...new Set(terms.map((t) => t.year))].sort(), [terms]);
  const streams = useMemo(() => [...new Set((data?.learners ?? []).flatMap((l) => l.stream?.trim() ? [l.stream.trim()] : []))].sort(), [data?.learners]);
  const kinds = useMemo(() => [...new Set((data?.marks ?? []).map((m) => m.assessments?.kind).filter(Boolean) as string[])].sort(), [data?.marks]);

  // Filtered, school-scoped mark rows shaped for the helpers.
  const marks: MarkRow[] = useMemo(() => {
    return (data?.marks ?? []).flatMap((m) => {
      const a = m.assessments;
      if (!a) return [];
      const t = termById.get(a.term_id);
      if (year !== "all" && t?.year !== Number(year)) return [];
      if (termId !== "all" && a.term_id !== termId) return [];
      if (grade !== "all" && a.classes?.grade !== grade) return [];
      if (stream !== "all" && (a.classes?.stream ?? "").trim() !== stream) return [];
      if (subject !== "all" && a.subjects?.name !== subject) return [];
      if (kind !== "all" && a.kind !== kind) return [];
      return [{
        grade: a.classes?.grade ?? "",
        learner_id: m.learner_id,
        score: m.score,
        max_score: a.max_score,
        kind: a.kind,
        subject: a.subjects?.name ?? "Learning area",
        term_label: t ? `${t.year} Term ${t.term}` : "Term",
      }];
    });
  }, [data?.marks, termById, year, termId, grade, stream, subject, kind]);

  const contextLearners = useMemo(() => {
    let ls = learnersForContext(data?.learners ?? [], context);
    if (grade !== "all") ls = ls.filter((l) => l.grade === grade);
    if (stream !== "all") ls = ls.filter((l) => (l.stream ?? "").trim() === stream);
    return ls;
  }, [data?.learners, context, grade, stream]);

  const filteredAttendance = useMemo(() => {
    const ids = new Set(contextLearners.map((l) => l.id));
    return (data?.attendance ?? []).filter((r) => {
      if (!ids.has(r.learner_id)) return false;
      if (from && r.date < from) return false;
      if (to && r.date > to) return false;
      return true;
    });
  }, [data?.attendance, contextLearners, from, to]);

  if (!school) return <EmptyState>Choose a school first.</EmptyState>;

  if (performance.error) return <EmptyState>Could not load performance settings.</EmptyState>;
  if (performance.isPending) return <EmptyState>Loading performance settings…</EmptyState>;
  const summaries = summarizeClassPerformance(marks, contextLearners, performance.settings);
  const avg = classAverage(summaries);
  const subjectsCmp = compareSubjects(marks, performance.settings);
  const trend = attendanceTrend(filteredAttendance);
  const enrolment = enrolmentByGrade(data?.learners ?? []);
  const participation = participationSummary(data?.memberships ?? [], data?.clubs ?? [], data?.registrations ?? [], data?.events ?? []);
  const reportCounts = { draft: 0, submitted: 0, approved: 0 };
  for (const r of data?.reports ?? []) {
    if (termId !== "all" && r.term_id !== termId) continue;
    if (r.status in reportCounts) reportCounts[r.status as keyof typeof reportCounts]++;
  }

  const filterBar = (
    <Card className="mb-4 print:hidden">
      <CardContent className="flex flex-wrap items-end gap-3 pt-4">
        <FilterSelect label="Year" value={year} onChange={setYear} options={years.map(String)} allLabel="All years" />
        <FilterSelect label="Term" value={termId} onChange={setTermId} options={terms.filter((t) => year === "all" || t.year === Number(year)).map((t) => t.id)} labels={Object.fromEntries(terms.map((t) => [t.id, `${t.year} Term ${t.term}`]))} allLabel="All terms" />
        <FilterSelect label="Grade" value={grade} onChange={setGrade} options={GRADES} allLabel="All grades" />
        <FilterSelect label="Stream" value={stream} onChange={setStream} options={streams} allLabel="All streams" />
        <FilterSelect label="Learning area" value={subject} onChange={setSubject} options={(data?.subjects ?? []).map((s) => s.name)} allLabel="All areas" />
        <FilterSelect label="Assessment type" value={kind} onChange={setKind} options={kinds} allLabel="All types" />
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">From</p>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-36" />
        </div>
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">To</p>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-36" />
        </div>
        <FilterSelect label="Learners" value={context} onChange={(v) => setContext(v as "current" | "historical")} options={["current", "historical"]} labels={{ current: "Active only", historical: "Include past" }} allLabel="Active only" hideAll />
      </CardContent>
    </Card>
  );

  return (
    <>
      <PageHeader title="Reports & Analytics" subtitle="School-scoped reports from existing records. Averages and rankings use recorded marks only — a missing mark is not a zero." />
      {filterBar}

      <Tabs defaultValue="performance">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="performance">Class Performance</TabsTrigger>
          <TabsTrigger value="subjects">Learning Areas</TabsTrigger>
          <TabsTrigger value="progress">Learner Progress</TabsTrigger>
          <TabsTrigger value="attendance">Attendance Trends</TabsTrigger>
          <TabsTrigger value="enrolment">Enrolment</TabsTrigger>
          <TabsTrigger value="cocurricular">Co-curricular</TabsTrigger>
          <TabsTrigger value="reports">Report Status</TabsTrigger>
        </TabsList>

        <TabsContent value="performance">
          <ReportShell
            title="Class performance summary"
            note="Each learner's figure is the mean percentage of their recorded marks. Missing marks are listed separately and never counted as zero. Rank 1 is the highest mean; tied learners share a rank."
            onExport={() => downloadCsv("class-performance.csv", toCsv(
              ["Learner", "Assessed", "Missing", "Mean %", "Level", "Rank"],
              summaries.map((s) => [s.name, s.assessed, s.missing, s.totalPct, s.level, s.rank]),
            ))}
          >
            <p className="mb-3 text-sm">Class average (recorded marks only): <strong>{avg == null ? "—" : `${avg}%`}</strong> · {summaries.length} learner(s) in scope</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Learner</th><th className="py-2 pr-3">Assessed</th><th className="py-2 pr-3">Missing</th><th className="py-2 pr-3">Mean %</th><th className="py-2 pr-3">Level</th><th className="py-2">Rank</th>
                </tr></thead>
                <tbody>
                  {summaries.map((s) => (
                    <tr key={s.learnerId} className="border-b last:border-0">
                      <td className="py-2 pr-3">{s.name}</td>
                      <td className="py-2 pr-3">{s.assessed}</td>
                      <td className="py-2 pr-3">{s.missing > 0 ? <Badge variant="outline">{s.missing} missing</Badge> : "0"}</td>
                      <td className="py-2 pr-3">{s.totalPct == null ? "—" : `${s.totalPct}%`}</td>
                      <td className="py-2 pr-3">{s.level ?? "—"}</td>
                      <td className="py-2">{s.rank ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ReportShell>
        </TabsContent>

        <TabsContent value="subjects">
          <ReportShell
            title="Learning-area comparison"
            note="Learning areas are compared by the mean percentage of recorded marks in the selected filters."
            onExport={() => downloadCsv("learning-areas.csv", toCsv(
              ["Learning area", "Assessed", "Missing", "Mean %", "Level"],
              subjectsCmp.map((s) => [s.subject, s.assessed, s.missing, s.avgPct, s.level]),
            ))}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Learning area</th><th className="py-2 pr-3">Assessed</th><th className="py-2 pr-3">Missing</th><th className="py-2 pr-3">Mean %</th><th className="py-2">Level</th>
                </tr></thead>
                <tbody>
                  {subjectsCmp.map((s) => (
                    <tr key={s.subject} className="border-b last:border-0">
                      <td className="py-2 pr-3">{s.subject}</td>
                      <td className="py-2 pr-3">{s.assessed}</td>
                      <td className="py-2 pr-3">{s.missing}</td>
                      <td className="py-2 pr-3">{s.avgPct == null ? "—" : `${s.avgPct}%`}</td>
                      <td className="py-2">{s.level ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!subjectsCmp.length && <p className="text-sm text-muted-foreground">No marks match the selected filters.</p>}
          </ReportShell>
        </TabsContent>

        <TabsContent value="progress">
          <ReportShell
            title="Learner progress over time"
            note="Mean percentage per term for each learner, using recorded marks only."
            onExport={() => {
              const termLabels = [...new Set(marks.map((m) => m.term_label))];
              downloadCsv("learner-progress.csv", toCsv(
                ["Learner", ...termLabels],
                contextLearners.map((l) => {
                  const pts = learnerProgress(marks, l.id);
                  const byTerm = new Map(pts.map((p) => [p.term_label, p.avgPct]));
                  return [l.first_name + " " + l.last_name, ...termLabels.map((t) => byTerm.get(t) ?? null)];
                }),
              ));
            }}
          >
            <div className="space-y-2">
              {contextLearners.slice(0, 40).map((l) => {
                const pts = learnerProgress(marks, l.id);
                if (!pts.length) return null;
                return (
                  <div key={l.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-sm">
                    <span className="font-medium">{l.first_name} {l.last_name}</span>
                    {pts.map((p) => (
                      <Badge key={p.term_label} variant="outline">{p.term_label}: {p.avgPct == null ? "—" : `${p.avgPct}%`}</Badge>
                    ))}
                  </div>
                );
              })}
              {!marks.length && <p className="text-sm text-muted-foreground">No marks match the selected filters.</p>}
            </div>
          </ReportShell>
        </TabsContent>

        <TabsContent value="attendance">
          <ReportShell
            title="Attendance trends"
            note="Daily attendance rate counts present and late as attended; authorised absences count toward the day but not attendance."
            onExport={() => downloadCsv("attendance-trends.csv", toCsv(
              ["Date", "Present", "Late", "Absent", "Authorised", "Rate %"],
              trend.map((t) => [t.date, t.present, t.late, t.absent, t.authorized, t.rate]),
            ))}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Present</th><th className="py-2 pr-3">Late</th><th className="py-2 pr-3">Absent</th><th className="py-2 pr-3">Authorised</th><th className="py-2">Rate</th>
                </tr></thead>
                <tbody>
                  {trend.map((t) => (
                    <tr key={t.date} className="border-b last:border-0">
                      <td className="py-2 pr-3">{t.date}</td>
                      <td className="py-2 pr-3">{t.present}</td>
                      <td className="py-2 pr-3">{t.late}</td>
                      <td className="py-2 pr-3">{t.absent}</td>
                      <td className="py-2 pr-3">{t.authorized}</td>
                      <td className="py-2">{t.rate == null ? "—" : <span className={t.rate < 80 ? "font-semibold text-destructive" : ""}>{t.rate}%</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!trend.length && <p className="text-sm text-muted-foreground">No attendance records match the selected filters.</p>}
          </ReportShell>
        </TabsContent>

        <TabsContent value="enrolment">
          <ReportShell
            title="Enrolment, promotion & graduation summary"
            note="Active learners are currently enrolled; transferred learners left for another school; graduated learners completed Grade 12."
            onExport={() => downloadCsv("enrolment.csv", toCsv(
              ["Grade", "Active", "Transferred", "Graduated", "Other"],
              enrolment.map((e) => [e.grade, e.active, e.transferred, e.graduated, e.other]),
            ))}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Grade</th><th className="py-2 pr-3">Active</th><th className="py-2 pr-3">Transferred</th><th className="py-2 pr-3">Graduated</th><th className="py-2">Other</th>
                </tr></thead>
                <tbody>
                  {enrolment.map((e) => (
                    <tr key={e.grade} className="border-b last:border-0">
                      <td className="py-2 pr-3">{e.grade}</td>
                      <td className="py-2 pr-3">{e.active}</td>
                      <td className="py-2 pr-3">{e.transferred}</td>
                      <td className="py-2 pr-3">{e.graduated}</td>
                      <td className="py-2">{e.other}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ReportShell>
        </TabsContent>

        <TabsContent value="cocurricular">
          <ReportShell
            title="Co-curricular participation"
            note="Membership and registration counts per club and competition event."
            onExport={() => downloadCsv("cocurricular.csv", toCsv(
              ["Type", "Name", "Total", "Active"],
              participation.map((p) => [p.kind, p.name, p.members, p.active]),
            ))}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Total</th><th className="py-2">Active</th>
                </tr></thead>
                <tbody>
                  {participation.map((p, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2 pr-3 capitalize">{p.kind}</td>
                      <td className="py-2 pr-3">{p.name}</td>
                      <td className="py-2 pr-3">{p.members}</td>
                      <td className="py-2">{p.active}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!participation.length && <p className="text-sm text-muted-foreground">No club memberships or event registrations yet.</p>}
          </ReportShell>
        </TabsContent>

        <TabsContent value="reports">
          <ReportShell
            title="Report-card approval status"
            note="Report cards move from draft to submitted to approved; only approved reports are visible to parents and learners."
            onExport={() => downloadCsv("report-status.csv", toCsv(["Status", "Count"], [["Draft", reportCounts.draft], ["Submitted", reportCounts.submitted], ["Approved", reportCounts.approved]]))}
          >
            <div className="grid gap-4 sm:grid-cols-3">
              {(["draft", "submitted", "approved"] as const).map((s) => (
                <div key={s} className="rounded-xl border p-4 text-center">
                  <p className="font-display text-3xl font-bold">{reportCounts[s]}</p>
                  <p className="text-sm capitalize text-muted-foreground">{s}</p>
                </div>
              ))}
            </div>
          </ReportShell>
        </TabsContent>
      </Tabs>
    </>
  );
}

function FilterSelect({ label, value, onChange, options, labels, allLabel, hideAll }: {
  label: string; value: string; onChange: (v: string) => void; options: string[];
  labels?: Record<string, string>; allLabel: string; hideAll?: boolean;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
        <SelectContent>
          {!hideAll && <SelectItem value="all">{allLabel}</SelectItem>}
          {options.map((o) => <SelectItem key={o} value={o}>{labels?.[o] ?? o}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function ReportShell({ title, note, onExport, children }: { title: string; note: string; onExport: () => void; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <ReportLetterhead title={title} printOnly />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base print:hidden">{title}</CardTitle>
          <div className="flex gap-2 print:hidden">
            <Button size="sm" variant="outline" onClick={onExport}>Export CSV</Button>
            <Button size="sm" variant="outline" onClick={() => window.print()}>Print</Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}
