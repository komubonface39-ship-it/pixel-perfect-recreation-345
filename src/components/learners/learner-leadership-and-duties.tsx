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

const LEADERSHIP_ROLES = [
  "School President", "Deputy School President", "School Captain", "Deputy School Captain",
  "Head Boy", "Head Girl", "Deputy Head Boy", "Deputy Head Girl",
  "Class Representative", "Class Prefect", "Deputy Class Prefect", "Senior Prefect",
  "Deputy Senior Prefect", "Games Captain", "Sports Captain", "House Captain",
  "Dining Hall Prefect", "Library Prefect", "Environment Prefect", "Health Prefect",
  "Discipline Prefect", "Other",
];

type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type Profile = { id: string; learner_id: string; leadership_role: string | null; denomination: string | null; notes: string | null };
type Duty = { id: string; learner_id: string; title: string; description: string | null; due_date: string | null; status: string };

export function LearnerLeadershipAndDuties() {
  const { school, canManage } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [role, setRole] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [denomination, setDenomination] = useState("");
  const [notes, setNotes] = useState("");
  const [dutyTitle, setDutyTitle] = useState("");
  const [dutyDescription, setDutyDescription] = useState("");
  const [dueDate, setDueDate] = useState("");

  const { data, isPending, error } = useQuery({
    queryKey: ["learner-leadership-admin", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [l, p, d, c] = await Promise.all([
        (supabase as any).from("learners").select("id,first_name,last_name,assessment_number,grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        (supabase as any).from("learner_admin_profiles").select("*").eq("school_id", sid!),
        (supabase as any).from("learner_assigned_duties").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        (supabase as any).from("club_memberships").select("id,learner_id,club_id,role,status,clubs(name)").eq("school_id", sid!).eq("status", "active"),
      ]);
      for (const r of [l, p, d, c]) if (r.error) throw r.error;
      return { learners: (l.data ?? []) as Learner[], profiles: (p.data ?? []) as Profile[], duties: (d.data ?? []) as Duty[], memberships: c.data ?? [] };
    },
  });
  const learnerMap = useMemo(() => new Map((data?.learners ?? []).map((l) => [l.id, l])), [data?.learners]);
  const profile = data?.profiles.find((p) => p.learner_id === learnerId);

  function refresh() { qc.invalidateQueries({ queryKey: ["learner-leadership-admin", sid] }); }
  function chooseLearner(id: string) {
    setLearnerId(id);
    const p = data?.profiles.find((x) => x.learner_id === id);
    setRole(p?.leadership_role ?? "");
    setCustomRole("");
    setDenomination(p?.denomination ?? "");
    setNotes(p?.notes ?? "");
  }

  async function saveProfile() {
    if (!sid || !learnerId) return;
    const leadershipRole = role === "Other" ? customRole.trim() : role;
    const payload = { school_id: sid, learner_id: learnerId, leadership_role: leadershipRole || null, denomination: denomination.trim() || null, notes: notes.trim() || null };
    const query = (supabase as any).from("learner_admin_profiles");
    const result = profile
      ? await query.update(payload).eq("id", profile.id).eq("school_id", sid)
      : await query.insert(payload);
    if (result.error) toast.error(result.error.message);
    else { toast.success("Learner administration details saved."); refresh(); }
  }

  async function addDuty() {
    if (!sid || !learnerId || !dutyTitle.trim()) return;
    const { error } = await (supabase as any).from("learner_assigned_duties").insert({
      school_id: sid, learner_id: learnerId, title: dutyTitle.trim(),
      description: dutyDescription.trim() || null, due_date: dueDate || null,
    });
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
  const selectedDuties = (data?.duties ?? []).filter((d) => d.learner_id === learnerId);
  const selectedMemberships = (data?.memberships ?? []).filter((m: any) => m.learner_id === learnerId);

  return (
    <section className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6">
      <PageHeader title="Learner Leadership & Participation" subtitle="Record learner leadership offices, denomination, club membership and assigned responsibilities." />
      <div className="max-w-xl space-y-2">
        <Label>Select learner</Label>
        <Select value={learnerId} onValueChange={chooseLearner}>
          <SelectTrigger><SelectValue placeholder="Choose a learner" /></SelectTrigger>
          <SelectContent>{(data?.learners ?? []).map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {isPending && <p className="text-sm text-muted-foreground">Loading learner administration records…</p>}
      {error && <p role="alert" className="text-sm text-destructive">Could not load learner administration records: {(error as Error).message}</p>}
      {!learnerId && !isPending && <EmptyState>Select a learner to manage their leadership, faith affiliation, clubs and duties.</EmptyState>}
      {learnerId && (
        <Tabs defaultValue="profile">
          <TabsList className="flex h-auto flex-wrap">
            <TabsTrigger value="profile">Leadership & denomination</TabsTrigger>
            <TabsTrigger value="clubs">Club membership</TabsTrigger>
            <TabsTrigger value="duties">Assigned duties</TabsTrigger>
          </TabsList>
          <TabsContent value="profile" className="max-w-2xl space-y-3 pt-3">
            <div className="space-y-1"><Label>Leadership role / office</Label>
              <Select value={role} onValueChange={setRole}><SelectTrigger><SelectValue placeholder="Select leadership role or leave blank" /></SelectTrigger><SelectContent>{LEADERSHIP_ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
            </div>
            {role === "Other" && <div className="space-y-1"><Label>Specify role</Label><Input value={customRole} onChange={(e) => setCustomRole(e.target.value)} placeholder="Enter leadership role" /></div>}
            <div className="space-y-1"><Label>Learner denomination / faith affiliation (optional)</Label><Input value={denomination} onChange={(e) => setDenomination(e.target.value)} placeholder="Enter denomination or faith affiliation" /><p className="text-xs text-muted-foreground">Optional free-text field. Leave blank where not provided.</p></div>
            <div className="space-y-1"><Label>Additional notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} /></div>
            <Button onClick={saveProfile}>Save learner details</Button>
          </TabsContent>
          <TabsContent value="clubs" className="space-y-2 pt-3">
            <h3 className="font-semibold">Active club memberships</h3>
            {selectedMemberships.length ? selectedMemberships.map((m: any) => <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><span className="font-medium">{m.clubs?.name ?? "Club"}</span><Badge variant="secondary">{m.role || "Member"}</Badge></div>) : <EmptyState>No active club memberships recorded. Manage membership in Clubs & Co-Curricular.</EmptyState>}
          </TabsContent>
          <TabsContent value="duties" className="space-y-3 pt-3">
            <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
              <div className="space-y-1"><Label>Duty / responsibility</Label><Input value={dutyTitle} onChange={(e) => setDutyTitle(e.target.value)} placeholder="e.g. Morning assembly coordination" /></div>
              <div className="space-y-1"><Label>Due date (optional)</Label><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
              <div className="space-y-1 sm:col-span-2"><Label>Instructions / details</Label><Textarea rows={2} value={dutyDescription} onChange={(e) => setDutyDescription(e.target.value)} /></div>
              <div className="sm:col-span-2"><Button onClick={addDuty} disabled={!dutyTitle.trim()}>Assign duty</Button></div>
            </div>
            <div className="space-y-2">
              {selectedDuties.map((d) => <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div className="min-w-0 flex-1"><p className="font-semibold">{d.title}</p>{d.description && <p className="text-muted-foreground">{d.description}</p>}<p className="text-xs text-muted-foreground">Due: {d.due_date ?? "Not set"}</p></div><Select value={d.status} onValueChange={(v) => updateDuty(d.id, v)}><SelectTrigger className="w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="assigned">Assigned</SelectItem><SelectItem value="in_progress">In progress</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select><Button size="sm" variant="ghost" onClick={() => removeDuty(d.id)}>Remove</Button></div>)}
              {!selectedDuties.length && <EmptyState>No duties assigned to this learner yet.</EmptyState>}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </section>
  );
}
