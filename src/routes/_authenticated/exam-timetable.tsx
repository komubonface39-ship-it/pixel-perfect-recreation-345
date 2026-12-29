import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, Save, Send } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { brandTitle } from "@/lib/brand";

type Band = "Senior" | "Junior" | "Primary" | "Lower Primary";
type DayKey = "Day 1 (Mon)" | "Day 2 (Tue)" | "Day 3 (Wed)" | "Day 4 (Thu)" | "Day 5 (Fri)";
type TimetableRow = { id: string; day: DayKey; band: Band; morning: string; midmorning: string; afternoon: string };
type LegacySession = { id: string; grade: string; date: string; subject_id: string; start: string; end: string; venue: string; instructions: string };
type ExamTimeSlot = { start: string; end: string };
type TimetableData = { rows: TimetableRow[]; sessionTimes: { morning: ExamTimeSlot; midmorning: ExamTimeSlot; afternoon: ExamTimeSlot; break: ExamTimeSlot; lunch: ExamTimeSlot }; lowerPrimaryNotes: string; sneNotes: string; rehearsalNotes: string; examinationOfficer: string; deputyPrincipal: string; dateIssued: string; legacySessions?: LegacySession[] };
type ExamRow = { id: string; title: string; term: number; academic_year: number; start_date: string | null; end_date: string | null; selected_grades: string[]; entries: TimetableData | LegacySession[]; status: "draft" | "published" };
const DAYS: DayKey[] = ["Day 1 (Mon)", "Day 2 (Tue)", "Day 3 (Wed)", "Day 4 (Thu)", "Day 5 (Fri)"];
const BANDS: Band[] = ["Senior", "Junior", "Primary", "Lower Primary"];
const ALL_GRADES = ["PP1","PP2","Grade 1","Grade 2","Grade 3","Grade 4","Grade 5","Grade 6","Grade 7","Grade 8","Grade 9","Grade 10","Grade 11","Grade 12"];
const bandFor = (grade: string): Band | null => {
  if (/^Grade (10|11|12)$/.test(grade)) return "Senior";
  if (/^Grade [789]$/.test(grade)) return "Junior";
  if (/^Grade [456]$/.test(grade)) return "Primary";
  if (/^Grade [123]$/.test(grade) || grade === "PP1" || grade === "PP2") return "Lower Primary";
  return null;
};
const blankRows = (bands: Band[]): TimetableRow[] => DAYS.flatMap(day => bands.map(band => ({ id: crypto.randomUUID(), day, band, morning: "", midmorning: "", afternoon: "" })));
const DEFAULT_SESSION_TIMES = { morning: { start: "08:30", end: "10:30" }, midmorning: { start: "11:00", end: "13:00" }, afternoon: { start: "14:00", end: "16:00" }, break: { start: "10:30", end: "11:00" }, lunch: { start: "13:00", end: "14:00" } };
const emptyData = (): TimetableData => ({ rows: [], sessionTimes: DEFAULT_SESSION_TIMES, lowerPrimaryNotes: "Conduct short oral and observation tasks during Day 1–3 morning and midmorning sessions in English, Kiswahili/KSL, Indigenous Languages, Mathematics, Environmental Activities, CRE/IRE/HRE and Creative Activities.", sneNotes: "Grant 10–30 extra minutes per paper for learners requiring approved SNE time extensions, including Hearing Impaired and Braille candidates.", rehearsalNotes: "Hold a 60–90 minute candidate briefing on the Friday before Day 1 to confirm seating and examination room rules.", examinationOfficer: "", deputyPrincipal: "", dateIssued: "" });
const formatTime = (value: string) => { const [hour, minute] = value.split(":").map(Number); const suffix = hour >= 12 ? "p.m." : "a.m."; const displayHour = hour % 12 || 12; return `${displayHour}:${String(minute).padStart(2, "0")} ${suffix}`; };
const formatRange = (slot: ExamTimeSlot) => `${formatTime(slot.start)}–${formatTime(slot.end)}`;
export const Route = createFileRoute("/_authenticated/exam-timetable")({
  head: () => ({ meta: [{ title: brandTitle("Examination Timetable") }] }),
  component: ExamTimetable,
});
function ExamTimetable() {
  const { school, canManage } = useSchool();
  const schoolId = school?.id;
  const qc = useQueryClient();
  const db = supabase as any;
  const [title, setTitle] = useState("Unified School Examination Timetable");
  const [term, setTerm] = useState("1");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [data, setData] = useState<TimetableData>(emptyData());
  const [activeId, setActiveId] = useState("");
  const [busy, setBusy] = useState(false);
  const classes = useQuery({ queryKey: ["exam-classes", schoolId], enabled: !!schoolId, queryFn: async () => { const { data, error } = await supabase.from("classes").select("id,grade").eq("school_id", schoolId!).order("grade"); if (error) throw error; return data ?? []; } });
  const records = useQuery({ queryKey: ["exam-timetables", schoolId], enabled: !!schoolId, queryFn: async () => { const { data, error } = await db.from("exam_timetables").select("*").eq("school_id", schoolId).order("academic_year", { ascending: false }).order("term", { ascending: false }); if (error) throw error; return (data ?? []) as ExamRow[]; } });
  const available = useMemo(() => ALL_GRADES.filter(g => (classes.data ?? []).some(c => c.grade.trim() === g)), [classes.data]);
  const selectedBands = useMemo(() => BANDS.filter(b => selected.some(g => bandFor(g) === b)), [selected]);
  const legacySessions = data.legacySessions ?? [];
  function toggleGrade(grade: string, checked: boolean) {
    const next = checked ? [...selected, grade] : selected.filter(g => g !== grade);
    setSelected(next);
    const bands = BANDS.filter(b => next.some(g => bandFor(g) === b));
    setData(v => ({ ...v, rows: v.rows.filter(r => bands.includes(r.band)) }));
  }
  function startNew() {
    setActiveId(""); setTitle("Unified School Examination Timetable"); setTerm("1"); setYear(String(new Date().getFullYear()));
    setStartDate(""); setEndDate(""); setSelected([]); setData(emptyData());
  }
  function load(record: ExamRow) {
    setActiveId(record.id); setTitle(record.title); setTerm(String(record.term)); setYear(String(record.academic_year));
    setStartDate(record.start_date ?? ""); setEndDate(record.end_date ?? ""); setSelected(record.selected_grades ?? []);
    if (Array.isArray(record.entries)) {
      setData({ ...emptyData(), legacySessions: record.entries });
      toast.info("This is an older timetable. Its sessions are preserved below; create a new unified layout to use the new format.");
    } else {
      const saved = record.entries as TimetableData;
      setData({ ...emptyData(), ...saved, sessionTimes: { ...DEFAULT_SESSION_TIMES, ...(saved.sessionTimes ?? {}) }, rows: saved.rows ?? [] });
    }
  }
  function prepareRows() {
    setData(v => {
      const existing = new Set(v.rows.map(r => `${r.day}|${r.band}`));
      const missing = DAYS.flatMap(day => selectedBands.filter(band => !existing.has(`${day}|${band}`)).map(band => ({ id: crypto.randomUUID(), day, band, morning: "", midmorning: "", afternoon: "" })));
      return { ...v, rows: [...v.rows, ...missing].sort((a,b) => DAYS.indexOf(a.day)-DAYS.indexOf(b.day) || BANDS.indexOf(a.band)-BANDS.indexOf(b.band)) };
    });
  }
  function updateRow(id: string, patch: Partial<TimetableRow>) {
    setData(v => ({ ...v, rows: v.rows.map(row => row.id === id ? { ...row, ...patch } : row) }));
  }
  async function save(publish = false) {
    if (!schoolId || !canManage) return;
    if (!title.trim() || !selected.length || !startDate || !endDate || endDate < startDate) return toast.error("Enter a title, select grades and provide a valid examination date range.");
    if (!data.rows.length || !data.rows.some(r => r.morning.trim() || r.midmorning.trim() || r.afternoon.trim())) return toast.error("Add at least one session to the timetable.");
    setBusy(true);
    const payload = { school_id: schoolId, title: title.trim(), term: Number(term), academic_year: Number(year), start_date: startDate, end_date: endDate, selected_grades: selected, entries: data, status: publish ? "published" : "draft", updated_at: new Date().toISOString() };
    const result = activeId
      ? await db.from("exam_timetables").update(payload).eq("id", activeId).select("id").single()
      : await db.from("exam_timetables").insert({ ...payload, created_by: (await supabase.auth.getUser()).data.user?.id ?? null }).select("id").single();
    setBusy(false);
    if (result.error) return toast.error(result.error.message);
    setActiveId(result.data.id); await qc.invalidateQueries({ queryKey: ["exam-timetables", schoolId] });
    toast.success(publish ? "Unified examination timetable published." : "Unified examination timetable saved as draft.");
  }
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  if (classes.isError || records.isError) return <EmptyState>Examination timetables could not be loaded. Refresh to try again.</EmptyState>;
  if (!classes.data || !records.data) return <p className="text-muted-foreground">Loading examination workspace…</p>;
  return <div className="space-y-5">
    <PageHeader title="Examination Timetable" subtitle="Create one unified school examination schedule across Senior, Junior, Primary and Lower Primary." />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={startNew}>New timetable</Button><Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4"/>Print timetable</Button></div>
      {activeId && <Badge variant="secondary">Editing saved timetable</Badge>}
    </div>
    <section className="rounded-xl border bg-card p-4 space-y-4">
      <h2 className="font-semibold">School and examination details</h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1"><Label>School name</Label><Input value={school.name} readOnly /></div>
        <div className="space-y-1"><Label>Timetable title / assessment</Label><Input value={title} onChange={e => setTitle(e.target.value)} disabled={!canManage}/></div>
        <div className="space-y-1"><Label>Term</Label><Select value={term} onValueChange={setTerm} disabled={!canManage}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{[1,2,3].map(n=><SelectItem key={n} value={String(n)}>Term {n}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label>Academic year</Label><Input type="number" value={year} onChange={e => setYear(e.target.value)} disabled={!canManage}/></div>
        <div className="space-y-1"><Label>First examination date</Label><Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} disabled={!canManage}/></div>
        <div className="space-y-1"><Label>Last examination date</Label><Input type="date" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} disabled={!canManage}/></div>
      </div>
      <div className="space-y-2"><div className="flex items-center justify-between"><Label>Grades included in this unified timetable</Label><span className="text-xs text-muted-foreground">{selected.length} selected</span></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">{available.map(grade => <label key={grade} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><Checkbox checked={selected.includes(grade)} disabled={!canManage} onCheckedChange={v => toggleGrade(grade, v === true)}/>{grade}</label>)}</div>
        <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!canManage} onClick={() => setSelected(available)}>Select all available</Button><Button type="button" size="sm" variant="ghost" disabled={!canManage} onClick={() => { setSelected([]); setData(v => ({...v, rows:[]})); }}>Clear selection</Button><Button type="button" size="sm" variant="secondary" disabled={!canManage || !selected.length} onClick={prepareRows}>Generate five-day layout</Button></div>
        <p className="text-xs text-muted-foreground">Senior: Grades 10–12 · Junior: Grades 7–9 · Primary: Grades 4–6 · Lower Primary: Grades 1–3 and PP1–PP2.</p>
      </div>
    </section>
    <div id="exam-print" className="space-y-4">
      <section className="rounded-xl border bg-card p-4 space-y-3">
        <div className="text-center space-y-1"><h1 className="text-xl font-bold tracking-wide text-primary uppercase">{school.name}</h1><h2 className="text-lg font-bold uppercase">{title}</h2><p className="text-sm text-muted-foreground">Senior School (Grades 10–12) · Junior School (Grades 7–9) · Primary School (Grades 4–6), with Lower Primary Notes</p><p className="text-sm font-medium">Term {term} / {year} · {startDate || "Exam start"} to {endDate || "Exam end"}</p></div>
        <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Unified examination programme</h3><span className="text-xs text-muted-foreground">{selected.length} grades selected</span></div>
        <div className="grid gap-3 sm:grid-cols-3">{(["morning","midmorning","afternoon"] as const).map((slot) => <div key={slot} className="rounded-lg border p-3 space-y-2"><h4 className="font-medium capitalize">{slot === "midmorning" ? "Midmorning" : slot} session</h4><div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Starts</Label><Input type="time" value={data.sessionTimes[slot].start} disabled={!canManage} onChange={e=>setData(v=>({...v,sessionTimes:{...v.sessionTimes,[slot]:{...v.sessionTimes[slot],start:e.target.value}}}))}/></div><div className="space-y-1"><Label>Ends</Label><Input type="time" value={data.sessionTimes[slot].end} disabled={!canManage} onChange={e=>setData(v=>({...v,sessionTimes:{...v.sessionTimes,[slot]:{...v.sessionTimes[slot],end:e.target.value}}}))}/></div></div></div>)}</div>
        <div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border p-3 space-y-2"><h4 className="font-medium">Break / room reset</h4><div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Starts</Label><Input type="time" value={data.sessionTimes.break.start} disabled={!canManage} onChange={e=>setData(v=>({...v,sessionTimes:{...v.sessionTimes,break:{...v.sessionTimes.break,start:e.target.value}}}))}/></div><div className="space-y-1"><Label>Ends</Label><Input type="time" value={data.sessionTimes.break.end} disabled={!canManage} onChange={e=>setData(v=>({...v,sessionTimes:{...v.sessionTimes,break:{...v.sessionTimes.break,end:e.target.value}}}))}/></div></div></div><div className="rounded-lg border p-3 space-y-2"><h4 className="font-medium">Lunch break</h4><div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Starts</Label><Input type="time" value={data.sessionTimes.lunch.start} disabled={!canManage} onChange={e=>setData(v=>({...v,sessionTimes:{...v.sessionTimes,lunch:{...v.sessionTimes.lunch,start:e.target.value}}}))}/></div><div className="space-y-1"><Label>Ends</Label><Input type="time" value={data.sessionTimes.lunch.end} disabled={!canManage} onChange={e=>setData(v=>({...v,sessionTimes:{...v.sessionTimes,lunch:{...v.sessionTimes.lunch,end:e.target.value}}}))}/></div></div></div></div>
        {data.rows.length === 0 ? <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Select grades and choose “Generate five-day layout” to create the timetable grid.</div> :
          <div className="overflow-x-auto"><table className="w-full min-w-[850px] border-collapse text-sm">
            <thead><tr className="bg-primary text-primary-foreground"><th className="border p-2 text-left w-[15%]">Day &amp; Level</th><th className="border p-2 text-left">Morning ({formatRange(data.sessionTimes.morning)})</th><th className="border p-2 text-left">Midmorning ({formatRange(data.sessionTimes.midmorning)})</th><th className="border p-2 text-left">Afternoon ({formatRange(data.sessionTimes.afternoon)})</th></tr></thead>
            <tbody>{DAYS.flatMap(day => BANDS.filter(band => selectedBands.includes(band)).map(band => data.rows.find(r => r.day === day && r.band === band)).filter((r): r is TimetableRow => !!r).map(row => <tr key={row.id} className="even:bg-muted/40">
              <th className="border p-2 text-left align-top"><div className="font-semibold">{row.day}</div><div className="text-xs font-normal text-muted-foreground">{row.band}</div></th>
              {(["morning","midmorning","afternoon"] as const).map(slot => <td key={slot} className="border p-1 align-top"><textarea aria-label={`${row.day} ${row.band} ${slot}`} className="min-h-[74px] w-full resize-y rounded-md bg-transparent p-2 text-sm outline-none focus:ring-1 focus:ring-ring print:min-h-0" placeholder="Enter subject, paper or activity…" value={row[slot]} onChange={e => updateRow(row.id, {[slot]:e.target.value})} disabled={!canManage}/></td>)}
            </tr>))}</tbody>
          </table></div>}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-4"><h3 className="font-semibold mb-2">Daily Bell Schedule</h3><ol className="list-decimal space-y-2 pl-5 text-sm">{["8:10 a.m. — Candidates settle in exam rooms; invigilators verify assessment/admission numbers.", `${formatRange(data.sessionTimes.morning)} — Morning session. Shorter Primary and Junior papers remain supervised until collection.`, `${formatRange(data.sessionTimes.break)} — Break and room reset.`, `${formatRange(data.sessionTimes.midmorning)} — Midmorning session.`, `${formatRange(data.sessionTimes.lunch)} — Lunch break.`, `${formatRange(data.sessionTimes.afternoon)} — Afternoon session; scripts sealed and handed to the examination office at ${formatTime(data.sessionTimes.afternoon.end)}.`].map(item => <li key={item}>{item}</li>)}</ol></section>
        <section className="rounded-xl border bg-card p-4 space-y-3"><h3 className="font-semibold">Administration &amp; Inclusion Notes</h3>
          <div className="space-y-1"><Label>Lower Primary (Grades 1–3)</Label><textarea className="min-h-20 w-full rounded-md border bg-transparent p-2 text-sm" value={data.lowerPrimaryNotes} onChange={e => setData(v=>({...v,lowerPrimaryNotes:e.target.value}))} disabled={!canManage}/></div>
          <div className="space-y-1"><Label>SNE time extensions</Label><textarea className="min-h-16 w-full rounded-md border bg-transparent p-2 text-sm" value={data.sneNotes} onChange={e => setData(v=>({...v,sneNotes:e.target.value}))} disabled={!canManage}/></div>
          <div className="space-y-1"><Label>Candidate briefing / rehearsal</Label><textarea className="min-h-16 w-full rounded-md border bg-transparent p-2 text-sm" value={data.rehearsalNotes} onChange={e => setData(v=>({...v,rehearsalNotes:e.target.value}))} disabled={!canManage}/></div>
        </section>
      </div>
      <section className="rounded-xl border bg-card p-4"><h3 className="font-semibold mb-3">Approval and issue details</h3><div className="grid gap-3 sm:grid-cols-3"><div className="space-y-1"><Label>Examination Officer</Label><Input value={data.examinationOfficer} onChange={e=>setData(v=>({...v,examinationOfficer:e.target.value}))} placeholder="Name / signature" disabled={!canManage}/></div><div className="space-y-1"><Label>Deputy Head / Principal</Label><Input value={data.deputyPrincipal} onChange={e=>setData(v=>({...v,deputyPrincipal:e.target.value}))} placeholder="Name / signature" disabled={!canManage}/></div><div className="space-y-1"><Label>Date issued</Label><Input type="date" value={data.dateIssued} onChange={e=>setData(v=>({...v,dateIssued:e.target.value}))} disabled={!canManage}/></div></div></section>
      {legacySessions.length > 0 && <section className="rounded-xl border border-amber-300 bg-amber-50/50 p-4 text-sm"><h3 className="font-semibold">Previous timetable sessions (preserved)</h3><p className="text-muted-foreground mb-2">These entries were saved in the earlier timetable format and have been retained for reference.</p><ul className="list-disc pl-5">{legacySessions.map(s=><li key={s.id}>{s.grade} · {s.date} · {s.start}–{s.end} · {s.instructions || "Legacy session"}</li>)}</ul></section>}
    </div>
    {canManage && <div className="flex flex-wrap justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={()=>save(false)} disabled={busy}><Save className="mr-2 h-4 w-4"/>Save draft</Button><Button onClick={()=>save(true)} disabled={busy}><Send className="mr-2 h-4 w-4"/>Publish timetable</Button></div>}
    <section className="rounded-xl border bg-card p-4"><h3 className="font-semibold mb-3">Saved examination timetables</h3>{records.data.length===0?<p className="text-sm text-muted-foreground">No saved examination timetables yet.</p>:<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{records.data.map(record=><button key={record.id} type="button" onClick={()=>load(record)} className={`rounded-lg border p-3 text-left hover:bg-muted ${activeId===record.id?"border-primary bg-muted":""}`}><div className="flex items-center justify-between gap-2"><span className="font-medium">{record.title}</span><Badge variant={record.status==="published"?"default":"secondary"}>{record.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">Term {record.term} · {record.academic_year} · {(record.selected_grades??[]).length} grades</p></button>)}</div>}</section>
    <style>{`@media print { body * { visibility: hidden !important; } #exam-print, #exam-print * { visibility: visible !important; } #exam-print { position: absolute; inset: 0; width: 100%; padding: 8mm; background: white !important; color: #111 !important; } #exam-print textarea, #exam-print input { border: 0 !important; box-shadow: none !important; resize: none !important; color: #111 !important; } #exam-print section { break-inside: avoid; border-color: #999 !important; } #exam-print table { font-size: 9pt; } #exam-print th, #exam-print td { border: 1px solid #777 !important; } }`}</style>
  </div>;
}
