import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = { schoolId: string; editable: boolean };
type Details = {
  po_box: string; postal_code: string; town: string; physical_address: string;
  official_email: string; alternative_email: string; telephone: string;
  alternative_telephone: string; website: string;
  deputy_headteacher_name: string; deputy_headteacher_phone: string;
  deputy_headteacher_email: string; deputy_headteacher_signature_path: string | null;
};
const EMPTY: Details = {
  po_box:"", postal_code:"", town:"", physical_address:"", official_email:"",
  alternative_email:"", telephone:"", alternative_telephone:"", website:"",
  deputy_headteacher_name:"", deputy_headteacher_phone:"",
  deputy_headteacher_email:"", deputy_headteacher_signature_path:null,
};
const FIELDS: {key: keyof Details; label: string; placeholder?: string; type?: string}[] = [
  {key:"po_box",label:"P.O. Box",placeholder:"P.O. Box 123"},
  {key:"postal_code",label:"Postal code",placeholder:"90100"},
  {key:"town",label:"Town / City",placeholder:"Machakos"},
  {key:"physical_address",label:"Physical address",placeholder:"Street, road or location"},
  {key:"official_email",label:"Official school email",placeholder:"info@school.ac.ke",type:"email"},
  {key:"alternative_email",label:"Alternative email",placeholder:"admissions@school.ac.ke",type:"email"},
  {key:"telephone",label:"Main telephone",placeholder:"+254 7XX XXX XXX",type:"tel"},
  {key:"alternative_telephone",label:"Alternative telephone",placeholder:"+254 7XX XXX XXX",type:"tel"},
  {key:"website",label:"School website",placeholder:"https://www.school.ac.ke",type:"url"},
];

export function SchoolContactDetailsSettings({schoolId, editable}: Props) {
  const [details,setDetails]=useState<Details>(EMPTY);
  const [busy,setBusy]=useState(false);
  const [signatureUrl,setSignatureUrl]=useState<string|null>(null);
  useEffect(()=>{
    let active=true;
    void (async()=>{
      const {data,error}=await supabase.from("school_print_settings").select("po_box,postal_code,town,physical_address,official_email,alternative_email,telephone,alternative_telephone,website,deputy_headteacher_name,deputy_headteacher_phone,deputy_headteacher_email,deputy_headteacher_signature_path").eq("school_id",schoolId).maybeSingle();
      if(error){toast.error(error.message);return;}
      if(!active)return;
      const next={...EMPTY,...data};
      setDetails(next);
      if(next.deputy_headteacher_signature_path?.startsWith(schoolId+"/")){
        const {data:signed}=await supabase.storage.from("school-official-assets").createSignedUrl(next.deputy_headteacher_signature_path,3600);
        if(active)setSignatureUrl(signed?.signedUrl??null);
      }
    })();
    return ()=>{active=false;};
  },[schoolId]);
  async function save(){
    if(!editable||busy)return;
    setBusy(true);
    try{
      const {data:updated,error}=await supabase.from("school_print_settings").update({...details,updated_at:new Date().toISOString()}).eq("school_id",schoolId).select("school_id");
      if(error)throw error;
      if(!updated?.length){
        const {error:insertError}=await supabase.from("school_print_settings").insert({school_id:schoolId,...details});
        if(insertError)throw insertError;
      }
      toast.success("School contact and deputy headteacher details saved.");
    }catch(e){toast.error(e instanceof Error?e.message:"Could not save school details.");}
    finally{setBusy(false);}
  }
  async function uploadDeputySignature(file:File){
    if(!editable)return;
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>3*1024*1024){toast.error("Choose a PNG, JPG or WebP signature image under 3 MB.");return;}
    setBusy(true);
    const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
    const path=`${schoolId}/deputy-signature/${Date.now()}.${ext}`;
    try{
      const {error:uploadError}=await supabase.storage.from("school-official-assets").upload(path,file,{contentType:file.type,upsert:false});
      if(uploadError)throw uploadError;
      const {data:updated,error}=await supabase.from("school_print_settings").update({deputy_headteacher_signature_path:path,updated_at:new Date().toISOString()}).eq("school_id",schoolId).select("school_id");
      if(error)throw error;
      if(!updated?.length){
        const {error:insertError}=await supabase.from("school_print_settings").insert({school_id:schoolId,deputy_headteacher_signature_path:path});
        if(insertError)throw insertError;
      }
      const {data:signed}=await supabase.storage.from("school-official-assets").createSignedUrl(path,3600);
      setDetails(d=>({...d,deputy_headteacher_signature_path:path}));
      setSignatureUrl(signed?.signedUrl??null);
      toast.success("Deputy headteacher signature uploaded.");
    }catch(e){toast.error(e instanceof Error?e.message:"Signature upload failed.");}
    finally{setBusy(false);}
  }
  return <section className="mt-6 space-y-5 rounded-lg border p-4">
    <div><h2 className="text-xl font-semibold">School Contact Information</h2><p className="text-sm text-muted-foreground">These are the school's public contacts and remain separate from staff members' personal contacts.</p></div>
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {FIELDS.map(f=><label key={f.key} className="space-y-1 text-sm font-medium">{f.label}<Input type={f.type??"text"} placeholder={f.placeholder} value={String(details[f.key]??"")} disabled={!editable||busy} onChange={e=>setDetails(d=>({...d,[f.key]:e.target.value}))}/></label>)}
    </div>
    <div className="border-t pt-4 space-y-4">
      <div><h3 className="font-semibold">Deputy Headteacher</h3><p className="text-sm text-muted-foreground">Leadership contact details are maintained separately from the school's general contacts.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="space-y-1 text-sm font-medium">Full name<Input value={details.deputy_headteacher_name} disabled={!editable||busy} placeholder="Deputy headteacher's full name" onChange={e=>setDetails(d=>({...d,deputy_headteacher_name:e.target.value}))}/></label>
        <label className="space-y-1 text-sm font-medium">Telephone<Input type="tel" value={details.deputy_headteacher_phone} disabled={!editable||busy} placeholder="+254 7XX XXX XXX" onChange={e=>setDetails(d=>({...d,deputy_headteacher_phone:e.target.value}))}/></label>
        <label className="space-y-1 text-sm font-medium">Email<Input type="email" value={details.deputy_headteacher_email} disabled={!editable||busy} placeholder="deputy@school.ac.ke" onChange={e=>setDetails(d=>({...d,deputy_headteacher_email:e.target.value}))}/></label>
      </div>
      <div className="space-y-2"><p className="text-sm font-medium">Deputy headteacher's signature</p>{signatureUrl&&<img src={signatureUrl} alt="Deputy headteacher signature" className="max-h-24 max-w-56 rounded border bg-white object-contain p-2"/>}{editable&&<Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} className="max-w-sm" onChange={e=>{const file=e.target.files?.[0];if(file)void uploadDeputySignature(file);e.target.value="";}}/>}</div>
    </div>
    {editable&&<div className="flex justify-end"><Button disabled={busy} onClick={save}>{busy?"Saving…":"Save School Details"}</Button></div>}
    {!editable&&<p className="text-sm text-muted-foreground">Only an authorised school administrator can change these details.</p>}
  </section>;
}
