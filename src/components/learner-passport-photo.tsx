import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ImagePlus, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { cropPassportPhoto, learnerPassportPathAllowed, validatePassportPhoto, type PassportPhotoSelection } from "@/lib/learner-passport-photo";
import { removeLearnerPassportPhoto, saveLearnerPassportPhoto, type SaveLearnerPassportPhotoInput } from "@/lib/learner.functions";

const PHOTO_BUCKET = "learner-passports";

export async function uploadLearnerPassportPhoto(
  args: { schoolId: string; learnerId: string; file: File; position: { x: number; y: number } },
  saveAction: (input: { data: SaveLearnerPassportPhotoInput }) => Promise<{ path: string }>,
) {
  const photo = await cropPassportPhoto(args.file, args.position);
  const bytes = new Uint8Array(await photo.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  const saved = await saveAction({ data: {
    schoolId: args.schoolId,
    learnerId: args.learnerId,
    photoBase64: btoa(binary),
  } });
  return saved.path;
}

export function LearnerPassportAvatar({
  schoolId, learnerId, photoPath, photoUrl, name, size = "md", className = "",
}: {
  schoolId: string; learnerId: string; photoPath?: string | null; photoUrl?: string | null; name: string;
  size?: "sm" | "md" | "lg"; className?: string;
}) {
  const { data: signedUrl } = useQuery({
    queryKey: ["learner-passport-signed-url", schoolId, learnerId, photoPath],
    enabled: Boolean(photoPath && !photoUrl),
    staleTime: 45 * 60 * 1000,
    queryFn: async () => {
      if (!photoPath || !learnerPassportPathAllowed(photoPath, schoolId, learnerId)) return null;
      const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(photoPath, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  const url = photoUrl ?? signedUrl;
  const dimensions = size === "lg" ? "h-24 w-20 rounded-lg" : size === "sm" ? "h-8 w-8" : "h-12 w-10 rounded-md";
  return (
    <Avatar className={`${dimensions} shrink-0 border bg-muted ${className}`}>
      {url && <AvatarImage src={url} alt={`${name} passport photograph`} className="object-cover" />}
      <AvatarFallback className="rounded-md text-xs font-semibold">{name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "L"}</AvatarFallback>
    </Avatar>
  );
}

export function PassportPhotoPicker({
  value, onChange, disabled = false,
}: {
  value: PassportPhotoSelection | null; onChange: (selection: PassportPhotoSelection | null) => void; disabled?: boolean;
}) {
  const [preview, setPreview] = useState("");
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const [error, setError] = useState("");
  useEffect(() => {
    if (!value) { setPreview(""); return; }
    const url = URL.createObjectURL(value.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value?.file]);
  async function select(file?: File) {
    if (!file) return;
    try {
      await validatePassportPhoto(file);
      setError("");
      setPosition({ x: 50, y: 50 });
      onChange({ file, x: 50, y: 50 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Invalid photograph.");
      onChange(null);
    }
  }
  return (
    <section className="col-span-2 space-y-3 rounded-xl border border-dashed bg-muted/20 p-4" aria-label="Learner passport photograph">
      <div className="flex items-center gap-2">
        <Camera className="h-5 w-5 text-primary" />
        <div><p className="font-semibold">Passport photograph <span className="text-xs font-normal text-muted-foreground">Optional · JPG, JPEG or PNG · Maximum 2 MB</span></p><p className="text-xs text-muted-foreground">Choose a clear, front-facing learner photograph.</p></div>
      </div>
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="flex h-40 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted">
          {preview ? <img src={preview} alt="Selected learner passport preview" className="h-full w-full object-cover" style={{ objectPosition: `${position.x}% ${position.y}%` }} /> : <div className="text-center text-muted-foreground"><ImagePlus className="mx-auto h-8 w-8" /><span className="mt-1 block text-xs">Photo preview</span></div>}
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-1"><Label>Horizontal positioning</Label><Slider min={0} max={100} step={1} value={[position.x]} onValueChange={([x]) => { const next = x ?? 50; setPosition((p) => ({ ...p, x: next })); if (value) onChange({ ...value, x: next }); }} disabled={!preview || disabled} /></div>
          <div className="space-y-1"><Label>Vertical positioning</Label><Slider min={0} max={100} step={1} value={[position.y]} onValueChange={([y]) => { const next = y ?? 50; setPosition((p) => ({ ...p, y: next })); if (value) onChange({ ...value, y: next }); }} disabled={!preview || disabled} /></div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={disabled}><Label htmlFor="learner-passport-file" className="flex cursor-pointer items-center"><Upload className="mr-2 h-4 w-4" />{value ? "Replace photo" : "Upload photo"}</Label></Button>
            <input id="learner-passport-file" type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" className="sr-only" disabled={disabled} onChange={(e) => { void select(e.target.files?.[0]); e.currentTarget.value = ""; }} />
            {value && <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => { onChange(null); setError(""); }}><Trash2 className="mr-1 h-4 w-4" />Cancel photo</Button>}
            {value && <Button type="button" variant="ghost" size="sm" onClick={() => { setPosition({ x: 50, y: 50 }); if (value) onChange({ ...value, x: 50, y: 50 }); }}><RotateCcw className="mr-1 h-4 w-4" />Reset crop</Button>}
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      </div>
    </section>
  );
}

export function LearnerPassportPhotoEditor({
  schoolId, learnerId, photoPath, name, editable, onSaved,
}: {
  schoolId: string; learnerId: string; photoPath?: string | null; name: string; editable: boolean; onSaved: () => void;
}) {
  const [selection, setSelection] = useState<PassportPhotoSelection | null>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const savePhoto = useServerFn(saveLearnerPassportPhoto);
  const removePhoto = useServerFn(removeLearnerPassportPhoto);
  async function save() {
    if (!selection) return;
    setBusy(true);
    try {
      await uploadLearnerPassportPhoto({ schoolId, learnerId, file: selection.file, position: { x: selection.x, y: selection.y } }, savePhoto);
      toast.success("Learner passport photograph updated.");
      setSelection(null);
      await qc.invalidateQueries({ queryKey: ["learner-passport-signed-url", schoolId, learnerId] });
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Photo upload failed."); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!photoPath || !learnerPassportPathAllowed(photoPath, schoolId, learnerId)) return;
    setBusy(true);
    try {
      await removePhoto({ data: { schoolId, learnerId } });
      toast.success("Learner passport photograph removed.");
      await qc.invalidateQueries({ queryKey: ["learner-passport-signed-url", schoolId, learnerId] });
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not remove photograph."); }
    finally { setBusy(false); }
  }
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <LearnerPassportAvatar schoolId={schoolId} learnerId={learnerId} photoPath={photoPath} name={name} size="lg" />
        <div><h2 className="font-semibold">Passport photograph</h2><p className="text-xs text-muted-foreground">{photoPath ? "Private school record" : "No photograph uploaded"}</p></div>
      </div>
      {editable && <PassportPhotoPicker value={selection} onChange={setSelection} disabled={busy} />}
      {editable && <div className="flex flex-wrap gap-2"><Button type="button" onClick={save} disabled={!selection || busy}>{busy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Uploading…</> : "Save photograph"}</Button>{photoPath && <Button type="button" variant="outline" onClick={remove} disabled={busy}><Trash2 className="mr-2 h-4 w-4" />Remove photo</Button>}</div>}
    </section>
  );
}
