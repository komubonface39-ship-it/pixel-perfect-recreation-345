import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";

export type Entry = { id: string; record_kind: string; class_id: string | null; subject_id: string | null; learner_id: string | null; section: string; payload: Record<string, string>; finalized: boolean; created_by: string; updated_by?: string | null; updated_at: string };
export type Scope = { sid: string; termId: string; kind: "subject" | "class"; classId: string; subjectId?: string | null };

export function useEntries(scope: Scope) {
  return useQuery({
    queryKey: ["progress-entries", scope.sid, scope.termId, scope.kind, scope.classId, scope.subjectId ?? null],
    queryFn: async () => {
      let q = supabase.from("learner_progress_entries").select("id, record_kind, class_id, subject_id, learner_id, section, payload, finalized, created_by, updated_by, updated_at")
        .eq("school_id", scope.sid).eq("term_id", scope.termId).eq("record_kind", scope.kind).eq("class_id", scope.classId).order("created_at");
      if (scope.subjectId) q = q.eq("subject_id", scope.subjectId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Entry[];
    },
  });
}

/** Subject teachers' per-learner remarks for a class, read by the class teacher's record. */
export function useSubjectRemarks(sid: string, termId: string, classId: string) {
  return useQuery({
    queryKey: ["progress-entries", sid, termId, "subject-remarks", classId],
    queryFn: async () => {
      const { data, error } = await supabase.from("learner_progress_entries").select("subject_id, learner_id, section, payload")
        .eq("school_id", sid).eq("term_id", termId).eq("record_kind", "subject").eq("class_id", classId).in("section", ["remark", "assessment_remark"]);
      if (error) throw error;
      return (data ?? []) as unknown as { subject_id: string; learner_id: string; section: string; payload: { text?: string; assessment_id?: string } }[];
    },
  });
}

export function useSaveEntry(scope: Scope) {
  const qc = useQueryClient();
  const save = async (e: { id?: string | undefined; section: string; learner_id?: string | null; payload: Record<string, string> }) => {
    const payload = e.payload as unknown as { [k: string]: Json };
    const res = e.id
      ? await supabase.from("learner_progress_entries").update({ payload, updated_at: new Date().toISOString(), updated_by: (await supabase.auth.getUser()).data.user?.id ?? null }).eq("id", e.id).select("id")
      : await supabase.from("learner_progress_entries").insert({ school_id: scope.sid, term_id: scope.termId, record_kind: scope.kind, class_id: scope.classId, subject_id: scope.subjectId ?? null, learner_id: e.learner_id ?? null, section: e.section, payload }).select("id");
    if (res.error || !res.data?.length) { toast.error(res.error?.message ?? "You are not allowed to change this record."); return false; }
    await qc.invalidateQueries({ queryKey: ["progress-entries", scope.sid, scope.termId] });
    return true;
  };
  const remove = async (id: string) => {
    const { error, data } = await supabase.from("learner_progress_entries").delete().eq("id", id).select("id");
    if (error || !data?.length) { toast.error(error?.message ?? "You can only remove your own entries."); return; }
    await qc.invalidateQueries({ queryKey: ["progress-entries", scope.sid, scope.termId] });
  };
  const setFinal = async (ids: string[], finalized: boolean) => {
    if (!ids.length) { toast.error("Nothing has been entered in this record yet."); return; }
    const { error } = await supabase.from("learner_progress_entries").update({ finalized }).in("id", ids);
    if (error) toast.error(error.message); else toast.success(finalized ? "Record finalized." : "Record reopened for editing.");
    await qc.invalidateQueries({ queryKey: ["progress-entries", scope.sid, scope.termId] });
  };
  return { save, remove, setFinal };
}

/** Text that is editable on screen and prints as plain wrapped text. */
export function EditableText({ value, onSave, disabled, label, rows = 2 }: { value: string; onSave: (v: string) => Promise<boolean>; disabled?: boolean; label: string; rows?: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const v = draft ?? value;
  async function commit() {
    if (draft == null || draft === value) return;
    setState("saving");
    const ok = await onSave(draft);
    setState(ok ? "saved" : ""); if (ok) setDraft(null);
  }
  return (
    <div>
      <textarea aria-label={label} rows={rows} disabled={disabled} value={v} onChange={(e) => { setDraft(e.target.value); setState(""); }} onBlur={commit}
        className="w-full min-w-32 resize-y rounded border bg-background p-1 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-70 print:hidden" />
      <div className="hidden whitespace-pre-wrap print:block">{v}</div>
      {state && <span className="text-xs text-muted-foreground print:hidden">{state === "saving" ? "Saving…" : "Saved"}</span>}
    </div>
  );
}

export type Field = { key: string; label: string; wide?: boolean; fixed?: string };

/** Repeating rows typed by teachers (activities, projects, CSL, clubs…). */
export function ManualRows({ title, fields, rows, onSave, onRemove, canEdit, auto }: {
  title: string; fields: Field[]; rows: Entry[]; canEdit: boolean;
  onSave: (id: string | undefined, payload: Record<string, string>) => Promise<boolean>; onRemove: (id: string) => void; auto?: ReactNode;
}) {
  return (
    <section className="progress-section">
      <h3 className="progress-section-title">{title}</h3>
      <div className="overflow-x-auto">
        <table className="progress-table">
          <thead><tr>{fields.map((f) => <th key={f.key} className={f.wide ? "min-w-56" : "min-w-28"}>{f.label}</th>)}<th className="w-8 print:hidden"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {auto}
            {rows.map((r) => (
              <tr key={r.id}>
                {fields.map((f) => <td key={f.key}><EditableText label={f.label} value={r.payload[f.key] ?? ""} disabled={!canEdit || r.finalized} onSave={(v) => onSave(r.id, { ...r.payload, [f.key]: v })} /></td>)}
                <td className="print:hidden">{canEdit && !r.finalized && <Button size="sm" variant="ghost" aria-label="Remove row" onClick={() => onRemove(r.id)}>✕</Button>}</td>
              </tr>
            ))}
            {!rows.length && !auto && <tr><td colSpan={fields.length + 1} className="h-10" /></tr>}
          </tbody>
        </table>
      </div>
      {canEdit && <Button size="sm" variant="outline" className="mt-1 print:hidden" onClick={() => onSave(undefined, Object.fromEntries(fields.map((f) => [f.key, f.fixed ?? ""])))}>Add row</Button>}
    </section>
  );
}

export function SourceTag({ children }: { children: ReactNode }) {
  return <span className="ml-1 rounded bg-muted px-1 text-[10px] font-medium text-muted-foreground print:hidden">{children}</span>;
}

export function ReportHeader({ logoUrl, schoolName, contacts, title, subtitle }: { logoUrl: string | null; schoolName: string; contacts?: string; title: string; subtitle: string }) {
  return (
    <header className="progress-header">
      {logoUrl && <img src={logoUrl} alt={`${schoolName} official logo`} />}
      <div>
        <p className="text-lg font-bold uppercase">{schoolName}</p>
        {contacts && <p className="text-xs">{contacts}</p>}
        <p className="font-semibold">{title}</p>
        <p className="text-xs">{subtitle}</p>
      </div>
    </header>
  );
}

export function SignOff({ rows }: { rows: string[] }) {
  return (
    <table className="progress-table mt-2">
      <tbody>{rows.map((r) => <tr key={r}><td className="w-1/3">{r}: ____________________</td><td>Signature: ______________</td><td>Date: ____________</td></tr>)}</tbody>
    </table>
  );
}

/** Names of staff who entered or edited remarks (falls back gracefully when a name cannot be read). */
export function useStaffNames(ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((x): x is string => !!x))].sort();
  return useQuery({
    queryKey: ["progress-staff-names", list.join(",")],
    enabled: list.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("id, full_name").in("id", list);
      return Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name])) as Record<string, string>;
    },
  }).data ?? {};
}

