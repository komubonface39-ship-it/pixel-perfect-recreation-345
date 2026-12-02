import { useEffect, useMemo, useState, forwardRef, type HTMLAttributes } from "react";
import { FileDown, Loader2, Eye } from "lucide-react";
import { toast } from "sonner";
import { finalReportsPdf } from "@/lib/final-report-pdf";
import type { FinalReportModel } from "@/lib/final-report";
import { combinedFilename } from "@/lib/combined-reports";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface CombinedReportCardsProps extends HTMLAttributes<HTMLElement> { models: FinalReportModel[]; grade: string; stream: string | null }
/** School-scoped preview control; not part of the attached presentation library. */
export const CombinedReportCards = forwardRef<HTMLElement, CombinedReportCardsProps>(function CombinedReportCards({models,grade,stream,className,...props},ref) {
  const [scope,setScope]=useState("all");const [busy,setBusy]=useState(false);const [url,setUrl]=useState("");
  const selected=useMemo(()=>models.filter(r=>scope==="all" || r.status==="approved").sort((a,b)=>a.learnerName.localeCompare(b.learnerName)),[models,scope]);
  useEffect(()=>{setUrl("");},[models,scope]);
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url);},[url]);
  async function generate(){setBusy(true);try{const blob=await finalReportsPdf(selected);setUrl(URL.createObjectURL(blob));toast.success(`${selected.length} reports ready for preview.`);}catch(e){toast.error(e instanceof Error?e.message:"Could not generate reports.");}finally{setBusy(false);}}
  const first=selected[0];
  return <section ref={ref} {...props} className={cn("mb-4 space-y-3 border-b pb-4 print:hidden",className)} aria-label="Class and grade reports">
    <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-base font-semibold">Class / grade reports · {selected.length} learners</h2>
      <Select value={scope} onValueChange={setScope}><SelectTrigger className="w-full sm:w-52" aria-label="Report approval filter"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All reports (preview)</SelectItem><SelectItem value="approved">Approved final reports</SelectItem></SelectContent></Select>
      <Button disabled={busy || !selected.length} onClick={generate}>{busy?<Loader2 className="mr-2 size-4 animate-spin"/>:<Eye className="mr-2 size-4"/>}Generate & preview PDF</Button>
    </div>
    {url && first && <><iframe src={url} title="Combined final learner report PDF preview" className="h-96 w-full border"/><Button variant="outline" asChild><a href={url} download={combinedFilename(grade,stream,first.term,first.year)}><FileDown className="mr-2 size-4"/>Download class / grade PDF</a></Button></>}
  </section>;
});
