import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarRange, Download, Printer, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, GRADES } from "@/lib/school-context";
import { ReportLetterhead } from "@/components/report-letterhead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

type Learner = { id: string; first_name: string; last_name: string; grade: string; assessment_number: string | null };
type Teacher = { id: string; first_name: string; last_name: string; teacher_code: string };
type Assignment = { learner: Learner; date: string };
type TeacherAssignment = { teacher: Teacher; date: string };

function dateRange(start: string, end: string) {
  if (!start || !end || start > end) return [];
  const dates: string[] = [];
  const cursor = new Date(start + "T12:00:00");
  const last = new Date(end + "T12:00:00");
  while (cursor <= last) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export function HolidayDutyRoster() {
  const { school, canManage } = useSchool();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [grades, setGrades] = useState<string[]>([]);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [dutyTitle, setDutyTitle] = useState("Holiday school support duty");
  const [instructions, setInstructions] = useState("Attend only on the assigned date and report to the designated staff supervisor.");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([]);
  const [saved, setSaved] = useState(false);
  const [learnerSaved, setLearnerSaved] = useState(false);
  const [teacherSaved, setTeacherSaved] = useState(false);
  const days = useMemo(() => dateRange(startDate, endDate), [startDate, endDate]);
  const { data: learners = [], isFetching, refetch } = useQuery({
    queryKey: ["holiday-duty-learners", school?.id, grades],
    enabled: !!school?.id && grades.length > 0,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("learners")
        .select("id,first_name,last_name,grade,assessment_number")
        .eq("school_id", school!.id).eq("status", "active").in("grade", grades)
        .order("grade").order("last_name");
      if (error) throw error;
      return (data ?? []) as Learner[];
    },
  });
  const { data: teachers = [], isFetching: teachersFetching, refetch: refetchTeachers } = useQuery({
    queryKey: ["holiday-duty-teachers", school?.id],
    enabled: !!school?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("teachers")
        .select("id,first_name,last_name,teacher_code").eq("school_id", school!.id).order("last_name");
      if (error) throw error;
      return (data ?? []) as Teacher[];
    },
  });
  const toggleGrade = (grade: string, checked: boolean) => {
    setGrades((current) => checked ? [...current, grade] : current.filter((g) => g !== grade));
    setAssignments([]);
    setLearnerSaved(false);
    setSaved(false);
  };
  const toggleTeacher = (id: string, checked: boolean) => {
    setSelectedTeacherIds((current) => checked ? [...current, id] : current.filter((value) => value !== id));
    setTeacherAssignments([]);
    setTeacherSaved(false);
    setSaved(false);
  };
  function distribute() {
    if (!days.length) { toast.error("Choose a valid holiday start and end date."); return; }
    if (days.length > 120) { toast.error("Choose a holiday period of 120 days or fewer."); return; }
    if (!grades.length || !learners.length) { toast.error("Select at least one grade with active learners."); return; }
    setAssignments(learners.map((learner, index) => ({ learner, date: days[index % days.length] })));
    setLearnerSaved(false);
    setSaved(false);
    toast.success(`Distributed ${learners.length} learners across ${days.length} holiday days.`);
  }
  function distributeTeachers() {
    if (!days.length) { toast.error("Choose a valid holiday start and end date."); return; }
    if (!selectedTeacherIds.length) { toast.error("Select at least one teacher."); return; }
    const selected = teachers.filter((teacher) => selectedTeacherIds.includes(teacher.id));
    setTeacherAssignments(selected.map((teacher, index) => ({ teacher, date: days[index % days.length] })));
    setTeacherSaved(false);
    setSaved(false);
    toast.success(`Distributed ${selected.length} teachers across ${days.length} holiday days.`);
  }
  async function saveRoster() {
    if (!school?.id || (!assignments.length && !teacherAssignments.length)) return;
    if (assignments.length && !learnerSaved) {
      const rows = assignments.map(({ learner, date }) => ({
        school_id: school.id, learner_id: learner.id, duty_type: "holiday",
        duty_title: dutyTitle.trim() || "Holiday duty", duty_date: date,
        notes: instructions.trim() || null, status: "scheduled",
      }));
      const { error } = await (supabase as any).from("learner_duty_roster").insert(rows);
      if (error) { toast.error(`Could not save learner holiday roster: ${error.message}`); return; }
      setLearnerSaved(true);
    }
    if (teacherAssignments.length && !teacherSaved) {
      const rows = teacherAssignments.map(({ teacher, date }) => ({
        school_id: school.id, teacher_id: teacher.id, duty_date: date,
        duty_title: dutyTitle.trim() || "Holiday duty", notes: instructions.trim() || null, status: "scheduled",
      }));
      const { error } = await (supabase as any).from("teacher_holiday_duty_roster").insert(rows);
      if (error) { toast.error(`Teacher roster could not be saved: ${error.message}`); return; }
      setTeacherSaved(true);
    }
    setSaved(true);
    toast.success("Holiday duty rosters saved.");
  }
  function downloadCsv() {
    if (!assignments.length) return;
    const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const lines = [["Date", "Grade", "Learner", "Assessment Number", "Duty", "Instructions"],
      ...assignments.map(({ learner, date }) => [date, learner.grade, `${learner.first_name} ${learner.last_name}`, learner.assessment_number ?? "", dutyTitle, instructions])]
      .map((row) => row.map((value) => quote(String(value))).join(","));
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `holiday-duty-roster-${startDate}-to-${endDate}.csv`;
    anchor.click(); URL.revokeObjectURL(url);
  }
  if (!school || !canManage) return null;
  const grouped = days.map((date) => ({ date, rows: assignments.filter((item) => item.date === date), staff: teacherAssignments.filter((item) => item.date === date) }));
  return (
    <section className="holiday-print-root space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <div className="flex items-start gap-3 print:hidden">
        <CalendarRange className="mt-1 h-6 w-6 text-primary" />
        <div><h2 className="text-lg font-semibold">Optional Holiday Duty Roster</h2><p className="text-sm text-muted-foreground">Select a holiday period, grades and teachers. Learners and teachers are distributed as evenly as possible across the calendar days. Participation remains optional.</p></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 print:hidden">
        <div className="space-y-3 rounded-xl border p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Holiday starts</Label><Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setAssignments([]); setTeacherAssignments([]); setLearnerSaved(false); setTeacherSaved(false); setSaved(false); }} /></div>
            <div className="space-y-1"><Label>Holiday ends</Label><Input type="date" min={startDate || undefined} value={endDate} onChange={(e) => { setEndDate(e.target.value); setAssignments([]); setTeacherAssignments([]); setSaved(false); }} /></div>
          </div>
          <div className="space-y-2"><Label>Select learner grades</Label><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{GRADES.map((grade) => <label key={grade} className="flex items-center gap-2 text-sm"><Checkbox checked={grades.includes(grade)} onCheckedChange={(value) => toggleGrade(grade, value === true)} />{grade}</label>)}</div><p className="text-xs text-muted-foreground">{grades.length} grade(s) selected · {learners.length} active learner(s) loaded {isFetching ? "…" : ""}</p></div>
          <div className="space-y-1"><Label>Duty / activity</Label><Input value={dutyTitle} onChange={(e) => setDutyTitle(e.target.value)} /></div>
          <div className="space-y-1"><Label>Instructions</Label><Textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} /></div>
          <div className="flex flex-wrap gap-2"><Button onClick={distribute} disabled={!days.length || !grades.length || isFetching}><WandSparkles className="mr-2 h-4 w-4" />Distribute learners</Button><Button variant="outline" onClick={() => void refetch()} disabled={!grades.length}>Refresh learners</Button></div>
        </div>
        <div className="space-y-3 rounded-xl border p-3">
          <div><h3 className="font-semibold">Holiday period calendar</h3><p className="text-sm text-muted-foreground">{days.length ? `${days.length} days · ${startDate} to ${endDate}` : "Choose the start and end dates to show the holiday days."}</p></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{days.map((date) => <div key={date} className="rounded-lg border p-2 text-sm"><p className="font-semibold">{new Date(date + "T12:00:00").toLocaleDateString(undefined, { weekday: "short" })}</p><p>{new Date(date + "T12:00:00").toLocaleDateString()}</p><p className="text-xs text-muted-foreground">{assignments.filter((a) => a.date === date).length} learners · {teacherAssignments.filter((a) => a.date === date).length} teachers</p></div>)}</div>
        </div>
      </div>
      <div className="space-y-3 rounded-xl border p-3 print:hidden">
        <div><h3 className="font-semibold">Teacher holiday duty allocation</h3><p className="text-sm text-muted-foreground">Select staff members and distribute each selected teacher to one day in the holiday period.</p></div>
        <div className="grid max-h-56 gap-1 overflow-y-auto sm:grid-cols-2">{teachers.map((teacher) => <label key={teacher.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"><Checkbox checked={selectedTeacherIds.includes(teacher.id)} onCheckedChange={(value) => toggleTeacher(teacher.id, value === true)} /><span>{teacher.first_name} {teacher.last_name} · {teacher.teacher_code}</span></label>)}</div>
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">{selectedTeacherIds.length} selected {teachersFetching ? "· Loading…" : ""}</span><Button onClick={distributeTeachers} disabled={!days.length || !selectedTeacherIds.length}><WandSparkles className="mr-2 h-4 w-4" />Distribute teachers across days</Button><Button variant="outline" onClick={() => void refetchTeachers()}>Refresh teachers</Button></div>
      </div>
      {(assignments.length > 0 || teacherAssignments.length > 0) && <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden"><div><h3 className="font-semibold">Holiday roster preview</h3><p className="text-sm text-muted-foreground">{assignments.length} learners · {teacherAssignments.length} teachers · {days.length} days</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={downloadCsv} disabled={!assignments.length}><Download className="mr-2 h-4 w-4" />Download learner CSV</Button><Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print roster</Button><Button onClick={saveRoster} disabled={saved}>{saved ? "Roster saved" : "Save rosters"}</Button></div></div>
        <div className="hidden print:block"><ReportLetterhead title="Optional Holiday Duty Roster" /><p className="mb-3 text-sm">Holiday period: {startDate} to {endDate} · Grades: {grades.join(", ") || "Not selected"}</p><p className="mb-3 text-sm">{dutyTitle} — {instructions}</p></div>
        {assignments.length > 0 && <><h4 className="font-semibold">Learner duty allocation</h4><div className="overflow-x-auto rounded-lg border"><table className="w-full border-collapse text-sm"><thead><tr className="bg-muted"><th className="border p-2 text-left">Date</th><th className="border p-2 text-left">Grade</th><th className="border p-2 text-left">Learner</th><th className="border p-2 text-left">Assessment No.</th><th className="border p-2 text-left">Duty</th></tr></thead><tbody>{grouped.flatMap(({ date, rows }) => rows.map(({ learner }) => <tr key={`${date}-${learner.id}`}><td className="border p-2">{date}</td><td className="border p-2">{learner.grade}</td><td className="border p-2">{learner.first_name} {learner.last_name}</td><td className="border p-2">{learner.assessment_number || "—"}</td><td className="border p-2">{dutyTitle}</td></tr>))}</tbody></table></div></>}
        {teacherAssignments.length > 0 && <><h4 className="font-semibold">Teacher holiday duty allocation</h4><div className="overflow-x-auto rounded-lg border"><table className="w-full border-collapse text-sm"><thead><tr className="bg-muted"><th className="border p-2 text-left">Date</th><th className="border p-2 text-left">Teacher name</th><th className="border p-2 text-left">Teacher ID</th><th className="border p-2 text-left">Duty</th></tr></thead><tbody>{grouped.flatMap(({ date, staff }) => staff.map(({ teacher }) => <tr key={`${date}-${teacher.id}`}><td className="border p-2">{date}</td><td className="border p-2">{teacher.first_name} {teacher.last_name}</td><td className="border p-2">{teacher.teacher_code}</td><td className="border p-2">{dutyTitle}</td></tr>))}</tbody></table></div></>}
        <p className="hidden print:block mt-8 text-sm">Prepared by: ____________________________   Approved by: ____________________________</p>
      </div>}
    </section>
  );
}
