import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { resolvePerformance } from "@/lib/performance-settings";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { memo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { loadTeacherScope } from "@/lib/teacher-scope";
import { streamMatches, streamLabel } from "@/lib/class-match";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLogo } from "@/components/timetable/data";
import { SubjectRecord } from "@/components/progress/subject-record";
import { ClassRecord } from "@/components/progress/class-record";

const DESC = "Learner Progress Matrix: rate every learner EE, ME, AE or BE per assessment and view each learner's trajectory.";
export const Route = createFileRoute("/_authenticated/progress")({
  head: () => ({ meta: [{ title: brandTitle("Learner Progress Matrix") }, { name: "description", content: DESC }, { property: "og:title", content: brandTitle("Learner Progress Matrix") }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Progress,
});

const LEVELS = ["EE", "ME", "AE", "BE"] as const;
const LEVEL_NAME: Record<string, string> = { EE: "Exceeding Expectation", ME: "Meeting Expectation", AE: "Approaching Expectation", BE: "Below Expectation" };
const LEVEL_VALUE: Record<string, number> = { EE: 4, ME: 3, AE: 2, BE: 1 };
const LEVEL_CLASS: Record<string, string> = {
  EE: "bg-green-600 text-white", ME: "bg-green-200 text-green-950", AE: "bg-yellow-200 text-yellow-950", BE: "bg-red-200 text-red-950", "": "bg-background",
};

type Learner = { id: string; first_name: string; last_name: string; assessment_number: string };
type Assessment = { id: string; title: string; kind: string; created_at: string; max_score: number; subjects: { name: string } | null };

function Progress() {
  const { school, userId, roles } = useSchool();
  const sid = school?.id;
  const [classId, setClassId] = useState("");
  const [termId, setTermId] = useState("");
  const base = useQuery({
    queryKey: ["progress-base", sid, userId, roles],
    enabled: !!sid,
    queryFn: async () => {
      const [c, t] = await Promise.all([
        supabase.from("classes").select("id, grade, stream, class_teacher_id").eq("school_id", sid!).order("grade"),
        supabase.from("academic_terms").select("id, term, year, is_current").eq("school_id", sid!).order("year", { ascending: false }).order("term", { ascending: false }),
      ]);
      if (c.error) throw c.error;
      if (t.error) throw t.error;
      const restrictedTeacher = roles.includes("teacher") || roles.includes("class_teacher");
      const scope = restrictedTeacher ? await loadTeacherScope(sid!, userId) : null;
      const classes = restrictedTeacher
        ? (c.data ?? []).filter((row) => scope!.teachingClassIds.includes(row.id))
        : c.data ?? [];
      return { classes, terms: t.data ?? [], restrictedTeacher };
    },
  });
  const logo = useLogo(sid);
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  const cls = base.data?.classes.find((c) => c.id === classId);
  const term = termId || base.data?.terms.find((t) => t.is_current)?.id || base.data?.terms[0]?.id || "";
  const termRow = base.data?.terms.find((t) => t.id === term);
  const termLabel = termRow ? `Term ${termRow.term} ${termRow.year}` : "";
  return (
    <>
      <div className="print:hidden"><PageHeader title="Learner Progress Matrix" subtitle="Rate learners in the matrix, or open the Subject Teacher's and Class Teacher's progress records." /></div>
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <Select value={classId} onValueChange={setClassId}><SelectTrigger className="w-56"><SelectValue placeholder="Class" /></SelectTrigger>
          <SelectContent>{base.data?.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.grade} · {streamLabel(c.stream)}</SelectItem>)}</SelectContent></Select>
        <Select value={term} onValueChange={setTermId}><SelectTrigger className="w-40"><SelectValue placeholder="Term" /></SelectTrigger>
          <SelectContent>{base.data?.terms.map((t) => <SelectItem key={t.id} value={t.id}>Term {t.term} {t.year}</SelectItem>)}</SelectContent></Select>
        <div className="flex flex-wrap items-center gap-1 text-xs">{LEVELS.map((l) => <span key={l} className={`rounded px-2 py-1 ${LEVEL_CLASS[l]}`}>{l} · {LEVEL_NAME[l]}</span>)}</div>
      </div>
      {cls && term ? (
        <Tabs defaultValue="matrix">
          <TabsList className="mb-3 print:hidden"><TabsTrigger value="matrix">Progress matrix</TabsTrigger><TabsTrigger value="subject">Subject Teacher's Record</TabsTrigger><TabsTrigger value="class">Class Teacher's Record</TabsTrigger></TabsList>
          <TabsContent value="matrix"><Matrix sid={sid!} classId={cls.id} grade={cls.grade} stream={cls.stream} termId={term} /></TabsContent>
          <TabsContent value="subject"><SubjectRecord sid={sid!} cls={cls} termId={term} termLabel={termLabel} logoUrl={logo.data ?? null} /></TabsContent>
          <TabsContent value="class"><ClassRecord sid={sid!} cls={cls} termId={term} termLabel={termLabel} logoUrl={logo.data ?? null} /></TabsContent>
        </Tabs>
      ) : <EmptyState>Choose a class and term.</EmptyState>}
    </>
  );
}

function Matrix({ sid, classId, grade, stream, termId }: { sid: string; classId: string; grade: string; stream: string | null; termId: string }) {
  const qc = useQueryClient();
  const key = ["progress", classId, termId];
  const performance = usePerformanceSettings(sid);
  const bands = performance.forGrade(grade);
  const [chart, setChart] = useState<Learner | null>(null);
  const { data } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [l, a] = await Promise.all([
        supabase.from("learners").select("id, first_name, last_name, assessment_number, stream").eq("school_id", sid).eq("grade", grade).eq("status", "active").order("last_name"),
        supabase.from("assessments").select("id, title, kind, created_at, max_score, subjects(name)").eq("class_id", classId).eq("term_id", termId).order("created_at"),
      ]);
      const learners = (l.data ?? []).filter((x) => streamMatches(x.stream, stream)) as Learner[];
      const assessments = (a.data ?? []) as unknown as Assessment[];
      const ids = assessments.map((x) => x.id);
      const marks = ids.length ? (await supabase.from("assessment_marks").select("assessment_id, learner_id, cbc_level, score").in("assessment_id", ids)).data ?? [] : [];
      const levels: Record<string, string> = {};
      for (const m of marks) if (m.cbc_level) levels[`${m.learner_id}:${m.assessment_id}`] = m.cbc_level;
      return { learners, assessments, levels, marks };
    },
  });

  async function setLevel(learnerId: string, assessmentId: string, level: string) {
    qc.setQueryData(key, (d: typeof data) => d && { ...d, levels: { ...d.levels, [`${learnerId}:${assessmentId}`]: level } });
    const { error } = await supabase.from("assessment_marks").upsert({ assessment_id: assessmentId, learner_id: learnerId, school_id: sid, cbc_level: level || null }, { onConflict: "assessment_id,learner_id" });
    if (error) { toast.error(error.message); qc.invalidateQueries({ queryKey: key }); }
  }

  if (!data || performance.isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (performance.error) return <EmptyState>Could not load performance settings.</EmptyState>;
  if (!data.learners.length) return <EmptyState>No active learners in this class.</EmptyState>;
  if (!data.assessments.length) return <EmptyState>No assessments for this class and term yet. Create them in Assessments & Marks.</EmptyState>;
  const displayedLevels={...data.levels};
  const scoredKeys: string[]=[];
  for (const m of data.marks) {
    const a=data.assessments.find((a)=>a.id===m.assessment_id);
    if (m.score!=null && a && a.max_score>0) {const key=`${m.learner_id}:${m.assessment_id}`;displayedLevels[key]=resolvePerformance(m.score/a.max_score*100,bands)?.code??"";scoredKeys.push(key);}
  }
  return (
    <>
      <div className="overflow-auto rounded-xl border bg-card" style={{ maxHeight: "70vh" }}>
        <table className="text-sm">
          <thead className="sticky top-0 z-10 bg-muted">
            <tr>
              <th className="sticky left-0 z-20 min-w-48 bg-muted p-2 text-left">Learner</th>
              {data.assessments.map((a) => <th key={a.id} className="min-w-28 p-2 text-left text-xs font-medium"><span className="block">{a.subjects?.name}</span><span className="text-muted-foreground">{a.title}</span></th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.learners.map((l) => (
              <MatrixRow key={l.id} learner={l} assessments={data.assessments} levels={displayedLevels} scoredKeys={scoredKeys} onSet={setLevel} onOpen={setChart} />
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={!!chart} onOpenChange={(o) => !o && setChart(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{chart?.first_name} {chart?.last_name} — formative trajectory</DialogTitle></DialogHeader>
          {chart && <Trajectory learnerId={chart.id} sid={sid} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

const MatrixRow = memo(function MatrixRow({ learner, assessments, levels, scoredKeys, onSet, onOpen }: {
  learner: Learner; assessments: Assessment[]; levels: Record<string, string>;
  scoredKeys: string[];
  onSet: (l: string, a: string, v: string) => void; onOpen: (l: Learner) => void;
}) {
  return (
    <tr>
      <td className="sticky left-0 bg-card p-2">
        <button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => onOpen(learner)}>{learner.last_name}, {learner.first_name}</button>
        <span className="block text-xs text-muted-foreground">{learner.assessment_number}</span>
      </td>
      {assessments.map((a) => {
        const v = levels[`${learner.id}:${a.id}`] ?? "";
        if (scoredKeys.includes(`${learner.id}:${a.id}`)) return <td key={a.id} className="p-2 font-semibold">{v || "—"}</td>;
        return (
          <td key={a.id} className="p-1">
            <select aria-label={`${learner.first_name} ${learner.last_name} — ${a.title}`} value={v} onChange={(e) => onSet(learner.id, a.id, e.target.value)}
              className={`h-8 w-full rounded border px-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring ${LEVEL_CLASS[v]}`}>
              <option value="">—</option>
              {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </td>
        );
      })}
    </tr>
  );
});

function Trajectory({ learnerId, sid }: { learnerId: string; sid: string }) {
  const { data } = useQuery({
    queryKey: ["trajectory", learnerId],
    queryFn: async () => {
      const { data } = await supabase.from("assessment_marks").select("cbc_level, assessments!inner(title, kind, created_at, subjects(name))").eq("learner_id", learnerId).eq("school_id", sid).not("cbc_level", "is", null).limit(200);
      const rows = (data ?? []) as unknown as { cbc_level: string; assessments: { title: string; kind: string; created_at: string; subjects: { name: string } | null } }[];
      return rows.filter((r) => r.assessments.kind !== "Summative").sort((a, b) => a.assessments.created_at.localeCompare(b.assessments.created_at))
        .map((r) => ({ label: `${r.assessments.subjects?.name ?? ""} · ${r.assessments.title}`, date: r.assessments.created_at.slice(0, 10), value: LEVEL_VALUE[r.cbc_level], level: r.cbc_level }));
    },
  });
  if (!data) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!data.length) return <p className="text-sm text-muted-foreground">No formative levels recorded for this learner yet.</p>;
  return (
    <div className="h-72">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis domain={[1, 4]} ticks={[1, 2, 3, 4]} tickFormatter={(v: number) => ["", "BE", "AE", "ME", "EE"][v] ?? ""} width={36} />
          <Tooltip formatter={(_v, _n, p) => [LEVEL_NAME[(p.payload as { level: string }).level], (p.payload as { label: string }).label]} />
          <Line type="monotone" dataKey="value" stroke="var(--primary)" strokeWidth={2} dot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
