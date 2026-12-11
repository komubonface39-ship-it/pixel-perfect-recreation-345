import { useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DAYS, LEVELS, fmt, type LevelKey } from "@/lib/timetable-engine";
import { settingsOf, toSlot, type SchoolData, type SlotRow, type TimetableRow } from "./data";
import { TimetableSheet } from "./timetable-sheet";

const sel = "h-9 rounded-md border border-input bg-background px-2 text-sm";
export interface TimetableViewsProps { data: SchoolData; timetables: TimetableRow[]; allSlots: SlotRow[]; schoolName: string; logoUrl: string | null; canManage: boolean }
type Mode = "class" | "stream" | "teacher" | "school";

/** Read-only monitoring views; generation always stays per level. */
export function TimetableViews({ data, timetables, allSlots, schoolName, logoUrl, canManage }: TimetableViewsProps) {
  const years = [...new Set(timetables.map((t) => t.academic_year))].sort((a, b) => b - a);
  const [mode, setMode] = useState<Mode>("class");
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const [term, setTerm] = useState(timetables.find((t) => t.academic_year === (years[0] ?? 0))?.term ?? 1);
  const [level, setLevel] = useState<LevelKey | "all">("all");
  const [grade, setGrade] = useState(""); const [focus, setFocus] = useState(""); const [printing, setPrinting] = useState(false);
  const [onlyPublished, setOnlyPublished] = useState(!canManage);
  // Newest version per level for the chosen term/year.
  const active = LEVELS.map((l) => timetables.filter((t) => t.level === l.key && t.term === term && t.academic_year === year && (!onlyPublished || t.status === "published")).sort((a, b) => Number(b.status === "published") - Number(a.status === "published") || b.updated_at.localeCompare(a.updated_at))[0]).filter((t): t is TimetableRow => !!t && (level === "all" || t.level === level));
  const ttOfClass = (classId: string) => { const c = data.classes.find((x) => x.id === classId); return active.find((t) => c && LEVELS.find((l) => l.key === t.level)?.grades.includes(c.grade.trim())); };
  const slots = allSlots.filter((s) => active.some((t) => t.id === s.timetable_id));
  const classes = data.classes.filter((c) => ttOfClass(c.id) && (!grade || c.grade === grade));
  const streams = [...new Set(classes.flatMap((c) => c.stream && c.stream.toLowerCase() !== "none" ? [c.stream] : []))];
  const sheet = (c: (typeof data.classes)[number]) => { const t = ttOfClass(c.id)!; const meta = LEVELS.find((l) => l.key === t.level)!;
    return <TimetableSheet key={c.id} settings={settingsOf(t)} slots={slots.filter((s) => s.class_id === c.id).map(toSlot)} subjectName={(id) => data.subjectName.get(id) ?? "—"}
      header={{ schoolName, logoUrl, title: meta.title, classLabel: c.grade, stream: c.stream && c.stream.toLowerCase() !== "none" ? c.stream : undefined, classTeacher: c.class_teacher_id ? data.teacherName.get(c.class_teacher_id) : "", term, year }} />; };
  const teacherDay = (day: number) => slots.filter((s) => s.teacher_id === focus && s.day === day).sort((a, b) => a.start_min - b.start_min);
  const body = mode === "class" ? (focus ? classes.filter((c) => c.id === focus).map(sheet) : <p className="text-sm text-muted-foreground">Choose a class.</p>)
    : mode === "stream" ? (focus ? classes.filter((c) => c.stream === focus).map(sheet) : <p className="text-sm text-muted-foreground">Choose a stream.</p>)
    : mode === "teacher" ? (!focus ? <p className="text-sm text-muted-foreground">Choose a teacher.</p> : <section className="tt-sheet rounded-md border p-3">
        <header className="mb-2 text-center"><p className="text-sm font-bold uppercase">{schoolName}</p><h2 className="tt-title font-display text-xl font-bold">TEACHER TIMETABLE — {data.teacherName.get(focus)}</h2><p className="text-xs font-semibold">Term {term} · {year} · {slots.filter((s) => s.teacher_id === focus).length} lessons per week</p></header>
        <table className="tt-table"><tbody>{[1, 2, 3, 4, 5].map((d) => <tr key={d}><th scope="row" className="tt-day w-20">{DAYS[d - 1]}</th><td className="tt-lesson text-left">{teacherDay(d).length ? <div className="flex flex-wrap gap-1">{teacherDay(d).map((s) => <span key={s.id} className="rounded border px-1.5 py-0.5">{fmt(s.start_min)}–{fmt(s.end_min)} · {data.classLabel.get(s.class_id)} · {data.subjectName.get(s.subject_id)}</span>)}</div> : "Free"}</td></tr>)}</tbody></table>
      </section>)
    : <section className="tt-sheet rounded-md border p-3"><header className="mb-2 text-center"><p className="text-sm font-bold uppercase">{schoolName}</p><h2 className="tt-title font-display text-xl font-bold">WHOLE-SCHOOL TIMETABLE OVERVIEW</h2><p className="text-xs font-semibold">Term {term} · {year}</p></header>
        <div className="overflow-x-auto"><table className="tt-table min-w-[900px]"><thead><tr><th>Class</th>{DAYS.map((d) => <th key={d}>{d}</th>)}</tr></thead><tbody>{classes.map((c) => <tr key={c.id}><th scope="row" className="tt-day text-xs">{data.classLabel.get(c.id)}</th>{[1, 2, 3, 4, 5].map((d) => <td key={d} className="tt-lesson text-left text-[0.6rem] normal-case">{slots.filter((s) => s.class_id === c.id && s.day === d).sort((a, b) => a.start_min - b.start_min || a.subject_id.localeCompare(b.subject_id)).map((s) => <span key={s.id} className="block">{fmt(s.start_min)} {data.subjectName.get(s.subject_id)}</span>)}</td>)}</tr>)}</tbody></table></div>
        {!classes.length && <p className="text-sm text-muted-foreground">No timetables for this term yet.</p>}</section>;
  if (printing) return <div className="tt-print-root space-y-4">{body}</div>;
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">{(["class", "stream", "teacher", "school"] as Mode[]).map((m) => <Button key={m} variant={mode === m ? "default" : "outline"} onClick={() => { setMode(m); setFocus(""); }}>{m === "school" ? "Whole school" : `${m[0]!.toUpperCase()}${m.slice(1)} timetable`}</Button>)}</div>
    <div className="flex flex-wrap items-end gap-2">
      <select aria-label="Year" className={sel} value={year} onChange={(e) => setYear(Number(e.target.value))}>{(years.length ? years : [year]).map((y) => <option key={y} value={y}>{y}</option>)}</select>
      <select aria-label="Term" className={sel} value={term} onChange={(e) => setTerm(Number(e.target.value))}>{[1, 2, 3].map((t) => <option key={t} value={t}>Term {t}</option>)}</select>
      <select aria-label="School level" className={sel} value={level} onChange={(e) => { setLevel(e.target.value as LevelKey | "all"); setGrade(""); setFocus(""); }}><option value="all">All levels</option>{LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select>
      {mode !== "teacher" && <select aria-label="Grade" className={sel} value={grade} onChange={(e) => { setGrade(e.target.value); setFocus(""); }}><option value="">All grades</option>{[...new Set(data.classes.filter((c) => ttOfClass(c.id)).map((c) => c.grade))].map((g) => <option key={g} value={g}>{g}</option>)}</select>}
      {mode === "class" && <select aria-label="Class" className={sel} value={focus} onChange={(e) => setFocus(e.target.value)}><option value="">Choose class</option>{classes.map((c) => <option key={c.id} value={c.id}>{data.classLabel.get(c.id)}</option>)}</select>}
      {mode === "stream" && <select aria-label="Stream" className={sel} value={focus} onChange={(e) => setFocus(e.target.value)}><option value="">Choose stream</option>{streams.map((s) => <option key={s} value={s}>{s}</option>)}</select>}
      {mode === "teacher" && <select aria-label="Teacher" className={sel} value={focus} onChange={(e) => setFocus(e.target.value)}><option value="">Choose teacher</option>{data.teachers.map((t) => <option key={t.id} value={t.id}>{t.first_name} {t.last_name}</option>)}</select>}
      {canManage && <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={onlyPublished} onChange={(e) => setOnlyPublished(e.target.checked)} />Published only</label>}
      <Button variant="outline" onClick={() => { setPrinting(true); setTimeout(() => { window.print(); setPrinting(false); }, 300); }}><Printer className="mr-1 h-4 w-4" />Print / PDF</Button>
    </div>
    <div className="space-y-4">{body}</div>
  </div>;
}
