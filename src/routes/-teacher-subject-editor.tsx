import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import { LEVELS } from "@/lib/timetable-engine";
import { affectedTeachingReferences, decodeTeachingSubjects, subjectOnlyUpdate, type TeachingSubject } from "@/lib/teacher-subjects";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Database } from "@/integrations/supabase/types";

interface TeacherSubjectEditorProps { teacher: Database["public"]["Tables"]["teachers"]["Row"]; onClose: () => void }

export function TeacherSubjectEditor({ teacher, onClose }: TeacherSubjectEditorProps) {
  const { school, canManage } = useSchool(); const qc = useQueryClient();
  const [draft, setDraft] = useState<TeachingSubject[] | null>(null);
  const [saving, setSaving] = useState(false); const [confirmed, setConfirmed] = useState(false);
  const [warning, setWarning] = useState<{ signature: string; labels: string[]; lessons: number } | null>(null);
  const sid = school?.id;
  const query = {
    queryKey: ["teacher-subject-editor", sid, teacher.id],
    queryFn: async () => {
      if (!sid || sid !== teacher.school_id || !canManage) throw new Error("You cannot edit this school's teacher.");
      const [s, c, a] = await Promise.all([
        supabase.from("subjects").select("id,name,code,grades,active").eq("school_id", sid).order("name"),
        supabase.from("classes").select("id,grade,stream").eq("school_id", sid),
        supabase.from("subject_assignments").select("id,class_id,subject_id,teacher_id").eq("school_id", sid).eq("teacher_id", teacher.id),
      ]);
      if (s.error || c.error || a.error) throw s.error ?? c.error ?? a.error;
      const slots: { id: string; class_id: string; subject_id: string; teacher_id: string | null }[] = [];
      for (let from = 0; ; from += 1000) {
        const result = await supabase.from("timetable_slots").select("id,class_id,subject_id,teacher_id").eq("school_id", sid).eq("teacher_id", teacher.id).order("id").range(from, from + 999);
        if (result.error) throw result.error; slots.push(...result.data); if (result.data.length < 1000) break;
      }
      return { subjects: s.data ?? [], classes: c.data ?? [], assignments: a.data ?? [], slots };
    },
  };
  const data = useQuery({ ...query, enabled: !!sid && canManage && teacher.school_id === sid });
  useEffect(() => {
    if (!data.data || draft !== null) return;
    setDraft(decodeTeachingSubjects(teacher.subjects).map((entry) => {
      const s = data.data.subjects.find((s) => entry.id ? entry.id === s.id : [s.name, s.code].some((v) => v?.trim().toLowerCase() === entry.name.trim().toLowerCase()));
      return s ? { id: s.id, name: s.name, code: s.code, grades: entry.grades.length ? entry.grades : s.grades.length ? s.grades : [...GRADES] } : entry;
    }));
  }, [data.data, draft, teacher.subjects]);
  function change(next: TeachingSubject[]) { setDraft(next); setWarning(null); setConfirmed(false); }

  async function save() {
    if (!canManage || !sid || sid !== teacher.school_id || !draft || !data.data) return;
    if (draft.some((s) => s.id && !s.grades.length)) return void toast.error("Select at least one grade for each selected subject.");
    setSaving(true);
    try {
      const latest = await qc.fetchQuery({ ...query, staleTime: 0 });
      for (const entry of draft) {
        if (!entry.id) continue; // Keep unrecognised historical names unless the administrator removes them.
        const subject = latest.subjects.find((s) => s.id === entry.id);
        if (!subject || entry.grades.some((g) => !GRADES.includes(g) || (subject.grades.length > 0 && !subject.grades.includes(g)))) throw new Error("The school curriculum has changed. Reopen Edit Subjects before saving.");
      }
      const update = subjectOnlyUpdate(draft);
      const affectedAssignments = affectedTeachingReferences(teacher.subjects, update.subjects, teacher.id, latest.assignments, latest.subjects, latest.classes);
      const affectedSlots = affectedTeachingReferences(teacher.subjects, update.subjects, teacher.id, latest.slots, latest.subjects, latest.classes);
      const signature = JSON.stringify([affectedAssignments.map((a) => a.id).sort(), affectedSlots.map((s) => s.id).sort()]);
      if ((affectedAssignments.length || affectedSlots.length) && (!confirmed || warning?.signature !== signature)) {
        const labels = [...new Set([...affectedAssignments, ...affectedSlots].map((a) => {
          const cls = latest.classes.find((c) => c.id === a.class_id);
          return `${latest.subjects.find((s) => s.id === a.subject_id)?.name ?? "Subject"} — ${cls?.grade ?? "Class"} ${cls?.stream ?? ""}`.trim();
        }))];
        setWarning({ signature, labels, lessons: affectedSlots.length }); setConfirmed(false); return;
      }
      // Compare the original array to prevent silently overwriting another administrator's edits.
      const original = `{${teacher.subjects.map((s) => JSON.stringify(s)).join(",")}}`;
      const result = await supabase.from("teachers").update(update).eq("id", teacher.id).eq("school_id", sid).filter("subjects", "eq", original).select("id");
      if (result.error) throw result.error;
      if (!result.data?.length) throw new Error("This teacher was changed elsewhere or cannot be edited. Reopen the profile and try again.");
      await Promise.all([qc.invalidateQueries({ queryKey: ["teachers", sid] }), qc.invalidateQueries({ queryKey: ["tt-school", sid] }), qc.invalidateQueries({ queryKey: ["teacher-subject-editor", sid] })]);
      toast.success("Teaching subjects saved. Existing timetable lessons and class assignments are unchanged."); onClose();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Subjects could not be saved. Please try again."); }
    finally { setSaving(false); }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
    <DialogHeader><DialogTitle className="break-words pr-6">Edit Subjects · {teacher.first_name} {teacher.last_name}</DialogTitle><DialogDescription>TSC {teacher.tsc_number || "—"} · {teacher.teacher_code}</DialogDescription></DialogHeader>
    {!canManage || teacher.school_id !== sid ? <p role="alert">You do not have permission to edit this teacher.</p> : data.isError ? <p role="alert" className="text-destructive">Teaching assignments could not be loaded.</p> : !draft || !data.data ? <p>Loading subjects…</p> : <div className="space-y-4">
      {!data.data.subjects.some((s) => s.active) && <p className="text-sm text-muted-foreground">No active learning areas are registered in this school. Add them under Academics.</p>}
      {data.data.subjects.filter((s) => s.active || draft.some((d) => d.id === s.id)).map((s) => {
        const entry = draft.find((d) => d.id === s.id); const allowed = s.grades.length ? s.grades : GRADES;
        return <fieldset key={s.id} className="space-y-2 border-b pb-3">
          <label className="flex items-center gap-2 text-sm font-semibold"><Checkbox aria-label={`Teach ${s.name} (${s.code ?? ""})`} disabled={saving} checked={!!entry} onCheckedChange={(v) => change(v === true ? [...draft, { id: s.id, name: s.name, code: s.code, grades: [] }] : draft.filter((d) => d.id !== s.id))} />{s.name} <span className="font-normal text-muted-foreground">{s.code}{!s.active ? " · Inactive" : ""}</span></label>
          {entry && LEVELS.map((level) => {
            const grades = level.grades.filter((g) => allowed.includes(g)); if (!grades.length) return null;
            return <div key={level.key} className="space-y-1 pl-6"><p className="text-xs font-medium text-muted-foreground">{level.label}</p><div className="flex flex-wrap gap-x-4 gap-y-2">{grades.map((g) => <label key={g} className="flex items-center gap-2 text-sm"><Checkbox aria-label={`${s.name} ${g} (${s.code ?? ""})`} disabled={saving} checked={entry.grades.includes(g)} onCheckedChange={(v) => change(draft.map((d) => d.id === s.id ? { ...d, grades: v === true ? [...d.grades, g] : d.grades.filter((x) => x !== g) } : d))} />{g}</label>)}</div></div>;
          })}
        </fieldset>;
      })}
      {draft.filter((s) => !s.id).map((s, i) => <div key={`${s.name}-${i}`} className="flex items-center justify-between gap-2 border-b pb-2"><span className="text-sm">{s.name} <span className="text-muted-foreground">· Existing registration</span></span><Button variant="ghost" size="sm" disabled={saving} onClick={() => change(draft.filter((d) => d !== s))}>Remove</Button></div>)}
      {warning && <div role="alert" className="space-y-2 border border-destructive p-3 text-sm"><p className="font-semibold">Existing assignments are affected</p><ul className="list-disc pl-5">{warning.labels.map((label) => <li key={label}>{label}</li>)}</ul><p>{warning.lessons} existing timetable lesson(s) will remain unchanged. Review the affected class assignments before generating a new timetable.</p><label className="flex items-start gap-2"><Checkbox aria-label="Confirm affected assignments" disabled={saving} checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} />I confirm this change and will review the affected assignments.</label></div>}
      <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button disabled={saving || (!!warning && !confirmed)} onClick={save}>{saving ? "Saving…" : "Save subjects"}</Button></div>
    </div>}
  </DialogContent></Dialog>;
}