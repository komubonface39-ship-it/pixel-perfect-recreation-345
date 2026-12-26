import { useEffect, useState } from "react";
import { Camera, ImagePlus, Loader2, RotateCcw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";

export const LEARNER_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export type PassportPhotoSelection = { file: File; x: number; y: number };

export function learnerPassportPathAllowed(path: string, schoolId: string, learnerId: string) {
  const parts = path.split("/");
  return parts.length === 3 && parts[0] === schoolId && parts[1] === learnerId && /^[0-9a-f-]{36}\\.jpg$/i.test(parts[2] ?? "");
}
const PHOTO_BUCKET = "learner-passports";

function isJpeg(bytes: Uint8Array) {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
function isPng(bytes: Uint8Array) {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
}

export async function validatePassportPhoto(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Choose a JPG, JPEG or PNG image.");
  if (file.size > LEARNER_PHOTO_MAX_BYTES) throw new Error("The photograph must not exceed 2 MB.");
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!(isJpeg(bytes) || isPng(bytes))) throw new Error("The selected file is not a valid JPEG or PNG image.");
}

export async function cropPassportPhoto(file: File, position: { x: number; y: number }) {
  await validatePassportPhoto(file);
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const width = 512;
    const height = 640;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawnWidth = image.naturalWidth * scale;
    const drawnHeight = image.naturalHeight * scale;
    const excessX = drawnWidth - width;
    const excessY = drawnHeight - height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare the photograph.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, -(excessX * position.x / 100), -(excessY * position.y / 100), drawnWidth, drawnHeight);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not crop the photograph.")), "image/jpeg", 0.9),
    );
    if (blob.size > LEARNER_PHOTO_MAX_BYTES) throw new Error("The cropped photograph exceeds 2 MB. Choose a smaller image.");
    return new File([blob], "passport-photo.jpg", { type: "image/jpeg", lastModified: Date.now() });
  } finally {
    URL.revokeObjectURL(source);
  }
}

export async function uploadLearnerPassportPhoto(args: {
  schoolId: string; learnerId: string; file: File; position: { x: number; y: number }; previousPath?: string | null;
}) {
  // Supabase Storage enforces the bucket's 2 MB and image/jpeg limits server-side.
  // The selected source is also signature-checked before it is normalized to JPEG.
  const photo = await cropPassportPhoto(args.file, args.position);
  const path = `${args.schoolId}/${args.learnerId}/${crypto.randomUUID()}.jpg`;
  const uploaded = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo, {
    contentType: "image/jpeg",
    cacheControl: "3600",
    upsert: false,
  });
  if (uploaded.error) throw uploaded.error;

  const updated = await supabase.from("learners")
    .update({ passport_photo_path: path })
    .eq("id", args.learnerId)
    .eq("school_id", args.schoolId)
    .select("id")
    .maybeSingle();
  if (updated.error || !updated.data) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    throw updated.error ?? new Error("You are not authorised to update this learner photograph.");
  }

  if (args.previousPath && args.previousPath !== path && learnerPassportPathAllowed(args.previousPath, args.schoolId, args.learnerId)) {
    const removed = await supabase.storage.from(PHOTO_BUCKET).remove([args.previousPath]);
    if (removed.error) {
      await supabase.from("learners").update({ passport_photo_path: args.previousPath }).eq("id", args.learnerId).eq("school_id", args.schoolId);
      await supabase.storage.from(PHOTO_BUCKET).remove([path]);
      throw removed.error;
    }
  }
  return path;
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
  async function save() {
    if (!selection) return;
    setBusy(true);
    try {
      await uploadLearnerPassportPhoto({ schoolId, learnerId, file: selection.file, position: { x: selection.x, y: selection.y }, previousPath: photoPath });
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
      const updated = await supabase.from("learners").update({ passport_photo_path: null }).eq("id", learnerId).eq("school_id", schoolId).select("id").maybeSingle();
      if (updated.error || !updated.data) throw updated.error ?? new Error("You are not authorised to remove this learner photograph.");
      const removed = await supabase.storage.from(PHOTO_BUCKET).remove([photoPath]);
      if (removed.error) {
        await supabase.from("learners").update({ passport_photo_path: photoPath }).eq("id", learnerId).eq("school_id", schoolId);
        throw removed.error;
      }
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