export function EditedBy({ entry, names }: { entry?: Entry | undefined; names: Record<string, string> }) {
  if (!entry || !entry.payload["text"]) return null;
  const who = names[entry.updated_by ?? entry.created_by] ?? "staff member";
  return <span className="block text-[10px] text-muted-foreground print:hidden">{entry.payload["source"] === "accepted" ? "Suggestion accepted" : "Typed"} by {who} · {new Date(entry.updated_at).toLocaleString()}</span>;
}

/**
 * Remark the teacher always types or approves. A suggestion is shown beside it and is only saved when
 * the teacher accepts it; a changed suggestion never replaces saved wording, it is offered for review.
 */
export function RemarkField({ entry, suggestion, onSave, disabled, label, names, rows = 2 }: {
  entry?: Entry | undefined; suggestion: string; disabled?: boolean; label: string; rows?: number; names: Record<string, string>;
  onSave: (payload: Record<string, string>) => Promise<boolean>;
}) {
  const p = entry?.payload ?? {};
  const text = p["text"] ?? "";
  const showSuggestion = !disabled && !!suggestion && suggestion !== text && p["dismissed"] !== suggestion;
  return (
    <div>
      <EditableText label={label} rows={rows} value={text} disabled={!!disabled} onSave={(v) => onSave({ ...p, text: v, source: "teacher" })} />
      {showSuggestion && (
        <div className="mt-1 rounded border border-dashed bg-muted/40 p-1 text-xs print:hidden">
          <p className="text-muted-foreground">Suggestion only — not saved until you accept it. You can always type your own.</p>
          <p><b>{text ? "Updated suggestion to review:" : "Suggested:"}</b> {suggestion}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <Button size="sm" variant="secondary" className="h-6 px-2 text-xs" onClick={async () => { if (await onSave({ ...p, text: suggestion, source: "accepted" })) toast.success("Remark saved."); }}>{text ? "Replace with suggestion" : "Accept"}</Button>
            <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => onSave({ ...p, dismissed: suggestion })}>Dismiss</Button>
          </div>
        </div>
      )}
      <EditedBy entry={entry} names={names} />
    </div>
  );
}
