import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { DETAIL_GROUPS, applicationErrors, readDetails, safeFileName, type ApplicationDetails, type SchoolFields } from "@/lib/school-application";
import { APPLICATIONS_KEY, useApplicationDocuments, type ApplicationRow } from "./use-applications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const LEVELS = ["Pre-Primary", "Primary", "Junior School", "Senior School"];
const TYPES = ["Public", "Private", "Faith-based", "Special needs"];
const REQUIRED = new Set(["applicant_name", "applicant_phone", "applicant_email"]);
const EMPTY: SchoolFields = { name: "", school_code: "", school_type: "Public", county: "", levels: [] };

export interface ApplicationFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When given, the applicant is correcting and resubmitting this same application. */
  application?: ApplicationRow | undefined;
}

export function ApplicationForm({ open, onOpenChange, application }: ApplicationFormProps) {
  const { email, userId, setSchoolId } = useSchool();
  const qc = useQueryClient();
  const [school, setSchool] = useState<SchoolFields>(EMPTY);
  const [details, setDetails] = useState<ApplicationDetails>(readDetails(null));
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const docs = useApplicationDocuments(application?.id);

  useEffect(() => {
    if (!open) return;
    const s = application?.schools;
    setSchool(s ? { name: s.name, school_code: s.school_code, school_type: s.school_type, county: s.county ?? "", levels: s.levels } : EMPTY);
    setDetails(application ? readDetails(application.details) : { ...readDetails(null), applicant_email: email });
    setFiles([]);
  }, [open, application, email]);

  async function removeDocument(id: string, path: string) {
    const { error } = await supabase.from("school_application_documents").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    await supabase.storage.from("school-applications").remove([path]);
    docs.refetch();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errors = applicationErrors(school, details);
    if (errors[0]) { toast.error(errors[0]); return; }
    setBusy(true);
    try {
      const result = application
        ? await supabase.rpc("resubmit_school_application", { _application: application.id, _school: school, _details: details })
        : await supabase.rpc("submit_school_application", { _school: school, _details: details });
      if (result.error) { toast.error(result.error.message); return; }
      const schoolId = result.data as string;
      let failed = 0;
      if (files.length) {
        const appId = application?.id ?? (await supabase.from("school_applications").select("id").eq("school_id", schoolId).single()).data?.id;
        for (const file of files) {
          const path = `${schoolId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
          const up = appId ? await supabase.storage.from("school-applications").upload(path, file) : { error: new Error("missing") };
          if (up.error || !appId) { failed++; continue; }
          const row = await supabase.from("school_application_documents").insert({ application_id: appId, school_id: schoolId, file_name: file.name, file_path: path, uploaded_by: userId });
          if (row.error) { failed++; await supabase.storage.from("school-applications").remove([path]); }
        }
      }
      if (failed) toast.warning(`Application ${application ? "resubmitted" : "submitted"}, but ${failed} document${failed === 1 ? "" : "s"} could not be uploaded. Open the application to add ${failed === 1 ? "it" : "them"} again.`);
      else toast.success(application ? "Application resubmitted for review." : "School registered — awaiting approval.");
      if (!application) setSchoolId(schoolId);
      await Promise.all([qc.invalidateQueries({ queryKey: ["me"] }), qc.invalidateQueries({ queryKey: APPLICATIONS_KEY }), qc.invalidateQueries({ queryKey: ["school-application-docs"] })]);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{application ? "Update and resubmit application" : "Register a school"}</DialogTitle>
          <DialogDescription>
            {application ? "Correct the details below. The same application goes back for review — no new school is created." : "A System Administrator reviews every application before the school is activated."}
          </DialogDescription>
        </DialogHeader>
        {application?.decision_reason && (
          <div className="rounded-lg border border-accent bg-accent/10 p-3 text-sm"><span className="font-semibold">Correction requested: </span>{application.decision_reason}</div>
        )}
        <form onSubmit={submit} className="space-y-5">
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">School</legend>
            <div className="space-y-1.5"><Label htmlFor="app-name">Official name *</Label><Input id="app-name" required value={school.name} onChange={(e) => setSchool({ ...school, name: e.target.value })} /></div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5"><Label htmlFor="app-code">Official school code *</Label><Input id="app-code" required value={school.school_code} onChange={(e) => setSchool({ ...school, school_code: e.target.value.toUpperCase() })} /></div>
              <div className="space-y-1.5"><Label htmlFor="app-county">County *</Label><Input id="app-county" required value={school.county} onChange={(e) => setSchool({ ...school, county: e.target.value })} /></div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select value={school.school_type} onValueChange={(v) => setSchool({ ...school, school_type: v })}>
                  <SelectTrigger aria-label="School type"><SelectValue /></SelectTrigger>
                  <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Education levels *</Label>
              <div className="grid grid-cols-2 gap-2">
                {LEVELS.map((l) => (
                  <label key={l} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={school.levels.includes(l)} onCheckedChange={(c) => setSchool({ ...school, levels: c ? [...school.levels, l] : school.levels.filter((x) => x !== l) })} />
                    {l}
                  </label>
                ))}
              </div>
            </div>
          </fieldset>
          {DETAIL_GROUPS.map((group) => (
            <fieldset key={group.title} className="space-y-3">
              <legend className="text-sm font-semibold">{group.title}</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.fields.map(([key, label]) => (
                  <div key={key} className="space-y-1.5">
                    <Label htmlFor={`app-${key}`}>{label}{REQUIRED.has(key) ? " *" : ""}</Label>
                    <Input id={`app-${key}`} type={key.endsWith("email") ? "email" : "text"} required={REQUIRED.has(key)} maxLength={300} value={details[key]} onChange={(e) => setDetails({ ...details, [key]: e.target.value })} />
                  </div>
                ))}
              </div>
            </fieldset>
          ))}
          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Supporting documents</legend>
            <p className="text-xs text-muted-foreground">Registration certificate, authorisation letter or other proof. PDF, Word or images, up to 10 MB each.</p>
            {(docs.data ?? []).map((d) => (
              <div key={d.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{d.file_name}</span>
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${d.file_name}`} onClick={() => removeDocument(d.id, d.file_path)}><X className="h-4 w-4" /></Button>
              </div>
            ))}
            {files.map((f, i) => (
              <div key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm">
                <FileText className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{f.name}</span>
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
              </div>
            ))}
            <Input type="file" multiple aria-label="Add supporting documents" accept=".pdf,.doc,.docx,image/*"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                const tooBig = picked.filter((f) => f.size > 10 * 1024 * 1024);
                if (tooBig.length) toast.error(`${tooBig.map((f) => f.name).join(", ")} is larger than 10 MB.`);
                setFiles([...files, ...picked.filter((f) => f.size <= 10 * 1024 * 1024)]);
                e.target.value = "";
              }} />
          </fieldset>
          <div className="space-y-1.5"><Label htmlFor="app-notes">Notes for the reviewer</Label><Textarea id="app-notes" rows={2} maxLength={500} value={details.notes} onChange={(e) => setDetails({ ...details, notes: e.target.value })} /></div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Submitting…" : application ? "Resubmit for review" : "Submit for approval"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
