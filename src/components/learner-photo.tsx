import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

type LearnerPhotoProps = {
  learnerId: string;
  schoolId: string;
  photoPath: string | null;
  learnerName: string;
  canEdit: boolean;
  onUploaded?: () => void;
};

export function LearnerPhoto({
  learnerId, schoolId, photoPath, learnerName, canEdit, onUploaded,
}: LearnerPhotoProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { data: photoUrl } = useQuery({
    queryKey: ["learner-photo-url", photoPath],
    enabled: Boolean(photoPath),
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("learner-photos")
        .createSignedUrl(photoPath!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 50 * 60 * 1000,
  });

  useEffect(() => {
    if (photoPath) return;
    qc.removeQueries({ queryKey: ["learner-photo-url"] });
  }, [photoPath, qc]);

  async function upload(file?: File) {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG or WEBP image.");
      return;
    }
    if (!file.size || file.size > MAX_PHOTO_SIZE) {
      toast.error("The learner photo must be smaller than 5 MB.");
      return;
    }

    setBusy(true);
    const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `${schoolId}/${learnerId}/${crypto.randomUUID()}.${extension}`;
    const uploaded = await supabase.storage.from("learner-photos").upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploaded.error) {
      setBusy(false);
      toast.error(uploaded.error.message);
      return;
    }

    const { error } = await supabase.from("learners")
      .update({ photo_path: path })
      .eq("id", learnerId)
      .eq("school_id", schoolId);
    if (error) {
      await supabase.storage.from("learner-photos").remove([path]);
      setBusy(false);
      toast.error(error.message);
      return;
    }

    if (photoPath) await supabase.storage.from("learner-photos").remove([photoPath]);
    setBusy(false);
    toast.success("Learner photo updated.");
    await qc.invalidateQueries({ queryKey: ["learner-photo-url"] });
    onUploaded?.();
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="h-28 w-28 overflow-hidden rounded-2xl border bg-muted shadow-sm">
        {photoUrl ? (
          <img src={photoUrl} alt={learnerName} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <UserRound className="h-12 w-12" />
          </div>
        )}
      </div>
      {canEdit && (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              void upload(file);
              event.target.value = "";
            }}
          />
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
            <Camera className="mr-2 h-4 w-4" />
            {busy ? "Uploading…" : photoPath ? "Change photo" : "Upload photo"}
          </Button>
          <p className="text-center text-xs text-muted-foreground">JPG, PNG or WEBP · up to 5 MB</p>
        </>
      )}
    </div>
  );
}
