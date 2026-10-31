import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileUp, Loader2, Trash2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { extractCurriculumDesign } from "@/lib/curriculum.functions";
import { LOW_CONFIDENCE, parseEntries, type CurriculumDesign, type CurriculumEntry } from "@/lib/curriculum";
import { GRADES } from "@/lib/grades";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { EmptyState } from "@/components/page-header";

const ENTRY_FIELDS: [keyof CurriculumEntry, string][] = [
  ["strand", "Strand"], ["sub_strand", "Sub-strand"], ["specific_outcomes", "Specific Learning Outcomes"],
  ["key_inquiry_questions", "Key Inquiry Questions"], ["learning_experiences", "Suggested Learning Experiences"],
  ["resources", "Learning Resources"], ["assessment_methods", "Assessment Methods"],
];

/** List of uploaded curriculum designs plus the PDF upload + review flow. */
export function CurriculumDesigns({ sid, subjects }: { sid: string; subjects: { id: string; name: string }[] }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [area, setArea] = useState("");
  const [grade, setGrade] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<{ fileName: string; entries: CurriculumEntry[] } | null>(null);

  const { data: designs } = useQuery({
    queryKey: ["curriculum-designs", sid],
    queryFn: async () => {
      const { data, error } = await supabase.from("curriculum_designs").select("*").eq("school_id", sid).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((d) => ({ ...d, entries: parseEntries(d.entries) })) as CurriculumDesign[];
    },
  });

  async function onFile(f: File) {
    if (f.type !== "application/pdf") { toast.error("Only PDF files can be uploaded."); return; }
    if (f.size > 10 * 1024 * 1024) { toast.error("PDF must be under 10 MB."); return; }
    if (!area || !grade) { toast.error("Choose the learning area and grade first."); return; }
    setBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error("read"));
        r.readAsDataURL(f);
      });
      const res = await extractCurriculumDesign({ data: { schoolId: sid, learningArea: area, grade, fileName: f.name, dataUrl } });
      if (!res.ok) { toast.error(res.error); return; }
      setReview({ fileName: f.name, entries: res.entries });
      toast.success(`Read ${res.entries.length} sub-strand${res.entries.length === 1 ? "" : "s"} — please review before saving.`);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function saveReview() {
    if (!review) return;
    const clean = review.entries.filter((e) => e.strand.trim());
    if (!clean.length) { toast.error("Nothing to save — every entry needs a strand."); return; }
    const { error } = await supabase.from("curriculum_designs").insert({ school_id: sid, learning_area: area, grade, file_name: review.fileName, entries: clean });
    if (error) { toast.error(error.message); return; }
    toast.success("Curriculum design saved. Its strands are now available when adding lessons.");
    setReview(null);
    qc.invalidateQueries({ queryKey: ["curriculum-designs", sid] });
  }

  async function remove(id: string) {
    const { error } = await supabase.from("curriculum_designs").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Curriculum design removed."); qc.invalidateQueries({ queryKey: ["curriculum-designs", sid] }); }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select value={area} onValueChange={setArea}><SelectTrigger><SelectValue placeholder="Learning area" /></SelectTrigger><SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent></Select>
        <Select value={grade} onValueChange={setGrade}><SelectTrigger><SelectValue placeholder="Grade" /></SelectTrigger><SelectContent>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select>
        <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
        <Button onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <FileUp className="mr-1 h-4 w-4" />}
          {busy ? "Reading PDF…" : "Upload curriculum design"}
        </Button>
        <p className="text-xs text-muted-foreground self-center">Upload the KICD curriculum design PDF; its strands and sub-strands become dropdown choices when adding lessons. Each upload uses AI credits.</p>
      </div>

      {!designs?.length ? <EmptyState>No curriculum designs uploaded yet.</EmptyState> : (
        <div className="space-y-2">
          {designs.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{d.learning_area} · {d.grade}</p>
                <p className="truncate text-xs text-muted-foreground">{d.file_name} · {d.entries.length} sub-strands · uploaded {new Date(d.created_at).toLocaleDateString("en-GB")}</p>
              </div>
              <Button size="icon" variant="ghost" aria-label="Delete curriculum design" onClick={() => remove(d.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!review} onOpenChange={(o) => !o && setReview(null)}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Review extracted strands — {review?.fileName}</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Check each entry against the document and edit anything misread. Entries marked <Badge variant="outline" className="mx-1 align-middle"><AlertTriangle className="mr-1 h-3 w-3" />check</Badge> were read with low confidence. Nothing is saved until you confirm.</p>
          <div className="space-y-3">
            {review?.entries.map((e, i) => (
              <div key={i} className={`space-y-2 rounded-lg border p-3 ${e.confidence < LOW_CONFIDENCE ? "border-amber-500 bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">Entry {i + 1}</p>
                  {e.confidence < LOW_CONFIDENCE && <Badge variant="outline"><AlertTriangle className="mr-1 h-3 w-3" />check</Badge>}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ENTRY_FIELDS.slice(0, 2).map(([k, label]) => (
                    <div key={k}><Label className="text-xs">{label}</Label><Input value={e[k] as string} onChange={(ev) => setReview({ ...review, entries: review.entries.map((x, j) => j === i ? { ...x, [k]: ev.target.value } : x) })} /></div>
                  ))}
                </div>
                {ENTRY_FIELDS.slice(2).map(([k, label]) => (
                  <div key={k}><Label className="text-xs">{label}</Label><Textarea rows={2} value={e[k] as string} onChange={(ev) => setReview({ ...review, entries: review.entries.map((x, j) => j === i ? { ...x, [k]: ev.target.value } : x) })} /></div>
                ))}
                <Button size="sm" variant="ghost" onClick={() => setReview({ ...review, entries: review.entries.filter((_, j) => j !== i) })}>Remove entry</Button>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReview(null)}>Discard</Button>
            <Button onClick={saveReview}>Save curriculum design</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
