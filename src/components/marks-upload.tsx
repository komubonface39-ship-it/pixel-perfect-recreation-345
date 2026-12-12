import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readSchoolDocument } from "@/lib/doc-extract.functions";
import { UPLOAD_ACCEPT, readUpload } from "@/lib/doc-read";
import { learnersOutsideScope } from "@/lib/class-match";
import { canSave, defaultSelection, learnersNotInDocument, marksFromSheet, marksToSave, rowFlags, templateCsv, toReviewRows, type ClassLearner, type DocMark, type MarkFlag, type ReviewRow } from "@/lib/marks-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const FLAG_TEXT: Record<MarkFlag, string> = {
  unmatched: "No learner with this Assessment Number in this class", duplicate: "Learner appears more than once", missing: "Mark missing",
  invalid: "Invalid mark", name_match: "Matched by name – check", overwrite: "Replaces a saved mark", unchanged: "Same as saved mark",
};
const NONE = "__none";

export interface MarksUploadProps {
  schoolId: string; grade: string; stream: string | null;
  assessment: { id: string; title: string; max_score: number };
  learners: ClassLearner[];
  /** Marks already saved for this assessment, by learner. */
  saved: { learner_id: string; score: number | null }[];
}

/** Upload a marks document, review every row against the class list, then save only the rows the teacher ticks. */
export function MarksUpload({ schoolId, grade, stream, assessment, learners, saved }: MarksUploadProps) {
  const qc = useQueryClient();
  const read = useServerFn(readSchoolDocument);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [source, setSource] = useState("");
  const max = Number(assessment.max_score);
  const existing = useMemo(() => new Map(saved.map((m) => [m.learner_id, m.score == null ? null : Number(m.score)])), [saved]);
  const nameOf = (id: string | null) => { const l = learners.find((x) => x.id === id); return l ? `${l.first_name} ${l.last_name}` : ""; };

  function template() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`\ufeff${templateCsv(learners)}`], { type: "text/csv;charset=utf-8" }));
    a.download = `Marks_template_${grade}_${assessment.title}`.replace(/[^A-Za-z0-9]+/g, "_") + ".csv";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  }

  async function handle(file: File | undefined) {
    if (!file) return;
    setBusy("Reading the document…");
    try {
      const content = await readUpload(file);
      let doc: DocMark[] | null = content.kind === "sheet" ? marksFromSheet(content.rows) : null;
      if (!doc) {
        const r = await read({ data: { schoolId, kind: "marks", ...(content.kind === "file" ? { file: { base64: content.base64, mime: content.mime, name: content.name } } : { text: content.text.slice(0, 200_000) }) } });
        if (!r.ok) throw new Error(r.error);
        if (r.kind !== "marks") throw new Error("The document could not be read.");
        doc = r.data.rows.map((x) => ({ number: x.assessment_number, name: x.name, mark: x.mark }));
      }
      if (!doc.length) throw new Error("No learner rows were found in that document.");
      setRows(defaultSelection(toReviewRows(doc, learners), existing, max));
      setSource(file.name);
    } catch (e) { toast.error(e instanceof Error ? e.message : "The document could not be read."); }
    finally { setBusy(""); if (fileRef.current) fileRef.current.value = ""; }
  }

  const update = (key: number, patch: Partial<ReviewRow>) => setRows((rs) => rs?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  const flagged = rows?.map((r) => ({ r, flags: rowFlags(r, rows, existing, max) })) ?? [];
  const ready = rows ? marksToSave(rows, existing, max) : [];
  const overwriting = flagged.filter((x) => x.r.selected && x.flags.includes("overwrite") && canSave(x.flags)).length;
  const absent = rows ? learnersNotInDocument(rows, learners) : [];

  async function save() {
    if (!rows || !ready.length) return;
    if (overwriting && !window.confirm(`${overwriting} saved mark(s) will be replaced with the uploaded marks. Continue?`)) return;
    setBusy("Saving…");
    try {
      const ids = ready.map((r) => r.learnerId);
      const check = await supabase.from("learners").select("id, school_id, grade, stream, status").in("id", ids);
      if (check.error) throw check.error;
      if (learnersOutsideScope(check.data ?? [], { schoolId, grade, stream }).length || (check.data ?? []).length !== ids.length) throw new Error("Not saved: some learners no longer belong to this class. Close this window, reload and try again.");
      const { error } = await supabase.from("assessment_marks").upsert(ready.map((r) => ({ assessment_id: assessment.id, learner_id: r.learnerId, school_id: schoolId, score: r.score })), { onConflict: "assessment_id,learner_id" });
      if (error) throw error;
      toast.success(`Saved ${ready.length} uploaded mark${ready.length === 1 ? "" : "s"}.`);
      await qc.invalidateQueries({ queryKey: ["marks", assessment.id] });
      void qc.invalidateQueries({ queryKey: ["end-term-workspace", schoolId] });
      if (typeof BroadcastChannel !== "undefined") { const ch = new BroadcastChannel("end-term-marks-saved"); ch.postMessage(schoolId); ch.close(); }
      setRows(null); setOpen(false);
    } catch (e) { toast.error(e instanceof Error ? e.message : "The marks could not be saved."); }
    finally { setBusy(""); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) { setOpen(o); if (!o) setRows(null); } }}>
      <DialogTrigger asChild><Button variant="outline">Upload marks document</Button></DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle className="break-words pr-6">Upload marks · {assessment.title} (out of {max})</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Upload an Excel, CSV, Word, PDF or photographed mark list. Learners are matched by their Assessment Number. Nothing is saved until you check the list and press Save.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={template}>Download template</Button>
          <Button onClick={() => fileRef.current?.click()} disabled={!!busy}>{rows ? "Choose another document" : "Choose document"}</Button>
          <input ref={fileRef} type="file" accept={UPLOAD_ACCEPT} hidden onChange={(e) => handle(e.target.files?.[0])} />
          {busy && <span role="status" className="self-center text-sm">{busy}</span>}
        </div>
        {rows && (
          <>
            <p className="text-sm"><b>{source}</b>: {rows.length} row(s) read · {flagged.filter((x) => canSave(x.flags)).length} ready · {flagged.filter((x) => !canSave(x.flags)).length} need attention · {ready.length} ticked to save</p>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="border-b bg-muted/50 text-left"><tr>{["Save", "In the document", "Learner in this class", `Mark /${max}`, "Saved mark", "Check"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {flagged.map(({ r, flags }) => (
                    <tr key={r.key} className={`align-top ${canSave(flags) ? "" : "bg-destructive/10"}`}>
                      <td className="p-2"><input type="checkbox" className="size-4" aria-label={`Save row ${r.key + 1}`} disabled={!canSave(flags)} checked={r.selected && canSave(flags)} onChange={(e) => update(r.key, { selected: e.target.checked })} /></td>
                      <td className="p-2"><p className="font-medium">{r.number || "No number"}</p><p className="text-xs text-muted-foreground">{r.name}</p></td>
                      <td className="p-2">
                        {r.learnerId && !r.byName && r.number ? nameOf(r.learnerId) : (
                          <Select value={r.learnerId ?? NONE} onValueChange={(v) => update(r.key, { learnerId: v === NONE ? null : v, byName: false })}>
                            <SelectTrigger className="w-56" aria-label={`Learner for row ${r.key + 1}`}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value={NONE}>Not in this class</SelectItem>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name} · {l.assessment_number}</SelectItem>)}</SelectContent>
                          </Select>
                        )}
                      </td>
                      <td className="p-2"><Input className="w-20" inputMode="decimal" aria-label={`Mark for row ${r.key + 1}`} value={r.mark} aria-invalid={flags.includes("invalid") || flags.includes("missing")} onChange={(e) => update(r.key, { mark: e.target.value })} /></td>
                      <td className="p-2">{r.learnerId && existing.get(r.learnerId) != null ? existing.get(r.learnerId) : "—"}</td>
                      <td className="p-2"><div className="flex flex-wrap gap-1">{flags.length ? flags.map((f) => <Badge key={f} variant={f === "unchanged" || f === "name_match" || f === "overwrite" ? "secondary" : "destructive"} className="whitespace-normal">{f === "invalid" ? `Invalid mark (0–${max})` : FLAG_TEXT[f]}</Badge>) : <Badge variant="secondary">New mark</Badge>}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!!absent.length && <p className="text-sm text-muted-foreground"><b className="text-foreground">{absent.length} learner(s) of this class are not in the document</b> and keep their current marks: {absent.slice(0, 12).map((l) => `${l.first_name} ${l.last_name}`).join(", ")}{absent.length > 12 ? "…" : ""}</p>}
            {flagged.some((x) => x.flags.includes("overwrite")) && <p className="text-sm text-warning">Rows that replace a saved mark are not ticked. Tick only the ones you want to update.</p>}
            <Button onClick={save} disabled={!!busy || !ready.length}>Save {ready.length} mark{ready.length === 1 ? "" : "s"}</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
