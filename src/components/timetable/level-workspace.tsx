import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, CheckCircle2, Copy, Download, Plus, Printer, RefreshCw, Save, Send, Trash2, Wand2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DAYS, LEVELS, activityAt, allClashes, capacity, columnTimes, defaultSettings, fmt, generate, slotClashes, teachable, teacherQualified, uid,
  type ActivityKind, type BusySlot, type ColumnKind, type LevelKey, type TtSettings, type TtSlot, type Unplaced } from "@/lib/timetable-engine";
import { settingsOf, toSlot, type SchoolData, type SlotRow, type TimetableRow } from "./data";
import { TimetableSheet } from "./timetable-sheet";
import { AssignmentsEditor } from "./assignments-editor";
import { assignmentEligible } from "@/lib/teacher-subjects";

const ACTIVITY_KINDS: { value: ActivityKind; label: string }[] = [
  { value: "clubs", label: "Clubs & societies" }, { value: "games", label: "Games & sports" }, { value: "ppi", label: "PPI" },
  { value: "guidance", label: "Career guidance / G&C" }, { value: "study", label: "Personal study" }, { value: "creative", label: "Creative activities" },
  { value: "assembly", label: "Assembly" }, { value: "health", label: "Health check" }, { value: "other", label: "Other activity" },
];
const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const fromTime = (v: string) => { const [h, m] = v.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

export interface LevelWorkspaceProps {
  level: LevelKey; schoolId: string; schoolName: string; logoUrl: string | null; canManage: boolean;
  data: SchoolData; timetables: TimetableRow[]; allSlots: SlotRow[]; onUploadLogo: (f: File) => void;
}
export function LevelWorkspace({ level, schoolId, schoolName, logoUrl, canManage, data, timetables, allSlots, onUploadLogo }: LevelWorkspaceProps) {
  const qc = useQueryClient();
  const meta = LEVELS.find((l) => l.key === level)!;
  const now = new Date().getFullYear();
  const [term, setTerm] = useState(1); const [year, setYear] = useState(now);
  const mine = timetables.filter((t) => t.level === level && t.term === term && t.academic_year === year);
  const [selectedId, setSelectedId] = useState("");
  const tt = mine.find((t) => t.id === selectedId) ?? mine[0] ?? null;
  const [settings, setSettings] = useState<TtSettings | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unplaced, setUnplaced] = useState<Unplaced[]>([]);
  const [viewClass, setViewClass] = useState("");
  const [scope, setScope] = useState("all");
  const [cell, setCell] = useState<{ day: number; period: number } | null>(null);
  const [printAll, setPrintAll] = useState<boolean | null>(null);
  const [newName, setNewName] = useState("Main");
  useEffect(() => { if (tt) { setSettings(settingsOf(tt)); setDirty(false); setUnplaced([]); } else setSettings(null); }, [tt?.id, tt?.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const levelClasses = data.classes.filter((c) => meta.grades.includes(c.grade.trim()));
  const levelSubjects = useMemo(() => { const ids = new Set(data.assignments.filter((a) => levelClasses.some((c) => c.id === a.class_id)).map((a) => a.subject_id)); return data.subjects.filter((s) => ids.has(s.id) || (s.grades ?? []).some((g) => meta.grades.includes(g.trim()))); }, [data, levelClasses, meta.grades]);
  const own = useMemo(() => (tt ? allSlots.filter((s) => s.timetable_id === tt.id).map(toSlot) : []), [allSlots, tt]);
  const busy_: BusySlot[] = useMemo(() => {
    if (!tt) return [];
    const others = new Set(timetables.filter((t) => t.id !== tt.id && t.term === tt.term && t.academic_year === tt.academic_year && t.level !== tt.level).map((t) => t.id));
    return allSlots.filter((s) => s.timetable_id && others.has(s.timetable_id)).map((s) => ({ ...toSlot(s), label: data.classLabel.get(s.class_id) }));
  }, [allSlots, timetables, tt, data]);
  const classes = settings ? levelClasses.filter((c) => settings.classIds.includes(c.id)) : [];
  const activeClass = classes.find((c) => c.id === viewClass) ?? classes[0];
  const clashes = settings ? allClashes(own, busy_, settings) : [];
  const clashCells = new Set(clashes.filter((c) => c.slot.class_id === activeClass?.id).map((c) => `${c.slot.day}:${c.slot.period}`));
  const invalidate = () => Promise.all([qc.invalidateQueries({ queryKey: ["tt-list", schoolId] }), qc.invalidateQueries({ queryKey: ["tt-slots", schoolId] })]);
  const sName = (id: string) => data.subjectName.get(id) ?? "—";
  const tName = (id: string | null) => (id ? data.teacherName.get(id) ?? "" : "");

  async function create() {
    setBusy(true);
    const s = defaultSettings(level); s.classIds = levelClasses.map((c) => c.id);
    s.allocations = levelSubjects.map((x) => ({ subject_id: x.id, lessons: 5, doubles: 0, preferred: "any" }));
    const { data: row, error } = await supabase.from("timetables").insert({ school_id: schoolId, level, term, academic_year: year, name: newName.trim() || "Main", settings: s as never }).select("id").single();
    setBusy(false);
    if (error) return void toast.error(error.message.includes("duplicate") ? "A timetable with that name already exists for this term." : error.message);
    await invalidate(); setSelectedId(row.id); toast.success(`${meta.label} timetable created. Other levels were not changed.`);
  }
  /** Saves settings and re-times existing lessons so period edits never leave stale times. */
  async function saveSettings(next = settings) {
    if (!tt || !next) return false;
    setBusy(true);
    const times = columnTimes(next);
    const retimed = own.filter((s) => times[s.period - 1] && (times[s.period - 1]!.start !== s.start_min || times[s.period - 1]!.end !== s.end_min));
    for (const s of retimed) { const t = times[s.period - 1]!; await supabase.from("timetable_slots").update({ start_min: t.start, end_min: t.end }).eq("id", s.id!); }
    const { data: saved, error } = await supabase.from("timetables").update({ settings: next as never, version: tt.version + 1, status: "draft", updated_at: new Date().toISOString() }).eq("id", tt.id).eq("version", tt.version).select("id");
    setBusy(false);
    if (error || !saved?.length) { toast.error(error?.message ?? "This timetable was changed elsewhere. Reload before saving."); return false; }
    setDirty(false); await invalidate(); toast.success("Timetable saved as a new version (draft)."); return true;
  }
  async function markDraft() { if (tt && tt.status !== "draft") await supabase.from("timetables").update({ status: "draft" }).eq("id", tt.id); }
  async function runGenerate() {
    if (!tt || !settings) return;
    const targets = scope === "all" ? settings.classIds : [scope];
    if (!targets.length) return void toast.error("Select at least one class.");
    // Re-read approved assignments and registration immediately before generation, not a stale dropdown cache.
    const [teacherRows, assignmentRows, subjectRows] = await Promise.all([
      supabase.from("teachers").select("id,subjects,status").eq("school_id", schoolId),
      supabase.from("subject_assignments").select("class_id,subject_id,teacher_id").eq("school_id", schoolId),
      supabase.from("subjects").select("id,name,code,grades,active").eq("school_id", schoolId),
    ]);
    if (teacherRows.error || assignmentRows.error || subjectRows.error) return void toast.error("Latest teaching assignments could not be loaded. No lessons were changed.");
    const latestAssignments = assignmentRows.data ?? [];
    const invalid = [...latestAssignments, ...own.filter((s) => s.locked)].filter((a) => {
      if (!targets.includes(a.class_id) || !a.teacher_id) return false;
      const teacher = teacherRows.data?.find((t) => t.id === a.teacher_id);
      const subject = subjectRows.data?.find((s) => s.id === a.subject_id);
      const cls = data.classes.find((c) => c.id === a.class_id);
      return !teacher || teacher.status === "inactive" || !subject?.active || !cls || !assignmentEligible(teacher.subjects, subject, cls.grade);
    });
    await qc.invalidateQueries({ queryKey: ["tt-school", schoolId] });
    if (invalid.length) return void toast.error(`Review teacher eligibility before generating: ${[...new Set(invalid.map((a) => `${data.classLabel.get(a.class_id)} — ${sName(a.subject_id)}`))].join("; ")}. Existing lessons are unchanged.`);
    if (dirty && !(await saveSettings())) return;
    const cap = capacity(settings);
    if (cap.needed > cap.free) toast.warning(`Each class needs ${cap.needed} lessons but only ${cap.free} teaching periods exist. Some lessons will not fit.`);
    const replacing = own.some((s) => targets.includes(s.class_id) && !s.locked);
    if (replacing && !confirm(`Regenerate ${scope === "all" ? `all ${meta.label} classes` : data.classLabel.get(scope)}? Locked periods are kept; other levels are untouched.`)) return;
    setBusy(true);
    const fixed = own.filter((s) => !targets.includes(s.class_id) || s.locked);
    const result = generate(settings, targets, latestAssignments, fixed, busy_);
    const del = await supabase.from("timetable_slots").delete().eq("timetable_id", tt.id).eq("locked", false).in("class_id", targets);
    if (del.error) { setBusy(false); return void toast.error(del.error.message); }
    for (let i = 0; i < result.slots.length; i += 500) {
      const { error } = await supabase.from("timetable_slots").insert(result.slots.slice(i, i + 500).map(({ id: _id, ...s }) => ({ ...s, school_id: schoolId, timetable_id: tt.id, section: level })));
      if (error) { setBusy(false); await invalidate(); return void toast.error(`Saving failed: ${error.message}`); }
    }
    await markDraft(); setBusy(false); setUnplaced(result.unplaced); await invalidate();
    if (result.unplaced.length) toast.warning(`Placed ${result.slots.length} lessons. ${result.unplaced.reduce((n, u) => n + u.missing, 0)} could not be placed without a clash — see the conflict list.`);
    else toast.success(`Placed ${result.slots.length} lessons with no clashes.`);
  }
  async function setStatus(status: "approved" | "published") {
    if (!tt) return;
    if (dirty) return void toast.error("Save your changes first.");
    if (clashes.length) return void toast.error("Resolve all clashes before approving.");
    if (!own.length) return void toast.error("Generate the timetable first.");
    if (status === "published" && tt.status !== "approved") return void toast.error("Approve the timetable before publishing.");
    const { error } = await supabase.from("timetables").update({ status }).eq("id", tt.id);
    if (error) return void toast.error(error.message);
    await invalidate(); toast.success(status === "approved" ? "Timetable approved." : "Timetable published — teachers can now view it.");
  }
  async function duplicate() {
    if (!tt || !settings) return;
    const t = Number(prompt("Copy to which term (1–3)?", String(tt.term === 3 ? 1 : tt.term + 1))); if (!(t >= 1 && t <= 3)) return;
    const y = Number(prompt("Academic year?", String(tt.term === 3 ? tt.academic_year + 1 : tt.academic_year))); if (!y) return;
    const name = prompt("Timetable name?", tt.name) ?? tt.name;
    setBusy(true);
    const { data: row, error } = await supabase.from("timetables").insert({ school_id: schoolId, level, term: t, academic_year: y, name, settings: settings as never }).select("id").single();
    if (error || !row) { setBusy(false); return void toast.error(error?.message.includes("duplicate") ? "That term already has a timetable with this name." : error?.message ?? "Copy failed"); }
    if (own.length) { const { error: e2 } = await supabase.from("timetable_slots").insert(own.map(({ id: _id, ...s }) => ({ ...s, school_id: schoolId, timetable_id: row.id, section: level }))); if (e2) toast.error(e2.message); }
    setBusy(false); await invalidate(); setTerm(t); setYear(y); setSelectedId(row.id); toast.success("Timetable duplicated as a draft. Check clashes for the new term.");
  }
  const edit = (fn: (s: TtSettings) => TtSettings) => { setSettings((s) => (s ? fn(structuredClone(s)) : s)); setDirty(true); };
  function print(all: boolean) { setPrintAll(all); setTimeout(() => { window.print(); setPrintAll(null); }, 300); }
  const header = (c: (typeof levelClasses)[number]) => ({ schoolName, logoUrl, title: meta.title, classLabel: c.grade, stream: c.stream && c.stream.toLowerCase() !== "none" ? c.stream : undefined, classTeacher: tName(c.class_teacher_id), term: tt!.term, year: tt!.academic_year });

  
if (printAll !== null && tt && settings) {
    const list = printAll ? classes : activeClass ? [activeClass] : [];
    return <div className="tt-print-root space-y-4">{list.map((c) => <TimetableSheet key={c.id} settings={settings} slots={own.filter((s) => s.class_id === c.id)} header={header(c)} subjectName={sName} teacherName={tName} />)}</div>;
  }
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
      <label className="grid gap-1 text-xs font-medium">Term<select className={sel} value={term} onChange={(e) => { setTerm(Number(e.target.value)); setSelectedId(""); }}>{[1, 2, 3].map((t) => <option key={t} value={t}>Term {t}</option>)}</select></label>
      <label className="grid gap-1 text-xs font-medium">Year<Input type="number" className="w-24" value={year} onChange={(e) => { setYear(Number(e.target.value)); setSelectedId(""); }} /></label>
      {mine.length > 0 && <label className="grid gap-1 text-xs font-medium">Version<select className={sel} value={tt?.id ?? ""} onChange={(e) => setSelectedId(e.target.value)}>{mine.map((t) => <option key={t.id} value={t.id}>{t.name} · v{t.version}</option>)}</select></label>}
      {tt && <Badge variant={tt.status === "published" ? "default" : "secondary"} className="capitalize">{tt.status}</Badge>}
      {canManage && <div className="ml-auto flex flex-wrap items-end gap-2"><label className="grid gap-1 text-xs font-medium">New timetable name<Input className="w-32" value={newName} onChange={(e) => setNewName(e.target.value)} /></label><Button variant="outline" onClick={create} disabled={busy}><Plus className="mr-1 h-4 w-4" />Create {meta.label} timetable</Button></div>}
    </div>

return <div className="space-y-4">
  <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
    <label className="grid gap-1 text-xs font-medium">
      Term
      <select
        className={sel}
        value={term}
        onChange={(e) => {
          setTerm(Number(e.target.value));
          setSelectedId("");
        }}
      >
        {[1, 2, 3].map((t) => (
          <option key={t} value={t}>Term {t}</option>
        ))}
      </select>
    </label>

    <label className="grid gap-1 text-xs font-medium">
      Year
      <Input
        type="number"
        className="w-24"
        value={year}
        onChange={(e) => {
          setYear(Number(e.target.value));
          setSelectedId("");
        }}
      />
    </label>

    {mine.length > 0 && (
      <label className="grid gap-1 text-xs font-medium">
        Version
        <select
          className={sel}
          value={tt?.id ?? ""}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          {mine.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name} · v{t.version}
            </option>
          ))}
        </select>
      </label>
    )}

    {tt && (
      <Badge
        variant={tt.status === "published" ? "default" : "secondary"}
        className="capitalize"
      >
        {tt.status}
      </Badge>
    )}

    {canManage && (
      <div className="ml-auto flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-medium">
          New timetable name
          <Input
            className="w-32"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </label>
        <Button variant="outline" onClick={create} disabled={busy}>
          <Plus className="mr-1 h-4 w-4" />
          Create {meta.label} timetable
        </Button>
      </div>
    )}
  </div>
