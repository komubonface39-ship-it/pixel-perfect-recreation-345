import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CATEGORIES = ["Birth certificate", "Transfer letter", "Medical record", "Report card", "Photo", "Other"];
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB, matches the storage limit
const ALLOWED_EXT = ["pdf", "jpg", "jpeg", "png", "webp", "gif", "doc", "docx"];

/** Returns an error message when the file cannot be uploaded, else null. */
export function validateDocumentFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXT.includes(ext)) return `"${file.name}" is not a supported file type. Use PDF, Word, or an image (JPG, PNG, WEBP, GIF).`;
  if (file.size > MAX_SIZE) return `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is 10 MB.`;
  if (file.size === 0) return `"${file.name}" is empty.`;
  return null;
}

function friendlyUploadError(message: string): string {
  if (/maximum allowed size/i.test(message)) return "The file is larger than 10 MB.";
  if (/not authorized|row-level security|permission/i.test(message)) return "You don't have permission to upload documents for this school.";
  return message;
}

export function LearnerDocuments({ learnerId, schoolId, userId, canDelete }: { learnerId: string; schoolId: string; userId: string; canDelete: boolean }) {
  const qc = useQueryClient();
  const [category, setCategory] = useState("Birth certificate");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const key = ["learner-docs", learnerId];
  const { data: docs = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("learner_documents").select("*").eq("learner_id", learnerId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0] ?? null;
    if (chosen) {
      const problem = validateDocumentFile(chosen);
      if (problem) {
        toast.error(problem);
        e.target.value = "";
        setFile(null);
        return;
      }
    }
    setFile(chosen);
  }

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    const problem = validateDocumentFile(file);
    if (problem) { toast.error(problem); return; }
    setBusy(true);
    const path = `${schoolId}/${learnerId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
    const up = await supabase.storage.from("learner-documents").upload(path, file);
    if (up.error) { setBusy(false); toast.error(friendlyUploadError(up.error.message)); return; }
    const { error } = await supabase.from("learner_documents").insert({ school_id: schoolId, learner_id: learnerId, category, file_name: file.name, path, uploaded_by: userId });
    setBusy(false);
    if (error) { await supabase.storage.from("learner-documents").remove([path]); toast.error(friendlyUploadError(error.message)); return; }
    toast.success("Document uploaded");
    setFile(null);
    (e.target as HTMLFormElement).reset();
    qc.invalidateQueries({ queryKey: key });
  }

  async function open(path: string) {
    const { data, error } = await supabase.storage.from("learner-documents").createSignedUrl(path, 60);
    if (error) { toast.error("Could not open the document. You may not have access to this school."); return; }
    window.open(data.signedUrl, "_blank");
  }

  async function remove(id: string, path: string) {
    if (!confirm("Delete this document?")) return;
    const { error } = await supabase.from("learner_documents").delete().eq("id", id);
    if (error) { toast.error("Only school management can delete documents."); return; }
    await supabase.storage.from("learner-documents").remove([path]);
    toast.success("Document deleted");
    qc.invalidateQueries({ queryKey: key });
  }

  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">Documents</h2>
      <form onSubmit={upload} className="mt-3 space-y-2">
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx" onChange={pick} />
        <p className="text-xs text-muted-foreground">PDF, Word or image · up to 10 MB</p>
        <Button type="submit" size="sm" disabled={!file || busy}>{busy ? "Uploading…" : "Upload"}</Button>
      </form>
      <ul className="mt-4 divide-y text-sm">
        {!docs.length && <li className="py-2 text-muted-foreground">No documents yet.</li>}
        {docs.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{d.file_name}</p>
              <p className="text-xs text-muted-foreground">{d.category} · {new Date(d.created_at).toLocaleDateString()}</p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="outline" onClick={() => open(d.path)}>View</Button>
              {canDelete && <Button size="sm" variant="ghost" onClick={() => remove(d.id, d.path)}>Delete</Button>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
