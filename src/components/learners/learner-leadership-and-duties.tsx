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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const STRUCTURES = [
  { value: "national_student_leadership", label: "National Student Leadership", roles: ["School President", "Deputy School President"] },
  { value: "school_executive", label: "School Executive Administration", roles: ["Prime Student Coordinator", "Secretary", "Deputy Secretary", "Treasurer", "Deputy Treasurer"] },
  { value: "class_government", label: "Class Government", roles: ["Class Governor", "Deputy Class Governor"] },
  { value: "class_representative", label: "Class Representatives", roles: ["Class Representative", "Deputy Class Representative"] },
  { value: "departmental_leadership", label: "Departmental Student Leaders", roles: ["Academic Affairs Leader", "Discipline Leader", "Sports Leader", "Environment Leader", "Welfare Leader", "Health Leader", "Dining Hall Leader", "Library Leader"] },
  { value: "custom", label: "Other School Leadership", roles: [] },
] as const;

type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type Profile = { id: string; learner_id: string; denomination: string | null; notes: string | null };
type Appointment = { id: string; learner_id: string; structure_type: string; role_title: string; appointment_method: string; class_at_appointment: string | null; school_year: string | null; term_start: string | null; term_end: string | null; status: string; notes: string | null };
type Duty = { id: string; learner_id: string; title: string; description: string | null; due_date: string | null; status: string };

