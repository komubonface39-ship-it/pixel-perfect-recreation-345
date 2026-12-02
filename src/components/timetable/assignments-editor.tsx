import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { subjectsForGrade, teacherQualified, type TtSettings } from "@/lib/timetable-engine";
import type { SchoolData } from "./data";
import { isScopedRegistration } from "@/lib/teacher-subjects";

const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";
interface Row { subject_id: string; teacher_id: string; lessons: number; override: boolean }

export interface AssignmentsEditorProps {
  schoolId: string; data: SchoolData; classIds: string[]; settings: TtSettings;
  persist: (next: TtSettings) => Promise<boolean>;
}

/** Step 1–5: choose a class, assign registered teachers to its grade's subjects, set lessons per week, save. */
export function AssignmentsEditor({ schoolId, data, classIds, settings, persist }: AssignmentsEditorProps) {
  const qc = useQueryClient();
  const classes = data.classes.filter((c) => classIds.includes(c.id));
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const cls = classes.find((c) => c.id === classId);
  const subjects = useMemo(() => (cls ? subjectsForGrade(data.subjects, cls.grade) : []), [cls, data.subjects]);
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const [teacherView, setTeacherView] = useState("");
  const load = (tid: string) => data.assignments.filter((a) => a.teacher_id === tid);

  useEffect(() => {
    if (!cls) return setRows([]);
    setRows(subjects.map((s) => {
      const a = data.assignments.find((x) => x.class_id === cls.id && x.subject_id === s.id);
      const lessons = settings.classLessons?.[cls.id]?.[s.id] ?? settings.allocations.find((x) => x.subject_id === s.id)?.lessons ?? 0;
      const t = data.teachers.find((x) => x.id === a?.teacher_id);
      return { subject_id: s.id, teacher_id: a?.teacher_id ?? "", lessons, override: !!t && !teacherQualified(t.subjects, s, cls?.grade) };
    }));
  }, [cls?.id, subjects, data.assignments, data.teachers]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function save() {
    if (!cls) return;
    for (const r of rows) {
      const t = data.teachers.find((x) => x.id === r.teacher_id); const s = data.subjects.find((x) => x.id === r.subject_id);
      if (t && s && !teacherQualified(t.subjects, s, cls?.grade) && (isScopedRegistration(t.subjects) || !r.override)) return void toast.error(`${t.first_name} ${t.last_name} is not registered for ${s.name}. Review their teaching grades under Teachers or select an eligible teacher.`);
    }
    setSaving(true);
    const existing = data.assignments.filter((a) => a.class_id === cls.id);
    const del = await supabase.from("subject_assignments").delete().eq("school_id", schoolId).eq("class_id", cls.id).in("subject_id", rows.map((r) => r.subject_id));
    if (del.error) { setSaving(false); return void toast.error(del.error.message); }
    const ins = rows.filter((r) => r.teacher_id || r.lessons > 0).map((r) => ({ school_id: schoolId, class_id: cls.id, subject_id: r.subject_id, teacher_id: r.teacher_id || null }));
    if (ins.length) {
      const { error } = await supabase.from("subject_assignments").insert(ins);
      if (error) {
        // Restore what was there so nothing is lost.
        const back = existing.filter((a) => rows.some((r) => r.subject_id === a.subject_id)).map((a) => ({ ...a, school_id: schoolId }));
        if (back.length) await supabase.from("subject_assignments").insert(back);
        setSaving(false); return void toast.error(`Assignments not saved: ${error.message}`);
      }
    }
    const allocations = [...settings.allocations];
    for (const r of rows) if (r.lessons > 0 && !allocations.some((a) => a.subject_id === r.subject_id)) allocations.push({ subject_id: r.subject_id, lessons: r.lessons, doubles: 0, preferred: "any" });
    const next: TtSettings = { ...settings, allocations, classLessons: { ...(settings.classLessons ?? {}), [cls.id]: Object.fromEntries(rows.map((r) => [r.subject_id, r.lessons])) } };
    await qc.invalidateQueries({ queryKey: ["tt-school", schoolId] });
    const ok = await persist(next);
    setSaving(false);
    if (ok) toast.success(`Assignments for ${data.classLabel.get(cls.id)} saved. The existing timetable is kept until you regenerate.`);
  }

  if (!classes.length) return <p className="text-sm text-muted-foreground">Select this level's classes under Classes first.</p>;
  const unassigned = rows.filter((r) => r.lessons > 0 && !r.teacher_id).length;
  const total = rows.reduce((n, r) => n + r.lessons, 0);

  return (
    <div className="space-y-4">
      <label className="grid max-w-xs gap-1 text-xs font-medium">Grade / class / stream
        <select className={sel} value={classId} onChange={(e) => setClassId(e.target.value)}>{classes.map((c) => <option key={c.id} value={c.id}>{data.classLabel.get(c.id)}</option>)}</select>
      </label>
      {!subjects.length ? <p className="text-sm text-muted-foreground">No learning areas are registered for {cls?.grade}. Add them under Academics.</p> : (
        <div className="space-y-2">
          <div className="hidden grid-cols-[1.2fr_2fr_6rem] gap-2 px-1 text-xs font-semibold text-muted-foreground md:grid"><span>Learning area</span><span>Assigned teacher</span><span>Lessons / week</span></div>
          {rows.map((r, i) => {
            const s = data.subjects.find((x) => x.id === r.subject_id); if (!s) return null; const t = data.teachers.find((x) => x.id === r.teacher_id);
            const unq = !!t && !teacherQualified(t.subjects, s, cls?.grade);
            return (
              <div key={r.subject_id} className="grid gap-2 rounded-lg border p-2 md:grid-cols-[1.2fr_2fr_6rem] md:items-center">
                <span className="text-sm font-medium">{s.name}</span>
                <div className="space-y-1">
                  <select aria-label={`Teacher for ${s.name}`} className={sel} value={r.teacher_id} onChange={(e) => { const nt = data.teachers.find((x) => x.id === e.target.value); set(i, { teacher_id: e.target.value, override: false }); if (nt && !teacherQualified(nt.subjects, s, cls?.grade)) toast.info(`${nt.first_name} is not registered for ${s.name}.`); }}>
                    <option value="">— Unassigned —</option>
                    {data.teachers.filter((x) => x.status !== "inactive").map((x) => (
                      <option key={x.id} value={x.id}>{x.first_name} {x.last_name}{x.tsc_number ? ` · TSC ${x.tsc_number}` : ""}{teacherQualified(x.subjects, s, cls?.grade) ? " ✓" : ""} · {load(x.id).length} assigned</option>
                    ))}
                  </select>
                  {unq && t && !isScopedRegistration(t.subjects) && <label className="flex items-center gap-2 text-xs text-amber-700"><Checkbox checked={r.override} onCheckedChange={(v) => set(i, { override: !!v })} />Not registered for this subject — override</label>}
                  {unq && t && isScopedRegistration(t.subjects) && <p className="text-xs text-destructive">Not approved for {s.name} in {cls?.grade}. Select an eligible teacher or update their profile.</p>}
                  {!r.teacher_id && r.lessons > 0 && <p className="flex items-center gap-1 text-xs text-amber-700"><AlertTriangle className="h-3 w-3" />No teacher — these lessons will not be placed.</p>}
                </div>
                <Input aria-label={`Lessons per week for ${s.name}`} type="number" min={0} max={20} value={r.lessons} onChange={(e) => set(i, { lessons: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })} />
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">{total} lessons per week{unassigned ? ` · ${unassigned} learning area(s) unassigned` : ""}. ✓ marks teachers registered for that subject.</p>
          <Button onClick={save} disabled={saving}><Save className="mr-1 h-4 w-4" />{saving ? "Saving…" : "Save Teacher and Subject Assignments"}</Button>
        </div>
      )}
      <div className="space-y-2 border-t pt-3">
        <label className="grid max-w-xs gap-1 text-xs font-medium">View a teacher's assignments
          <select className={sel} value={teacherView} onChange={(e) => setTeacherView(e.target.value)}><option value="">Choose teacher</option>{data.teachers.map((x) => <option key={x.id} value={x.id}>{x.first_name} {x.last_name}</option>)}</select>
        </label>
        {teacherView && (load(teacherView).length ? <ul className="text-sm">{load(teacherView).map((a, k) => <li key={k}>{data.classLabel.get(a.class_id) ?? "Class"} — {data.subjectName.get(a.subject_id) ?? "Subject"}</li>)}</ul> : <p className="text-sm text-muted-foreground">No assignments yet.</p>)}
      </div>
    </div>
  );
}
