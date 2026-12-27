import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { generateCurriculumActivity } from "@/lib/curriculum-planner.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldBlock, SimpleSelect } from "./shared";
import { EmptyState } from "@/components/page-header";

type Entry={id:string;strand:string;sub_strand:string;specific_outcomes:string;learning_experiences:string;assessment_methods:string;cl_documents:{title:string;grade:string;learning_area:string}|null};
type Criterion={action:string;indicator:string;ee:string;me:string;ae:string;be:string};
type Activity={title:string;activity:string;purpose:string;materials:string[];procedure:string[];criteria:Criterion[]};
type Learner={id:string;first_name:string;last_name:string;admission_number:string|null;assessment_number:string|null};

export function ActivityObservationTab(){
 const {school}=useSchool();const qc=useQueryClient();const run=useServerFn(generateCurriculumActivity);
 const [entryId,setEntryId]=useState("");const [activityType,setActivityType]=useState("group");const [brief,setBrief]=useState("");const [resources,setResources]=useState("");const [duration,setDuration]=useState("40");
 const [activity,setActivity]=useState<Activity|null>(null);const [busy,setBusy]=useState(false);const [saving,setSaving]=useState(false);const [error,setError]=useState("");
 const [classId,setClassId]=useState("");const [termId,setTermId]=useState("");const [learnerId,setLearnerId]=useState("");const [date,setDate]=useState(new Date().toISOString().slice(0,10));const [sessionId,setSessionId]=useState("");const [activityDocId,setActivityDocId]=useState<string|null>(null);const [ratings,setRatings]=useState<Record<string,string>>({});const [comment,setComment]=useState("");
 const entries=useQuery({queryKey:["cl-activity-approved"],queryFn:async()=>{const r=await supabase.from("cl_curriculum_entries").select("id,strand,sub_strand,specific_outcomes,learning_experiences,assessment_methods,cl_documents!inner(title,grade,learning_area)").eq("status","approved").order("position");if(r.error)throw r.error;return (r.data??[]) as unknown as Entry[]}});
 const classes=useQuery({queryKey:["activity-classes",school?.id],enabled:!!school?.id,queryFn:async()=>{const r=await supabase.from("classes").select("id,grade,stream").eq("school_id",school!.id).order("grade");if(r.error)throw r.error;return r.data??[]}});
 const terms=useQuery({queryKey:["activity-terms",school?.id],enabled:!!school?.id,queryFn:async()=>{const r=await supabase.from("academic_terms").select("id,year,term,is_current").eq("school_id",school!.id).order("year",{ascending:false}).order("term",{ascending:false});if(r.error)throw r.error;return r.data??[]}});
 const selected=entries.data?.find(e=>e.id===entryId);const cls=classes.data?.find(c=>c.id===classId);
 const learners=useQuery({queryKey:["activity-learners",school?.id,classId],enabled:!!school?.id&&!!cls,queryFn:async()=>{const r=await supabase.from("learners").select("id,first_name,last_name,admission_number,assessment_number,stream").eq("school_id",school!.id).eq("grade",cls!.grade).eq("status","active").order("last_name");if(r.error)throw r.error;return (r.data??[]).filter(l=>cls!.stream?l.stream===cls!.stream:!l.stream) as Learner[]}});
 const learner=learners.data?.find(l=>l.id===learnerId);
 useEffect(()=>{setBrief(selected?.learning_experiences?.trim()??"");setActivity(null);setSessionId("");},[entryId]);
 useEffect(()=>{setLearnerId(learners.data?.[0]?.id??"");setRatings({});setComment("");},[classId,learners.data]);
 useEffect(()=>{setRatings({});setComment("");},[learnerId]);
 async function generate(){setError("");if(!school?.id||!selected){setError("Choose an approved curriculum sub-strand.");return;}const mins=Number(duration);if(!Number.isInteger(mins)||mins<10||mins>240){setError("Duration must be between 10 and 240 minutes.");return;}setBusy(true);try{const r=await run({data:{entryId,schoolId:school.id,activityType:activityType as "individual"|"pair"|"group"|"demonstration"|"fieldwork"|"performance"|"project",activityBrief:brief,availableResources:resources,durationMinutes:mins}});if(!r.ok){setError(r.error);return;}setActivity(r.content as unknown as Activity);setActivityDocId(r.id);setSessionId("");setRatings({});toast.success("Activity and checklist generated.");qc.invalidateQueries({queryKey:["cl-generated"]});}catch{setError("Could not generate activity. Try again.");}finally{setBusy(false);}}
 async function save(){if(!school?.id||!activity||!cls||!learner)return;setSaving(true);setError("");try{let sid=sessionId;if(!sid){const r=await (supabase as any).from("activity_observation_sessions").insert({school_id:school.id,activity_doc_id:activityDocId,class_id:classId,term_id:termId||null,curriculum_entry_id:entryId,activity_title:activity.title,learning_area:selected?.cl_documents?.learning_area??"",grade:cls.grade,activity_date:date,criteria:activity.criteria}).select("id").single();if(r.error)throw r.error;sid=r.data.id;setSessionId(sid);}else{const update=await (supabase as any).from("activity_observation_sessions").update({activity_title:activity.title,criteria:activity.criteria,activity_date:date,term_id:termId||null}).eq("id",sid);if(update.error)throw update.error;}const r=await (supabase as any).from("activity_observations").upsert({session_id:sid,school_id:school.id,learner_id:learner.id,criterion_results:ratings,teacher_comment:comment,updated_at:new Date().toISOString()},{onConflict:"session_id,learner_id"});if(r.error)throw r.error;toast.success("Learner observation saved.");
 setLearnerId((current)=>{const list=learners.data??[];const index=list.findIndex((item)=>item.id===current);return list[index+1]?.id??current;});}catch(e){setError(e instanceof Error?e.message:"Could not save observation.");}finally{setSaving(false);}}
 
 return <section className="space-y-4 rounded-xl border bg-card p-4">
  <div><h2 className="font-semibold">Activity Generator & Observation</h2><p className="mt-1 text-sm text-muted-foreground">Generate curriculum-based activities and record what each learner demonstrates in any learning area.</p></div>
  {entries.isLoading?<p>Loading approved curriculum…</p>:entries.isError?<EmptyState>Could not load approved curriculum entries.</EmptyState>:!entries.data?.length?<EmptyState>Approve a curriculum design first.</EmptyState>:<>
   <FieldBlock label="Approved curriculum sub-strand" htmlFor="act-entry"><SimpleSelect id="act-entry" value={entryId} onChange={setEntryId} options={entries.data.map(e=>({value:e.id,label:(e.cl_documents?.learning_area??"Learning area")+" · "+(e.cl_documents?.grade??"")+" · "+e.strand+" / "+e.sub_strand}))}/></FieldBlock>
   {selected&&<div className="rounded-lg bg-muted/50 p-3 text-sm space-y-1"><p><b>Design:</b> {selected.cl_documents?.title}</p><p><b>Learning area / Grade:</b> {selected.cl_documents?.learning_area} / {selected.cl_documents?.grade}</p><p><b>Strand / Sub-strand:</b> {selected.strand} / {selected.sub_strand}</p><p><b>Specific outcomes:</b> {selected.specific_outcomes||"Not stated in approved entry."}</p><p><b>Learning experiences:</b> {selected.learning_experiences||"Not stated."}</p><p><b>Official assessment guidance:</b> {selected.assessment_methods||"No assessment guidance was extracted from this design; the AI will label any proposed checklist as a teacher-review suggestion."}</p></div>}
   <div className="grid gap-3 sm:grid-cols-2"><FieldBlock label="Activity format" htmlFor="act-type"><SimpleSelect id="act-type" value={activityType} onChange={setActivityType} options={[{value:"individual",label:"Individual task"},{value:"pair",label:"Pair activity"},{value:"group",label:"Group activity"},{value:"demonstration",label:"Demonstration"},{value:"fieldwork",label:"Fieldwork / observation"},{value:"performance",label:"Performance / presentation"},{value:"project",label:"Project / making"}]}/></FieldBlock><FieldBlock label="Duration (minutes)" htmlFor="act-duration"><Input id="act-duration" type="number" min="10" max="240" value={duration} onChange={e=>setDuration(e.target.value)}/></FieldBlock></div>
   <FieldBlock label="Suggested activity — edit or replace" htmlFor="act-brief"><Textarea id="act-brief" rows={4} value={brief} onChange={e=>setBrief(e.target.value)}/></FieldBlock>
   <FieldBlock label="Available materials / resources" htmlFor="act-resources"><Textarea id="act-resources" rows={2} value={resources} onChange={e=>setResources(e.target.value)} placeholder="List resources actually available."/></FieldBlock>
   <Button onClick={generate} disabled={busy||!entryId||!school?.id}>{busy?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Sparkles className="mr-2 h-4 w-4"/>}{busy?"Generating…":"Generate activity & checklist"}</Button>
   {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
   {activity&&<div className="space-y-4 rounded-xl border p-4">
    <div><h3 className="text-lg font-semibold">{activity.title}</h3><p>{activity.purpose}</p></div>
    <FieldBlock label="Edit activity" htmlFor="act-edit"><Textarea id="act-edit" rows={3} value={activity.activity} onChange={e=>setActivity(a=>a?({...a,activity:e.target.value}):a)}/></FieldBlock>
    <div><b className="text-sm">Materials</b><ul className="list-disc pl-5 text-sm">{activity.materials?.map((m,i)=><li key={i}>{m}</li>)}</ul></div>
    <div><b className="text-sm">Procedure</b><ol className="list-decimal pl-5 text-sm">{activity.procedure?.map((p,i)=><li key={i}>{p}</li>)}</ol></div>
    <h4 className="font-semibold">Editable performance checklist</h4>
    {activity.criteria?.map((c,i)=><div key={i} className="space-y-2 rounded-lg border p-3"><Input value={c.action} onChange={e=>setActivity(a=>a?({...a,criteria:a.criteria.map((x,j)=>j===i?({...x,action:e.target.value}):x)}):a)}/><Textarea rows={2} value={c.indicator} onChange={e=>setActivity(a=>a?({...a,criteria:a.criteria.map((x,j)=>j===i?({...x,indicator:e.target.value}):x)}):a)}/><div className="grid gap-2 sm:grid-cols-2">{(["ee","me","ae","be"] as const).map(level=><label key={level} className="space-y-1 text-xs"><b>{level.toUpperCase()}</b><Textarea rows={2} value={c[level]} onChange={e=>setActivity(a=>a?({...a,criteria:a.criteria.map((x,j)=>j===i?({...x,[level]:e.target.value}):x)}):a)}/></label>)}</div></div>)}
    <div className="grid gap-3 sm:grid-cols-2">
     <FieldBlock label="Class" htmlFor="act-class"><SimpleSelect id="act-class" value={classId} onChange={setClassId} options={(classes.data??[]).map(c=>({value:c.id,label:c.grade+(c.stream?" · "+c.stream:"")}))}/></FieldBlock>
     <FieldBlock label="Academic term" htmlFor="act-term"><SimpleSelect id="act-term" value={termId} onChange={setTermId} options={(terms.data??[]).map(t=>({value:t.id,label:t.year+" · Term "+t.term+(t.is_current?" (Current)":"")}))}/></FieldBlock>
     <FieldBlock label="Activity date" htmlFor="act-date"><Input id="act-date" type="date" value={date} onChange={e=>setDate(e.target.value)}/></FieldBlock>
    </div>
    <div className="space-y-2">
     <div><h4 className="font-semibold">Tap a learner's name</h4><p className="text-xs text-muted-foreground">Choose the learner you are observing. Names are shown as quick buttons—no dropdown scrolling.</p></div>
     <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto rounded-lg border p-2">
      {(learners.data??[]).map(l=><Button key={l.id} type="button" size="sm" variant={learnerId===l.id?"default":"outline"} onClick={()=>setLearnerId(l.id)}>{l.first_name} {l.last_name}</Button>)}
      {!learners.isLoading&&!learners.data?.length&&<p className="text-sm text-muted-foreground">No active learners found in this class.</p>}
     </div>
    </div>
    {learner&&<p className="rounded bg-muted p-2 text-sm font-semibold">Observing: {learner.first_name} {learner.last_name}</p>}
    <div className="space-y-3">
     <div><h4 className="font-semibold">Learner performance observation</h4><p className="text-xs text-muted-foreground">For each indicator, tick ONE level that best matches what you observed. The four choices use the descriptors above.</p></div>
     {activity.criteria?.map((c,i)=>{
      const levels=[{key:"EE",label:"EE",description:c.ee},{key:"ME",label:"ME",description:c.me},{key:"AE",label:"AE",description:c.ae},{key:"BE",label:"BE",description:c.be}];
      return <div key={i} className="space-y-3 rounded-lg border p-3">
       <div><p className="text-sm font-semibold">{i+1}. {c.action}</p><p className="text-sm text-muted-foreground">{c.indicator}</p></div>
       <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {levels.map(level=><label key={level.key} className={`flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm ${ratings[String(i)]===level.key?"border-primary bg-primary/5 ring-1 ring-primary":"hover:bg-muted/60"}`}>
         <Checkbox checked={ratings[String(i)]===level.key} onCheckedChange={v=>setRatings(p=>({...p,[String(i)]:v===true?level.key:""}))} className="mt-0.5"/>
         <span className="min-w-0"><b className="block">{level.label}</b><span className="block text-xs text-muted-foreground">{level.description}</span></span>
        </label>)}
       </div>
       <p className="text-xs text-muted-foreground">{ratings[String(i)]? `Selected level: ${ratings[String(i)]}`:"No level selected yet."}</p>
      </div>;
     })}
    </div>
    <FieldBlock label="Teacher's observation / evidence" htmlFor="act-comment"><Textarea id="act-comment" rows={2} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Record a specific example of what the learner did or said."/></FieldBlock>
    <Button onClick={save} disabled={saving||!learner||!classId}>{saving?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Save className="mr-2 h-4 w-4"/>}{saving?"Saving…":"Update observation"}</Button>
    <p className="text-xs text-muted-foreground">For each criterion, tick one of EE, ME, AE or BE based on the learner’s demonstrated performance, then tap Update observation. Tap another learner’s name to assess them.</p>
   </div>}
  </>}
 </section>;
}
