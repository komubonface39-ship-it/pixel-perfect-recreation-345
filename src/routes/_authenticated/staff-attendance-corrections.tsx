import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Send } from "lucide-react";
import { toast } from "sonner";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { APPROVED_STAFF_ATTENDANCE_ROLES, formatAttendanceDate, formatTimestamp, nairobiDate, nairobiDateTimeToIso, daysBefore, toNairobiDateTimeInput } from "@/lib/staff-attendance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/page-header";

type StaffAttendance = Pick<
  Database["public"]["Tables"]["staff_attendance"]["Row"],
  "id" | "attendance_date" | "clock_in_at" | "clock_out_at"
>;
type CorrectionRequest = Database["public"]["Tables"]["attendance_correction_requests"]["Row"];

export const Route = createFileRoute("/_authenticated/staff-attendance-corrections")({
  head: () => ({ meta: [{ title: brandTitle("Staff Attendance Corrections") }] }),
  component: StaffAttendanceCorrectionsPage,
});

function StaffAttendanceCorrectionsPage() {
  const { school, userId, roles, loading } = useSchool();
  const today = nairobiDate();
  const schoolId = school?.id;
  const authorized = roles.some((role) =>
    APPROVED_STAFF_ATTENDANCE_ROLES.includes(role as (typeof APPROVED_STAFF_ATTENDANCE_ROLES)[number]),
  );
  const settingsQuery = useQuery({
    queryKey: ["staff-attendance-correction-settings", schoolId],
    enabled: !loading && !!schoolId && authorized,
    queryFn: async () => {
      if (!schoolId) throw new Error("Choose a school first.");
      const { data, error } = await supabase
        .from("school_attendance_settings")
        .select("correction_window_days")
        .eq("school_id", schoolId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const attendanceQuery = useQuery({
    queryKey: ["staff-attendance-correction-candidates", schoolId, userId, today, settingsQuery.data?.correction_window_days],
    enabled: !loading && !!schoolId && !!userId && authorized,
    queryFn: async () => {
      if (!schoolId || !userId || !authorized) throw new Error("A staff account in the active school is required.");
      const correctionWindowDays = settingsQuery.data?.correction_window_days ?? 30;
      const { data, error } = await supabase
        .from("staff_attendance")
        .select("id, attendance_date, clock_in_at, clock_out_at")
        .eq("school_id", schoolId)
        .eq("attendance_user_id", userId)
        .gte("attendance_date", daysBefore(today, correctionWindowDays - 1))
        .lte("attendance_date", today)
        .order("attendance_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const requestsQuery = useQuery({
    queryKey: ["staff-attendance-correction-requests", schoolId, userId],
    enabled: !loading && !!schoolId && !!userId && authorized,
    queryFn: async () => {
      if (!schoolId || !userId || !authorized) throw new Error("A staff account in the active school is required.");
      const { data, error } = await supabase
        .from("attendance_correction_requests")
        .select("*")
        .eq("school_id", schoolId)
        .eq("requested_by", userId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

  if (loading) return <p role="status" className="text-sm text-muted-foreground">Checking staff access…</p>;
  if (!school) return <EmptyState>Choose a school to request an attendance correction.</EmptyState>;
  if (!authorized) return <EmptyState>Only authorized staff can request attendance corrections.</EmptyState>;

  return (
    <>
      <PageHeader title="Attendance Corrections" subtitle={`${school.name} · Nairobi time`} />
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm">
          <Link to="/staff-attendance"><ArrowLeft className="mr-2 h-4 w-4" />Back to staff attendance</Link>
        </Button>
      </div>
      {attendanceQuery.error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load your attendance records: {attendanceQuery.error.message}
        </p>
      ) : settingsQuery.error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load the attendance correction window: {settingsQuery.error.message}
        </p>
      ) : requestsQuery.error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load your correction requests: {requestsQuery.error.message}
        </p>
      ) : settingsQuery.isPending || attendanceQuery.isPending || requestsQuery.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Loading your attendance and correction requests…</p>
      ) : (
        <CorrectionRequestForm
          key={`${schoolId}:${userId}`}
          schoolId={school.id}
          userId={userId}
          attendance={attendanceQuery.data ?? []}
          requests={requestsQuery.data ?? []}
          correctionWindowDays={settingsQuery.data?.correction_window_days ?? 30}
        />
      )}
    </>
  );
}

function CorrectionRequestForm({
  schoolId,
  userId,
  attendance,
  requests,
  correctionWindowDays,
}: {
  schoolId: string;
  userId: string;
  attendance: StaffAttendance[];
  requests: CorrectionRequest[];
  correctionWindowDays: number;
}) {
  const queryClient = useQueryClient();
  const initialAttendance = attendance[0];
  const [attendanceId, setAttendanceId] = useState(initialAttendance?.id ?? "");
  const [clockIn, setClockIn] = useState(initialAttendance ? toNairobiDateTimeInput(initialAttendance.clock_in_at) : "");
  const [clockOut, setClockOut] = useState(initialAttendance?.clock_out_at ? toNairobiDateTimeInput(initialAttendance.clock_out_at) : "");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const selected = attendance.find((row) => row.id === attendanceId);
  const pendingAttendanceIds = new Set(requests.filter((request) => request.status === "pending").map((request) => request.attendance_id));
  const alreadyPending = selected ? pendingAttendanceIds.has(selected.id) : false;

  function chooseAttendance(id: string) {
    const record = attendance.find((row) => row.id === id);
    setAttendanceId(id);
    setClockIn(record ? toNairobiDateTimeInput(record.clock_in_at) : "");
    setClockOut(record?.clock_out_at ? toNairobiDateTimeInput(record.clock_out_at) : "");
    setFormError(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) {
      setFormError("Choose one of your attendance records.");
      return;
    }
    if (alreadyPending) {
      setFormError("A correction request is already pending for this attendance record.");
      return;
    }
    if (!reason.trim() || reason.trim().length > 2000) {
      setFormError("Enter a reason of 1 to 2,000 characters.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const requestedClockIn = nairobiDateTimeToIso(clockIn);
      const requestedClockOut = clockOut ? nairobiDateTimeToIso(clockOut) : null;
      if (requestedClockOut && requestedClockOut < requestedClockIn) {
        setFormError("Clock-out must be later than or equal to clock-in.");
        return;
      }
      const { error } = await supabase.rpc("request_staff_attendance_correction", {
        _attendance: selected.id,
        _requested_clock_in_at: requestedClockIn,
        // The database accepts no clock-out; the generated argument type cannot express it.
        _requested_clock_out_at: requestedClockOut as unknown as string,
        _reason: reason.trim(),
      });
      if (error) throw new Error(error.message);
      setReason("");
      toast.success("Correction request submitted for review.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["staff-attendance-correction-candidates", schoolId, userId] }),
        queryClient.invalidateQueries({ queryKey: ["staff-attendance-correction-requests", schoolId, userId] }),
      ]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not submit the correction request.";
      setFormError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold">Request a correction</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Requests are limited to your own records for today and the preceding {correctionWindowDays - 1} Nairobi calendar days. All entered times are Nairobi time.
        </p>
        {attendance.length === 0 ? (
          <EmptyState>No eligible attendance records are available in the correction window.</EmptyState>
        ) : (
          <form className="mt-4 space-y-4" onSubmit={submit}>
            <label className="block space-y-1 text-sm font-medium">
              Attendance date
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={attendanceId}
                onChange={(event) => chooseAttendance(event.target.value)}
                disabled={saving}
              >
                {attendance.map((record) => (
                  <option key={record.id} value={record.id}>
                    {formatAttendanceDate(record.attendance_date)}
                    {pendingAttendanceIds.has(record.id) ? " · correction pending" : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1 text-sm font-medium">
                Corrected clock-in (Nairobi time)
                <Input type="datetime-local" value={clockIn} onChange={(event) => setClockIn(event.target.value)} disabled={saving} required />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                Corrected clock-out (leave blank if not applicable)
                <Input type="datetime-local" value={clockOut} onChange={(event) => setClockOut(event.target.value)} disabled={saving} />
              </label>
            </div>
            <label className="block space-y-1 text-sm font-medium">
              Reason
              <textarea
                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={2000}
                required
                disabled={saving}
              />
            </label>
            {alreadyPending && <p className="text-sm text-muted-foreground">A request for this record is already awaiting review.</p>}
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <Button type="submit" disabled={saving || alreadyPending}>
              <Send className="mr-2 h-4 w-4" />
              {saving ? "Submitting…" : "Submit correction request"}
            </Button>
          </form>
        )}
      </section>

      <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold">Your requests</h2>
        {requests.length ? (
          <ul className="mt-3 divide-y">
            {requests.map((request) => (
              <li key={request.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">Attendance {formatTimestamp(request.original_clock_in_at)}</p>
                  <Badge variant={request.status === "approved" ? "default" : request.status === "rejected" ? "destructive" : "outline"}>
                    {request.status}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Requested: {formatTimestamp(request.requested_clock_in_at)}
                  {request.requested_clock_out_at ? ` · Out ${formatTimestamp(request.requested_clock_out_at)}` : " · No clock-out"}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{request.reason}</p>
                {request.decision_reason && <p className="mt-2 text-sm text-muted-foreground">Decision: {request.decision_reason}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No correction requests yet.</p>
        )}
      </section>
    </div>
  );
}