export function LearnerLeadershipAndDuties() {
  const { school, canManage } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [structure, setStructure] = useState("class_government");
  const [role, setRole] = useState("Class Governor");
  const [customRole, setCustomRole] = useState("");
  const [appointmentMethod, setAppointmentMethod] = useState("elected");
  const [schoolYear, setSchoolYear] = useState(String(new Date().getFullYear()));
  const [termStart, setTermStart] = useState("");
  const [termEnd, setTermEnd] = useState("");
  const [appointmentNotes, setAppointmentNotes] = useState("");
  const [denomination, setDenomination] = useState("");
  const [notes, setNotes] = useState("");
  const [dutyTitle, setDutyTitle] = useState("");
  const [dutyDescription, setDutyDescription] = useState("");
  const [dueDate, setDueDate] = useState("");

  const { data, isPending, error } = useQuery({
    queryKey: ["learner-leadership-admin", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [l, p, a, d, c] = await Promise.all([
        (supabase as any).from("learners").select("id,first_name,last_name,assessment_number,grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        (supabase as any).from("learner_admin_profiles").select("*").eq("school_id", sid!),
        (supabase as any).from("learner_leadership_appointments").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        (supabase as any).from("learner_assigned_duties").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        (supabase as any).from("club_memberships").select("id,learner_id,club_id,role,status,clubs(name)").eq("school_id", sid!).eq("status", "active"),
      ]);
      for (const r of [l, p, a, d, c]) if (r.error) throw r.error;
      return { learners: (l.data ?? []) as Learner[], profiles: (p.data ?? []) as Profile[], appointments: (a.data ?? []) as Appointment[], duties: (d.data ?? []) as Duty[], memberships: c.data ?? [] };
    },
  });
  const profile = data?.profiles.find((p) => p.learner_id === learnerId);
  const selectedAppointments = (data?.appointments ?? []).filter((a) => a.learner_id === learnerId);
  const selectedDuties = (data?.duties ?? []).filter((d) => d.learner_id === learnerId);
  const selectedMemberships = (data?.memberships ?? []).filter((m: any) => m.learner_id === learnerId);
  const currentStructure = STRUCTURES.find((s) => s.value === structure);
  const availableRoles = currentStructure?.roles ?? [];
  const classAtAppointment = useMemo(() => data?.learners.find((l) => l.id === learnerId)?.grade ?? "", [data?.learners, learnerId]);

  function refresh() { qc.invalidateQueries({ queryKey: ["learner-leadership-admin", sid] }); }
  function chooseLearner(id: string) {
    setLearnerId(id);
    const p = data?.profiles.find((x) => x.learner_id === id);
    setDenomination(p?.denomination ?? "");
    setNotes(p?.notes ?? "");
  }
  function chooseStructure(value: string) {
    setStructure(value);
    const next = STRUCTURES.find((s) => s.value === value);
    setRole(next?.roles[0] ?? "Other");
    setCustomRole("");
  }

  async function saveProfile() {
    if (!sid || !learnerId) return;
    const payload = { school_id: sid, learner_id: learnerId, denomination: denomination.trim() || null, notes: notes.trim() || null };
    const query = (supabase as any).from("learner_admin_profiles");
    const result = profile ? await query.update(payload).eq("id", profile.id).eq("school_id", sid) : await query.insert(payload);
    if (result.error) toast.error(result.error.message);
    else { toast.success("Learner profile details saved."); refresh(); }
  }

  async function addAppointment() {
    if (!sid || !learnerId) return;
    const title = structure === "custom" ? customRole.trim() : role;
    if (!title) { toast.error("Enter or select a leadership position."); return; }
    const { error } = await (supabase as any).from("learner_leadership_appointments").insert({
      school_id: sid, learner_id: learnerId, structure_type: structure, role_title: title,
      appointment_method: appointmentMethod, class_at_appointment: classAtAppointment || null,
      school_year: schoolYear.trim() || null, term_start: termStart || null, term_end: termEnd || null,
      notes: appointmentNotes.trim() || null,
    });
    if (error) toast.error(error.message);
    else { setAppointmentNotes(""); toast.success("Leadership appointment recorded."); refresh(); }
  }
  async function updateAppointment(id: string, status: string) {
    const { error } = await (supabase as any).from("learner_leadership_appointments").update({ status }).eq("id", id).eq("school_id", sid);
    if (error) toast.error(error.message); else refresh();
  }
  async function removeAppointment(id: string) {
    const { error } = await (supabase as any).from("learner_leadership_appointments").delete().eq("id", id).eq("school_id", sid);
    if (error) toast.error(error.message); else refresh();
  }
  async function addDuty() {
    if (!sid || !learnerId || !dutyTitle.trim()) return;
    const { error } = await (supabase as any).from("learner_assigned_duties").insert({ school_id: sid, learner_id: learnerId, title: dutyTitle.trim(), description: dutyDescription.trim() || null, due_date: dueDate || null });
    if (error) toast.error(error.message);
    else { setDutyTitle(""); setDutyDescription(""); setDueDate(""); toast.success("Duty assigned."); refresh(); }
  }
  async function updateDuty(id: string, status: string) {
    const { error } = await (supabase as any).from("learner_assigned_duties").update({ status }).eq("id", id).eq("school_id", sid);
    if (error) toast.error(error.message); else refresh();
  }
  async function removeDuty(id: string) {
    const { error } = await (supabase as any).from("learner_assigned_duties").delete().eq("id", id).eq("school_id", sid);
    if (error) toast.error(error.message); else refresh();
  }

  if (!school || !canManage) return null;
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <PageHeader title="Learner Government & Leadership" subtitle="Manage the school student government, class governors, club participation and learner responsibilities." />
      <div className="max-w-xl space-y-2">
        <Label>Select learner</Label>
        <Select value={learnerId} onValueChange={chooseLearner}>
          <SelectTrigger><SelectValue placeholder="Choose a learner" /></SelectTrigger>
          <SelectContent>{(data?.learners ?? []).map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {isPending && <p className="text-sm text-muted-foreground">Loading learner government records…</p>}
      {error && <p role="alert" className="text-sm text-destructive">Could not load learner government records: {(error as Error).message}</p>}
      {!learnerId && !isPending && <EmptyState>Select a learner to manage their leadership appointments, clubs and assigned duties.</EmptyState>}
      {learnerId && (
        <Tabs defaultValue="government">
          <TabsList className="flex h-auto flex-wrap">
            <TabsTrigger value="government">Government & leadership</TabsTrigger>
            <TabsTrigger value="clubs">Clubs & societies</TabsTrigger>
            <TabsTrigger value="duties">Assigned duties</TabsTrigger>
            <TabsTrigger value="profile">Denomination & notes</TabsTrigger>
          </TabsList>
          <TabsContent value="government" className="space-y-4 pt-3">
            <div className="rounded-xl border p-3 sm:p-4">
              <h3 className="mb-3 font-semibold">Record leadership appointment</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>Government structure</Label><Select value={structure} onValueChange={chooseStructure}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{STRUCTURES.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label>Position</Label>{structure === "custom" ? <Input value={customRole} onChange={(e) => setCustomRole(e.target.value)} placeholder="Enter school-defined position" /> : <Select value={role} onValueChange={setRole}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{availableRoles.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>}</div>
                <div className="space-y-1"><Label>Appointment method</Label><Select value={appointmentMethod} onValueChange={setAppointmentMethod}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="elected">Elected</SelectItem><SelectItem value="appointed">Appointed</SelectItem></SelectContent></Select></div>
                <div className="space-y-1"><Label>School year</Label><Input value={schoolYear} onChange={(e) => setSchoolYear(e.target.value)} placeholder="e.g. 2027" /></div>
                <div className="space-y-1"><Label>Term starts</Label><Input type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} /></div>
                <div className="space-y-1"><Label>Term ends</Label><Input type="date" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></div>
                <div className="space-y-1 sm:col-span-2"><Label>Appointment notes</Label><Textarea rows={2} value={appointmentNotes} onChange={(e) => setAppointmentNotes(e.target.value)} placeholder="Optional details" /></div>
                <div className="sm:col-span-2"><Button onClick={addAppointment}>Save leadership appointment</Button></div>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Class Governor and Deputy Class Governor appointments automatically record the learner’s current class at appointment.</p>
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold">Leadership history</h3>
              {selectedAppointments.map((a) => <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div className="min-w-0 flex-1"><p className="font-semibold">{a.role_title}</p><p className="text-muted-foreground">{STRUCTURES.find((s) => s.value === a.structure_type)?.label ?? "School leadership"} · {a.class_at_appointment ? `Class ${a.class_at_appointment}` : "School-wide"} · {a.school_year ?? "Year not set"}</p><p className="text-xs text-muted-foreground">{a.appointment_method === "elected" ? "Elected" : "Appointed"} · {a.term_start ?? "Start not set"} to {a.term_end ?? "End not set"}</p>{a.notes && <p className="mt-1 text-muted-foreground">{a.notes}</p>}</div><div className="flex items-center gap-2"><Badge variant={a.status === "active" ? "default" : "secondary"}>{a.status}</Badge><Select value={a.status} onValueChange={(v) => updateAppointment(a.id, v)}><SelectTrigger className="w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="removed">Removed</SelectItem></SelectContent></Select><Button size="sm" variant="ghost" onClick={() => removeAppointment(a.id)}>Delete</Button></div></div>)}
              {!selectedAppointments.length && <EmptyState>No leadership appointments recorded for this learner.</EmptyState>}
            </div>
          </TabsContent>
          <TabsContent value="clubs" className="space-y-2 pt-3">
            <h3 className="font-semibold">Active club and society memberships</h3>
            {selectedMemberships.length ? selectedMemberships.map((m: any) => <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><span className="font-medium">{m.clubs?.name ?? "Club"}</span><Badge variant="secondary">{m.role || "Member"}</Badge></div>) : <EmptyState>No active club memberships recorded. Add or manage memberships in Clubs & Co-Curricular.</EmptyState>}
            <p className="text-xs text-muted-foreground">Club positions are separate from school and class government appointments. A learner may belong to multiple clubs.</p>
          </TabsContent>
          <TabsContent value="duties" className="space-y-3 pt-3">
            <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
              <div className="space-y-1"><Label>Duty / responsibility</Label><Input value={dutyTitle} onChange={(e) => setDutyTitle(e.target.value)} placeholder="e.g. Coordinate class assembly" /></div>
              <div className="space-y-1"><Label>Due date (optional)</Label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
              <div className="space-y-1 sm:col-span-2"><Label>Instructions / details</Label><Textarea rows={2} value={dutyDescription} onChange={(e) => setDutyDescription(e.target.value)} /></div>
              <div className="sm:col-span-2"><Button onClick={addDuty} disabled={!dutyTitle.trim()}>Assign duty</Button></div>
            </div>
            <div className="space-y-2">{selectedDuties.map((d) => <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div className="min-w-0 flex-1"><p className="font-semibold">{d.title}</p>{d.description && <p className="text-muted-foreground">{d.description}</p>}<p className="text-xs text-muted-foreground">Due: {d.due_date ?? "Not set"}</p></div><Select value={d.status} onValueChange={(v) => updateDuty(d.id, v)}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="assigned">Assigned</SelectItem><SelectItem value="in_progress">In progress</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select><Button size="sm" variant="ghost" onClick={() => removeDuty(d.id)}>Remove</Button></div>)}{!selectedDuties.length && <EmptyState>No duties assigned to this learner yet.</EmptyState>}</div>
          </TabsContent>
          <TabsContent value="profile" className="max-w-2xl space-y-3 pt-3">
            <div className="space-y-1"><Label>Learner denomination / faith affiliation (optional)</Label><Input value={denomination} onChange={(e) => setDenomination(e.target.value)} placeholder="Enter denomination or faith affiliation" /><p className="text-xs text-muted-foreground">Optional sensitive personal information. Only authorised school managers can access this field. Leave blank if it is not needed.</p></div>
            <div className="space-y-1"><Label>Additional notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} /></div>
            <Button onClick={saveProfile}>Save learner profile</Button>
          </TabsContent>
        </Tabs>
      )}
    </section>
  );
}
