import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";

type Props={schoolId:string;editable:boolean};
type Teacher={id:string;first_name:string;last_name:string;teacher_code:string;tsc_number:string|null;designation:string|null;staff_role:string|null;subjects:string[];phone:string|null;email:string|null;signature_path:string|null};
export function TeacherDocumentDetailsSettings({schoolId,editable}:Props){
  const [teachers,setTeachers]=useState<Teacher[]>([]);
  const [urls,setUrls]=useState<Record<string,string>>({});
  const [busy,setBusy]=useState<string|null>(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let active=true;
    void (async()=>{
      setLoading(true);
      const {data,error}=await supabase.from("teachers").select("id,first_name,last_name,teacher_code,tsc_number,designation,staff_role,subjects,phone,email,signature_path").eq("school_id",schoolId).order("first_name");
      if(error){toast.error(error.message);if(active)setLoading(false);return;}
      if(!active)return;
      const rows=(data??[]) as Teacher[];
      setTeachers(rows);
      const pairs=await Promise.all(rows.filter(t=>t.signature_path?.startsWith(schoolId+"/")).map(async t=>{
        const {data:signed}=await supabase.storage.from("school-official-assets").createSignedUrl(t.signature_path!,3600);
        return [t.id,signed?.signedUrl??""] as const;
      }));
      if(active)setUrls(Object.fromEntries(pairs.filter(([,url])=>!!url)));
      if(active)setLoading(false);
    })();
    return ()=>{active=false;};
  },[schoolId]);
  async function upload(teacher:Teacher,file:File){
    if(!editable)return;
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>3*1024*1024){toast.error("Choose a PNG, JPG or WebP signature under 3 MB.");return;}
    setBusy(teacher.id);
    const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
    const path=schoolId+"/teachers/"+teacher.id+"/"+Date.now()+"."+ext;
    try{
      const {error:uploadError}=await supabase.storage.from("school-official-assets").upload(path,file,{contentType:file.type,upsert:false});
      if(uploadError)throw uploadError;
      const {error}=await supabase.from("teachers").update({signature_path:path}).eq("id",teacher.id).eq("school_id",schoolId);
      if(error)throw error;
      const {data:signed}=await supabase.storage.from("school-official-assets").createSignedUrl(path,3600);
      setTeachers(prev=>prev.map(t=>t.id===teacher.id?{...t,signature_path:path}:t));
      setUrls(prev=>({...prev,[teacher.id]:signed?.signedUrl??""}));
      toast.success("Signature saved for "+teacher.first_name+" "+teacher.last_name+".");
    }catch(e){toast.error(e instanceof Error?e.message:"Could not upload teacher signature.");}
    finally{setBusy(null);}
  }
  return <section className="mt-6 space-y-4 rounded-lg border p-4">
    <div><h2 className="text-xl font-semibold">Teachers & Document Details</h2><p className="text-sm text-muted-foreground">Teacher records already contain staff number, TSC number, designation, role, subjects and contact details. Add each teacher's authorised signature for documents that require it.</p></div>
    {loading?<p className="text-sm text-muted-foreground">Loading teachers…</p>:teachers.length===0?<p className="text-sm text-muted-foreground">No teacher profiles have been registered for this school yet. Add teachers in the Teachers section first.</p>:
      <div className="divide-y rounded-md border">{teachers.map(t=><div key={t.id} className="grid gap-3 p-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="min-w-0"><p className="font-medium">{t.first_name} {t.last_name}</p><p className="text-xs text-muted-foreground">{t.designation||t.staff_role||"Teacher"} · Staff No. {t.teacher_code}{t.tsc_number?" · TSC "+t.tsc_number:""}</p><p className="text-xs text-muted-foreground">{[t.subjects?.join(", "),t.phone,t.email].filter(Boolean).join(" · ")||"No additional contact details"}</p>
          {urls[t.id]&&<img src={urls[t.id]} alt={t.first_name+" "+t.last_name+" signature"} className="mt-2 max-h-16 max-w-48 rounded border bg-white object-contain p-1"/>}
        </div>
        {editable&&<label className="space-y-1 text-xs font-medium">{t.signature_path?"Replace signature":"Upload signature"}<Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy===t.id} className="max-w-xs" onChange={e=>{const file=e.target.files?.[0];if(file)void upload(t,file);e.target.value="";}}/></label>}
      </div>)}</div>}
    {!editable&&<p className="text-sm text-muted-foreground">Only an authorised school administrator can upload or replace teacher signatures.</p>}
  </section>;
}
