import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Upload a private club/society photo, optionally tagged to a member learner. */
export function ClubEvidenceUpload({ sid, clubId, members }: { sid: string; clubId: string; members: { id: string; name: string }[] }) {
  const { userId } = useSchool();
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("none");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    if (!OK_TYPES.includes(file.type)) { toast.error("Only JPG, PNG or WebP photos are allowed."); return; }
    if (file.size > 10 * 1024 * 1024) { toast.error("Photo is larger than 10 MB."); return; }
    setBusy(true);
    const path = `${sid}/${clubId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const up = await supabase.storage.from("club-evidence").upload(path, file, { contentType: file.type });
    if (up.error) { setBusy(false); toast.error(`Upload failed: ${up.error.message}`); return; }
    const { error } = await supabase.from("club_evidence").insert({
      school_id: sid, club_id: clubId, learner_id: learnerId === "none" ? null : learnerId,
      file_name: file.name, path, caption: caption.trim() || null, uploaded_by: userId,
    });
    setBusy(false);
    if (error) { await supabase.storage.from("club-evidence").remove([path]); toast.error(error.message); return; }
    toast.success("Club photo saved — visible only to authorised school staff.");
    setCaption("");
    qc.invalidateQueries({ queryKey: ["club-report", clubId] });
    qc.invalidateQueries({ queryKey: ["csl-summary"] });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 print:hidden">
      <Select value={learnerId} onValueChange={setLearnerId}>
        <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="none">Whole club (no learner)</SelectItem>
          {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Input className="w-64" placeholder="Caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
        <Upload className="h-4 w-4" /> {busy ? "Uploading…" : "Upload club photo (max 10 MB)"}
        <input type="file" className="hidden" accept={OK_TYPES.join(",")} disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      </label>
    </div>
  );
}
