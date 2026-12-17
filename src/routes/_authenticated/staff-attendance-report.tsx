import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { APPROVED_STAFF_ATTENDANCE_ROLES, daysBefore, formatAttendanceDate, formatTimestamp, nairobiDate } from "@/lib/staff-attendance";
import { ReportLetterhead } from "@/components/report-letterhead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/page-header";

type StaffAttendance = Database["public"]["Tables"]["staff_attendance"]["Row"];
type StaffAttendanceReportRow = Pick<
  StaffAttendance,
  | "id"
  | "teacher_id"
  | "attendance_date"
  | "clock_in_at"
  | "clock_out_at"
  | "late_minutes"
  | "early_departure_minutes"
  | "clock_in_corrected"
  | "clock_out_corrected"
>;
type TeacherName = Pick<Database["public"]["Tables"]["teachers"]["Row"], "id" | "first_name" | "last_name" | "teacher_code" | "auth_user_id" | "status">;
type AcademicTerm = Pick<Database["public"]["Tables"]["academic_terms"]["Row"], "id" | "year" | "term" | "start_date" | "end_date" | "is_current">;

export const Route = createFileRoute("/_authenticated/staff-attendance-report")({
  head: () => ({ meta: [{ title: brandTitle("Staff Attendance Report") }] }),
  component: StaffAttendanceReportPage,
});

