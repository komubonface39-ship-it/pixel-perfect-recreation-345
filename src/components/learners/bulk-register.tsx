import { streamValue } from "@/lib/class-match";
import { StreamSelect } from "@/components/stream-select";
import { useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, FileUp, Loader2, Plus, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { GRADES } from "@/lib/grades";
import { blankRow, findDuplicates, missingFields, rowFromRecord, rowsFromSheet, FIELD_LABELS, INTAKE_FIELDS, type ExistingLearner, type IntakeField, type IntakeRow } from "@/lib/learner-intake";
import { extractIntakeDocument, removeIntakeFiles } from "@/lib/learner-intake.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";

type Result = { key: string; name: string; ok: boolean; message: string };
const DOC_TYPES = ".pdf,.jpg,.jpeg,.png,.xls,.xlsx,.csv";

export function BulkRegister({ schoolId, onRegistered }: { schoolId: string; onRegistered: () => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"upload" | "review" | "results">("upload");
  const [rows, setRows] = useState<IntakeRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [existing, setExisting] = useState<ExistingLearner[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [uploads, setUploads] = useState<string[]>([]);
  const [applyStream, setApplyStream] = useState(false);
  const [defaults, setDefaults] = useState({ grade: "", stream: "" });
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const extract = useServerFn(extractIntakeDocument);
  const removeFiles = useServerFn(removeIntakeFiles);

  const dupes = useMemo(() => findDuplicates(rows, existing), [rows, existing]);
  const d = () => Object.fromEntries(Object.entries(defaults).filter(([, v]) => v)) as Partial<Record<IntakeField, string>>;

  function reset() { setStep("upload"); setRows([]); setSelected(new Set()); setResults([]); setUploads([]); }

  async function loadExisting(batch: IntakeRow[]) {
    const asm = [...new Set(batch.map((r) => r.assessment_number.trim()).filter(Boolean))];
    const adm = [...new Set(batch.map((r) => r.admission_number.trim()).filter(Boolean))];
    const found: ExistingLearner[] = [];
    for (let i = 0; i < Math.max(asm.length, adm.length); i += 100) {
      const filters = [asm.length && `assessment_number.in.(${asm.slice(i, i + 100).map((v) => `"${v.replace(/"/g, "")}"`).join(",")})`, adm.length && `admission_number.in.(${adm.slice(i, i + 100).map((v) => `"${v.replace(/"/g, "")}"`).join(",")})`].filter(Boolean).join(",");
      if (!filters) break;
      const { data, error } = await supabase.from("learners").select("id, assessment_number, admission_number, first_name, last_name, grade").eq("school_id", schoolId).or(filters);
      if (error) throw error;
      found.push(...data);
    }
    setExisting(found);
  }

  async function addRows(next: IntakeRow[]) {
    const all = [...rows, ...next];
    setRows(all);
    setSelected((s) => new Set([...s, ...next.map((r) => r.key)]));
    try { await loadExisting(all); } catch { toast.error("Could not check for existing learners. Check before registering."); }
    setStep("review");
  }

  async function handleFiles(list: FileList | null) {
    if (!list?.length) return;
    const added: IntakeRow[] = []; const errors: string[] = [];
    for (const file of Array.from(list)) {
      const name = file.name.toLowerCase();
      setBusy(`Reading ${file.name}…`);
      try {
        if (/\.(xlsx|xls|csv)$/.test(name)) {
          const XLSX = await import("xlsx");
          const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
          for (const sheet of wb.SheetNames) {
            const ws = wb.Sheets[sheet]; if (!ws) continue;
            added.push(...rowsFromSheet(XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "", raw: true }), `${file.name}${wb.SheetNames.length > 1 ? ` · ${sheet}` : ""}`, d()));
          }
        } else if (/\.(pdf|jpe?g|png)$/.test(name) || file.type.startsWith("image/")) {
          if (file.size > 20 * 1024 * 1024) { errors.push(`${file.name}: larger than 20 MB`); continue; }
          const path = `${schoolId}/${crypto.randomUUID()}-${name.replace(/[^a-z0-9.]+/g, "-")}`;
          const up = await supabase.storage.from("learner-intake").upload(path, file, file.type ? { contentType: file.type } : {});
          if (up.error) { errors.push(`${file.name}: upload failed`); continue; }
          setUploads((u) => [...u, path]);
          const res = await extract({ data: { schoolId, path } });
          if (!res.ok) { errors.push(`${file.name}: ${res.error}`); continue; }
          added.push(...res.learners.map((l) => rowFromRecord(l, file.name, d(), l.uncertain)));
        } else errors.push(`${file.name}: unsupported file type`);
      } catch { errors.push(`${file.name}: could not be read`); }
    }
    setBusy(null);
    if (fileRef.current) fileRef.current.value = "";
    if (camRef.current) camRef.current.value = "";
    errors.forEach((e) => toast.error(e));
    if (added.length) { toast.success(`${added.length} learner(s) found — please review.`); await addRows(added); }
    else if (!errors.length) toast.info("No learners were found in the document.");
  }

  const update = (key: string, f: IntakeField, v: string) => setRows((rs) => rs.map((r) => r.key === key ? { ...r, [f]: v, uncertain: r.uncertain.filter((u) => u !== f) } : r));
  const remove = (key: string) => { setRows((rs) => rs.filter((r) => r.key !== key)); setSelected((s) => { const n = new Set(s); n.delete(key); return n; }); };
  function applyDefaults() {
    setRows((rs) => rs.map((r) => ({ ...r, grade: defaults.grade || r.grade, stream: applyStream ? defaults.stream : r.stream })));
  }
  const ready = (r: IntakeRow) => !missingFields(r).length && !dupes.has(r.key);

  async function register(keys: string[]) {
    const targets = rows.filter((r) => keys.includes(r.key) && ready(r));
    if (!targets.length) { toast.info("No selected learner is ready to register."); return; }
    setBusy(`Registering ${targets.length} learner(s)…`);
    const out: Result[] = [];
    for (let i = 0; i < targets.length; i += 50) {
      const chunk = targets.slice(i, i + 50);
      const payload = chunk.map(({ key: _k, source: _s, uncertain: _u, ...r }) => ({ ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.trim()])), stream: streamValue(r.stream), date_of_birth: r.date_of_birth || null, guardian_name: r.guardian_name.trim() || null, guardian_phone: r.guardian_phone.trim() || null, guardian_email: r.guardian_email.trim() || null, previous_school: r.previous_school.trim() || null, school_id: schoolId })) as never[];
      const { error } = await supabase.from("learners").insert(payload);
      if (!error) { chunk.forEach((r) => out.push({ key: r.key, name: `${r.first_name} ${r.last_name}`, ok: true, message: "Registered" })); continue; }
      for (const [j, r] of chunk.entries()) {
        const one = await supabase.from("learners").insert([payload[j]!]);
        out.push({ key: r.key, name: `${r.first_name} ${r.last_name}`, ok: !one.error, message: !one.error ? "Registered" : one.error.code === "23505" ? "Assessment or admission number already registered" : one.error.message });
      }
    }
    setBusy(null);
    const okKeys = new Set(out.filter((o) => o.ok).map((o) => o.key));
    setRows((rs) => rs.filter((r) => !okKeys.has(r.key)));
    setSelected((s) => new Set([...s].filter((k) => !okKeys.has(k))));
    setResults((prev) => [...prev, ...out]);
    setStep("results");
    if (okKeys.size) onRegistered();
    try { await loadExisting(rows.filter((r) => !okKeys.has(r.key))); } catch { /* checked again before next save by the database */ }
  }

  async function clearUploads() {
    try { await removeFiles({ data: { schoolId, paths: uploads } }); setUploads([]); toast.success("Uploaded documents removed."); }
    catch { toast.error("Documents could not be removed. Try again."); }
  }

  const okCount = results.filter((r) => r.ok).length;
  const failCount = results.length - okCount;
  const readyCount = rows.filter((r) => selected.has(r.key) && ready(r)).length;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o && !busy) reset(); }}>
      <DialogTrigger asChild><Button variant="outline"><FileUp className="mr-1 h-4 w-4" />Bulk registration</Button></DialogTrigger>
      <DialogContent className="max-h-[92vh] w-[calc(100vw-1rem)] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk registration – Scan or upload documents</DialogTitle>
          <DialogDescription>1 Scan/upload · 2 Extract · 3 Review · 4 Duplicate check · 5 Register · 6 Results</DialogDescription>
        </DialogHeader>
        <input ref={fileRef} type="file" accept={DOC_TYPES} multiple hidden onChange={(e) => handleFiles(e.target.files)} />
        <input ref={camRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => handleFiles(e.target.files)} />

        <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_1fr_auto]">
          <div className="space-y-1"><Label>Grade for learners without one</Label>
            <Select value={defaults.grade || "none"} onValueChange={(v) => setDefaults({ grade: v === "none" ? "" : v, stream: "" })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">Use document value</SelectItem>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="space-y-1"><Label>Stream</Label>{defaults.grade ? <StreamSelect schoolId={schoolId} grade={defaults.grade} value={defaults.stream} onChange={(v) => { setDefaults({ ...defaults, stream: v }); setApplyStream(true); }} /> : <Input value={defaults.stream} placeholder="Choose a grade to pick a stream" onChange={(e) => setDefaults({ ...defaults, stream: e.target.value })} />}<label className="flex items-center gap-2 text-xs"><Checkbox checked={applyStream} onCheckedChange={(v) => setApplyStream(v === true)} />Replace document streams with this choice</label></div>
          {rows.length > 0 && <Button variant="secondary" className="self-end" onClick={applyDefaults} disabled={!defaults.grade && !applyStream}>Apply to all rows</Button>}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => camRef.current?.click()} disabled={!!busy}><Camera className="mr-1 h-4 w-4" />Scan document</Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={!!busy}><FileUp className="mr-1 h-4 w-4" />Upload document</Button>
          <Button variant="ghost" onClick={() => addRows([blankRow("Manual entry", d())])} disabled={!!busy}><Plus className="mr-1 h-4 w-4" />Add learner manually</Button>
          {step !== "upload" && <Button variant="ghost" onClick={() => setStep(step === "results" ? "review" : "results")} disabled={!results.length && step === "review"}>{step === "results" ? "Back to review" : "View results"}</Button>}
        </div>
        <p className="text-xs text-muted-foreground">PDF, JPG, PNG, Excel (XLS/XLSX) or CSV. Scan or select several pages/files at once. Values are only read from the documents — nothing is filled in by guesswork.</p>
        {busy && <p className="flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{busy}</p>}

        {step === "review" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="secondary">{rows.length} in review</Badge>
              <Badge variant="outline">{rows.filter(ready).length} ready</Badge>
              {dupes.size > 0 && <Badge variant="destructive">{dupes.size} duplicate(s)</Badge>}
              <span className="text-muted-foreground">Amber = unclear reading, red = required and missing.</span>
            </div>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[1500px] text-xs">
                <thead className="bg-muted"><tr>
                  <th className="p-2"><Checkbox checked={rows.length > 0 && selected.size === rows.length} onCheckedChange={(c) => setSelected(c ? new Set(rows.map((r) => r.key)) : new Set())} aria-label="Select all" /></th>
                  {INTAKE_FIELDS.map((f) => <th key={f} className="p-2 text-left font-medium">{FIELD_LABELS[f]}</th>)}
                  <th className="p-2 text-left">Check</th><th />
                </tr></thead>
                <tbody>
                  {rows.map((r) => {
                    const miss = missingFields(r); const dup = dupes.get(r.key);
                    return (
                      <tr key={r.key} className="border-t align-top">
                        <td className="p-1.5"><Checkbox checked={selected.has(r.key)} onCheckedChange={(c) => setSelected((s) => { const n = new Set(s); if (c) n.add(r.key); else n.delete(r.key); return n; })} aria-label={`Select ${r.first_name}`} /></td>
                        {INTAKE_FIELDS.map((f) => {
                          const cls = miss.includes(f) ? "border-destructive bg-destructive/5" : r.uncertain.includes(f) ? "border-amber-500 bg-amber-50" : "";
                          if (f === "stream") return <td key={f} className="min-w-36 p-1"><StreamSelect schoolId={schoolId} grade={r.grade} value={r.stream} onChange={(v) => update(r.key, f, v)} /></td>;
                          if (f === "gender") return <td key={f} className="p-1"><select aria-label={FIELD_LABELS[f]} className={`h-8 w-24 rounded-md border px-1 ${cls}`} value={r.gender} onChange={(e) => update(r.key, f, e.target.value)}><option value="">—</option><option>Female</option><option>Male</option></select></td>;
                          if (f === "grade") return <td key={f} className="p-1"><select aria-label={FIELD_LABELS[f]} className={`h-8 w-24 rounded-md border px-1 ${cls}`} value={r.grade} onChange={(e) => update(r.key, f, e.target.value)}><option value="">—</option>{GRADES.map((g) => <option key={g}>{g}</option>)}</select></td>;
                          return <td key={f} className="p-1"><Input aria-label={FIELD_LABELS[f]} type={f === "date_of_birth" ? "date" : "text"} className={`h-8 min-w-28 text-xs ${cls}`} value={r[f]} onChange={(e) => update(r.key, f, e.target.value)} /></td>;
                        })}
                        <td className="p-1.5 text-[11px]">
                          {dup ? <span className="text-destructive">{dup.kind === "existing" ? <>Already registered ({dup.by}): <a className="underline" href={`/learners/${dup.learner.id}`} target="_blank" rel="noreferrer">{dup.learner.first_name} {dup.learner.last_name}, {dup.learner.grade}</a></> : `Repeated in this batch (${dup.by})`}</span>
                            : miss.length ? <span className="text-destructive">Missing: {miss.map((m) => FIELD_LABELS[m]).join(", ")}</span>
                            : <span className="text-emerald-700">Ready</span>}
                          <div className="text-muted-foreground">{r.source}</div>
                        </td>
                        <td className="p-1"><Button size="icon" variant="ghost" onClick={() => remove(r.key)} aria-label="Remove row"><Trash2 className="h-4 w-4" /></Button></td>
                      </tr>
                    );
                  })}
                  {!rows.length && <tr><td colSpan={15} className="p-4 text-center text-muted-foreground">No learners left in review.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={!!busy || !readyCount} onClick={() => register([...selected])}>Register selected ({readyCount})</Button>
              <Button disabled={!!busy || !rows.some(ready)} onClick={() => register(rows.map((r) => r.key))}>Register all valid ({rows.filter(ready).length})</Button>
            </div>
          </div>
        )}

        {step === "results" && (
          <div className="space-y-2">
            <div className="flex gap-2"><Badge className="bg-emerald-600">{okCount} registered</Badge>{failCount > 0 && <Badge variant="destructive">{failCount} failed</Badge>}{rows.length > 0 && <Badge variant="outline">{rows.length} still in review</Badge>}</div>
            <ul className="divide-y rounded-md border text-sm">
              {results.map((r, i) => <li key={`${r.key}${i}`} className="flex items-start gap-2 p-2">{r.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}<span className="font-medium">{r.name}</span><span className="text-muted-foreground">{r.message}</span></li>)}
            </ul>
            <div className="flex flex-wrap justify-end gap-2">
              {uploads.length > 0 && <Button variant="outline" onClick={clearUploads}>Remove uploaded documents ({uploads.length})</Button>}
              {rows.length > 0 && <Button variant="secondary" onClick={() => setStep("review")}>Correct and retry ({rows.length})</Button>}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
