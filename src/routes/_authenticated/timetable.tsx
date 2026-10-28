import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Wand2, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { streamLabel } from "@/lib/class-match";
import { DAYS, PERIODS_PER_DAY, PERIOD_MINUTES, fmt, periodTime, sectionFor, generateTimetable, clashesFor, allClashes, type Slot, type Request } from "@/lib/timetable";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const DESC = "Automatic CBC timetable: 35-minute Primary and 40-minute Junior/Senior periods with teacher and room clash detection.";
export const Route = createFileRoute("/_authenticated/timetable")({
  head: () => ({ meta: [{ title: brandTitle("Timetable") }, { name: "description", content: DESC }, { property: "og:title", content: brandTitle("Timetable") }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Timetable,
});

type View = "class" | "teacher" | "room";

function Timetable() {
  const { school, canManage } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["timetable", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [c, s, t, a, sl] = await Promise.all([
        supabase.from("classes").select("id, grade, stream").eq("school_id", sid!).order("grade"),
        supabase.from("subjects").select("id, name").eq("school_id", sid!).eq("active", true).order("name"),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!).order("last_name"),
        supabase.from("subject_assignments").select("class_id, subject_id, teacher_id").eq("school_id", sid!),
        supabase.from("timetable_slots").select("*").eq("school_id", sid!),
      ]);
      return { classes: c.data ?? [], subjects: s.data ?? [], teachers: t.data ?? [], assignments: a.data ?? [], slots: (sl.data ?? []) as Slot[] };
    },
  });
  const [view, setView] = useState<View>("class");
  const [focus, setFocus] = useState("");
  const [perWeek, setPerWeek] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState<{ key: string; bad: boolean } | null>(null);
  const [drag, setDrag] = useState<Slot | null>(null);

  const classLabel = useMemo(() => new Map((data?.classes ?? []).map((c) => [c.id, `${c.grade} ${streamLabel(c.stream)}`])), [data]);
  const subjName = useMemo(() => new Map((data?.subjects ?? []).map((s) => [s.id, s.name])), [data]);
  const teacherName = useMemo(() => new Map((data?.teachers ?? []).map((t) => [t.id, `${t.first_name} ${t.last_name}`])), [data]);
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  if (!data) return <p className="text-muted-foreground">Loading…</p>;
  const slots = data.slots;
  const clashes = allClashes(slots);
  const rooms = [...new Set(slots.map((s) => s.room).filter(Boolean))] as string[];
  const options = view === "class" ? data.classes.map((c) => [c.id, classLabel.get(c.id)!]) : view === "teacher" ? data.teachers.map((t) => [t.id, teacherName.get(t.id)!]) : rooms.map((r) => [r, r]);
  const shown = slots.filter((s) => (view === "class" ? s.class_id : view === "teacher" ? s.teacher_id : s.room) === focus);

  async function generate() {
    const reqs: Request[] = [];
    for (const a of data!.assignments) {
      const cls = data!.classes.find((c) => c.id === a.class_id);
      const section = cls && sectionFor(cls.grade);
      if (!cls || !section) continue;
      const n = Number(perWeek[a.subject_id] ?? 5);
      if (n > 0) reqs.push({ class_id: a.class_id, section, subject_id: a.subject_id, teacher_id: a.teacher_id, room: classLabel.get(a.class_id) ?? null, lessons: n });
    }
    if (!reqs.length) { toast.error("No subject–teacher assignments for Grade 1–12 classes. Assign teachers to class subjects first."); return; }
    if (!confirm("Replace the whole school timetable with a newly generated one?")) return;
    setBusy(true);
    const { slots: out, unplaced } = generateTimetable(reqs);
    const del = await supabase.from("timetable_slots").delete().eq("school_id", sid!);
    if (del.error) { setBusy(false); toast.error(del.error.message); return; }
    for (let i = 0; i < out.length; i += 500) {
      const { error } = await supabase.from("timetable_slots").insert(out.slice(i, i + 500).map((s) => ({ ...s, school_id: sid! })));
      if (error) { setBusy(false); toast.error(error.message); return; }
    }
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["timetable", sid] });
    toast[unplaced.length ? "warning" : "success"](unplaced.length
      ? `Placed ${out.length} lessons. ${unplaced.reduce((n, u) => n + u.missing, 0)} could not fit without a clash: ${unplaced.slice(0, 3).map((u) => `${classLabel.get(u.request.class_id)} ${subjName.get(u.request.subject_id)}`).join(", ")}…`
      : `Placed ${out.length} lessons with no clashes.`);
  }

  function candidate(s: Slot, day: number, period: number): Slot { return { ...s, day, period, ...periodTime(s.section, period) }; }
  async function drop(day: number, period: number) {
    if (!drag) return;
    const moved = candidate(drag, day, period);
    const c = clashesFor(moved, slots);
    setHover(null); setDrag(null);
    if (c.length) { toast.error(`Clash: ${c.map((x) => `${x.kind} with ${classLabel.get(x.b.class_id)} ${subjName.get(x.b.subject_id)} (${DAYS[x.b.day - 1]} ${fmt(x.b.start_min)})`).join("; ")}`); return; }
    const { error } = await supabase.from("timetable_slots").update({ day, period, start_min: moved.start_min, end_min: moved.end_min }).eq("id", drag.id!);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["timetable", sid] });
  }

  return (
    <>
      <div className="print:hidden"><PageHeader title="Timetable" subtitle={`Primary periods are ${PERIOD_MINUTES.Primary} min; Junior and Senior ${PERIOD_MINUTES.Junior} min. Clashes are checked by actual minutes.`} /></div>
      {canManage && (
        <details className="mb-4 rounded-xl border bg-card p-3 print:hidden">
          <summary className="cursor-pointer font-medium">Weekly lesson allocations & generate</summary>
          <p className="mt-2 text-xs text-muted-foreground">Enter the number of lessons per week for each learning area as set by KICD for your level (defaults to 5 — please confirm against the official allocation). Uses teacher assignments from Classes & Subjects.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {data.subjects.map((s) => (
              <label key={s.id} className="flex items-center justify-between gap-2 text-sm">{s.name}
                <Input type="number" min={0} max={12} className="w-20" value={perWeek[s.id] ?? "5"} onChange={(e) => setPerWeek({ ...perWeek, [s.id]: e.target.value })} />
              </label>
            ))}
          </div>
          <Button className="mt-3" onClick={generate} disabled={busy}><Wand2 className="mr-1 h-4 w-4" />{busy ? "Generating…" : "Generate timetable"}</Button>
        </details>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2 print:hidden">
        {(["class", "teacher", "room"] as View[]).map((v) => <Button key={v} variant={view === v ? "default" : "outline"} onClick={() => { setView(v); setFocus(""); }} className="capitalize">By {v}</Button>)}
        <Select value={focus} onValueChange={setFocus}><SelectTrigger className="w-60"><SelectValue placeholder={`Choose ${view}`} /></SelectTrigger>
          <SelectContent>{options.map(([id, label]) => <SelectItem key={id} value={id!}>{label}</SelectItem>)}</SelectContent></Select>
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" />Print</Button>
        <span className={`text-sm ${clashes.length ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{clashes.length ? `${clashes.length} clash(es) in the school timetable` : "No clashes"}</span>
      </div>
      {!slots.length ? <EmptyState>No timetable yet.{canManage ? " Set allocations above and press Generate." : ""}</EmptyState> : !focus ? <EmptyState>Choose a {view} to view its week.</EmptyState> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[760px] table-fixed text-xs">
            <thead className="bg-muted/50"><tr><th className="w-20 p-2 text-left">Period</th>{DAYS.map((d) => <th key={d} className="p-2 text-left">{d}</th>)}</tr></thead>
            <tbody className="divide-y">
              {Array.from({ length: PERIODS_PER_DAY }, (_, i) => i + 1).map((p) => (
                <tr key={p}>
                  <td className="p-2 align-top font-medium">P{p}</td>
                  {DAYS.map((_, di) => {
                    const day = di + 1, key = `${day}:${p}`;
                    const here = shown.filter((s) => s.day === day && s.period === p);
                    return (
                      <td key={key} className={`h-16 p-1 align-top ${hover?.key === key ? (hover.bad ? "bg-red-100" : "bg-green-100") : ""}`}
                        onDragOver={(e) => { if (!drag || !canManage) return; e.preventDefault(); const bad = clashesFor(candidate(drag, day, p), slots).length > 0; if (hover?.key !== key || hover.bad !== bad) setHover({ key, bad }); }}
                        onDragLeave={() => setHover(null)} onDrop={() => drop(day, p)}>
                        {here.map((s) => (
                          <div key={s.id} draggable={canManage} onDragStart={() => setDrag(s)} onDragEnd={() => { setDrag(null); setHover(null); }}
                            className={`mb-1 rounded border p-1 ${canManage ? "cursor-grab" : ""} ${clashesFor(s, slots).length ? "border-destructive bg-red-50" : "bg-primary/10"}`}>
                            <p className="font-semibold">{subjName.get(s.subject_id)}</p>
                            <p>{fmt(s.start_min)}–{fmt(s.end_min)} · {s.section}</p>
                            <p className="text-muted-foreground">{view !== "class" && classLabel.get(s.class_id)}{view !== "teacher" && (s.teacher_id ? ` ${teacherName.get(s.teacher_id) ?? ""}` : " No teacher")}{view !== "room" && s.room ? ` · ${s.room}` : ""}</p>
                          </div>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {canManage && slots.length > 0 && <p className="mt-2 text-xs text-muted-foreground print:hidden">Drag a lesson to another cell. Cells turn red when the move would clash with a teacher, room or class.</p>}
    </>
  );
}
