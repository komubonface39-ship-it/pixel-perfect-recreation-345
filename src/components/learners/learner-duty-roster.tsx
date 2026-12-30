import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Learner = { id: string; first_name: string; last_name: string; grade: string; assessment_number: string };
type Area = { id: string; name: string; location_details: string | null; active: boolean };
type RosterItem = { id: string; learner_id: string; duty_type: string; duty_title: string; area_id: string | null; duty_date: string; start_time: string | null; end_time: string | null; supervisor_learner_id: string | null; status: string; notes: string | null };

export function LearnerDutyRoster() {
  const { school, canManage } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const [areaName, setAreaName] = useState("");
  const [areaDetails, setAreaDetails] = useState("");
  const [dutyDate, setDutyDate] = useState(today);
  const [dutyType, setDutyType] = useState("cleaning");
  const [selectedLearnerIds, setSelectedLearnerIds] = useState<string[]>([]);
  const [areaId, setAreaId] = useState("none");
  const [dutyTitle, setDutyTitle] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [supervisorId, setSupervisorId] = useState("none");
  const [dutyNotes, setDutyNotes] = useState("");

  const { data, isPending, error } = useQuery({
    queryKey: ["learner-duty-roster", sid],
    enabled: !!sid && !!canManage,
    queryFn: async () => {
      const [l, a, r] = await Promise.all([
        (supabase as any).from("learners").select("id,first_name,last_name,grade,assessment_number").eq("school_id", sid!).eq("status", "active").order("last_name"),
        (supabase as any).from("learner_duty_areas").select("*").eq("school_id", sid!).eq("active", true).order("name"),
        (supabase as any).from("learner_duty_roster").select("*").eq("school_id", sid!).order("duty_date", { ascending: false }).order("start_time"),
      ]);
      for (const x of [l, a, r]) if (x.error) throw x.error;
      return { learners: (l.data ?? []) as Learner[], areas: (a.data ?? []) as Area[], roster: (r.data ?? []) as RosterItem[] };
    },
  });
  const learners = data?.learners ?? [];
  const areas = data?.areas ?? [];
  const roster = data?.roster ?? [];
  const learnerById = useMemo(() => new Map(learners.map((l) => [l.id, l])), [learners]);
  const areaById = useMemo(() => new Map(areas.map((a) => [a.id, a])), [areas]);
  const selectedDay = roster.filter((r) => r.duty_date === dutyDate).sort((a, b) => a.duty_type.localeCompare(b.duty_type) || (areaById.get(a.area_id ?? "")?.name ?? "").localeCompare(areaById.get(b.area_id ?? "")?.name ?? ""));
  // A learner assigned to any duty on the selected date is removed from the available list.
  const assignedLearnerIds = new Set(selectedDay.map((item) => item.learner_id));
  const availableLearners = learners.filter((learner) => !assignedLearnerIds.has(learner.id));
  const learnersByGrade = availableLearners.reduce<Record<string, Learner[]>>((groups, learner) => {
    const grade = learner.grade?.trim() || "Class not set";
    (groups[grade] ??= []).push(learner);
    return groups;
  }, {});
  const gradeGroups = Object.entries(learnersByGrade).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["learner-duty-roster", sid] });
  const nameOf = (id: string | null) => id ? [learnerById.get(id)?.first_name, learnerById.get(id)?.last_name].filter(Boolean).join(" ") : "Not assigned";

  async function addArea() {
    if (!sid || !areaName.trim()) return;
    const { error } = await (supabase as any).from("learner_duty_areas").insert({ school_id: sid, name: areaName.trim(), location_details: areaDetails.trim() || null });
    if (error) toast.error(error.message);
    else { setAreaName(""); setAreaDetails(""); toast.success("Cleaning area added."); refresh(); }
  }
  function toggleLearner(id: string) { setSelectedLearnerIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]); }
  async function addRosterItem() {
    if (!sid || !selectedLearnerIds.length || !dutyTitle.trim()) { toast.error("Select at least one learner and enter the duty."); return; }
    if (dutyType === "cleaning" && areaId === "none") { toast.error("Select the cleaning area."); return; }
    const rows = selectedLearnerIds.map((id) => ({
      school_id: sid, learner_id: id, duty_type: dutyType, duty_title: dutyTitle.trim(),
      area_id: dutyType === "cleaning" ? areaId : null, duty_date: dutyDate,
      start_time: startTime || null, end_time: endTime || null,
      supervisor_learner_id: supervisorId === "none" ? null : supervisorId,
      notes: dutyNotes.trim() || null,
    }));
    const { error } = await (supabase as any).from("learner_duty_roster").insert(rows);
    if (error) toast.error(error.message);
    else { setSelectedLearnerIds([]); setDutyTitle(""); setDutyNotes(""); setStartTime(""); setEndTime(""); setSupervisorId("none"); toast.success(`Duty assigned to ${rows.length} learner(s).`); refresh(); }
  }
  async function updateStatus(id: string, status: string) {
    const { error } = await (supabase as any).from("learner_duty_roster").update({ status }).eq("id", id).eq("school_id", sid);
    if (error) toast.error(error.message); else refresh();
  }
  async function removeAssignment(id: string) {
    const { error } = await (supabase as any).from("learner_duty_roster").delete().eq("id", id).eq("school_id", sid);
    if (error) toast.error(error.message); else refresh();
  }
  if (!school || !canManage) return null;

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <PageHeader title="Duty Roster & Supervision" subtitle="Assign exact cleaning locations, daily prefects on duty, supervisors and completion status." />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border p-3">
          <h3 className="font-semibold">Register cleaning areas</h3>
          <div className="space-y-1"><Label>Area / location name</Label><Input value={areaName} onChange={(e) => setAreaName(e.target.value)} placeholder="e.g. Block A corridor" /></div>
          <div className="space-y-1"><Label>Location details</Label><Textarea rows={2} value={areaDetails} onChange={(e) => setAreaDetails(e.target.value)} placeholder="e.g. Outside Grade 6 classrooms, both sides" /></div>
          <Button onClick={addArea} disabled={!areaName.trim()}>Add cleaning area</Button>
          <div className="flex flex-wrap gap-2">{areas.map((a) => <Badge key={a.id} variant="secondary">{a.name}</Badge>)}</div>
          {!areas.length && <p className="text-xs text-muted-foreground">Add school locations before assigning sweeping duties.</p>}
        </div>
        <div className="space-y-3 rounded-xl border p-3">
          <h3 className="font-semibold">Assign learner or prefect on duty</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Duty date</Label><Input type="date" value={dutyDate} onChange={(e) => setDutyDate(e.target.value)} /></div>
            <div className="space-y-1"><Label>Duty category</Label><Select value={dutyType} onValueChange={setDutyType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cleaning">Cleaning / sweeping</SelectItem><SelectItem value="prefect">Prefect on duty</SelectItem></SelectContent></Select></div>
            <div className="space-y-2 sm:col-span-2"><Label>Learners / prefects (select one or more)</Label><div className="max-h-64 space-y-3 overflow-y-auto rounded-md border p-2">{gradeGroups.map(([grade, gradeLearners]) => <div key={grade} className="space-y-1"><div className="sticky top-0 flex items-center justify-between rounded bg-muted px-2 py-1 text-xs font-semibold"><span>{grade}</span><span>{gradeLearners.length} unassigned</span></div>{gradeLearners.map((l) => <label key={l.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"><input type="checkbox" checked={selectedLearnerIds.includes(l.id)} onChange={() => toggleLearner(l.id)} /><span>{l.last_name} {l.first_name} · {l.assessment_number}</span></label>)}</div>)}{!availableLearners.length && <p className="p-2 text-sm text-muted-foreground">All learners have already been assigned a duty for this date.</p>}</div><p className="text-xs text-muted-foreground">{selectedLearnerIds.length} learner(s) selected. Learners already assigned on {dutyDate} are hidden from this list. After saving, assigned learners disappear automatically, leaving only those still unassigned in each class.</p></div>
            {dutyType === "cleaning" && <div className="space-y-1 sm:col-span-2"><Label>Exact cleaning location</Label><Select value={areaId} onValueChange={setAreaId}><SelectTrigger><SelectValue placeholder="Select location" /></SelectTrigger><SelectContent>{areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}{a.location_details ? ` — ${a.location_details}` : ""}</SelectItem>)}</SelectContent></Select></div>}
            <div className="space-y-1 sm:col-span-2"><Label>Duty / responsibility</Label><Input value={dutyTitle} onChange={(e) => setDutyTitle(e.target.value)} placeholder={dutyType === "cleaning" ? "e.g. Sweep and collect litter" : "e.g. Morning assembly supervision"} /></div>
            <div className="space-y-1"><Label>Start time</Label><Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></div>
            <div className="space-y-1"><Label>End time</Label><Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Supervising prefect (optional)</Label><Select value={supervisorId} onValueChange={setSupervisorId}><SelectTrigger><SelectValue placeholder="No supervising prefect" /></SelectTrigger><SelectContent><SelectItem value="none">No supervising prefect</SelectItem>{availableLearners.filter((l) => !selectedLearnerIds.includes(l.id)).map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1 sm:col-span-2"><Label>Instructions</Label><Textarea rows={2} value={dutyNotes} onChange={(e) => setDutyNotes(e.target.value)} /></div>
            <div className="sm:col-span-2"><Button onClick={addRosterItem}>Save duty assignment</Button></div>
          </div>
        </div>
      </div>
      <div className="space-y-3 print:hidden">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="font-semibold">Daily duty roster</h3><p className="text-sm text-muted-foreground">View who is cleaning each location and which prefects are on duty.</p></div><div className="flex items-end gap-2"><div className="w-44 space-y-1"><Label>Roster date</Label><Input type="date" value={dutyDate} onChange={(e) => setDutyDate(e.target.value)} /></div><Button variant="outline" onClick={() => window.print()} disabled={!selectedDay.length}>Print whole-school roster</Button></div></div>
        {isPending && <p className="text-sm text-muted-foreground">Loading duty roster…</p>}
        {error && <p role="alert" className="text-sm text-destructive">Could not load duty roster: {(error as Error).message}</p>}
        {!isPending && !selectedDay.length && <EmptyState>No duties have been assigned for this date.</EmptyState>}
        <div className="space-y-2">{selectedDay.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{nameOf(item.learner_id)}</p><Badge variant={item.duty_type === "prefect" ? "default" : "secondary"}>{item.duty_type === "prefect" ? "Prefect on duty" : "Cleaning duty"}</Badge><Badge variant="outline">{item.status}</Badge></div><p className="font-medium">{item.duty_title}</p>{item.area_id && <p className="text-muted-foreground">Location: {areaById.get(item.area_id)?.name ?? "Area unavailable"}{areaById.get(item.area_id)?.location_details ? ` — ${areaById.get(item.area_id)?.location_details}` : ""}</p>}<p className="text-xs text-muted-foreground">{item.start_time ?? "Time not set"}{item.end_time ? `–${item.end_time}` : ""} · Supervisor: {nameOf(item.supervisor_learner_id)}</p>{item.notes && <p className="text-muted-foreground">{item.notes}</p>}</div><div className="flex items-center gap-2"><Select value={item.status} onValueChange={(v) => updateStatus(item.id, v)}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="scheduled">Scheduled</SelectItem><SelectItem value="in_progress">In progress</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="missed">Missed</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select><Button size="sm" variant="ghost" onClick={() => removeAssignment(item.id)}>Remove</Button></div></div>)}</div>
      </div>
      <div className="hidden print:block p-4">
        <h1 className="mb-1 text-xl font-bold">{school.name} — Whole-School Duty Roster</h1>
        <p className="mb-4 text-sm">Date: {dutyDate}</p>
        <table className="w-full border-collapse text-sm"><thead><tr><th className="border p-2 text-left">Learner</th><th className="border p-2 text-left">Class</th><th className="border p-2 text-left">Duty</th><th className="border p-2 text-left">Area / Location</th><th className="border p-2 text-left">Time</th><th className="border p-2 text-left">Supervising Prefect</th></tr></thead><tbody>{selectedDay.map((item) => <tr key={item.id}><td className="border p-2">{nameOf(item.learner_id)}</td><td className="border p-2">{learnerById.get(item.learner_id)?.grade ?? "—"}</td><td className="border p-2">{item.duty_title} ({item.duty_type === "prefect" ? "Prefect duty" : "Cleaning"})</td><td className="border p-2">{item.area_id ? areaById.get(item.area_id)?.name ?? "Area unavailable" : "—"}</td><td className="border p-2">{item.start_time ?? "—"}{item.end_time ? `–${item.end_time}` : ""}</td><td className="border p-2">{nameOf(item.supervisor_learner_id)}</td></tr>)}</tbody></table>
        <div className="mt-10 grid grid-cols-2 gap-12 text-sm"><p>Prepared by: ____________________</p><p>Approved by: ____________________</p></div>
      </div>
    </section>
  );
}
