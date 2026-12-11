import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { summarizeAttendance } from "@/lib/attendance-summary";
import { streamMatches } from "@/lib/class-match";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/attendance-report")({
  head: () => ({ meta: [{ title: brandTitle("Termly Attendance Report") }, { name: "description", content: "Per-learner attendance totals and rates for a class across a term." }, { property: "og:title", content: brandTitle("Termly Attendance Report") }, { property: "og:description", content: "Per-learner attendance totals and rates for a class across a term." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: AttendanceReport,
});

function AttendanceReport() {
  const { school } = useSchool();
  const sid = school?.id;
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const { data: base } = useQuery({
    queryKey: ["att-report-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [t, c] = await Promise.all([
        supabase.from("academic_terms").select("*").eq("school_id", sid!).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("classes").select("*").eq("school_id", sid!).order("grade"),
      ]);
      return { terms: t.data ?? [], classes: c.data ?? [] };
    },
  });
  useEffect(() => { if (base && !termId) setTermId(base.terms.find((t) => t.is_current)?.id ?? base.terms[0]?.id ?? ""); }, [base, termId]);
  const term = base?.terms.find((t) => t.id === termId);
  const klass = base?.classes.find((c) => c.id === classId);

  const { data, isLoading } = useQuery({
    queryKey: ["att-report", termId, classId],
    enabled: !!term && !!klass,
    queryFn: async () => {
      const { data: gradeLearners } = await supabase.from("learners").select("id, first_name, last_name, admission_number, stream")
        .eq("school_id", sid!).eq("grade", klass!.grade).eq("status", "active").order("last_name");
      const learners = (gradeLearners ?? []).filter((l) => streamMatches(l.stream, klass!.stream));
      const ids = learners.map((l) => l.id);
      let q = supabase.from("attendance").select("learner_id, status").in("learner_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (term!.start_date) q = q.gte("date", term!.start_date);
      if (term!.end_date) q = q.lte("date", term!.end_date);
      const { data: rows, error } = await q;
      if (error) throw error;
      return { learners, summary: summarizeAttendance(rows ?? []) };
    },
  });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  return (
    <>
      <PageHeader title="Termly Attendance Report" subtitle="Present and late count as attended." action={<div className="flex gap-2 print:hidden"><Link to="/attendance" className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-secondary">Absence notifications</Link>{data && <Button variant="outline" onClick={() => window.print()}>Print</Button>}</div>} />
      <div className="mb-4 flex flex-wrap gap-3 print:hidden">
        <Select value={termId} onValueChange={setTermId}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Term" /></SelectTrigger>
          <SelectContent>{base?.terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger className="w-52"><SelectValue placeholder="Choose a class" /></SelectTrigger>
          <SelectContent>{base?.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.stream ? `${c.grade} · ${c.stream}` : c.grade}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {term && !term.start_date && <p className="mb-3 text-sm text-muted-foreground">This term has no start/end dates, so all recorded days are included.</p>}
      {!klass ? <EmptyState>Pick a class.</EmptyState> : isLoading || !data ? <p className="text-muted-foreground">Loading…</p> : !data.learners.length ? <EmptyState>No active learners in this class.</EmptyState> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-muted-foreground">
              <tr>{["Learner", "Days", "Present", "Late", "Absent", "Authorised", "Rate"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {data.learners.map((l) => {
                const s = data.summary.get(l.id);
                return (
                  <tr key={l.id}>
                    <td className="p-3"><p className="font-medium">{l.first_name} {l.last_name}</p><p className="text-xs text-muted-foreground">{l.admission_number}</p></td>
                    <td className="p-3">{s?.total ?? 0}</td><td className="p-3">{s?.present ?? 0}</td><td className="p-3">{s?.late ?? 0}</td>
                    <td className="p-3">{s?.absent ?? 0}</td><td className="p-3">{s?.authorized ?? 0}</td>
                    <td className={`p-3 font-semibold ${s && s.rate < 80 ? "text-destructive" : ""}`}>{s ? `${s.rate}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
