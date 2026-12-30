import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Save } from "lucide-react";
import { toast } from "sonner";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/page-header";

type AttendanceSettings = Database["public"]["Tables"]["school_attendance_settings"]["Row"];

const INITIAL_RULES = {
  maxAccuracyM: 100,
  reportingStart: "08:00:00",
  reportingEnd: "17:00:00",
  lateGraceMinutes: 15,
  earlyGraceMinutes: 15,
  correctionWindowDays: 30,
  enabled: true,
};

export const Route = createFileRoute("/_authenticated/staff-attendance-settings")({
  head: () => ({ meta: [{ title: brandTitle("Staff Attendance Settings") }] }),
  component: StaffAttendanceSettingsPage,
});

function StaffAttendanceSettingsPage() {
  const { school, roles, loading, isSystemAdmin } = useSchool();
  const canChangeSettings = isSystemAdmin || roles.some((role) => role === "headteacher" || role === "deputy_headteacher");
  const settingsQuery = useQuery({
    queryKey: ["staff-attendance-settings", school?.id],
    enabled: !loading && !!school && canChangeSettings,
    queryFn: async () => {
      if (!school) throw new Error("Choose a school before changing attendance settings.");
      const { data, error } = await supabase
        .from("school_attendance_settings")
        .select("*")
        .eq("school_id", school.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (loading) return <p role="status" className="text-sm text-muted-foreground">Checking school access…</p>;
  if (!school) return <EmptyState>Choose a school before changing attendance settings.</EmptyState>;
  if (!canChangeSettings) return <EmptyState>Only the headteacher, deputy headteacher or System Administrator can change staff attendance settings.</EmptyState>;

  return (
    <>
      <PageHeader title="Staff Attendance Settings" subtitle={school.name} />
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm">
          <Link to="/staff-attendance"><ArrowLeft className="mr-2 h-4 w-4" />Back to staff attendance</Link>
        </Button>
      </div>
      {settingsQuery.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Loading attendance settings…</p>
      ) : settingsQuery.error ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load staff attendance settings: {settingsQuery.error.message}
        </div>
      ) : (
        <AttendanceSettingsForm
          key={school.id}
          schoolId={school.id}
          settings={settingsQuery.data}
        />
      )}
    </>
  );
}

function AttendanceSettingsForm({
  schoolId,
  settings,
}: {
  schoolId: string;
  settings: AttendanceSettings | null;
}) {
  const queryClient = useQueryClient();
  const [latitude, setLatitude] = useState(settings?.latitude.toString() ?? "");
  const [longitude, setLongitude] = useState(settings?.longitude.toString() ?? "");
  const [radiusM, setRadiusM] = useState(settings?.radius_m.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const latitudeValue = Number(latitude);
    const longitudeValue = Number(longitude);
    const radiusValue = Number(radiusM);
    if (
      !latitude.trim()
      || !Number.isFinite(latitudeValue)
      || latitudeValue < -90
      || latitudeValue > 90
      || !longitude.trim()
      || !Number.isFinite(longitudeValue)
      || longitudeValue < -180
      || longitudeValue > 180
      || !Number.isInteger(radiusValue)
      || radiusValue < 1
      || radiusValue > 5000
    ) {
      setValidationMessage("Enter valid latitude and longitude coordinates and a whole-number radius from 1 to 5,000 metres.");
      return;
    }

    setValidationMessage(null);
    setSaving(true);
    try {
      const { error } = await supabase.rpc("save_school_attendance_settings", {
        _school: schoolId,
        _latitude: latitudeValue,
        _longitude: longitudeValue,
        _radius_m: radiusValue,
        _max_accuracy_m: settings?.max_accuracy_m ?? INITIAL_RULES.maxAccuracyM,
        _reporting_start: settings?.reporting_start ?? INITIAL_RULES.reportingStart,
        _reporting_end: settings?.reporting_end ?? INITIAL_RULES.reportingEnd,
        _late_grace_minutes: settings?.late_grace_minutes ?? INITIAL_RULES.lateGraceMinutes,
        _early_grace_minutes: settings?.early_grace_minutes ?? INITIAL_RULES.earlyGraceMinutes,
        _correction_window_days: settings?.correction_window_days ?? INITIAL_RULES.correctionWindowDays,
        _enabled: settings?.enabled ?? INITIAL_RULES.enabled,
      });
      if (error) {
        setValidationMessage(error.message);
        toast.error(error.message);
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["staff-attendance-settings", schoolId] }),
        queryClient.invalidateQueries({ queryKey: ["staff-attendance", schoolId] }),
      ]);
      toast.success("Staff attendance settings saved.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save staff attendance settings.";
      setValidationMessage(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold">School GPS attendance area</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Enter the school’s verified coordinates and the allowed distance for staff clock-ins and clock-outs.
        No location or radius is prefilled when this school has no saved settings.
      </p>
      <form className="mt-5 space-y-4" onSubmit={save} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1 text-sm font-medium">
            Latitude
            <Input
              aria-label="School latitude"
              type="number"
              inputMode="decimal"
              min="-90"
              max="90"
              step="any"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
              disabled={saving}
              required
            />
            <span className="block text-xs font-normal text-muted-foreground">Decimal degrees, from -90 to 90.</span>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Longitude
            <Input
              aria-label="School longitude"
              type="number"
              inputMode="decimal"
              min="-180"
              max="180"
              step="any"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
              disabled={saving}
              required
            />
            <span className="block text-xs font-normal text-muted-foreground">Decimal degrees, from -180 to 180.</span>
          </label>
        </div>
        <label className="block max-w-xs space-y-1 text-sm font-medium">
          Allowed radius (metres)
          <Input
            aria-label="Allowed GPS radius in metres"
            type="number"
            inputMode="numeric"
            min="1"
            max="5000"
            step="1"
            value={radiusM}
            onChange={(event) => setRadiusM(event.target.value)}
            disabled={saving}
            required
          />
          <span className="block text-xs font-normal text-muted-foreground">Whole number, from 1 to 5,000 metres.</span>
        </label>
        {!settings && (
          <p className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
            On first save, other attendance rules use the migration’s defined defaults: 100 m GPS accuracy, 08:00–17:00 reporting, 15-minute grace periods, a 30-day correction window, and attendance enabled. Existing rules are preserved on later saves.
          </p>
        )}
        {validationMessage && <p role="alert" className="text-sm text-destructive">{validationMessage}</p>}
        <Button type="submit" disabled={saving}>
          <Save className="mr-2 h-4 w-4" />
          {saving ? "Saving…" : "Save GPS settings"}
        </Button>
      </form>
    </section>
  );
}
