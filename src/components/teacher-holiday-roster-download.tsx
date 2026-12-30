import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { ReportLetterhead } from "@/components/report-letterhead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type RosterRow = { id: string; teacher_id: string; duty_date: string; duty_title: string; notes: string | null; status: string };
type Teacher = { id: string; first_name: string; last_name: string; teacher_code: string };

export function TeacherHolidayRosterDownload() {
  const { school, canManage } = useSchool();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const { data, isFetching, refetch } = useQuery({
    queryKey: ["teacher-holiday-roster-download", school?.id, startDate, endDate],
    enabled: !!school?.id && !!canManage && !!startDate && !!endDate && startDate <= endDate,
    queryFn: async () => {
      const [rosterResult, teacherResult] = await Promise.all([
        (supabase as any).from("teacher_holiday_duty_roster").select("id,teacher_id,duty_date,duty_title,notes,status")
          .eq("school_id", school!.id).gte("duty_date", startDate).lte("duty_date", endDate)
          .order("duty_date").order("teacher_id"),
        supabase.from("teachers").select("id,first_name,last_name,teacher_code").eq("school_id", school!.id),
      ]);
      if (rosterResult.error) throw rosterResult.error;
      if (teacherResult.error) throw teacherResult.error;
      const teachers = new Map<string, Teacher>((teacherResult.data ?? []).map((teacher) => [teacher.id, teacher as Teacher] as const));
      return ((rosterResult.data ?? []) as RosterRow[]).map((row) => ({ ...row, teacher: teachers.get(row.teacher_id) })).filter((row) => !!row.teacher);
    },
  });
  const rows = data ?? [];
  const grouped = useMemo(() => {
    const result = new Map<string, typeof rows>();
    rows.forEach((row) => result.set(row.duty_date, [...(result.get(row.duty_date) ?? []), row]));
    return [...result.entries()];
  }, [rows]);
  if (!school || !canManage) return null;
  function downloadCsv() {
    if (!rows.length) return;
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const lines = [["Date", "Teacher Name", "Teacher ID", "Duty", "Instructions", "Status"],
      ...rows.map((row) => [row.duty_date, `${row.teacher!.first_name} ${row.teacher!.last_name}`, row.teacher!.teacher_code, row.duty_title, row.notes ?? "", row.status])]
      .map((line) => line.map((value) => quote(String(value))).join(","));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `teacher-holiday-duty-roster-${startDate}-to-${endDate}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section className="teacher-holiday-print-root mt-6 space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="print:hidden"><h2 className="text-lg font-semibold">Holiday Teacher Duty Roster</h2><p className="text-sm text-muted-foreground">View and download teacher names and assigned dates for a selected holiday period.</p></div>
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="space-y-1"><Label>From date</Label><Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></div>
        <div className="space-y-1"><Label>To date</Label><Input type="date" min={startDate || undefined} value={endDate} onChange={(event) => setEndDate(event.target.value)} /></div>
        <Button variant="outline" onClick={() => void refetch()} disabled={!startDate || !endDate || startDate > endDate || isFetching}>Load roster</Button>
        <Button variant="outline" onClick={downloadCsv} disabled={!rows.length}><Download className="mr-2 h-4 w-4" />Download CSV</Button>
        <Button variant="outline" onClick={() => window.print()} disabled={!rows.length}><Printer className="mr-2 h-4 w-4" />Print / Save PDF</Button>
      </div>
      {isFetching && <p className="text-sm text-muted-foreground">Loading teacher assignments…</p>}
      {startDate && endDate && !isFetching && rows.length === 0 && <p className="text-sm text-muted-foreground">No teacher holiday duties were found for this date range.</p>}
      {rows.length > 0 && <div className="overflow-x-auto">
        <div className="hidden print:block"><ReportLetterhead title="Holiday Teacher Duty Roster" /><p className="mb-3 text-sm">Duty period: {startDate} to {endDate}</p></div>
        <table className="w-full border-collapse text-sm"><thead><tr className="bg-muted"><th className="border p-2 text-left">Date</th><th className="border p-2 text-left">Teacher name</th><th className="border p-2 text-left">Teacher ID</th><th className="border p-2 text-left">Assigned duty</th><th className="border p-2 text-left">Instructions</th><th className="border p-2 text-left">Status</th></tr></thead>
          <tbody>{grouped.flatMap(([date, dayRows]) => dayRows.map((row) => <tr key={row.id}><td className="border p-2 whitespace-nowrap">{date}</td><td className="border p-2">{row.teacher!.first_name} {row.teacher!.last_name}</td><td className="border p-2">{row.teacher!.teacher_code}</td><td className="border p-2">{row.duty_title}</td><td className="border p-2">{row.notes || "—"}</td><td className="border p-2 capitalize">{row.status}</td></tr>))}</tbody>
        </table>
        <p className="hidden print:block mt-8 text-sm">Prepared by: ____________________________   Approved by: ____________________________</p>
      </div>}
      <style>{`@media print { body * { visibility: hidden !important; } .teacher-holiday-print-root, .teacher-holiday-print-root * { visibility: visible !important; } .teacher-holiday-print-root { position: absolute !important; inset: 0 !important; width: 100% !important; border: 0 !important; padding: 0 !important; } }`}</style>
    </section>
  );
}
