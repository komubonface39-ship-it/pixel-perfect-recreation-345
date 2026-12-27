
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  schoolId: string;
  editable: boolean;
};

type OfficialSettings = {
  headteacher_name: string | null;
  headteacher_signature_path: string | null;
  school_stamp_path: string | null;
  logo_path: string | null;
  show_logo: boolean;
  show_signature: boolean;
  show_stamp: boolean;
};

const emptySettings: OfficialSettings = {
  headteacher_name: "",
  headteacher_signature_path: null,
  school_stamp_path: null,
  logo_path: null,
  show_logo: true,
  show_signature: true,
  show_stamp: true,
};

export function SchoolOfficialIdentitySettings({
  schoolId,
  editable,
}: Props) {
  const [settings, setSettings] = useState<OfficialSettings>(emptySettings);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function loadSettings() {
    const { data, error } = await supabase
      .from("school_print_settings")
      .select("*")
      .eq("school_id", schoolId)
      .maybeSingle();

    if (error) {
      toast.error(error.message);
      return;
    }

    const next = data
      ? {
          headteacher_name: data.headteacher_name,
          headteacher_signature_path: data.headteacher_signature_path,
          school_stamp_path: data.school_stamp_path,
          logo_path: data.logo_path,
          show_logo: data.show_logo,
          show_signature: data.show_signature,
          show_stamp: data.show_stamp,
        }
      : emptySettings;

    setSettings(next);

    const assets = [
      ["logo", next.logo_path, "school_assets"],
      ["signature", next.headteacher_signature_path, "school-official-assets"],
      ["stamp", next.school_stamp_path, "school-official-assets"],
    ] as const;

    const urls: Record<string, string> = {};

    for (const [key, path, bucket] of assets) {
      if (!path) continue;
      const { data: signed, error: signedError } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path, 3600);

      if (!signedError && signed) urls[key] = signed.signedUrl;
    }

    setPreviews(urls);
  }

  useEffect(() => {
    void loadSettings();
  }, [schoolId]);

  async function save(patch: Partial<OfficialSettings>) {
    if (!editable || busy) return;

    setBusy(true);
    try {
      const next = { ...settings, ...patch };

      const { data: updated, error } = await supabase
        .from("school_print_settings")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("school_id", schoolId)
        .select("school_id");

      if (error) throw error;
      if (!updated?.length) {
        const { error: insertError } = await supabase
          .from("school_print_settings")
          .insert({ school_id: schoolId, ...emptySettings, ...patch });
        if (insertError) throw insertError;
      }

      setSettings(next);
      toast.success("School identity settings saved.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not save settings.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function uploadAsset(
    file: File,
    key: "logo" | "signature" | "stamp",
  ) {
    if (!editable) return;

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Choose a PNG, JPG or WebP image.");
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toast.error("Image must be smaller than 3 MB.");
      return;
    }

    const bucket =
      key === "logo" ? "school_assets" : "school-official-assets";

    const extension =
      file.type === "image/png"
        ? "png"
        : file.type === "image/webp"
          ? "webp"
          : "jpg";

    const folder =
      key === "signature"
        ? "signature"
        : key === "stamp"
          ? "stamp"
          : "";

    const path = folder
      ? `${schoolId}/${folder}/${Date.now()}.${extension}`
      : `${schoolId}/logo-${Date.now()}.${extension}`;

    setBusy(true);

    try {
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(path, file, {
          contentType: file.type,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const field =
        key === "logo"
          ? "logo_path"
          : key === "signature"
            ? "headteacher_signature_path"
            : "school_stamp_path";

      const oldPath =
        key === "logo"
          ? settings.logo_path
          : key === "signature"
            ? settings.headteacher_signature_path
            : settings.school_stamp_path;

      const patch = { [field]: path } as Partial<OfficialSettings>;

      const { data: updated, error: saveError } = await supabase
        .from("school_print_settings")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("school_id", schoolId)
        .select("school_id");

      if (saveError) throw saveError;
      if (!updated?.length) {
        const { error: insertError } = await supabase
          .from("school_print_settings")
          .insert({ school_id: schoolId, ...emptySettings, ...patch });
        if (insertError) throw insertError;
      }

      if (oldPath && oldPath.startsWith(`${schoolId}/`)) {
        await supabase.storage.from(bucket).remove([oldPath]);
      }

      const { data: signed } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path, 3600);

      setSettings((current) => ({ ...current, ...patch }));

      if (signed) {
        setPreviews((current) => ({
          ...current,
          [key]: signed.signedUrl,
        }));
      }

      toast.success("Image uploaded successfully.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Image upload failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function removeAsset(key: "logo" | "signature" | "stamp") {
    if (!editable || busy) return;

    const field =
      key === "logo"
        ? "logo_path"
        : key === "signature"
          ? "headteacher_signature_path"
          : "school_stamp_path";

    const path = settings[field];

    if (!path) return;

    const bucket =
      key === "logo" ? "school_assets" : "school-official-assets";

    if (!path.startsWith(`${schoolId}/`)) {
      toast.error("Invalid school asset path.");
      return;
    }

    setBusy(true);

    try {
      const patch = { [field]: null } as Partial<OfficialSettings>;

      const { data: updated, error } = await supabase
        .from("school_print_settings")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("school_id", schoolId)
        .select("school_id");

      if (error) throw error;
      if (!updated?.length) {
        const { error: insertError } = await supabase
          .from("school_print_settings")
          .insert({ school_id: schoolId, ...emptySettings, ...patch });
        if (insertError) throw insertError;
      }

      await supabase.storage.from(bucket).remove([path]);

      setSettings((current) => ({ ...current, ...patch }));
      setPreviews((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });

      toast.success("Image removed.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not remove image.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8 space-y-5 rounded-lg border p-4">
      <div>
        <h2 className="text-xl font-semibold">
          School Identity & Official Documents
        </h2>
        <p className="text-sm text-muted-foreground">
          Manage the official school logo, headteacher name, signature and stamp.
        </p>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Headteacher's Full Name</h3>
        <Input
          value={settings.headteacher_name ?? ""}
          disabled={!editable || busy}
          placeholder="Enter headteacher's full name"
          onChange={(event) =>
            setSettings((current) => ({
              ...current,
              headteacher_name: event.target.value,
            }))
          }
        />
        {editable && (
          <Button
            size="sm"
            disabled={busy}
            onClick={() =>
              save({ headteacher_name: settings.headteacher_name })
            }
          >
            Save Name
          </Button>
        )}
      </div>

      {(
        [
          ["logo", "Official School Logo"],
          ["signature", "Headteacher's Signature"],
          ["stamp", "Official School Stamp"],
        ] as const
      ).map(([key, label]) => (
        <div key={key} className="space-y-3 rounded-md border p-3">
          <h3 className="font-semibold">{label}</h3>

          {previews[key] && (
            <img
              src={previews[key]}
              alt={label}
              className="max-h-36 max-w-full rounded border bg-white object-contain p-2"
            />
          )}

          {editable && (
            <div className="flex flex-wrap gap-2">
              <Input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                className="max-w-sm"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadAsset(file, key);
                  event.target.value = "";
                }}
              />

              {settings[
                key === "logo"
                  ? "logo_path"
                  : key === "signature"
                    ? "headteacher_signature_path"
                    : "school_stamp_path"
              ] && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void removeAsset(key)}
                >
                  Remove
                </Button>
              )}
            </div>
          )}
        </div>
      ))}

      <div className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">Document Display Options</h3>

        {(
          [
            ["show_logo", "Show school logo on documents"],
            ["show_signature", "Show headteacher signature on documents"],
            ["show_stamp", "Show school stamp on documents"],
          ] as const
        ).map(([field, label]) => (
          <label key={field} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings[field]}
              disabled={!editable || busy}
              onChange={(event) =>
                void save({ [field]: event.target.checked })
              }
            />
            {label}
          </label>
        ))}
      </div>

      {!editable && (
        <p className="text-sm text-muted-foreground">
          Only an authorised school administrator can change these settings.
        </p>
      )}
    </section>
  );
}
