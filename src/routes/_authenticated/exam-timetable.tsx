import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Printer, Save, Send } from "lucide-react";
import * as XLSX from "xlsx";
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
type PaperPlacement = { id: string; day: DayKey; grade: string; paper: string; date: string; start: string; end: string; venue: string; teacher_ids: string[] };
type TimetableData = { rows: TimetableRow[]; paperPlacements: PaperPlacement[]; sessionTimes: { morning: ExamTimeSlot; midmorning: ExamTimeSlot; afternoon: ExamTimeSlot; break: ExamTimeSlot; lunch: ExamTimeSlot }; lowerPrimaryNotes: string; sneNotes: string; rehearsalNotes: string; examinationOfficer: string; deputyPrincipal: string; dateIssued: string; legacySessions?: LegacySession[] };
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
const emptyData = (): TimetableData => ({ rows: [], paperPlacements: [], sessionTimes: DEFAULT_SESSION_TIMES, lowerPrimaryNotes: "Conduct short oral and observation tasks during Day 1–3 morning and midmorning sessions in English, Kiswahili/KSL, Indigenous Languages, Mathematics, Environmental Activities, CRE/IRE/HRE and Creative Activities.", sneNotes: "Grant 10–30 extra minutes per paper for learners requiring approved SNE time extensions, including Hearing Impaired and Braille candidates.", rehearsalNotes: "Hold a 60–90 minute candidate briefing on the Friday before Day 1 to confirm seating and examination room rules.", examinationOfficer: "", deputyPrincipal: "", dateIssued: "" });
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
  const teachers = useQuery({ queryKey: ["exam-officials", schoolId], enabled: !!schoolId, queryFn: async () => { const { data, error } = await supabase.from("teachers").select("id,first_name,last_name,status").eq("school_id", schoolId!).order("last_name"); if (error) throw error; return (data ?? []).filter(t => !t.status || t.status === "active"); } });
  const records = useQuery({ queryKey: ["exam-timetables", schoolId], enabled: !!schoolId, queryFn: async () => { const { data, error } = await db.from("exam_timetables").select("*").eq("school_id", schoolId).order("academic_year", { ascending: false }).order("term", { ascending: false }); if (error) throw error; return (data ?? []) as ExamRow[]; } });
  const available = useMemo(() => ALL_GRADES.filter(g => (classes.data ?? []).some(c => c.grade.trim() === g)), [classes.data]);
  const selectedBands = useMemo(() => BANDS.filter(b => selected.some(g => bandFor(g) === b)), [selected]);
  const legacySessions = data.legacySessions ?? [];
  function addPaperPlacement() { const grade = selected[0]; if (!grade) return toast.error("Select a grade before adding an examination paper."); setData(v => ({ ...v, paperPlacements: [...(v.paperPlacements ?? []), { id: crypto.randomUUID(), day: DAYS[0], grade, paper: "", date: startDate, start: "08:30", end: "10:30", venue: "", teacher_ids: [] }] })); }
  function updatePaperPlacement(id: string, patch: Partial<PaperPlacement>) { setData(v => ({ ...v, paperPlacements: (v.paperPlacements ?? []).map(p => p.id === id ? { ...p, ...patch } : p) })); }
  function removePaperPlacement(id: string) { setData(v => ({ ...v, paperPlacements: (v.paperPlacements ?? []).filter(p => p.id !== id) })); }
  function downloadEditableWorkbook() {
    const teacherName = (id: string) => { const t = teachers.data?.find(x => x.id === id); return t ? t.first_name + " " + t.last_name : ""; };
    const papers = (data.paperPlacements ?? []).map(p => ({ Day: p.day, Date: p.date, Grade: p.grade, Paper: p.paper, "Start Time": p.start, "End Time": p.end, Venue: p.venue, "Invigilating Teachers": p.teacher_ids.map(teacherName).filter(Boolean).join("; ") }));
    const grid = data.rows.map(r => ({ Day: r.day, Level: r.band, Morning: r.morning, Midmorning: r.midmorning, Afternoon: r.afternoon }));
    const settings = [
      { Setting: "School", Value: school?.name ?? "" }, { Setting: "Timetable title", Value: title }, { Setting: "Term", Value: term }, { Setting: "Academic year", Value: year },
      { Setting: "Start date", Value: startDate }, { Setting: "End date", Value: endDate },
      ...Object.entries(data.sessionTimes).flatMap(([key, slot]) => [{ Setting: key + " start", Value: slot.start }, { Setting: key + " end", Value: slot.end }]),
      { Setting: "Examination Officer", Value: data.examinationOfficer }, { Setting: "Deputy Head / Principal", Value: data.deputyPrincipal }, { Setting: "Date issued", Value: data.dateIssued },
      { Setting: "Lower Primary notes", Value: data.lowerPrimaryNotes }, { Setting: "SNE notes", Value: data.sneNotes }, { Setting: "Candidate briefing", Value: data.rehearsalNotes },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(papers), "Paper Schedule");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(grid), "Daily Timetable");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(settings), "Settings");
    const safeName = (title || "examination-timetable").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    XLSX.writeFile(wb, safeName + ".xlsx");
    toast.success("Editable Excel timetable downloaded.");
  }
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
    if (!data.rows.length || !data.rows.some(r => r.morning.trim() || r.midmorning.trim() || r.afternoon.trim()) && !(data.paperPlacements ?? []).length) return toast.error("Add timetable sessions or at least one examination paper.");
    if ((data.paperPlacements ?? []).some(p => !p.grade || !selected.includes(p.grade) || !p.paper.trim() || !p.date || !p.start || !p.end || p.start >= p.end)) return toast.error("Complete every paper placement and ensure its end time is after its start time.");
    const placements = data.paperPlacements ?? [];
    for (let i = 0; i < placements.length; i++) for (let j = i + 1; j < placements.length; j++) { const a = placements[i]!, b = placements[j]!; if (a.date !== b.date || a.start >= b.end || b.start >= a.end) continue; if (a.venue.trim() && a.venue.trim().toLowerCase() === b.venue.trim().toLowerCase()) return toast.error("The same examination venue is assigned to overlapping papers."); if (a.teacher_ids.some(id => b.teacher_ids.includes(id))) return toast.error("A teacher is assigned to overlapping examination papers. Check invigilation duties."); }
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
  if (classes.isError || records.isError || teachers.isError) return <EmptyState>Examination timetables could not be loaded. Refresh to try again.</EmptyState>;
  if (!classes.data || !records.data || !teachers.data) return <p className="text-muted-foreground">Loading examination workspace…</p>;
  if (!canManage) {
    const published = records.data.filter((record) => record.status === "published");
    return <div className="space-y-4">
      <PageHeader title="Published Examination Timetables" subtitle="View and print examination schedules published by your school. Teachers cannot create or edit examination timetables." />
      {published.length === 0 ? <EmptyState>No published examination timetables are available.</EmptyState> : published.map((record) => {
        const entries = Array.isArray(record.entries) ? null : record.entries as TimetableData;
        return <section key={record.id} className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 className="font-semibold">{record.title}</h2><p className="text-sm text-muted-foreground">Term {record.term} · {record.academic_year}{record.start_date ? ` · ${record.start_date}` : ""}{record.end_date ? ` to ${record.end_date}` : ""}</p></div>
            <Button variant="outline" onClick={() => { setActiveId(record.id); setTitle(record.title); setTerm(String(record.term)); setYear(String(record.academic_year)); setStartDate(record.start_date ?? ""); setEndDate(record.end_date ?? ""); setSelected(record.selected_grades ?? []); setData(entries ? { ...emptyData(), ...entries } : { ...emptyData(), legacySessions: record.entries as LegacySession[] }); window.setTimeout(() => window.print(), 100); }}><Printer className="mr-2 h-4 w-4"/>Print / Save PDF</Button>
          </div>
          <p className="text-sm text-muted-foreground">Grades: {record.selected_grades.join(", ") || "—"}</p>
          {entries?.rows?.length ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Day</th><th className="p-2 text-left">Level</th><th className="p-2 text-left">Morning</th><th className="p-2 text-left">Midmorning</th><th className="p-2 text-left">Afternoon</th></tr></thead><tbody>{entries.rows.map((row) => <tr key={row.id} className="border-t"><td className="p-2">{row.day}</td><td className="p-2">{row.band}</td><td className="p-2">{row.morning || "—"}</td><td className="p-2">{row.midmorning || "—"}</td><td className="p-2">{row.afternoon || "—"}</td></tr>)}</tbody></table></div> : null}
          {entries?.paperPlacements?.length ? <div><h3 className="mb-2 text-sm font-semibold">Examination papers</h3><ul className="space-y-1 text-sm">{entries.paperPlacements.map((paper) => <li key={paper.id}>{paper.date} · {paper.grade} · {paper.paper} · {formatRange({start:paper.start,end:paper.end})}{paper.venue ? ` · ${paper.venue}` : ""}</li>)}</ul></div> : null}
          {!entries && <p className="text-sm text-muted-foreground">Legacy schedule format. Use Print / Save PDF to view the published version.</p>}
        </section>;
      })}
    </div>;
  }
  return <div className="space-y-5">
    <PageHeader title="Examination Timetable" subtitle="Create one unified school examination schedule across Senior, Junior, Primary and Lower Primary." />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={startNew}>New timetable</Button><Button variant="outline" onClick={downloadEditableWorkbook}><Download className="mr-2 h-4 w-4"/>Download editable Excel</Button><Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4"/>Print / Save PDF</Button></div>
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
    <section className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Examination papers &amp; invigilation</h2><p className="text-sm text-muted-foreground">Set the exact date and time for each paper and assign the teachers officiating it.</p></div><Button size="sm" onClick={addPaperPlacement} disabled={!canManage || !selected.length}>Add paper placement</Button></div>
      {(data.paperPlacements ?? []).length === 0 ? <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">No individual papers added yet. Add a paper to set its exact sitting time and invigilators.</p> :
      <div className="space-y-3">{data.paperPlacements.map(p => <div key={p.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="space-y-1"><Label>Examination day</Label><Select value={p.day} disabled={!canManage} onValueChange={v=>updatePaperPlacement(p.id,{day:v as DayKey})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{DAYS.map(d=><SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label>Grade</Label><Select value={p.grade} disabled={!canManage} onValueChange={v=>updatePaperPlacement(p.id,{grade:v})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{selected.map(g=><SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-1"><Label>Paper / Subject</Label><Input value={p.paper} disabled={!canManage} placeholder="e.g. Mathematics Paper 1" onChange={e=>updatePaperPlacement(p.id,{paper:e.target.value})}/></div>
        <div className="space-y-1"><Label>Examination date</Label><Input type="date" value={p.date} min={startDate || undefined} max={endDate || undefined} disabled={!canManage} onChange={e=>updatePaperPlacement(p.id,{date:e.target.value})}/></div>
        <div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Paper starts</Label><Input type="time" value={p.start} disabled={!canManage} onChange={e=>updatePaperPlacement(p.id,{start:e.target.value})}/></div><div className="space-y-1"><Label>Paper ends</Label><Input type="time" value={p.end} disabled={!canManage} onChange={e=>updatePaperPlacement(p.id,{end:e.target.value})}/></div></div>
        <div className="space-y-1"><Label>Room / Venue</Label><Input value={p.venue} disabled={!canManage} placeholder="Exam room" onChange={e=>updatePaperPlacement(p.id,{venue:e.target.value})}/></div>
        <div className="space-y-1 sm:col-span-2"><Label>Invigilating teachers</Label><div className="grid max-h-36 grid-cols-1 gap-2 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">{teachers.data.map(t=><label key={t.id} className="flex items-center gap-2 text-sm"><Checkbox checked={p.teacher_ids.includes(t.id)} disabled={!canManage} onCheckedChange={checked=>updatePaperPlacement(p.id,{teacher_ids:checked===true?[...p.teacher_ids,t.id]:p.teacher_ids.filter(id=>id!==t.id)})}/>{t.first_name} {t.last_name}</label>)}</div></div>
        <div className="flex items-end justify-end"><Button variant="ghost" size="sm" disabled={!canManage} onClick={()=>removePaperPlacement(p.id)}>Remove paper</Button></div>
      </div>)}</div>}
    </section>
    <div id="exam-print" className="space-y-4">
      {(data.paperPlacements ?? []).length > 0 && <section className="rounded-xl border bg-card p-4"><h3 className="font-semibold mb-2">Paper Schedule &amp; Invigilation</h3><div className="overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr><th className="border p-2 text-left">Day / Date</th><th className="border p-2 text-left">Grade</th><th className="border p-2 text-left">Paper</th><th className="border p-2 text-left">Time</th><th className="border p-2 text-left">Venue</th><th className="border p-2 text-left">Invigilators</th></tr></thead><tbody>{data.paperPlacements.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)).map(p=><tr key={p.id}><td className="border p-2">{p.day}<br/>{p.date}</td><td className="border p-2">{p.grade}</td><td className="border p-2">{p.paper}</td><td className="border p-2">{formatTime(p.start)}–{formatTime(p.end)}</td><td className="border p-2">{p.venue}</td><td className="border p-2">{p.teacher_ids.map(id=>{const t=teachers.data.find(x=>x.id===id);return t ? t.first_name + " " + t.last_name : null;}).filter(Boolean).join(", ") || "Not assigned"}</td></tr>)}</tbody></table></div></section>}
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
