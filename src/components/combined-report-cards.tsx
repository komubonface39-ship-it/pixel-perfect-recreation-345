import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { BRAND } from "@/lib/brand";
import { reportGenerationDate } from "@/lib/report-date";
import { useMemo, useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { summarizeSubjects } from "@/lib/report-summary";
import { bandFor, bandForAvpl, buildMerit, headRemarkFor } from "@/lib/kjsea";
import { orderLearners, combinedFilename, type CombinedLearner } from "@/lib/combined-reports";
import coatOfArms from "@/assets/coat-of-arms.png";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { jsPDF } from "jspdf";

type Assessment = { id: string; subject_id: string; max_score: number; kind: string };
type Report = { learner_id: string; teacher_comment: string | null; head_comment: string | null };
export interface CombinedReportCardsProps {
  schoolId: string; schoolName: string;
  klass: { id: string; grade: string; stream: string | null };
  term: { id: string; term: number; year: number; end_date?: string | null } | undefined;
  subjects: { id: string; name: string }[];
  learners: CombinedLearner[];
  assessments: Assessment[];
  reports: Report[];
};

async function loadImage(src: string) {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext("2d")!.drawImage(img, 0, 0);
  return { data: c.toDataURL("image/png"), ratio: img.naturalWidth / img.naturalHeight };
}

async function addSignatureImage(doc: jsPDF, url: string | null, x: number, y: number) {
  if (!url) return;
  try {
    const image = await loadImage(url);
    const h = 8;
    const w = Math.min(32, h * image.ratio);
    doc.addImage(image.data, "PNG", x, y, w, h);
  } catch {
    // Keep the signature line printable if an optional image cannot be loaded.
  }
}

export function CombinedReportCards(p: CombinedReportCardsProps) {
  const performance = usePerformanceSettings(p.schoolId);
  const bands = performance.forGrade(p.klass.grade);
  const [sort, setSort] = useState<"name" | "admission">("name");
  const [kind, setKind] = useState("all");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string; included: number; failed: string[] } | null>(null);
  const kinds = useMemo(() => [...new Set(p.assessments.map((a) => a.kind))].sort(), [p.assessments]);
  const learners = useMemo(() => orderLearners(p.learners, sort), [p.learners, sort]);
  const busy = !!progress && !result;

  async function generate() {
    if (!bands.length) { toast.error("Performance settings are not available."); return; }
    if (!p.term) { toast.error("Choose a valid term and academic year."); return; }
    if (!learners.length) { toast.error("No learners are registered for this class."); return; }
    setResult(null); setProgress({ done: 0, total: learners.length });
    try {
      const { data: printSettings, error: settingsError } = await supabase
        .from("school_print_settings")
        .select("headteacher_name, headteacher_signature_path, school_stamp_path, show_signature, show_stamp, deputy_headteacher_name, deputy_headteacher_signature_path, po_box, postal_code, town, physical_address, official_email, alternative_email, telephone, alternative_telephone, website")
        .eq("school_id", p.schoolId)
        .maybeSingle();
      if (settingsError) throw settingsError;
      const officialBucket = supabase.storage.from("school-official-assets");
      const signedAsset = async (path: string | null | undefined, enabled = true) => {
        if (!enabled || !path || !path.startsWith(`${p.schoolId}/`)) return null;
        const { data, error } = await officialBucket.createSignedUrl(path, 3600);
        if (error) return null;
        return data.signedUrl;
      };
      const [headSignatureUrl, deputySignatureUrl, stampUrl] = await Promise.all([
        signedAsset(printSettings?.headteacher_signature_path, !!printSettings?.show_signature),
        signedAsset(printSettings?.deputy_headteacher_signature_path),
        signedAsset(printSettings?.school_stamp_path, !!printSettings?.show_stamp),
      ]);
      const [headSignature, deputySignature, schoolStamp] = await Promise.all([
        headSignatureUrl ? loadImage(headSignatureUrl).catch(() => null) : Promise.resolve(null),
        deputySignatureUrl ? loadImage(deputySignatureUrl).catch(() => null) : Promise.resolve(null),
        stampUrl ? loadImage(stampUrl).catch(() => null) : Promise.resolve(null),
      ]);
      const assessments = p.assessments.filter((a) => kind === "all" || a.kind === kind);
      // Load every mark for these assessments in pages (no silent 1000-row cut-off).
      const marks: { learner_id: string; assessment_id: string; score: number | null }[] = [];
      const ids = assessments.map((a) => a.id);
      for (let i = 0; i < ids.length; i += 50) {
        for (let from = 0; ; from += 1000) {
          const { data, error } = await supabase.from("assessment_marks").select("learner_id, assessment_id, score")
            .eq("school_id", p.schoolId).in("assessment_id", ids.slice(i, i + 50)).range(from, from + 999);
          if (error) throw error;
          marks.push(...(data ?? []));
          if (!data || data.length < 1000) break;
        }
      }
      const byLearner = new Map<string, typeof marks>();
      for (const m of marks) (byLearner.get(m.learner_id) ?? byLearner.set(m.learner_id, []).get(m.learner_id)!).push(m);
      const subjectCols = p.subjects.filter((s) => assessments.some((a) => a.subject_id === s.id));
      const merit = buildMerit(learners.map((l) => ({ learnerId: l.id, scores: Object.fromEntries(summarizeSubjects(assessments, byLearner.get(l.id) ?? [], bands).map((x) => [x.subjectId, Math.round(x.percentage)])) })), bands).filter((r) => Object.keys(r.scores).length);

      const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([import("jspdf"), import("jspdf-autotable"), loadImage(coatOfArms).catch(() => null)]);
      const generatedDate = reportGenerationDate();
      const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
      const W = 210, M = 14;
      const failed: string[] = [];
      let included = 0;
      const stream = p.klass.stream?.trim() && p.klass.stream.trim().toUpperCase() !== "NONE" ? p.klass.stream.trim() : "—";
      for (const [idx, l] of learners.entries()) {
        const name = `${l.first_name} ${l.last_name}`.toUpperCase();
        try {
          if (included > 0) doc.addPage();
          let y = M;
          if (logo) { const h = 16; doc.addImage(logo.data, "PNG", W / 2 - (h * logo.ratio) / 2, y, h * logo.ratio, h); y += h + 4; }
          doc.setFont("times", "bold"); doc.setFontSize(9);
          for (const t of ["MINISTRY OF EDUCATION", "STATE DEPARTMENT OF MIDDLE LEARNING AND BASIC EDUCATION", "CBC LEARNER PROGRESS REPORT", p.schoolName.toUpperCase()]) { doc.text(t, W / 2, y, { align: "center" }); y += 4.5; }
          doc.setFont("times", "normal"); doc.setFontSize(7);
          const schoolContacts = [printSettings?.po_box ? "P.O. Box " + printSettings.po_box : "", printSettings?.postal_code, printSettings?.town, printSettings?.physical_address, printSettings?.telephone, printSettings?.alternative_telephone, printSettings?.official_email, printSettings?.alternative_email, printSettings?.website].filter(Boolean).join(" · ");
          if (schoolContacts) { const contactLines = doc.splitTextToSize(schoolContacts, W - 2 * M); doc.text(contactLines, W / 2, y, { align: "center" }); y += contactLines.length * 3.2; }
          y += 2;
          const field = (label: string, value: string, x: number, w: number) => {
            doc.setFont("times", "bold"); doc.text(label, x, y);
            const lx = x + doc.getTextWidth(label) + 2;
            doc.setFont("times", "normal");
            const lines = doc.splitTextToSize(value || " ", x + w - lx);
            doc.text(lines, lx, y); doc.line(lx, y + 1 + (lines.length - 1) * 4, x + w, y + 1 + (lines.length - 1) * 4);
            return lines.length;
          };
          const n = field("Learner Name:", name, M, W - 2 * M); y += 4 * n + 3;
          field("Assessment No:", l.assessment_number ?? "", M, 110); field("Grade:", `${p.klass.grade} · ${stream}`, M + 114, W - 2 * M - 114); y += 7;
          field("Term:", `Term ${p.term.term}`, M, 50); field("Year:", String(p.term.year), M + 54, 56); field("Adm No:", l.admission_number ?? "", M + 114, W - 2 * M - 114); y += 4;
          const me = merit.find((r) => r.learnerId === l.id);
          autoTable(doc, {
            startY: y, margin: { left: M, right: M }, theme: "grid", styles: { font: "times", fontSize: 9, textColor: 20, lineColor: 20, lineWidth: 0.2, cellPadding: 1.4 },
            headStyles: { fillColor: [235, 235, 235], textColor: 20, fontStyle: "bold" },
            head: [["Subject", "Score", "Performance Level", "Performance Description"]],
            body: subjectCols.map((s) => { const v = me?.scores[s.id]; return v == null ? [s.name, "Missing", "–", "No marks recorded"] : [s.name, String(v), String(bandFor(v, bands).pl), bandFor(v, bands).label]; }),
            columnStyles: { 1: { halign: "center", cellWidth: 20 }, 2: { halign: "center", cellWidth: 32 } },
          });
          y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
          const count = me ? Object.keys(me.scores).length : 0;
          autoTable(doc, {
            startY: y, margin: { left: M, right: M }, theme: "grid", styles: { font: "times", fontSize: 9, textColor: 20, lineColor: 20, lineWidth: 0.2, cellPadding: 1.4 },
            body: [
              ["Total Score:", me ? String(me.total) : "—", "Out of", me ? String(count * 100) : "—"],
              ["Average Mark:", me ? (me.total / count).toFixed(2) : "—", "AVPL:", me ? `${me.avpl.toFixed(2)} (${bandForAvpl(me.avpl, bands).code})` : "—"],
              ["Position:", me ? String(me.position) : "—", "Out of", String(merit.length)],
            ],
            columnStyles: { 0: { fontStyle: "bold" }, 2: { fontStyle: "bold" } },
          });
          y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
          const rep = p.reports.find((r) => r.learner_id === l.id);
          const auto = headRemarkFor(me?.scores, bands);
          const block = (title: string, text: string, note?: string) => {
            doc.setFont("times", "bold"); doc.setFontSize(9); doc.text(title, M, y);
            if (note) { doc.setFont("times", "italic"); doc.setFontSize(7); doc.text(note, W - M, y, { align: "right" }); }
            doc.setFont("times", "normal"); doc.setFontSize(9);
            const lines = doc.splitTextToSize(text, W - 2 * M - 4);
            doc.rect(M, y + 1.5, W - 2 * M, lines.length * 4 + 3); doc.text(lines, M + 2, y + 5.5);
            y += lines.length * 4 + 9;
          };
          block("Facilitator Remarks", rep?.teacher_comment?.trim() || "No facilitator remarks recorded.");
          const manual = rep?.head_comment?.trim();
          block("Headteacher Remarks", manual || auto.text);
          if (y > 297 - 65) { doc.addPage(); y = M; }
          y += 3; doc.setFont("times", "bold"); doc.setFontSize(8);
          doc.text("CLASS TEACHER:", M, y); doc.line(M + 32, y + 1, M + 88, y + 1);
          doc.text("PARENT / GUARDIAN:", M + 102, y); doc.line(M + 143, y + 1, W - M, y + 1);
          y += 11;
          doc.text("DEPUTY HEADTEACHER:", M, y);
          if (printSettings?.deputy_headteacher_name) { doc.setFont("times", "normal"); doc.text(printSettings.deputy_headteacher_name, M + 38, y); doc.setFont("times", "bold"); }
          if (deputySignature) { const h = 8, w = Math.min(32, h * deputySignature.ratio); doc.addImage(deputySignature.data, "PNG", M + 38, y + 1, w, h); }
          doc.line(M + 38, y + 10, M + 94, y + 10); y += 13;
          doc.text("HEADTEACHER:", M, y);
          if (printSettings?.headteacher_name) { doc.setFont("times", "normal"); doc.text(printSettings.headteacher_name, M + 29, y); doc.setFont("times", "bold"); }
          if (headSignature) { const h = 8, w = Math.min(32, h * headSignature.ratio); doc.addImage(headSignature.data, "PNG", M + 29, y + 1, w, h); }
          doc.line(M + 29, y + 10, M + 85, y + 10);
          doc.text("OFFICIAL SCHOOL STAMP:", M + 102, y);
          if (schoolStamp) { const h = 18, w = Math.min(30, h * schoolStamp.ratio); doc.addImage(schoolStamp.data, "PNG", M + 102, y + 1, w, h); }
          doc.line(M + 102, y + 20, W - M, y + 20); y += 24;
          doc.setFont("times", "normal");
          doc.text(`CLOSING DATE: ${p.term.end_date ? new Date(p.term.end_date).toLocaleDateString("en-GB") : "____________"}`, M, y);
          doc.text("OPENING DATE: ____________", W / 2, y);
          y += 7;
          doc.text(`REPORT GENERATED: ${generatedDate}`, M, y);
          doc.setFont("helvetica", "normal"); doc.setFontSize(7);
          doc.text(`${BRAND.product} · ${BRAND.company}`, W / 2, 290, { align: "center" });
          included++;
        } catch { failed.push(name); }
        if (idx % 10 === 9) { setProgress({ done: idx + 1, total: learners.length }); await new Promise((r) => setTimeout(r, 0)); }
      }
      setProgress({ done: learners.length, total: learners.length });
      if (!included) throw new Error("No report cards could be generated.");
      const res = { blob: doc.output("blob"), name: combinedFilename(p.klass.grade, p.klass.stream, p.term.term, p.term.year), included, failed };
      setResult(res);
      if (failed.length) toast.warning(`${failed.length} report card(s) failed: ${failed.join(", ")}`);
      else toast.success(`${included} report cards ready`);
    } catch (e) { setProgress(null); toast.error(e instanceof Error ? e.message : "Could not generate the PDF."); }
  }

  function download() {
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement("a"); a.href = url; a.download = result.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  return <section className="mb-4 space-y-3 rounded-lg border bg-card p-3 print:hidden" aria-labelledby="combined-title">
    <h2 id="combined-title" className="font-semibold">Generate Combined Class Report Cards</h2>
    <p className="text-xs text-muted-foreground">{p.schoolName} · {p.klass.grade} · Stream {p.klass.stream?.trim() || "None"} · {p.term ? `Term ${p.term.term} ${p.term.year}` : "no term"} — <strong>{learners.length}</strong> learner{learners.length === 1 ? "" : "s"} will be included.</p>
    <div className="grid gap-2 sm:grid-cols-3">
      <div className="space-y-1"><Label className="text-xs">Assessment type</Label><Select value={kind} onValueChange={(v) => { setKind(v); setResult(null); setProgress(null); }}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All assessments</SelectItem>{kinds.map((k) => <SelectItem key={k} value={k} className="capitalize">{k}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label className="text-xs">Sort by</Label><Select value={sort} onValueChange={(v) => { setSort(v as "name" | "admission"); setResult(null); setProgress(null); }}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="name">Learner name</SelectItem><SelectItem value="admission">Admission number</SelectItem></SelectContent></Select></div>
      <div className="flex items-end gap-2">
        <Button onClick={generate} disabled={busy || !learners.length || !bands.length} className="flex-1">{busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}Generate Combined PDF</Button>
      </div>
    </div>
    {progress && <div className="space-y-1"><div className="h-2 overflow-hidden rounded bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div><p className="text-xs text-muted-foreground">{result ? `${result.included} of ${progress.total} report cards included.` : `Preparing ${progress.done} of ${progress.total}…`}</p></div>}
    {result && <div className="space-y-1">
      {result.failed.length > 0 && <p className="text-xs text-destructive">Failed: {result.failed.join(", ")}</p>}
      <Button variant="secondary" onClick={download}><FileDown className="mr-1 h-4 w-4" />Download Combined PDF</Button>
      <p className="text-xs text-muted-foreground">{result.name}</p>
    </div>}
  </section>;
}
