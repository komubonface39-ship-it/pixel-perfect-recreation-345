import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { END_TERM_STAGES, endTermDefaults, readEndTermGrading, type EndTermStage } from "@/lib/end-term-grading";
import { validateBands, type PerformanceBand } from "@/lib/performance-settings";
import { saveEndTermGrading, type EndTermWorkspace } from "@/lib/end-term-report.functions";

interface EndTermGradingEditorProps { workspace: EndTermWorkspace; onSaved: () => Promise<void> }
export function EndTermGradingEditor({ workspace: w, onSaved }: EndTermGradingEditorProps) {
 const save=useServerFn(saveEndTermGrading);
 const [stage,setStage]=useState<EndTermStage>("Lower Primary");
 const [drafts,setDrafts]=useState<Partial<Record<EndTermStage,PerformanceBand[]>>>({});
 const [busy,setBusy]=useState(false);
 const [recalculate,setRecalculate]=useState("preserve");
 const grading=readEndTermGrading(w.school.profile);
 const bands=drafts[stage] ?? grading[stage]?.bands ?? (stage==="ECDE" ? w.settings["Lower Primary"]:w.settings[stage]) ?? endTermDefaults();
 const errors=validateBands(bands);
 const change=(next:PerformanceBand[])=>setDrafts(d=>({...d,[stage]:next}));
 async function persist(){
  if(busy || errors.some(e=>e.length))return;
  if(!window.confirm(recalculate==="recalculate" ? "Save this scale and recalculate existing working reports? Finalized and historical versions will remain unchanged.":"Save this scale for new reports? Existing saved reports keep their grading scale; finalized reports remain unchanged."))return;
  setBusy(true);
  try { await save({data:{schoolId:w.school.id,stage,bands,recalculateExisting:recalculate==="recalculate",expectedProfile:w.school.profile}});await onSaved();setDrafts({});toast.success("End-term grading scale saved. Finalized versions are unchanged."); }
  catch(e){toast.error(e instanceof Error?e.message:"Could not save grading scale.");}finally{setBusy(false);}
 }
 return <details className="mb-4 border-b pb-3"><summary className="cursor-pointer font-semibold">Performance Levels &amp; Grading Scale</summary><div className="mt-3 space-y-3">
  <Select value={stage} disabled={busy} onValueChange={v=>{const s=END_TERM_STAGES.find(s=>s===v);if(s)setStage(s);}}><SelectTrigger className="w-full sm:w-64" aria-label="End-term grading stage"><SelectValue/></SelectTrigger><SelectContent>{END_TERM_STAGES.map(s=><SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
  <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-sm"><thead><tr>{["Level name","Code","Minimum %","Maximum %","Description",""] .map((h,i)=><th key={i} className="p-2 text-left">{h}</th>)}</tr></thead><tbody>{bands.map((band,i)=><tr className="border-t align-top" key={i}>
   {(["label","code","min","max","descriptor"] as const).map(field=><td className="p-2" key={field}><Input aria-label={`End-term ${field} ${i+1}`} value={Number.isNaN(band[field]) ? "":band[field]} type={field==="min" || field==="max" ? "number":"text"} min={0} max={100} disabled={busy} onChange={e=>change(bands.map((b,j)=>j===i?{...b,[field]:field==="min" || field==="max" ? (e.target.value===""?NaN:Number(e.target.value)):e.target.value}:b))}/>{field==="label" && errors[i]?.map(e=><p key={e} role="alert" className="text-xs text-destructive">{e}</p>)}</td>)}
   <td className="p-2"><Button size="icon" variant="ghost" title="Remove level" aria-label={`Remove end-term level ${i+1}`} disabled={busy} onClick={()=>change(bands.filter((_,j)=>j!==i))}><Trash2 className="size-4"/></Button></td>
  </tr>)}</tbody></table></div>
  {!bands.length && <p role="alert" className="text-sm text-destructive">Add levels covering 0–100%.</p>}
  <Select value={recalculate} disabled={busy} onValueChange={setRecalculate}><SelectTrigger className="w-full sm:w-96" aria-label="Apply end-term scale"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="preserve">New reports only · preserve existing scales</SelectItem><SelectItem value="recalculate">Recalculate existing working reports</SelectItem></SelectContent></Select>
  <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>change([...bands,{...endTermDefaults()[0],label:"",code:"",min:0,max:0,points:0,descriptor:"",color:endTermDefaults()[0]?.color ?? ""} as PerformanceBand])}><Plus className="mr-2 size-4"/>Add level</Button><Button variant="outline" disabled={busy} onClick={()=>{if(window.confirm("Restore EE 80–100, ME 50–79, AE 30–49 and BE 0–29? Save to apply."))change(endTermDefaults());}}><RotateCcw className="mr-2 size-4"/>Restore original defaults</Button><Button disabled={busy || errors.some(e=>e.length)} onClick={persist}><Save className="mr-2 size-4"/>Save grading scale</Button></div>
 </div></details>;
}