function StaffAttendanceReportPage() {
  const { school, roles, isSystemAdmin, loading } = useSchool();
  const today = nairobiDate();
  const [fromDate, setFromDate] = useState(daysBefore(today, 29));
  const [toDate, setToDate] = useState(today);
  const [preset, setPreset] = useState<"daily" | "weekly" | "monthly" | "term" | "custom">("monthly");
  const [termId, setTermId] = useState("");
  const canReviewReports = isSystemAdmin || roles.some((role) =>
    role === "headteacher" || role === "deputy_headteacher",
  );
  const schoolId = school?.id;
  const validRange = !!fromDate && !!toDate && fromDate <= toDate;
  const reportQuery = useQuery({
    queryKey: ["staff-attendance-report", schoolId, fromDate, toDate, today],
    enabled: !loading && !!schoolId && canReviewReports && validRange,
    queryFn: async () => {
      if (!schoolId || !canReviewReports || !validRange) throw new Error("A headteacher, deputy headteacher or System Administrator is required.");
      const attendance: StaffAttendanceReportRow[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase
          .from("staff_attendance")
          .select("id, teacher_id, attendance_date, clock_in_at, clock_out_at, late_minutes, early_departure_minutes, clock_in_corrected, clock_out_corrected")
          .eq("school_id", schoolId)
          .gte("attendance_date", fromDate)
          .lte("attendance_date", toDate)
          .order("attendance_date", { ascending: false })
          .order("clock_in_at", { ascending: false })
          .range(offset, offset + 999);
        if (error) throw error;
        attendance.push(...data);
        if (data.length < 1000) break;
      }

      const teacherIds = [...new Set(attendance.map((record) => record.teacher_id))];
      let teachers: TeacherName[] = [];
      if (teacherIds.length) {
        const { data, error } = await supabase
          .from("teachers")
          .select("id, first_name, last_name, teacher_code, auth_user_id, status")
          .eq("school_id", schoolId)
          .in("id", teacherIds);
        if (error) throw error;
        teachers = data;
      }
      const [roleResult, activeTeacherResult, termResult, todayResult] = await Promise.all([
        supabase
          .from("user_roles")
          .select("user_id, role")
          .eq("school_id", schoolId)
          .in("role", [...APPROVED_STAFF_ATTENDANCE_ROLES]),
        supabase
          .from("teachers")
          .select("id, first_name, last_name, teacher_code, auth_user_id, status")
          .eq("school_id", schoolId)
          .eq("status", "active"),
        supabase
          .from("academic_terms")
          .select("id, year, term, start_date, end_date, is_current")
          .eq("school_id", schoolId)
          .order("year", { ascending: false })
          .order("term", { ascending: false }),
        supabase
          .from("staff_attendance")
          .select("id, teacher_id, attendance_date, clock_in_at, clock_out_at, late_minutes, early_departure_minutes, clock_in_corrected, clock_out_corrected")
          .eq("school_id", schoolId)
          .eq("attendance_date", today),
      ]);
      for (const result of [roleResult, activeTeacherResult, termResult, todayResult]) {
        if (result.error) throw result.error;
      }
      return {
        attendance,
        teachers,
        approvedUserIds: new Set((roleResult.data ?? []).map((row) => row.user_id)),
        activeTeachers: activeTeacherResult.data ?? [],
        terms: (termResult.data ?? []) as AcademicTerm[],
        todayAttendance: (todayResult.data ?? []) as StaffAttendanceReportRow[],
      };
    },
  });

  if (loading) return <p role="status" className="text-sm text-muted-foreground">Checking school manager access…</p>;
  if (!school) return <EmptyState>Choose a school to view its staff attendance report.</EmptyState>;
  if (!canReviewReports) return <EmptyState>Only the headteacher, deputy headteacher or System Administrator can view staff attendance reports.</EmptyState>;

  const rows = reportQuery.data?.attendance ?? [];
  const teacherById = new Map((reportQuery.data?.teachers ?? []).map((teacher) => [teacher.id, teacher]));
  const approvedUserIds = reportQuery.data?.approvedUserIds ?? new Set<string>();
  const activeTeachers = (reportQuery.data?.activeTeachers ?? []).filter((teacher) =>
    !!teacher.auth_user_id && approvedUserIds.has(teacher.auth_user_id),
  );
  const todayRows = reportQuery.data?.todayAttendance ?? [];
  const todayByTeacher = new Map(todayRows.map((record) => [record.teacher_id, record]));
  const todaySummary = {
    present: activeTeachers.filter((teacher) => todayByTeacher.has(teacher.id)).length,
    absent: activeTeachers.filter((teacher) => !todayByTeacher.has(teacher.id)).length,
    late: todayRows.filter((record) => record.late_minutes > 0).length,
    notClockedOut: todayRows.filter((record) => record.clock_out_at === null).length,
  };
  const summary = {
    records: rows.length,
    completed: rows.filter((record) => record.clock_out_at !== null).length,
    late: rows.filter((record) => record.late_minutes > 0).length,
    early: rows.filter((record) => record.early_departure_minutes > 0).length,
    corrected: rows.filter((record) => record.clock_in_corrected || record.clock_out_corrected).length,
  };

  function choosePreset(nextPreset: "daily" | "weekly" | "monthly") {
    setPreset(nextPreset);
    if (nextPreset === "daily") {
      setFromDate(today);
      setToDate(today);
    } else if (nextPreset === "weekly") {
      setFromDate(daysBefore(today, 6));
      setToDate(today);
    } else {
      setFromDate(daysBefore(today, 29));
      setToDate(today);
    }
  }

  function chooseTerm(nextTermId: string) {
    setTermId(nextTermId);
    setPreset("term");
    const term = reportQuery.data?.terms.find((item) => item.id === nextTermId);
    if (term?.start_date) setFromDate(term.start_date);
    if (!term?.start_date) setFromDate(daysBefore(today, 29));
    if (term?.end_date) setToDate(term.end_date);
    if (!term?.end_date) setToDate(today);
  }

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Staff Attendance Report"
          subtitle={`${school.name} · recorded attendance only`}
          action={
            <Button variant="outline" onClick={() => window.print()} disabled={!reportQuery.data}>
              <Printer className="mr-2 h-4 w-4" />Print / save as PDF
            </Button>
          }
        />
        <div className="mb-4 flex flex-wrap items-end gap-3">
          {([
            ["daily", "Daily"],
            ["weekly", "Weekly"],
            ["monthly", "Monthly"],
          ] as const).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={preset === value ? "default" : "outline"}
              onClick={() => choosePreset(value)}
            >
              {label}
            </Button>
          ))}
          <label className="block space-y-1 text-sm font-medium">
            Term
            <select
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={termId}
              onChange={(event) => chooseTerm(event.target.value)}
            >
              <option value="">Choose term</option>
              {(reportQuery.data?.terms ?? []).map((term) => (
                <option key={term.id} value={term.id}>
                  {term.year} Term {term.term}{term.is_current ? " · Current" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            From
            <Input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => { setPreset("custom"); setFromDate(event.target.value); }} />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            To
            <Input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => { setPreset("custom"); setToDate(event.target.value); }} />
          </label>
          <Button asChild variant="ghost" size="sm">
            <Link to="/staff-attendance"><ArrowLeft className="mr-2 h-4 w-4" />Back to staff attendance</Link>
          </Button>
        </div>
        {!validRange && <p role="alert" className="mb-4 text-sm text-destructive">Choose a valid date range.</p>}
      </div>

      {!validRange ? (
        <EmptyState>Choose a valid date range to view the report.</EmptyState>
      ) : reportQuery.error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load the staff attendance report: {reportQuery.error.message}
        </p>
      ) : reportQuery.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Loading staff attendance report…</p>
      ) : (
        <section className="staff-attendance-report rounded-xl border bg-card p-4 print:rounded-none print:border-0 print:p-0">
          <ReportLetterhead title="Staff Attendance Report" termLabel={`${fromDate} to ${toDate}`}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <span>Records: <b>{summary.records}</b></span>
              <span>Clocked out: <b>{summary.completed}</b></span>
              <span>Late: <b>{summary.late}</b></span>
              <span>Early departure: <b>{summary.early}</b></span>
              <span>Corrected: <b>{summary.corrected}</b></span>
            </div>
          </ReportLetterhead>
          {preset === "daily" && (
            <div className="mb-4 rounded-xl border p-4">
              <h2 className="font-semibold">Daily management view · {formatAttendanceDate(today)}</h2>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                <span>Present: <b>{todaySummary.present}</b></span>
                <span>Absent: <b>{todaySummary.absent}</b></span>
                <span>Late: <b>{todaySummary.late}</b></span>
                <span>Not clocked out: <b>{todaySummary.notClockedOut}</b></span>
              </div>
              {activeTeachers.length ? (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b">
                        {["Staff member", "Status", "Clock-in", "Clock-out"].map((heading) => (
                          <th key={heading} className="px-2 py-2 font-semibold">{heading}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activeTeachers.map((teacher) => {
                        const record = todayByTeacher.get(teacher.id);
                        const status = !record ? "Absent" : record.clock_out_at ? "Present / complete" : record.late_minutes > 0 ? "Late / not clocked out" : "Present / not clocked out";
                        return (
                          <tr key={teacher.id} className="border-b">
                            <td className="px-2 py-2">{teacher.first_name} {teacher.last_name}</td>
                            <td className="px-2 py-2">{status}</td>
                            <td className="px-2 py-2">{record ? formatTimestamp(record.clock_in_at) : "—"}</td>
                            <td className="px-2 py-2">{record?.clock_out_at ? formatTimestamp(record.clock_out_at) : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">No approved active staff accounts are linked to teacher records.</p>
              )}
            </div>
          )}
          <p className="mb-3 text-xs text-muted-foreground">
            Includes saved attendance records for this school and period. Missing records are not classified as absences.
          </p>
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b">
                    {["Date", "Staff member", "Clock-in", "Clock-out", "Late (min)", "Early (min)", "Status", "Correction"].map((heading) => (
                      <th key={heading} className="px-2 py-2 font-semibold">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((record) => {
                    const teacher = teacherById.get(record.teacher_id);
                    return (
                      <tr key={record.id} className="border-b align-top">
                        <td className="whitespace-nowrap px-2 py-2">{formatAttendanceDate(record.attendance_date)}</td>
                        <td className="px-2 py-2">
                          {teacher ? `${teacher.first_name} ${teacher.last_name}` : "Teacher record unavailable"}
                          {teacher?.teacher_code && <span className="block text-xs text-muted-foreground">{teacher.teacher_code}</span>}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2">{formatTimestamp(record.clock_in_at)}</td>
                        <td className="whitespace-nowrap px-2 py-2">{record.clock_out_at ? formatTimestamp(record.clock_out_at) : "—"}</td>
                        <td className="px-2 py-2">{record.late_minutes}</td>
                        <td className="px-2 py-2">{record.early_departure_minutes}</td>
                        <td className="px-2 py-2">
                          <Badge variant={record.clock_out_at ? "secondary" : "outline"}>
                            {record.clock_out_at ? "Complete" : "Clocked in"}
                          </Badge>
                        </td>
                        <td className="px-2 py-2">
                          {record.clock_in_corrected || record.clock_out_corrected ? "Corrected" : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState>No recorded staff attendance for this period.</EmptyState>
          )}
        </section>
      )}
    </>
  );
}
