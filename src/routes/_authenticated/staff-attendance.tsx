import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/page-header";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock3, MapPin, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  APPROVED_STAFF_ATTENDANCE_ROLES,
  daysBefore,
  formatAttendanceDate,
  formatTimestamp,
  nairobiDate,
} from "@/lib/staff-attendance";

type StaffAttendance = Database["public"]["Tables"]["staff_attendance"]["Row"];

function getDeviceLocation(): Promise<GeolocationPosition> {
  if (!navigator.geolocation) {
    return Promise.reject(new Error("This device or browser does not support location access."));
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access in your browser or phone settings, then try again."
          : error.code === error.POSITION_UNAVAILABLE
            ? "Your device could not determine its location. Check GPS/location services and try again."
            : "Getting a GPS fix took too long. Move to a place with a clearer view of the sky and retry.";
        reject(new Error(message));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
  });
}

export const Route = createFileRoute("/_authenticated/staff-attendance")({
  head: () => ({ meta: [{ title: brandTitle("Staff Attendance") }] }),
  component: StaffAttendancePage,
});

function StaffAttendancePage() {
  const { school, userId, roles, loading, isSystemAdmin } = useSchool();
  const canChangeSettings = isSystemAdmin || roles.some((role) => role === "headteacher" || role === "deputy_headteacher");
  const queryClient = useQueryClient();
  const schoolId = school?.id;
  const isAuthorizedStaff = roles.some((role) =>
    APPROVED_STAFF_ATTENDANCE_ROLES.includes(role as (typeof APPROVED_STAFF_ATTENDANCE_ROLES)[number]),
  );
  const today = nairobiDate();
  const [action, setAction] = useState<"clock-in" | "clock-out" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const attendanceQuery = useQuery({
    queryKey: ["staff-attendance", schoolId, userId, today],
    enabled: !loading && !!schoolId && !!userId && isAuthorizedStaff,
    queryFn: async () => {
      if (!isAuthorizedStaff) throw new Error("You are not authorized to view staff attendance.");
      if (!schoolId || !userId) throw new Error("Choose a school and sign in to view staff attendance.");
      const [teacherResult, settingsResult, historyResult] = await Promise.all([
        supabase.from("teachers")
          .select("id, first_name, last_name, teacher_code, status, auth_user_id")
          .eq("school_id", schoolId)
          .eq("auth_user_id", userId)
          .maybeSingle(),
        supabase.from("school_attendance_settings")
          .select("*")
          .eq("school_id", schoolId)
          .maybeSingle(),
        supabase.from("staff_attendance")
          .select("*")
          .eq("school_id", schoolId)
          .eq("attendance_user_id", userId)
          .gte("attendance_date", daysBefore(today, 364))
          .lte("attendance_date", today)
          .order("attendance_date", { ascending: false }),
      ]);
      for (const result of [teacherResult, settingsResult, historyResult]) {
        if (result.error) throw result.error;
      }
      return {
        teacher: teacherResult.data,
        settings: settingsResult.data,
        history: historyResult.data ?? [],
      };
    },
  });

  const attendanceData = attendanceQuery.data;
  const todayRecord = attendanceData?.history.find((record) => record.attendance_date === today);
  const settings = attendanceData?.settings;
  const teacher = attendanceData?.teacher;
  const canClockIn = !!teacher && teacher.status === "active" && !!settings?.enabled && !todayRecord;
  const canClockOut = !!teacher && !!settings && !!todayRecord && !todayRecord.clock_out_at;

  async function captureLocation() {
    const position = await getDeviceLocation();
    const accuracy = position.coords.accuracy;
    if (settings && accuracy > settings.max_accuracy_m) {
      throw new Error(
        `GPS accuracy is about ±${Math.round(accuracy)} m; this school requires ${settings.max_accuracy_m} m or better. Move to an open area and retry.`,
      );
    }
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy,
    };
  }

  async function clockIn() {
    if (!schoolId || !settings || !canClockIn) return;
    setAction("clock-in");
    setActionError(null);
    setActionSuccess(null);
    try {
      const location = await captureLocation();
      const { error } = await supabase.rpc("clock_in_staff_attendance", {
        _school: schoolId,
        _latitude: location.latitude,
        _longitude: location.longitude,
        _accuracy_m: location.accuracy,
      });
      if (error) throw new Error(error.message);
      setActionSuccess("Clock-in recorded successfully.");
      toast.success("Clock-in recorded.");
      await queryClient.invalidateQueries({ queryKey: ["staff-attendance", schoolId, userId] });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Clock-in could not be recorded.";
      setActionError(message);
      toast.error(message);
    } finally {
      setAction(null);
    }
  }

  async function clockOut() {
    if (!schoolId || !settings || !todayRecord || !canClockOut) return;
    setAction("clock-out");
    setActionError(null);
    setActionSuccess(null);
    try {
      const location = await captureLocation();
      const { error } = await supabase.rpc("clock_out_staff_attendance", {
        _attendance: todayRecord.id,
        _latitude: location.latitude,
        _longitude: location.longitude,
        _accuracy_m: location.accuracy,
      });
      if (error) throw new Error(error.message);
      setActionSuccess("Clock-out recorded successfully.");
      toast.success("Clock-out recorded.");
      await queryClient.invalidateQueries({ queryKey: ["staff-attendance", schoolId, userId] });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Clock-out could not be recorded.";
      setActionError(message);
      toast.error(message);
    } finally {
      setAction(null);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground" role="status">Checking staff attendance access…</p>;
  }
  if (!isAuthorizedStaff && !isSystemAdmin) {
    return <EmptyState>You do not have an authorized staff role for this school’s attendance.</EmptyState>;
  }
  if (!school) return <EmptyState>Choose a school to view staff attendance.</EmptyState>;

  if (isSystemAdmin) {
    return (
      <>
        <PageHeader title="Staff Attendance Control" subtitle={`${school.name} · System Administrator`} />
        <section className="mx-auto max-w-3xl rounded-2xl border bg-card p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold">Manage this school’s staff attendance</h2>
          <p className="mt-2 text-sm text-muted-foreground">You can review attendance records, inspect daily and historical reports, configure the school’s GPS attendance area, and decide staff correction requests. Select another school from the school selector above to manage its attendance separately.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild><Link to="/staff-attendance-report">View attendance report</Link></Button>
            <Button asChild variant="outline"><Link to="/staff-attendance-settings">Attendance settings</Link></Button>
            <Button asChild variant="outline"><Link to="/staff-attendance-correction-review">Review corrections</Link></Button>
          </div>
        </section>
      </>
    );
  }

  const status = !todayRecord
    ? "Not clocked in"
    : todayRecord.clock_out_at
      ? "Day complete"
      : "Clocked in";

  return (
    <>
      <PageHeader
        title="Staff Attendance"
        subtitle={`${school.name} · ${formatAttendanceDate(today)}`}
      />
      <div className="mb-4 flex flex-wrap justify-end gap-2">
        <Button asChild variant="outline">
          <Link to="/staff-attendance-corrections">Correction requests</Link>
        </Button>
        {canChangeSettings && (
          <Button asChild variant="outline">
            <Link to="/staff-attendance-settings">Attendance settings</Link>
          </Button>
        )}
      </div>

      {attendanceQuery.isLoading ? (
        <p className="text-sm text-muted-foreground" role="status">Loading your attendance…</p>
      ) : attendanceQuery.error ? (
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load staff attendance: {attendanceQuery.error.message}
        </div>
      ) : !teacher ? (
        <EmptyState>
          Your account is not linked to an active teacher record at this school. Ask a school manager to link your existing teacher record.
        </EmptyState>
      ) : !settings ? (
        <EmptyState>Staff attendance has not been configured for this school.</EmptyState>
      ) : (
        <div className="mx-auto max-w-4xl space-y-4">
          <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">Today’s attendance</p>
                <h2 className="mt-1 text-xl font-semibold">
                  {teacher.first_name} {teacher.last_name}
                </h2>
                <p className="text-sm text-muted-foreground">Teacher ID {teacher.teacher_code}</p>
              </div>
              <Badge variant={todayRecord?.clock_out_at ? "secondary" : todayRecord ? "default" : "outline"}>
                {status}
              </Badge>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-4">
                <p className="flex items-center gap-2 text-sm font-medium"><Clock3 className="h-4 w-4" /> Clock-in</p>
                <p className="mt-2 text-sm">
                  {todayRecord ? formatTimestamp(todayRecord.clock_in_at) : "Not recorded"}
                </p>
                {todayRecord && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {todayRecord.late_minutes > 0
                      ? `${todayRecord.late_minutes} minutes late`
                      : "On time"}
                    {" · "}GPS ±{Math.round(todayRecord.clock_in_accuracy_m)} m
                  </p>
                )}
              </div>
              <div className="rounded-xl border p-4">
                <p className="flex items-center gap-2 text-sm font-medium"><Clock3 className="h-4 w-4" /> Clock-out</p>
                <p className="mt-2 text-sm">
                  {todayRecord?.clock_out_at ? formatTimestamp(todayRecord.clock_out_at) : "Not recorded"}
                </p>
                {todayRecord?.clock_out_at && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {todayRecord.early_departure_minutes > 0
                      ? `${todayRecord.early_departure_minutes} minutes early`
                      : "No early departure recorded"}
                    {todayRecord.clock_out_accuracy_m !== null
                      ? ` · GPS ±${Math.round(todayRecord.clock_out_accuracy_m)} m`
                      : ""}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-muted/50 p-4 text-sm">
              <p className="font-medium">School attendance rules</p>
              <p className="mt-1 text-muted-foreground">
                Reporting {settings.reporting_start.slice(0, 5)}–{settings.reporting_end.slice(0, 5)}
                {" · "}late grace {settings.late_grace_minutes} min
                {" · "}early-departure grace {settings.early_grace_minutes} min
                {" · "}GPS radius {settings.radius_m} m
                {" · "}required accuracy ≤{settings.max_accuracy_m} m
              </p>
              <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                GPS coordinates and accuracy are self-reported by your browser or device and can be spoofed. The radius and accuracy checks are location filters, not proof of physical presence.
              </p>
            </div>

            {actionError && (
              <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                {actionError}
              </p>
            )}
            {actionSuccess && (
              <p role="status" className="mt-4 rounded-lg border border-success/40 bg-success/5 p-3 text-sm">
                {actionSuccess}
              </p>
            )}

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {!todayRecord && (
                <Button className="min-h-12" onClick={clockIn} disabled={!canClockIn || action !== null}>
                  <MapPin className="mr-2 h-4 w-4" />
                  {action === "clock-in" ? "Getting GPS fix…" : "Clock in"}
                </Button>
              )}
              {todayRecord && !todayRecord.clock_out_at && (
                <Button className="min-h-12" variant="outline" onClick={clockOut} disabled={!canClockOut || action !== null}>
                  <MapPin className="mr-2 h-4 w-4" />
                  {action === "clock-out" ? "Getting GPS fix…" : "Clock out"}
                </Button>
              )}
              {!settings.enabled && (
                <p className="self-center text-sm text-muted-foreground">
                  Attendance is disabled for new clock-ins.
                  {todayRecord && !todayRecord.clock_out_at
                    ? " You can still clock out your existing attendance."
                    : " Previously recorded attendance remains available below."}
                </p>
              )}
              {todayRecord?.clock_out_at && (
                <p className="self-center text-sm text-muted-foreground">Your attendance for today is complete.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <CalendarDays className="h-5 w-5" /> Recent attendance
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Your records for the last 365 Nairobi calendar days.</p>
            {attendanceData?.history.length ? (
              <ul className="mt-4 divide-y">
                {attendanceData.history.map((record: StaffAttendance) => (
                  <li key={record.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{formatAttendanceDate(record.attendance_date)}</p>
                      <Badge variant={record.clock_out_at ? "secondary" : "outline"}>
                        {record.clock_out_at ? "Complete" : "Clocked in"}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      In {formatTimestamp(record.clock_in_at)}
                      {" · "}Out {record.clock_out_at ? formatTimestamp(record.clock_out_at) : "not recorded"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {record.late_minutes > 0 ? `${record.late_minutes} min late` : "On time"}
                      {record.clock_out_at
                        ? ` · ${record.early_departure_minutes > 0
                          ? `${record.early_departure_minutes} min early`
                          : "No early departure"}`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                No attendance records in this period.
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
