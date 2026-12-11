import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { streamMatches } from "@/lib/class-match";
import { AbsenceNotifications } from "@/components/absence-notifications";
import type { Database } from "@/integrations/supabase/types";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/attendance")({
  head: () => ({ meta: [{ title: brandTitle("Attendance") }, { name: "description", content: "Record daily learner attendance and review register corrections." }, { property: "og:title", content: brandTitle("Attendance") }, { property: "og:description", content: "Record daily learner attendance and review register corrections." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Attendance,
});

type Status = Database["public"]["Enums"]["attendance_status"];
const OPTIONS: { value: Status; label: string; cls: string }[] = [
  { value: "present", label: "P", cls: "bg-success text-primary-foreground" },
  { value: "late", label: "L", cls: "bg-warning text-accent-foreground" },
  { value: "absent", label: "A", cls: "bg-destructive text-destructive-foreground" },
  { value: "authorized", label: "AA", cls: "bg-secondary text-secondary-foreground" },
];
const today = () => new Date().toISOString().slice(0, 10);

function Attendance() {
  const { school, userId } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const [cls, setCls] = useState("");
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState<Record<string, { status: Status; reason: string }>>({});
  const [busy, setBusy] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes-list", sid],
    enabled: !!sid,
    queryFn: async () => (await supabase.from("classes").select("*").eq("school_id", sid!).order("grade")).data ?? [],
  });
  const klass = classes.find((c) => c.id === cls);

  const { data } = useQuery({
    queryKey: ["register", sid, cls, date],
    enabled: !!klass,
    queryFn: async () => {
      const { data: gradeLearners } = await supabase.from("learners").select("id, first_name, last_name, admission_number, stream")
        .eq("school_id", sid!).eq("grade", klass!.grade).eq("status", "active").order("last_name");
      const learners = (gradeLearners ?? []).filter((l) => streamMatches(l.stream, klass!.stream));
      const ids = learners.map((l) => l.id);
      const { data: rows } = ids.length ? await supabase.from("attendance").select("*").eq("date", date).in("learner_id", ids) : { data: [] };
      return { learners, rows: rows ?? [] };
    },
  });

  useEffect(() => {
    if (!data) return;
    const m: typeof marks = {};
    data.learners.forEach((l) => {
      const r = data.rows.find((x) => x.learner_id === l.id);
      m[l.id] = { status: r?.status ?? "present", reason: r?.reason ?? "" };
    });
    setMarks(m);
  }, [data]);

  const { data: summary } = useQuery({
    queryKey: ["att-summary", sid, date],
    enabled: !!sid,
    queryFn: async () => {
      const { data } = await supabase.from("attendance").select("status").eq("school_id", sid!).eq("date", date);
      const c: Record<string, number> = { present: 0, late: 0, absent: 0, authorized: 0 };
      data?.forEach((r) => (c[r.status] = (c[r.status] ?? 0) + 1));
      return c;
    },
  });

  async function save() {
    if (!data) return;
    setBusy(true);
    const existing = new Map(data.rows.map((r) => [r.learner_id, r]));
    const inserts = data.learners.filter((l) => !existing.has(l.id)).map((l) => ({
      school_id: sid!, learner_id: l.id, date, status: marks[l.id]!.status, reason: marks[l.id]!.reason || null, recorded_by: userId,
    }));
    const updates = data.learners.filter((l) => {
      const r = existing.get(l.id);
      return r && (r.status !== marks[l.id]!.status || (r.reason ?? "") !== marks[l.id]!.reason);
    });
    let err = inserts.length ? (await supabase.from("attendance").insert(inserts)).error : null;
    for (const l of updates) {
      if (err) break;
      err = (await supabase.from("attendance").update({ status: marks[l.id]!.status, reason: marks[l.id]!.reason || null }).eq("id", existing.get(l.id)!.id)).error;
    }
    setBusy(false);
    if (err) { toast.error(err.message); return; }
    toast.success(data.rows.length ? `Register updated (${updates.length} correction${updates.length === 1 ? "" : "s"})` : "Register saved");
    qc.invalidateQueries({ queryKey: ["register"] });
    qc.invalidateQueries({ queryKey: ["att-summary"] });
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;

  return (
    <>
      <PageHeader title="Attendance" subtitle="Daily class register. P present · L late · A absent · AA authorised absence." />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {OPTIONS.map((o) => (
          <div key={o.value} className="rounded-xl border bg-card p-3">
            <p className="font-display text-2xl font-bold">{summary?.[o.value] ?? 0}</p>
            <p className="text-xs capitalize text-muted-foreground">{o.value} school-wide</p>
          </div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <Select value={cls} onValueChange={setCls}>
          <SelectTrigger className="w-52"><SelectValue placeholder="Choose a class" /></SelectTrigger>
          <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.stream ? `${c.grade} · ${c.stream}` : c.grade}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
      </div>
      {!klass ? <EmptyState>Pick a class to take the register.</EmptyState> : !data?.learners.length ? (
        <EmptyState>No active learners in {klass.grade} {klass.stream ?? ""}.</EmptyState>
      ) : (
        <>
          <div className="divide-y rounded-xl border bg-card">
            {data.learners.map((l) => {
              const m = marks[l.id];
              return (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{l.first_name} {l.last_name}</p>
                    <p className="text-xs text-muted-foreground">{l.admission_number}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {OPTIONS.map((o) => (
                      <button key={o.value} type="button" aria-label={o.value}
                        onClick={() => setMarks({ ...marks, [l.id]: { status: o.value, reason: m?.reason ?? "" } })}
                        className={`h-9 min-w-9 rounded-md border px-2 text-sm font-semibold ${m?.status === o.value ? o.cls : "text-muted-foreground"}`}>
                        {o.label}
                      </button>
                    ))}
                  </div>
                  {m && m.status !== "present" && (
                    <Input placeholder="Reason" value={m.reason} onChange={(e) => setMarks({ ...marks, [l.id]: { ...m, reason: e.target.value } })} className="w-full" />
                  )}
                </div>
              );
            })}
          </div>
          <Button className="mt-4 w-full sm:w-auto" onClick={save} disabled={busy}>{data.rows.length ? "Save corrections" : "Save register"}</Button>
        </>
      )}
      <AbsenceNotifications />
    </>
  );
}
