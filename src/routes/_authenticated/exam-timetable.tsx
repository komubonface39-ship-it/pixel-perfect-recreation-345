import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Plus, Printer, Save, Send, Trash2 } from "lucide-react";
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

type ExamEntry = { id: string; grade: string; date: string; subject_id: string; start: string; end: string; venue: string; instructions: string };
type ExamRow = { id: string; title: string; term: number; academic_year: number; start_date: string | null; end_date: string | null; selected_grades: string[]; entries: ExamEntry[]; status: "draft" | "published" };
const ALL_GRADES = ["PP1","PP2","Grade 1","Grade 2","Grade 3","Grade 4","Grade 5","Grade 6","Grade 7","Grade 8","Grade 9","Grade 10","Grade 11","Grade 12"];
const newEntry = (grade: string): ExamEntry => ({ id: crypto.randomUUID(), grade, date: "", subject_id: "", start: "08:00", end: "10:00", venue: "", instructions: "" });
const overlaps = (a: ExamEntry, b: ExamEntry) => a.date === b.date && a.start < b.end && b.start < a.end;
export const Route = createFileRoute("/_authenticated/exam-timetable")({
  head: () => ({ meta: [{ title: brandTitle("Examination Timetable") }] }),
  component: ExamTimetable,
});
function ExamTimetable() {
  const { school, canManage } = useSchool();
  const schoolId = school?.id;
  const qc = useQueryClient();
  const db = supabase as any;
  const [title,setTitle] = useState("End of Term Examination");
  const [term,setTerm] = useState("1");
  const [year,setYear] = useState(String(new Date().getFullYear()));
  const [selected,setSelected] = useState<string[]>([]);
  const [entries,setEntries] = useState<ExamEntry[]>([]);
  const [activeId,setActiveId] = useState("");
  const [filter,setFilter] = useState("all");
  const [busy,setBusy] = useState(false);
  const classes = useQuery({ queryKey:["exam-classes",schoolId], enabled:!!schoolId, queryFn:async()=>{ const {data,error}=await supabase.from("classes").select("id,grade").eq("school_id",schoolId!).order("grade"); if(error) throw error; return data??[]; }});
  const subjects = useQuery({ queryKey:["exam-subjects",schoolId], enabled:!!schoolId, queryFn:async()=>{ const {data,error}=await supabase.from("subjects").select("id,name,grades").eq("school_id",schoolId!).eq("active",true).order("name"); if(error) throw error; return data??[]; }});
  const records = useQuery({ queryKey:["exam-timetables",schoolId], enabled:!!schoolId, queryFn:async()=>{ const {data,error}=await db.from("exam_timetables").select("*").eq("school_id",schoolId).order("academic_year",{ascending:false}).order("term",{ascending:false}); if(error) throw error; return (data??[]) as ExamRow[]; }});
  const available = useMemo(()=>ALL_GRADES.filter(g=>(classes.data??[]).some(c=>c.grade.trim()===g)),[classes.data]);
  const active = records.data?.find(r=>r.id===activeId) ?? null;
  const conflicts = useMemo(()=>{ const out:string[]=[]; for(let i=0;i<entries.length;i++) for(let j=i+1;j<entries.length;j++){const a=entries[i]!,b=entries[j]!; if(!a.date||!b.date||!a.start||!a.end||!b.start||!b.end||!overlaps(a,b)) continue; if(a.grade===b.grade) out.push(`${a.grade} has overlapping exams on ${a.date}.`); if(a.venue.trim()&&a.venue.trim().toLowerCase()===b.venue.trim().toLowerCase()) out.push(`${a.venue} is double-booked on ${a.date}.`);} return [...new Set(out)];},[entries]);
  function toggleGrade(g:string,checked:boolean){setSelected(v=>checked?[...v,g]:v.filter(x=>x!==g)); if(!checked)setEntries(v=>v.filter(e=>e.grade!==g));}
  function startNew(){setActiveId("");setTitle("End of Term Examination");setTerm("1");setYear(String(new Date().getFullYear()));setSelected([]);setEntries([]);}
  function load(r:ExamRow){setActiveId(r.id);setTitle(r.title);setTerm(String(r.term));setYear(String(r.academic_year));setSelected(r.selected_grades??[]);setEntries(r.entries??[]);}
  function addEntry(){const g=selected[0]; if(!g)return toast.error("Select at least one grade first.");setEntries(v=>[...v,newEntry(g)]);}
  function update(id:string,patch:Partial<ExamEntry>){setEntries(v=>v.map(e=>e.id===id?{...e,...patch}:e));}
  async function save(publish=false){
    if(!schoolId||!canManage)return;
    if(!title.trim()||!selected.length||!entries.length)return toast.error("Add a title, select grades and create at least one exam session.");
    if(entries.some(e=>!selected.includes(e.grade)||!e.date||!e.subject_id||!e.start||!e.end||e.start>=e.end))return toast.error("Complete every exam row. End time must be after start time.");
    if(conflicts.length)return toast.error("Resolve the timetable clashes before saving.");
    const dates=entries.map(e=>e.date).sort();
    setBusy(true);
    const payload={school_id:schoolId,title:title.trim(),term:Number(term),academic_year:Number(year),start_date:dates[0],end_date:dates[dates.length-1],selected_grades:selected,entries,status:publish?"published":"draft",updated_at:new Date().toISOString()};
    const result=activeId?await db.from("exam_timetables").update(payload).eq("id",activeId).select("id").single():await db.from("exam_timetables").insert({...payload,created_by:(await supabase.auth.getUser()).data.user?.id??null}).select("id").single();
    setBusy(false);
    if(result.error)return toast.error(result.error.message);
    setActiveId(result.data.id);await qc.invalidateQueries({queryKey:["exam-timetables",schoolId]});toast.success(publish?"Examination timetable published.":"Examination timetable saved as draft.");
  }
  if(!school)return <EmptyState>Select a school first.</EmptyState>;
  if(classes.isError||subjects.isError||records.isError)return <EmptyState>Examination timetables could not be loaded. Refresh to try again.</EmptyState>;
  if(!classes.data||!subjects.data||!records.data)return <p className="text-muted-foreground">Loading examination workspace…</p>;
  return <div className="space-y-5">
    <PageHeader title="Examination Timetable" subtitle="Plan examination sessions by grade, avoid clashes and publish separate or combined school schedules." />
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
      <section className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Timetable setup</h2><div className="flex gap-2"><Button variant="outline" size="sm" onClick={startNew}>New timetable</Button><Button variant="outline" size="sm" onClick={()=>window.print()}><Printer className="mr-2 h-4 w-4"/>Print</Button></div></div>
        <div className="grid gap-3 sm:grid-cols-3"><div className="space-y-1"><Label>Examination title</Label><Input value={title} onChange={e=>setTitle(e.target.value)} disabled={!canManage}/></div><div className="space-y-1"><Label>Term</Label><Select value={term} onValueChange={setTerm} disabled={!canManage}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{[1,2,3].map(n=><SelectItem key={n} value={String(n)}>Term {n}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label>Academic year</Label><Input type="number" value={year} onChange={e=>setYear(e.target.value)} disabled={!canManage}/></div></div>
        <div className="space-y-2"><div className="flex items-center justify-between"><Label>Grades included</Label><span className="text-xs text-muted-foreground">{selected.length} selected</span></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{available.map(g=><label key={g} className="flex items-center gap-2 rounded-lg border p-2 text-sm"><Checkbox checked={selected.includes(g)} disabled={!canManage} onCheckedChange={v=>toggleGrade(g,v===true)}/>{g}</label>)}</div><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={!canManage} onClick={()=>setSelected(available)}>Select all available</Button><Button type="button" size="sm" variant="ghost" disabled={!canManage} onClick={()=>{setSelected([]);setEntries([]);}}>Clear selection</Button></div></div>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Exam sessions</h3><Button size="sm" onClick={addEntry} disabled={!canManage||!selected.length}><Plus className="mr-2 h-4 w-4"/>Add exam</Button></div>
        {entries.length===0?<div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Select grades, then add examination sessions for each grade.</div>:<div className="space-y-3">{entries.map((e,i)=><div key={e.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2 xl:grid-cols-4"><div className="space-y-1"><Label>Grade</Label><Select value={e.grade} onValueChange={v=>update(e.id,{grade:v})} disabled={!canManage||!selected.includes(e.grade)}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent>{selected.map(g=><SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1"><Label>Exam date</Label><Input type="date" value={e.date} onChange={v=>update(e.id,{date:v.target.value})} disabled={!canManage}/></div><div className="space-y-1"><Label>Subject</Label><Select value={e.subject_id} onValueChange={v=>update(e.id,{subject_id:v})} disabled={!canManage}><SelectTrigger><SelectValue placeholder="Choose subject"/></SelectTrigger><SelectContent>{subjects.data.filter(s=>!s.grades?.length||s.grades.includes(e.grade)).map(s=><SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div><div className="grid grid-cols-2 gap-2"><div className="space-y-1"><Label>Starts</Label><Input type="time" value={e.start} onChange={v=>update(e.id,{start:v.target.value})} disabled={!canManage}/></div><div className="space-y-1"><Label>Ends</Label><Input type="time" value={e.end} onChange={v=>update(e.id,{end:v.target.value})} disabled={!canManage}/></div></div><div className="space-y-1"><Label>Room / Venue</Label><Input value={e.venue} onChange={v=>update(e.id,{venue:v.target.value})} placeholder="e.g. Hall A" disabled={!canManage}/></div><div className="space-y-1 sm:col-span-2"><Label>Instructions (optional)</Label><Input value={e.instructions} onChange={v=>update(e.id,{instructions:v.target.value})} placeholder="Bring mathematical set…" disabled={!canManage}/></div><div className="flex items-end justify-end"><Button variant="ghost" size="sm" disabled={!canManage} onClick={()=>setEntries(v=>v.filter(x=>x.id!==e.id))}><Trash2 className="mr-2 h-4 w-4"/>Remove</Button></div></div>)}</div>}
        {conflicts.length>0&&<div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"><strong>Clashes detected</strong><ul className="mt-1 list-disc pl-5">{conflicts.map(c=><li key={c}>{c}</li>)}</ul></div>}
        {canManage&&<div className="flex flex-wrap justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={()=>save(false)} disabled={busy||!!conflicts.length}><Save className="mr-2 h-4 w-4"/>Save draft</Button><Button onClick={()=>save(true)} disabled={busy||!!conflicts.length}><Send className="mr-2 h-4 w-4"/>Publish timetable</Button></div>}
      </section>
      <aside className="space-y-3"><div className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Saved examinations</h2><div className="mt-3 space-y-2">{records.data.length===0?<p className="text-sm text-muted-foreground">No examination timetables yet.</p>:records.data.map(r=><button key={r.id} type="button" onClick={()=>load(r)} className={`w-full rounded-lg border p-3 text-left transition hover:bg-muted ${activeId===r.id?"border-primary bg-muted":""}`}><div className="flex items-center justify-between gap-2"><span className="font-medium">{r.title}</span><Badge variant={r.status==="published"?"default":"secondary"}>{r.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">Term {r.term} · {r.academic_year} · {(r.selected_grades??[]).length} grades</p></button>)}</div></div><div className="rounded-xl border bg-card p-4"><h2 className="font-semibold">Grade view</h2><Select value={filter} onValueChange={setFilter}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All selected grades</SelectItem>{selected.map(g=><SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select><div className="mt-3 space-y-2">{entries.filter(e=>filter==="all"||e.grade===filter).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)).map(e=><div key={e.id} className="rounded-md bg-muted/50 p-2 text-sm"><div className="font-medium">{e.grade} · {subjects.data.find(s=>s.id===e.subject_id)?.name??"Subject not selected"}</div><div className="text-xs text-muted-foreground">{e.date||"Date pending"} · {e.start}–{e.end}{e.venue? ` · ${e.venue}`:""}</div></div>)}</div></div></aside>
    </div>
  </div>;
}