</div>

    {!tt || !settings ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{canManage ? `No ${meta.label} timetable for Term ${term} ${year} yet. Create one — other levels are not affected.` : "No published timetable for this term yet."}</p> : <>
      {canManage && <div className="flex flex-wrap gap-2">
        <label className="grid gap-1 text-xs font-medium">Generate for<select className={sel} value={scope} onChange={(e) => setScope(e.target.value)}><option value="all">All {meta.label} classes</option>{classes.map((c) => <option key={c.id} value={c.id}>{data.classLabel.get(c.id)}</option>)}</select></label>
        <Button className="self-end" onClick={runGenerate} disabled={busy}>{own.length ? <RefreshCw className="mr-1 h-4 w-4" /> : <Wand2 className="mr-1 h-4 w-4" />}{busy ? "Working…" : own.length ? "Regenerate timetable" : "Generate timetable"}</Button>
        <Button className="self-end" variant="outline" onClick={() => saveSettings()} disabled={busy || !dirty}><Save className="mr-1 h-4 w-4" />Save timetable</Button>
        <Button className="self-end" variant="outline" onClick={() => setStatus("approved")} disabled={busy || tt.status !== "draft"}><CheckCircle2 className="mr-1 h-4 w-4" />Approve</Button>
        <Button className="self-end" variant="outline" onClick={() => setStatus("published")} disabled={busy || tt.status !== "approved"}><Send className="mr-1 h-4 w-4" />Publish</Button>
        <Button className="self-end" variant="outline" onClick={duplicate} disabled={busy}><Copy className="mr-1 h-4 w-4" />Duplicate</Button>
      </div>}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => print(false)} disabled={!activeClass}><Printer className="mr-1 h-4 w-4" />Print class</Button>
        <Button variant="outline" onClick={() => print(true)} disabled={!classes.length}><Printer className="mr-1 h-4 w-4" />Print all {meta.label}</Button>
        <Button variant="outline" onClick={() => { toast.info("Choose “Save as PDF” as the printer to download."); print(true); }} disabled={!classes.length}><Download className="mr-1 h-4 w-4" />Download PDF</Button>
        <span className={`self-center text-sm ${clashes.length ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{clashes.length ? `${clashes.length} clash(es) — fix before approving` : own.length ? "No clashes (checked across all levels)" : ""}</span>
      </div>
      {(unplaced.length > 0 || clashes.length > 0) && <div role="alert" className="space-y-1 rounded-xl border border-destructive/50 bg-destructive/5 p-3 text-sm">
        <p className="font-semibold">Conflicts to resolve</p>
        {unplaced.map((u, i) => <p key={i}><b>{data.classLabel.get(u.class_id)} — {u.subject_ids.map(sName).join(" / ")}{u.double ? " (double)" : ""}:</b> {u.missing} lesson(s) not placed{u.teacher_ids.length ? ` · teacher ${u.teacher_ids.map(tName).join(", ")}` : ""}. {u.reason} <i>Suggestion: {u.suggestion}</i></p>)}
        {clashes.slice(0, 12).map((c, i) => <p key={`c${i}`}><b>{data.classLabel.get(c.slot.class_id)} {DAYS[c.slot.day - 1]} P{c.slot.period} {sName(c.slot.subject_id)}:</b> {c.message}</p>)}
      </div>}
      <Tabs defaultValue="timetable">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="timetable">Timetable</TabsTrigger>
          {canManage && <><TabsTrigger value="assign">Teachers & subjects</TabsTrigger><TabsTrigger value="periods">Periods & breaks</TabsTrigger><TabsTrigger value="subjects">Subjects & lessons</TabsTrigger><TabsTrigger value="activities">Activities</TabsTrigger><TabsTrigger value="classes">Classes</TabsTrigger><TabsTrigger value="teachers">Teacher availability</TabsTrigger><TabsTrigger value="logo">Logo</TabsTrigger></>}
        </TabsList>
        <TabsContent value="timetable" className="space-y-3">
          {classes.length > 1 && <label className="grid max-w-xs gap-1 text-xs font-medium">Class / stream<select className={sel} value={activeClass?.id} onChange={(e) => setViewClass(e.target.value)}>{classes.map((c) => <option key={c.id} value={c.id}>{data.classLabel.get(c.id)}</option>)}</select></label>}
          {!activeClass ? <p className="text-sm text-muted-foreground">No {meta.label} classes selected. Add classes ({meta.grades.join(", ")}) under Classes first.</p>
            : <TimetableSheet settings={settings} slots={own.filter((s) => s.class_id === activeClass.id)} header={header(activeClass)} subjectName={sName} teacherName={tName} clashCells={clashCells} onCell={canManage ? (day, period) => { if (teachable(settings, day, period)) setCell({ day, period }); else toast.info("This period is a break or activity. Change it under Periods or Activities."); } : undefined} />}
          {canManage && activeClass && <p className="text-xs text-muted-foreground">Tap a lesson to change the subject, teacher, move it, make a double lesson or lock it. Locked periods are kept when regenerating.</p>}
        </TabsContent>
        {canManage && <>
          <TabsContent value="assign"><AssignmentsEditor schoolId={schoolId} data={data} classIds={settings.classIds} settings={settings} persist={(n) => { setSettings(n); return saveSettings(n); }} /></TabsContent>
          <TabsContent value="periods"><PeriodsEditor settings={settings} edit={edit} /></TabsContent>
          <TabsContent value="subjects"><SubjectsEditor settings={settings} edit={edit} subjects={levelSubjects} level={level} /></TabsContent>
          <TabsContent value="activities"><ActivitiesEditor settings={settings} edit={edit} /></TabsContent>
          <TabsContent value="classes"><div className="grid gap-2 sm:grid-cols-3">{levelClasses.map((c) => <label key={c.id} className="flex items-center gap-2 text-sm"><Checkbox checked={settings.classIds.includes(c.id)} onCheckedChange={(v) => edit((s) => ({ ...s, classIds: v ? [...s.classIds, c.id] : s.classIds.filter((x) => x !== c.id) }))} />{data.classLabel.get(c.id)}</label>)}{!levelClasses.length && <p className="text-sm text-muted-foreground">No {meta.grades.join(", ")} classes exist yet.</p>}</div></TabsContent>
          <TabsContent value="teachers"><AvailabilityEditor settings={settings} edit={edit} data={data} /></TabsContent>
          <TabsContent value="logo"><div className="grid max-w-md gap-3">
            {logoUrl ? <img src={logoUrl} alt={`${schoolName} logo`} className="h-16 w-auto self-start object-contain" /> : <p className="text-sm text-muted-foreground">This school has no logo yet.</p>}
            <Label htmlFor={`logo-${level}`}>{logoUrl ? "Replace school logo" : "Upload school logo"} (PNG or JPG)</Label>
            <Input id={`logo-${level}`} type="file" accept="image/png,image/jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUploadLogo(f); }} />
            <label className="grid gap-1 text-sm">Logo height (px)<Input type="number" min={32} max={140} value={settings.logo.size} onChange={(e) => edit((s) => ({ ...s, logo: { ...s.logo, size: Math.min(140, Math.max(32, Number(e.target.value) || 64)) } }))} /></label>
            <label className="grid gap-1 text-sm">Alignment<select className={sel} value={settings.logo.align} onChange={(e) => edit((s) => ({ ...s, logo: { ...s.logo, align: e.target.value as TtSettings["logo"]["align"] } }))}><option value="left">Left</option><option value="center">Centre</option><option value="right">Right</option></select></label>
          </div></TabsContent>
        </>}
      </Tabs>
      {dirty && <p className="text-sm font-medium text-warning">Unsaved settings — press Save timetable.</p>}
      {cell && activeClass && <CellEditor open onClose={() => setCell(null)} cell={cell} classId={activeClass.id} settings={settings} own={own} busy={busy_} data={data} timetableId={tt.id} schoolId={schoolId} level={level}
        onSaved={async () => { await markDraft(); await invalidate(); }} />}
    </>}
  </div>;
}

interface EditorProps { settings: TtSettings; edit: (fn: (s: TtSettings) => TtSettings) => void }
function PeriodsEditor({ settings, edit }: EditorProps) {
  const times = columnTimes(settings);
  const move = (i: number, d: number) => edit((s) => { const c = [...s.columns]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x!); return { ...s, columns: c }; });
  const add = (kind: ColumnKind) => edit((s) => ({ ...s, columns: [...s.columns, { id: uid(), kind, minutes: kind === "lesson" ? s.columns.find((c) => c.kind === "lesson")?.minutes ?? 35 : kind === "lunch" ? 60 : 20 }] }));
  const end = times[times.length - 1]?.end ?? settings.start;
  return <div className="space-y-3">
    <div className="flex flex-wrap items-end gap-3"><label className="grid gap-1 text-sm">Opening time<Input type="time" value={toTime(settings.start)} onChange={(e) => edit((s) => ({ ...s, start: fromTime(e.target.value) }))} /></label><p className="text-sm">Closing time: <b>{fmt(end)}</b> · Lessons per day: <b>{settings.columns.filter((c) => c.kind === "lesson").length}</b></p>
      <label className="grid gap-1 text-sm">Set all lessons to (min)<Input type="number" min={10} max={120} className="w-24" placeholder="e.g. 35" onBlur={(e) => { const v = Number(e.target.value); if (v >= 10) edit((s) => ({ ...s, columns: s.columns.map((c) => (c.kind === "lesson" ? { ...c, minutes: v } : c)) })); }} /></label></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="p-1">#</th><th>Type</th><th>Minutes</th><th>Label</th><th>Time</th><th /></tr></thead><tbody>
      {times.map((c, i) => <tr key={c.id} className="border-t"><td className="p-1">{i + 1}</td>
        <td><select className={sel} value={c.kind} onChange={(e) => edit((s) => ({ ...s, columns: s.columns.map((x) => (x.id === c.id ? { ...x, kind: e.target.value as ColumnKind } : x)) }))}><option value="lesson">Lesson</option><option value="break">Break</option><option value="lunch">Lunch</option></select></td>
        <td><Input type="number" min={5} max={180} className="w-20" value={c.minutes} onChange={(e) => edit((s) => ({ ...s, columns: s.columns.map((x) => (x.id === c.id ? { ...x, minutes: Math.max(5, Number(e.target.value) || 5) } : x)) }))} /></td>
        <td>{c.kind !== "lesson" && <Input className="w-28" placeholder={c.kind === "lunch" ? "LUNCH" : "BREAK"} value={c.label ?? ""} onChange={(e) => edit((s) => ({ ...s, columns: s.columns.map((x) => (x.id === c.id ? { ...x, label: e.target.value } : x)) }))} />}</td>
        <td className="whitespace-nowrap">{fmt(c.start)}–{fmt(c.end)}</td>
        <td className="whitespace-nowrap"><Button size="icon" variant="ghost" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label="Move later" disabled={i === times.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button><Button size="icon" variant="ghost" aria-label="Remove period" onClick={() => confirm("Remove this period? Lessons in it will be flagged.") && edit((s) => ({ ...s, columns: s.columns.filter((x) => x.id !== c.id), activities: s.activities.map((a) => ({ ...a, columns: a.columns.filter((x) => x !== c.id) })) }))}><Trash2 className="h-4 w-4" /></Button></td></tr>)}
    </tbody></table></div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => add("lesson")}>Add lesson</Button><Button variant="outline" size="sm" onClick={() => add("break")}>Add break</Button><Button variant="outline" size="sm" onClick={() => add("lunch")}>Add lunch</Button></div>
    <p className="text-xs text-muted-foreground">Changing periods after generation can move lessons into breaks; they are then flagged as clashes. Regenerate or edit them.</p>
  </div>;
}
function SubjectsEditor({ settings, edit, subjects, level }: EditorProps & { subjects: { id: string; name: string }[]; level: LevelKey }) {
  const get = (id: string) => settings.allocations.find((a) => a.subject_id === id);
  const set = (id: string, patch: Partial<TtSettings["allocations"][number]>) => edit((s) => { const has = s.allocations.some((a) => a.subject_id === id); return { ...s, allocations: has ? s.allocations.map((a) => (a.subject_id === id ? { ...a, ...patch } : a)) : [...s.allocations, { subject_id: id, lessons: 0, doubles: 0, preferred: "any", ...patch }] }; });
  const cap = capacity(settings);
  if (!subjects.length) return <p className="text-sm text-muted-foreground">No learning areas are assigned to these classes yet. Assign subjects and teachers to classes under Classes & Subjects.</p>;
  return <div className="space-y-2">
    <p className={`text-sm ${cap.needed > cap.free ? "font-semibold text-destructive" : "text-muted-foreground"}`}>Lessons needed per class: {cap.needed} of {cap.free} available teaching periods per week. Teachers come from each class's subject assignments.</p>
    {level === "senior" && <p className="text-xs text-muted-foreground">Senior School: give pathway electives the same block name (e.g. OPT 1) so they run at the same time, each with its own teacher, for learners taking different subjects.</p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="text-left text-xs text-muted-foreground"><th className="p-1">Learning area</th><th>Lessons / week</th><th>Doubles</th><th>Elective block</th><th>Preferred time</th><th>Demanding</th><th>Room</th></tr></thead><tbody>
      {subjects.map((x) => { const a = get(x.id); return <tr key={x.id} className="border-t"><td className="p-1 font-medium">{x.name}</td>
        <td><Input aria-label={`${x.name} lessons per week`} type="number" min={0} max={15} className="w-20" value={a?.lessons ?? 0} onChange={(e) => set(x.id, { lessons: Math.max(0, Number(e.target.value) || 0) })} /></td>
        <td><Input aria-label={`${x.name} double lessons`} type="number" min={0} max={5} className="w-16" value={a?.doubles ?? 0} onChange={(e) => set(x.id, { doubles: Math.max(0, Number(e.target.value) || 0) })} /></td>
        <td><Input aria-label={`${x.name} block`} className="w-24" placeholder="—" value={a?.block ?? ""} onChange={(e) => set(x.id, { block: e.target.value.trim() ? e.target.value : undefined })} /></td>
        <td><select aria-label={`${x.name} preferred time`} className={sel} value={a?.preferred ?? "any"} onChange={(e) => set(x.id, { preferred: e.target.value as "any" })}><option value="any">Any</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option></select></td>
        <td><Checkbox aria-label={`${x.name} demanding`} checked={!!a?.demanding} onCheckedChange={(v) => set(x.id, { demanding: v === true })} /></td>
        <td><Input aria-label={`${x.name} room`} className="w-24" placeholder="Own class" value={a?.room ?? ""} onChange={(e) => set(x.id, { room: e.target.value || undefined })} /></td></tr>; })}
    </tbody></table></div>
  </div>;
}
function ActivitiesEditor({ settings, edit }: EditorProps) {
  const lessonCols = columnTimes(settings).map((c, i) => ({ ...c, n: i + 1 })).filter((c) => c.kind === "lesson");
  const patch = (id: string, p: Partial<TtSettings["activities"][number]>) => edit((s) => ({ ...s, activities: s.activities.map((a) => (a.id === id ? { ...a, ...p } : a)) }));
  return <div className="space-y-3">
    {settings.activities.map((a) => <div key={a.id} className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs">Type<select className={sel} value={a.kind} onChange={(e) => patch(a.id, { kind: e.target.value as ActivityKind })}>{ACTIVITY_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select></label>
        <label className="grid gap-1 text-xs">Label shown<Input value={a.label} onChange={(e) => patch(a.id, { label: e.target.value })} /></label>
        <Button variant="ghost" size="sm" onClick={() => edit((s) => ({ ...s, activities: s.activities.filter((x) => x.id !== a.id) }))}><Trash2 className="mr-1 h-4 w-4" />Remove</Button>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">{DAYS.map((d, i) => <label key={d} className="flex items-center gap-1"><Checkbox checked={a.days.includes(i + 1)} onCheckedChange={(v) => patch(a.id, { days: v ? [...a.days, i + 1] : a.days.filter((x) => x !== i + 1) })} />{d}</label>)}</div>
      <div className="flex flex-wrap gap-3 text-xs">{lessonCols.map((c) => <label key={c.id} className="flex items-center gap-1"><Checkbox checked={a.columns.includes(c.id)} onCheckedChange={(v) => patch(a.id, { columns: v ? [...a.columns, c.id] : a.columns.filter((x) => x !== c.id) })} />P{c.n} {fmt(c.start)}–{fmt(c.end)}</label>)}</div>
    </div>)}
    <Button variant="outline" size="sm" onClick={() => edit((s) => ({ ...s, activities: [...s.activities, { id: uid(), label: "Clubs & Societies", kind: "clubs", days: [], columns: [] }] }))}><Plus className="mr-1 h-4 w-4" />Add activity</Button>
    <p className="text-xs text-muted-foreground">Activities are optional. Selected periods become activity periods on the chosen days and no lessons are scheduled there. Choose several periods for longer activities.</p>
  </div>;
}
function AvailabilityEditor({ settings, edit, data }: EditorProps & { data: SchoolData }) {
  const [t, setT] = useState(""); const [d, setD] = useState(1); const [c, setC] = useState("");
  const cols = columnTimes(settings).map((x, i) => ({ ...x, n: i + 1 })).filter((x) => x.kind === "lesson");
  return <div className="space-y-3">
    <p className="text-sm text-muted-foreground">Mark periods when a teacher is not available. Lessons in other levels are always checked automatically.</p>
    <div className="flex flex-wrap items-end gap-2">
      <select aria-label="Teacher" className={sel} value={t} onChange={(e) => setT(e.target.value)}><option value="">Choose teacher</option>{data.teachers.map((x) => <option key={x.id} value={x.id}>{x.first_name} {x.last_name}</option>)}</select>
      <select aria-label="Day" className={sel} value={d} onChange={(e) => setD(Number(e.target.value))}>{DAYS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select>
      <select aria-label="Period" className={sel} value={c} onChange={(e) => setC(e.target.value)}><option value="">Period</option><option value="*">Whole day</option>{cols.map((x) => <option key={x.id} value={x.id}>P{x.n} {fmt(x.start)}</option>)}</select>
      <Button size="sm" disabled={!t || !c} onClick={() => edit((s) => ({ ...s, unavailable: [...s.unavailable, ...(c === "*" ? cols.map((x) => x.id) : [c]).filter((col) => !s.unavailable.some((u) => u.teacher_id === t && u.day === d && u.column === col)).map((col) => ({ teacher_id: t, day: d, column: col }))] }))}>Add</Button>
    </div>
    <ul className="divide-y text-sm">{settings.unavailable.map((u, i) => { const col = cols.find((x) => x.id === u.column); return <li key={i} className="flex items-center justify-between py-1">{data.teacherName.get(u.teacher_id)} · {DAYS[u.day - 1]} · {col ? `P${col.n} ${fmt(col.start)}` : "removed period"}<Button size="sm" variant="ghost" onClick={() => edit((s) => ({ ...s, unavailable: s.unavailable.filter((_, k) => k !== i) }))}>Remove</Button></li>; })}</ul>
  </div>;
}

interface CellEditorProps { open: boolean; onClose: () => void; cell: { day: number; period: number }; classId: string; settings: TtSettings; own: TtSlot[]; busy: BusySlot[]; data: SchoolData; timetableId: string; schoolId: string; level: LevelKey; onSaved: () => Promise<void> }
function CellEditor({ open, onClose, cell, classId, settings, own, busy, data, timetableId, schoolId, level, onSaved }: CellEditorProps) {
  const existing = own.filter((s) => s.class_id === classId && s.day === cell.day && s.period === cell.period);
  const first = existing[0];
  const classSubjects = data.assignments.filter((a) => a.class_id === classId);
  const [subject, setSubject] = useState(first?.subject_id ?? classSubjects[0]?.subject_id ?? "");
  const defaultTeacher = (sid: string) => classSubjects.find((a) => a.subject_id === sid)?.teacher_id ?? null;
  const [teacher, setTeacher] = useState<string>(first?.teacher_id ?? defaultTeacher(subject) ?? "");
  const [locked, setLocked] = useState(first?.locked ?? false);
  const [day, setDay] = useState(cell.day); const [period, setPeriod] = useState(cell.period);
  const [double, setDouble] = useState(!!first?.double_group);
  const [saving, setSaving] = useState(false);
  const times = columnTimes(settings);
  const subjectRow = data.subjects.find((s) => s.id === subject);
  const grade = data.classes.find((c) => c.id === classId)?.grade;
  const qualified = data.teachers.filter((t) => t.status !== "inactive" && !!subjectRow && !!grade && assignmentEligible(t.subjects, subjectRow, grade) && (data.assignments.some((a) => a.class_id === classId && a.teacher_id === t.id && a.subject_id === subject) || teacherQualified(t.subjects, subjectRow, grade)));
  const pair = first?.double_group ? own.filter((s) => s.double_group === first.double_group && s !== first && s.id !== first.id) : [];
  const others = own.filter((s) => !existing.includes(s) && !pair.includes(s));
  const build = (p: number, group: string | null): TtSlot => ({ id: undefined, class_id: classId, subject_id: subject, teacher_id: teacher || null, room: first?.room ?? null, day, period: p, start_min: times[p - 1]?.start ?? 0, end_min: times[p - 1]?.end ?? 0, locked, block: existing.length > 1 ? null : first?.block ?? null, double_group: group });
  const group = double ? first?.double_group ?? uid() : null;
  const next = double ? [build(period, group), build(period + 1, group)] : [build(period, null)];
  const problems = [...(double && (settings.columns[period]?.kind !== "lesson") ? [{ kind: "not-teachable", message: "A double lesson needs the next period to be a lesson with no break between." }] : []),
    ...next.flatMap((s) => slotClashes(s, others, busy, settings)), ...(teacher && !qualified.some((t) => t.id === teacher) ? [{ kind: "teacher", message: "This teacher is not assigned to or registered for this learning area." }] : [])];
  async function remove(all = true) {
    setSaving(true);
    const ids = [...existing, ...pair].map((s) => s.id!).filter(Boolean);
    const { error } = await supabase.from("timetable_slots").delete().in("id", ids);
    setSaving(false); if (error) return void toast.error(error.message);
    await onSaved(); if (all) onClose();
  }
  async function save() {
    if (problems.length) return;
    setSaving(true);
    const ids = [...existing, ...pair].map((s) => s.id!).filter(Boolean);
    if (ids.length) { const { error } = await supabase.from("timetable_slots").delete().in("id", ids); if (error) { setSaving(false); return void toast.error(error.message); } }
    const { error } = await supabase.from("timetable_slots").insert(next.map(({ id: _id, ...s }) => ({ ...s, school_id: schoolId, timetable_id: timetableId, section: level })));
    setSaving(false);
    if (error) { await onSaved(); return void toast.error(`Not saved: ${error.message}`); }
    await onSaved(); toast.success("Lesson updated with no clashes."); onClose();
  }
  return <Dialog open={open} onOpenChange={(o) => !o && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{data.classLabel.get(classId)} · {DAYS[cell.day - 1]} period {cell.period}</DialogTitle></DialogHeader>
    {existing.length > 1 && <p className="text-xs text-muted-foreground">This is an elective block ({existing.map((s) => data.subjectName.get(s.subject_id)).join(" / ")}). Saving replaces the block with one lesson.</p>}
    <div className="grid gap-3">
      <label className="grid gap-1 text-sm">Learning area<select className={sel} value={subject} onChange={(e) => { setSubject(e.target.value); setTeacher(defaultTeacher(e.target.value) ?? ""); }}>{classSubjects.map((a) => <option key={a.subject_id} value={a.subject_id}>{data.subjectName.get(a.subject_id)}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Teacher<select className={sel} value={teacher} onChange={(e) => setTeacher(e.target.value)}><option value="">No teacher</option>{qualified.map((t) => <option key={t.id} value={t.id}>{t.first_name} {t.last_name}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-sm">Day<select className={sel} value={day} onChange={(e) => setDay(Number(e.target.value))}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Period<select className={sel} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>{times.map((t, i) => t.kind === "lesson" && !activityAt(settings, day, t.id) ? <option key={t.id} value={i + 1}>P{i + 1} {fmt(t.start)}–{fmt(t.end)}</option> : null)}</select></label>
      </div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={double} onCheckedChange={(v) => setDouble(v === true)} />Double lesson (uses the next period too)</label>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={locked} onCheckedChange={(v) => setLocked(v === true)} />Lock this period (kept when regenerating)</label>
      {problems.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-destructive">{problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul>}
      <div className="flex flex-wrap justify-between gap-2">
        {(existing.length > 0) && <Button variant="ghost" onClick={() => remove()} disabled={saving}><Trash2 className="mr-1 h-4 w-4" />Remove lesson</Button>}
        <Button onClick={save} disabled={saving || !subject || problems.length > 0}>{saving ? "Saving…" : "Save lesson"}</Button>
      </div>
    </div>
  </DialogContent></Dialog>;
}
