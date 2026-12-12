import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readSchoolDocument } from "@/lib/doc-extract.functions";
import { UPLOAD_ACCEPT, readUpload } from "@/lib/doc-read";
import { GRADES } from "@/lib/grades";
import { cleanDate, normalizeGrades, planSubjects, termIssues, termPatch, type SavedSubject, type SavedTerm, type SubjectDraft, type TermDraft } from "@/lib/calendar-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type TermRow = TermDraft & { include: boolean };
type SubjectRow = SubjectDraft & { include: boolean };
const DATE_FIELDS = [["start_date", "Opens"], ["end_date", "Closes"], ["half_term_start", "Half-term starts"], ["half_term_end", "Half-term ends"]] as const;

export interface CalendarUploadProps { schoolId: string; terms: (SavedTerm & { id: string })[]; subjects: SavedSubject[] }

/** Upload the year's calendar and subject list, correct it on screen, then publish it to the school's existing terms and learning areas. */
export function CalendarUpload({ schoolId, terms: saved, subjects: savedSubjects }: CalendarUploadProps) {
  const qc = useQueryClient();
  const read = useServerFn(readSchoolDocument);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [year, setYear] = useState("");
  const [terms, setTerms] = useState<TermRow[] | null>(null);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [notes, setNotes] = useState<string[]>([]);

  async function handle(file: File | undefined) {
    if (!file) return;
    setBusy("Reading the document…");
    try {
      const content = await readUpload(file);
      const r = await read({ data: { schoolId, kind: "calendar", ...(content.kind === "file" ? { file: { base64: content.base64, mime: content.mime, name: content.name } } : { text: content.text.slice(0, 200_000) }) } });
      if (!r.ok) throw new Error(r.error);
      if (r.kind !== "calendar") throw new Error("The document could not be read.");
      const found = r.data.terms.filter((t) => t.term >= 1 && t.term <= 3);
      const firstDate = found.map((t) => cleanDate(t.opens)).find(Boolean);
      setYear(/^\d{4}$/.test(r.data.year.trim()) ? r.data.year.trim() : firstDate?.slice(0, 4) ?? String(new Date().getFullYear()));
      setTerms([1, 2, 3].map((n) => {
        const t = found.find((x) => x.term === n);
        return { term: n, include: !!t, start_date: cleanDate(t?.opens), end_date: cleanDate(t?.closes), half_term_start: cleanDate(t?.half_term_start), half_term_end: cleanDate(t?.half_term_end) };
      }));
      setSubjects(r.data.subjects.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), code: s.code.trim(), grades: normalizeGrades(s.grades), include: true })));
      setNotes(r.data.notes);
      if (!found.length && !r.data.subjects.length) toast.warning("No terms or subjects were recognised. You can still type them in below.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "The document could not be read."); }
    finally { setBusy(""); if (fileRef.current) fileRef.current.value = ""; }
  }

  const y = Number(year);
  const included = terms?.filter((t) => t.include) ?? [];
  const issues = (t: TermRow) => (Number.isInteger(y) && y > 2000 ? termIssues(y, t, included, saved) : ["Enter the academic year"]);
  const plan = planSubjects(subjects.filter((s) => s.include), savedSubjects);
  const blocking = included.some((t) => issues(t).some((i) => !i.startsWith("Already saved") && !i.startsWith("A date is not in")));
  const setTerm = (n: number, patch: Partial<TermRow>) => setTerms((ts) => ts?.map((t) => (t.term === n ? { ...t, ...patch } : t)) ?? null);
  const setSubject = (i: number, patch: Partial<SubjectRow>) => setSubjects((ss) => ss.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  async function publish() {
    if (!terms || blocking || !(y > 2000)) return;
    const replaced = included.filter((t) => issues(t).some((i) => i.startsWith("Already saved"))).length;
    if (!window.confirm(`Publish ${included.length} term(s) for ${y}${replaced ? ` (${replaced} with changed dates)` : ""}, ${plan.insert.length} new learning area(s) and ${plan.update.length} with added grades? Existing records that use these terms and subjects are kept.`)) return;
    setBusy("Publishing…");
    try {
      for (const t of included) {
        const old = saved.find((s) => s.year === y && s.term === t.term);
        const patch = termPatch(t);
        const r = old ? await supabase.from("academic_terms").update(patch).eq("id", old.id).eq("school_id", schoolId) : await supabase.from("academic_terms").insert({ school_id: schoolId, year: y, term: t.term, ...patch });
        if (r.error) throw new Error(`Term ${t.term}: ${r.error.message}`);
      }
      if (plan.insert.length) {
        const r = await supabase.from("subjects").insert(plan.insert.map((s) => ({ school_id: schoolId, name: s.name, code: s.code || null, grades: s.grades })));
        if (r.error) throw new Error(`Learning areas: ${r.error.message}`);
      }
      for (const u of plan.update) {
        const r = await supabase.from("subjects").update({ grades: u.grades }).eq("id", u.id).eq("school_id", schoolId);
        if (r.error) throw new Error(`${u.name}: ${r.error.message}`);
      }
      toast.success("Academic calendar and learning areas published. Every part of the system now uses them.");
      await qc.invalidateQueries();
      setTerms(null); setOpen(false);
    } catch (e) { toast.error(e instanceof Error ? `${e.message}. Anything listed before this point was saved; reopen to check.` : "Publishing failed."); await qc.invalidateQueries(); }
    finally { setBusy(""); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!busy) { setOpen(o); if (!o) setTerms(null); } }}>
      <DialogTrigger asChild><Button variant="outline">Upload calendar and subjects document</Button></DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader><DialogTitle>Upload academic calendar and subjects</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">Upload an Excel, CSV, Word, PDF or photographed calendar for the year. Check and correct what was read, then publish. Nothing is saved before you publish.</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => fileRef.current?.click()} disabled={!!busy}>{terms ? "Choose another document" : "Choose document"}</Button>
          <input ref={fileRef} type="file" accept={UPLOAD_ACCEPT} hidden onChange={(e) => handle(e.target.files?.[0])} />
          {busy && <span role="status" className="self-center text-sm">{busy}</span>}
        </div>
        {terms && (
          <>
            <div className="max-w-40 space-y-1.5"><Label htmlFor="cal-year">Academic year</Label><Input id="cal-year" inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))} /></div>
            <div className="space-y-3">
              {terms.map((t) => (
                <div key={t.term} className="rounded-md border p-3">
                  <label className="flex items-center gap-2 font-medium"><input type="checkbox" className="size-4" checked={t.include} onChange={(e) => setTerm(t.term, { include: e.target.checked })} />Term {t.term}{!t.include && <span className="text-xs font-normal text-muted-foreground">not in the document – tick to add it</span>}</label>
                  {t.include && (
                    <>
                      <div className="mt-2 grid gap-2 sm:grid-cols-4">{DATE_FIELDS.map(([k, label]) => (
                        <div key={k} className="space-y-1"><Label htmlFor={`cal-${t.term}-${k}`} className="text-xs">{label}</Label><Input id={`cal-${t.term}-${k}`} type="date" value={t[k]} onChange={(e) => setTerm(t.term, { [k]: e.target.value })} /></div>
                      ))}</div>
                      {issues(t).map((i) => <p key={i} className={`mt-1 text-xs ${i.startsWith("Already saved") || i.startsWith("A date is not in") ? "text-warning" : "text-destructive"}`}>{i}</p>)}
                    </>
                  )}
                </div>
              ))}
            </div>
            <h3 className="font-semibold">Learning areas / subjects ({subjects.filter((s) => s.include).length})</h3>
            {!subjects.length ? <p className="text-sm text-muted-foreground">No subjects were found in the document.</p> : (
              <div className="space-y-2">
                {subjects.map((s, i) => {
                  const old = savedSubjects.find((x) => x.name.trim().toLowerCase() === s.name.trim().toLowerCase());
                  const added = old ? s.grades.filter((g) => !old.grades.includes(g)) : [];
                  return (
                    <div key={i} className="rounded-md border p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input type="checkbox" className="size-4" aria-label={`Include ${s.name}`} checked={s.include} onChange={(e) => setSubject(i, { include: e.target.checked })} />
                        <Input className="w-56" aria-label="Learning area name" value={s.name} maxLength={120} onChange={(e) => setSubject(i, { name: e.target.value })} />
                        <Input className="w-24" aria-label="Code" placeholder="Code" value={s.code} maxLength={20} onChange={(e) => setSubject(i, { code: e.target.value })} />
                        <span className="text-xs text-muted-foreground">{old ? (added.length ? `Already exists – adds ${added.join(", ")}` : "Already exists – no change") : "New"}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">{GRADES.map((g) => (
                        <button key={g} type="button" aria-pressed={s.grades.includes(g)} onClick={() => setSubject(i, { grades: s.grades.includes(g) ? s.grades.filter((x) => x !== g) : GRADES.filter((x) => x === g || s.grades.includes(x)) })}
                          className={`rounded-full border px-2.5 py-0.5 text-xs ${s.grades.includes(g) ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{g}</button>
                      ))}</div>
                      {!s.grades.length && s.include && <p className="mt-1 text-xs text-warning">No grades chosen – it will not appear for any class until grades are ticked.</p>}
                    </div>
                  );
                })}
              </div>
            )}
            {!!notes.length && <div><h3 className="font-semibold">Other calendar information found</h3><ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul><p className="mt-1 text-xs text-muted-foreground">Shown for reference. Holidays and exam periods are added as breaks on each scheme of work.</p></div>}
            {blocking && <p className="text-sm text-destructive">Correct the dates marked in red before publishing.</p>}
            <Button onClick={publish} disabled={!!busy || blocking || (!included.length && !plan.insert.length && !plan.update.length)}>Confirm and publish</Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
