import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type EvidencePhoto = { id: string; path: string; file_name: string; caption?: string | null | undefined; label?: string | undefined };

const IMAGE_RE = /\.(jpe?g|png|webp|gif)$/i;
export const isImageEvidence = (name: string) => IMAGE_RE.test(name);

/** Private evidence photos rendered for screen and print; signed URLs last 1 hour. */
export function EvidencePhotoGrid({ bucket, photos, title, empty }: { bucket: string; photos: EvidencePhoto[]; title: string; empty?: string }) {
  const images = photos.filter((p) => isImageEvidence(p.file_name) || isImageEvidence(p.path));
  const { data: urls } = useQuery({
    queryKey: ["evidence-urls", bucket, images.map((p) => p.path).join("|")],
    enabled: images.length > 0,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(images.map((p) => p.path), 3600);
      if (error) throw error;
      return new Map((data ?? []).map((d) => [d.path ?? "", d.signedUrl]));
    },
  });
  return (
    <section className="evidence-section mt-5">
      <h3 className="font-semibold">{title} ({images.length})</h3>
      {!images.length ? (
        <p className="mt-1 text-sm text-muted-foreground">{empty ?? "No photos recorded."}</p>
      ) : (
        <div className="evidence-grid mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((p) => (
            <figure key={p.id} className="evidence-photo overflow-hidden rounded-lg border bg-muted">
              {urls?.get(p.path) ? (
                <img src={urls.get(p.path) ?? undefined} alt={p.caption ?? p.file_name} className="aspect-[4/3] w-full object-cover" />
              ) : (
                <div className="aspect-[4/3] w-full animate-pulse" />
              )}
              <figcaption className="p-1.5 text-xs text-muted-foreground">{p.label ? `${p.label} · ` : ""}{p.caption ?? p.file_name}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
