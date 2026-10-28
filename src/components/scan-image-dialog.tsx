import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ScanLine, Loader2 } from "lucide-react";
import { scanDocumentImage } from "@/lib/ocr.functions";
import { FIELD_LABELS, isLowConfidence, type OcrKind, type OcrResult, type OcrCell } from "@/lib/ocr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

const cls = (c: OcrCell) => (isLowConfidence(c.confidence) ? "border-amber-400 bg-amber-50 dark:bg-amber-950/40" : "");

/** "Scan from Image/Photo" button: AI reads the photo, the teacher reviews/edits side by side, then applies to the form. */
export function ScanImageButton({ schoolId, kind, onApply, applyLabel = "Use these values" }: {
  schoolId: string; kind: OcrKind; onApply: (r: OcrResult) => void; applyLabel?: string;
}) {
  const scan = useServerFn(scanDocumentImage);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [img, setImg] = useState("");
  const [res, setRes] = useState<OcrResult | null>(null);

  async function pick(file: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { toast.error("Only JPG, PNG or WebP photos can be scanned."); return; }
    if (file.size > 6 * 1024 * 1024) { toast.error("Photo is larger than 6 MB."); return; }
    const dataUrl = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(file); });
    setImg(dataUrl); setRes(null); setOpen(true); setBusy(true);
    try {
      const out = await scan({ data: { schoolId, kind, dataUrl } });
      if (!out.ok) { toast.error(out.error); setOpen(false); return; }
      setRes({ fields: out.result.fields.filter((f) => f.key !== "none"), rows: out.result.rows.map((r) => ({ cells: r.cells.filter((c) => c.key !== "none") })).filter((r) => r.cells.length) });
    } catch (e) { toast.error(e instanceof Error ? e.message : "Scan failed."); setOpen(false); }
    finally { setBusy(false); }
  }

  const edit = (cell: OcrCell, value: string) => { cell.value = value; cell.confidence = 1; setRes(res && { ...res }); };
  const lows = res ? [...res.fields, ...res.rows.flatMap((r) => r.cells)].filter((c) => isLowConfidence(c.confidence)).length : 0;
  const cols = res?.rows[0]?.cells.map((c) => c.key) ?? [];

  return (
    <>
      <Button type="button" variant="outline" asChild>
        <label className="cursor-pointer print:hidden">
          <ScanLine className="mr-1 h-4 w-4" />Scan from Image/Photo
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) pick(f); }} />
        </label>
      </Button>
      <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader><DialogTitle>Review Scanned Data</DialogTitle></DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border bg-muted/30 p-2">{img && <img src={img} alt="Scanned document" className="mx-auto max-h-[70vh] object-contain" />}</div>
            <div className="space-y-3">
              {busy && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Reading the photo…</p>}
              {res && (
                <p className="text-xs text-muted-foreground">
                  {lows ? <><span className="rounded bg-amber-100 px-1 text-amber-900">Highlighted</span> {lows} value(s) were hard to read — please check them.</> : "All values read clearly. Still check before saving."} Nothing is saved until you confirm.
                </p>
              )}
              {res?.fields.map((f, i) => (
                <div key={i} className="grid grid-cols-[8rem_1fr] items-center gap-2">
                  <span className="text-sm">{FIELD_LABELS[f.key] ?? f.key}</span>
                  <Input className={cls(f)} value={f.value} onChange={(e) => edit(f, e.target.value)} />
                </div>
              ))}
              {res && res.rows.length > 0 && (
                <table className="w-full text-sm">
                  <thead><tr>{cols.map((k) => <th key={k} className="p-1 text-left font-medium">{FIELD_LABELS[k] ?? k}</th>)}</tr></thead>
                  <tbody>{res.rows.map((r, i) => <tr key={i}>{r.cells.map((c, j) => <td key={j} className="p-1"><Input className={`h-8 ${cls(c)}`} value={c.value} onChange={(e) => edit(c, e.target.value)} /></td>)}</tr>)}</tbody>
                </table>
              )}
              {res && !res.fields.length && !res.rows.length && <p className="text-sm text-muted-foreground">No matching fields were found in this photo.</p>}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button disabled={busy || !res} onClick={() => { if (res) { onApply(res); setOpen(false); } }}>{applyLabel}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
