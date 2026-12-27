import { ReportLetterhead } from "@/components/report-letterhead";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, Trash2, Check, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import {
  COMPETITION_LEVELS, LEVEL_LABELS, AGE_GROUPS, GENDER_CATEGORIES, GENDER_LABELS,
  eligibilityConflicts, resultLabel,
} from "@/lib/sports";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/sports")({
  head: () => ({ meta: [{ title: brandTitle("Sports & Competitions") }, { name: "description", content: "Register sports, teams, events and fixtures; record results and generate school sports reports." }, { property: "og:title", content: brandTitle("Sports & Competitions") }, { property: "og:description", content: "Register sports, teams, events and fixtures; record results and generate school sports reports." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Sports,
});

type Sport = { id: string; name: string; sport_type: string; active: boolean };
type Team = { id: string; sport_id: string; name: string; age_group: string; gender_category: string; coach_id: string | null; active: boolean };
type Event = { id: string; name: string; sport_id: string; level: string; venue: string | null; start_date: string | null; end_date: string | null; age_group: string; gender_category: string; eligible_grades: string[] };
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string; gender: string; date_of_birth: string | null };
type CalendarEvent = { id: string; title: string; start_date: string; end_date: string; teaching_effect: string };

function Sports() {
  const { school, canManage, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();

  const { data: base } = useQuery({
    queryKey: ["sports-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [s, t, e, l, te, calendar] = await Promise.all([
        supabase.from("sports").select("*").eq("school_id", sid!).order("name"),
        supabase.from("sport_teams").select("*").eq("school_id", sid!).order("name"),
        supabase.from("competition_events").select("*").eq("school_id", sid!).order("start_date", { ascending: false }),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade, gender, date_of_birth").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
        supabase.from("school_calendar_events").select("id, title, start_date, end_date, teaching_effect").eq("school_id", sid!).order("start_date"),
      ]);
      if (calendar.error) throw calendar.error;
      return {
        sports: (s.data ?? []) as Sport[],
        teams: (t.data ?? []) as Team[],
        events: (e.data ?? []) as Event[],
        learners: (l.data ?? []) as Learner[],
        teachers: te.data ?? [],
        calendarEvents: (calendar.data ?? []) as CalendarEvent[],
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["sports-base", sid] });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const sportName = new Map((base?.sports ?? []).map((s) => [s.id, s.name]));
  const teamName = new Map((base?.teams ?? []).map((t) => [t.id, t.name]));

  return (
    <>
      <PageHeader title="Sports & Competitions" subtitle="Sports, teams, training, events, registrations and results — all private to your school." />
      <Tabs defaultValue="sports">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="sports">Sports & Teams</TabsTrigger>
          <TabsTrigger value="training">Training</TabsTrigger>
          <TabsTrigger value="events">Events & Fixtures</TabsTrigger>
          <TabsTrigger value="registrations">Registrations</TabsTrigger>
          <TabsTrigger value="results">Results & Incidents</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="sports">
          <SportsTeamsTab sid={sid!} sports={base?.sports ?? []} teams={base?.teams ?? []} teachers={base?.teachers ?? []} canManage={canManage} refresh={refresh} />
        </TabsContent>
        <TabsContent value="training">
          <TrainingTab sid={sid!} teams={base?.teams ?? []} sportName={sportName} />
        </TabsContent>
        <TabsContent value="events">
          <EventsTab sid={sid!} sports={base?.sports ?? []} events={base?.events ?? []} calendarEvents={base?.calendarEvents ?? []} sportName={sportName} canManage={canManage} refresh={refresh} />
        </TabsContent>
        <TabsContent value="registrations">
          <RegistrationsTab sid={sid!} userId={userId} schoolName={school.name} events={base?.events ?? []} teams={base?.teams ?? []} learners={base?.learners ?? []} sportName={sportName} canManage={canManage} />
        </TabsContent>
        <TabsContent value="results">
          <ResultsTab sid={sid!} userId={userId} events={base?.events ?? []} teams={base?.teams ?? []} sportName={sportName} teamName={teamName} canManage={canManage} />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab sid={sid!} schoolName={school.name} sports={base?.sports ?? []} teams={base?.teams ?? []} events={base?.events ?? []} sportName={sportName} teamName={teamName} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ---------------- Sports & Teams ----------------

function SportsTeamsTab({ sid, sports, teams, teachers, canManage, refresh }: { sid: string; sports: Sport[]; teams: Team[]; teachers: { id: string; first_name: string; last_name: string }[]; canManage: boolean; refresh: () => void }) {
  const [sport, setSport] = useState({ name: "", sport_type: "team" });
  const [team, setTeam] = useState({ name: "", sport_id: "", age_group: "Open", gender_category: "mixed", coach_id: "" });
  const coachName = new Map(teachers.map((t) => [t.id, `${t.first_name} ${t.last_name}`]));

  async function addSport() {
    if (!sport.name.trim()) return;
    const { error } = await supabase.from("sports").insert({ school_id: sid, name: sport.name.trim(), sport_type: sport.sport_type });
    if (error) toast.error(error.message);
    else { setSport({ name: "", sport_type: "team" }); refresh(); }
  }
  async function addTeam() {
    if (!team.name.trim() || !team.sport_id) return;
    const { error } = await supabase.from("sport_teams").insert({ school_id: sid, name: team.name.trim(), sport_id: team.sport_id, age_group: team.age_group, gender_category: team.gender_category, coach_id: team.coach_id || null });
    if (error) toast.error(error.message);
    else { setTeam({ name: "", sport_id: "", age_group: "Open", gender_category: "mixed", coach_id: "" }); refresh(); }
  }
  async function removeSport(id: string) {
    const { error } = await supabase.from("sports").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }
  async function removeTeam(id: string) {
    const { error } = await supabase.from("sport_teams").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  const sportName = new Map(sports.map((s) => [s.id, s.name]));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Sports ({sports.length})</h2>
        <div className="space-y-2 text-sm">
          {sports.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border p-2">
              <span>{s.name} <Badge variant="secondary" className="ml-1">{s.sport_type}</Badge></span>
              {canManage && <Button variant="ghost" size="icon" aria-label={`Delete ${s.name}`} onClick={() => removeSport(s.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
            </div>
          ))}
          {!sports.length && <p className="text-muted-foreground">No sports yet.</p>}
        </div>
        <div className="flex gap-2 border-t pt-3">
          <Input placeholder="Sport name (e.g. Football, Athletics)" value={sport.name} onChange={(e) => setSport((s) => ({ ...s, name: e.target.value }))} />
          <Select value={sport.sport_type} onValueChange={(v) => setSport((s) => ({ ...s, sport_type: v }))}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="team">Team</SelectItem><SelectItem value="individual">Individual</SelectItem></SelectContent>
          </Select>
          <Button onClick={addSport} disabled={!sport.name.trim()}><Plus className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Teams ({teams.length})</h2>
        <div className="space-y-2 text-sm">
          {teams.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-lg border p-2">
              <span>
                {t.name} <span className="text-muted-foreground">· {sportName.get(t.sport_id)} · {t.age_group} · {GENDER_LABELS[t.gender_category as keyof typeof GENDER_LABELS] ?? t.gender_category}</span>
                {t.coach_id && <span className="block text-xs text-muted-foreground">Coach: {coachName.get(t.coach_id)}</span>}
              </span>
              {canManage && <Button variant="ghost" size="icon" aria-label={`Delete ${t.name}`} onClick={() => removeTeam(t.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
            </div>
          ))}
          {!teams.length && <p className="text-muted-foreground">No teams yet.</p>}
        </div>
        <div className="space-y-2 border-t pt-3">
          <div className="flex flex-wrap gap-2">
            <Input className="w-40" placeholder="Team name" value={team.name} onChange={(e) => setTeam((t) => ({ ...t, name: e.target.value }))} />
            <Select value={team.sport_id} onValueChange={(v) => setTeam((t) => ({ ...t, sport_id: v }))}>
              <SelectTrigger className="w-36"><SelectValue placeholder="Sport" /></SelectTrigger>
              <SelectContent>{sports.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={team.age_group} onValueChange={(v) => setTeam((t) => ({ ...t, age_group: v }))}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>{AGE_GROUPS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={team.gender_category} onValueChange={(v) => setTeam((t) => ({ ...t, gender_category: v }))}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>{GENDER_CATEGORIES.map((g) => <SelectItem key={g} value={g}>{GENDER_LABELS[g]}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={team.coach_id} onValueChange={(v) => setTeam((t) => ({ ...t, coach_id: v }))}>
              <SelectTrigger className="w-40"><SelectValue placeholder="Coach (optional)" /></SelectTrigger>
              <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button onClick={addTeam} disabled={!team.name.trim() || !team.sport_id}><Plus className="mr-2 h-4 w-4" />Add team</Button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Training ----------------

function TrainingTab({ sid, teams, sportName }: { sid: string; teams: Team[]; sportName: Map<string, string> }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState({ team_id: "", activity_date: "", activity: "", notes: "" });
  const { data: activities } = useQuery({
    queryKey: ["training", sid],
    queryFn: async () => {
      const { data, error } = await supabase.from("training_activities").select("*").eq("school_id", sid).order("activity_date", { ascending: false }).limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
  const teamName = new Map(teams.map((t) => [t.id, t.name]));

  async function add() {
    if (!draft.team_id || !draft.activity_date || !draft.activity.trim()) return;
    const { error } = await supabase.from("training_activities").insert({ school_id: sid, team_id: draft.team_id, activity_date: draft.activity_date, activity: draft.activity.trim(), notes: draft.notes.trim() || null });
    if (error) toast.error(error.message);
    else { setDraft({ team_id: "", activity_date: "", activity: "", notes: "" }); qc.invalidateQueries({ queryKey: ["training", sid] }); }
  }

  return (
    <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
      <div className="space-y-2 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Recent training activities</h2>
        {!activities?.length ? <p className="text-sm text-muted-foreground">No training recorded yet.</p> : activities.map((a) => (
          <div key={a.id} className="rounded-lg border p-2 text-sm">
            <p className="font-medium">{a.activity}</p>
            <p className="text-xs text-muted-foreground">{teamName.get(a.team_id)} ({sportName.get(teams.find((t) => t.id === a.team_id)?.sport_id ?? "")}) · {a.activity_date}</p>
            {a.notes && <p className="mt-1 text-xs text-muted-foreground">{a.notes}</p>}
          </div>
        ))}
      </div>
      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Record training</h2>
        <Select value={draft.team_id} onValueChange={(v) => setDraft((d) => ({ ...d, team_id: v }))}>
          <SelectTrigger><SelectValue placeholder="Team" /></SelectTrigger>
          <SelectContent>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="date" value={draft.activity_date} onChange={(e) => setDraft((d) => ({ ...d, activity_date: e.target.value }))} />
        <Input placeholder="Activity (e.g. Fitness drills, friendly match)" value={draft.activity} onChange={(e) => setDraft((d) => ({ ...d, activity: e.target.value }))} />
        <Textarea rows={2} placeholder="Notes (optional)" value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
        <Button onClick={add} disabled={!draft.team_id || !draft.activity_date || !draft.activity.trim()}>Save activity</Button>
      </div>
    </div>
  );
}

// ---------------- Events & Fixtures ----------------

function EventsTab({ sid, sports, events, calendarEvents, sportName, canManage, refresh }: { sid: string; sports: Sport[]; events: Event[]; calendarEvents: CalendarEvent[]; sportName: Map<string, string>; canManage: boolean; refresh: () => void }) {
  const [draft, setDraft] = useState({ name: "", sport_id: "", level: "school", venue: "", start_date: "", end_date: "", age_group: "Open", gender_category: "mixed", grades: [] as string[] });
  const dateConflicts = calendarEvents.filter((event) => draft.start_date && draft.end_date && event.start_date <= draft.end_date && event.end_date >= draft.start_date && event.teaching_effect !== "no_block");

  async function add() {
    if (!draft.name.trim() || !draft.sport_id) return;
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) { toast.error("End date cannot be before the start date."); return; }
    const { error } = await supabase.from("competition_events").insert({
      school_id: sid, name: draft.name.trim(), sport_id: draft.sport_id, level: draft.level,
      venue: draft.venue.trim() || null, start_date: draft.start_date || null, end_date: draft.end_date || null,
      age_group: draft.age_group, gender_category: draft.gender_category, eligible_grades: draft.grades,
    });
    if (error) toast.error(error.message);
    else { setDraft({ name: "", sport_id: "", level: "school", venue: "", start_date: "", end_date: "", age_group: "Open", gender_category: "mixed", grades: [] }); refresh(); }
  }
  async function remove(id: string) {
    const { error } = await supabase.from("competition_events").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-semibold">Events & fixtures ({events.length})</h2>
        {!events.length ? <EmptyState>No events yet.</EmptyState> : events.map((e) => (
          <div key={e.id} className="flex items-start justify-between rounded-xl border bg-card p-3 text-sm">
            <div>
              <p className="font-medium">{e.name}</p>
              <p className="text-xs text-muted-foreground">
                {sportName.get(e.sport_id)} · {LEVEL_LABELS[e.level as keyof typeof LEVEL_LABELS] ?? e.level} level
                {e.venue ? ` · ${e.venue}` : ""}{e.start_date ? ` · ${e.start_date}${e.end_date && e.end_date !== e.start_date ? ` → ${e.end_date}` : ""}` : ""}
              </p>
              <div className="mt-1 flex gap-1">
                <Badge variant="secondary">{e.age_group}</Badge>
                <Badge variant="secondary">{GENDER_LABELS[e.gender_category as keyof typeof GENDER_LABELS] ?? e.gender_category}</Badge>
                {!!e.eligible_grades.length && <Badge variant="outline">{e.eligible_grades.join(", ")}</Badge>}
              </div>
            </div>
            {canManage && <Button variant="ghost" size="icon" aria-label={`Delete ${e.name}`} onClick={() => remove(e.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
          </div>
        ))}
      </div>
      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Add event / fixture</h2>
        <Input placeholder="Event name (e.g. Term 1 Zonal Athletics)" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
        <div className="flex flex-wrap gap-2">
          <Select value={draft.sport_id} onValueChange={(v) => setDraft((d) => ({ ...d, sport_id: v }))}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Sport" /></SelectTrigger>
            <SelectContent>{sports.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={draft.level} onValueChange={(v) => setDraft((d) => ({ ...d, level: v }))}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>{COMPETITION_LEVELS.map((l) => <SelectItem key={l} value={l}>{LEVEL_LABELS[l]}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={draft.age_group} onValueChange={(v) => setDraft((d) => ({ ...d, age_group: v }))}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{AGE_GROUPS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={draft.gender_category} onValueChange={(v) => setDraft((d) => ({ ...d, gender_category: v }))}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>{GENDER_CATEGORIES.map((g) => <SelectItem key={g} value={g}>{GENDER_LABELS[g]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Input placeholder="Venue" value={draft.venue} onChange={(e) => setDraft((d) => ({ ...d, venue: e.target.value }))} />
        <div className="flex items-center gap-2 text-sm">
          <Input type="date" className="w-40" value={draft.start_date} onChange={(e) => setDraft((d) => ({ ...d, start_date: e.target.value }))} />
          <span>to</span>
          <Input type="date" className="w-40" value={draft.end_date} onChange={(e) => setDraft((d) => ({ ...d, end_date: e.target.value }))} />
        </div>
        {dateConflicts.length > 0 && <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><p className="font-medium">Check the academic calendar before scheduling this fixture.</p><ul className="mt-1 list-disc pl-5">{dateConflicts.map((event) => <li key={event.id}>{event.title}: {event.start_date} to {event.end_date} ({event.teaching_effect.replaceAll("_", " ")})</li>)}</ul><p className="mt-1 text-xs text-muted-foreground">Warning only; your fixture dates will not be changed automatically.</p></div>}
        <div>
          <p className="mb-1 text-sm font-medium">Eligible grades (none selected = all grades)</p>
          <div className="grid grid-cols-4 gap-1 text-xs">
            {GRADES.map((g) => (
              <label key={g} className="flex items-center gap-1">
                <input type="checkbox" checked={draft.grades.includes(g)} onChange={(e) => setDraft((d) => ({ ...d, grades: e.target.checked ? [...d.grades, g] : d.grades.filter((x) => x !== g) }))} />
                {g}
              </label>
            ))}
          </div>
        </div>
        <Button onClick={add} disabled={!draft.name.trim() || !draft.sport_id}><Plus className="mr-2 h-4 w-4" />Add event</Button>
      </div>
    </div>
  );
}

// ---------------- Registrations ----------------

function RegistrationsTab({ sid, userId, schoolName, events, teams, learners, sportName, canManage }: {
  sid: string; userId: string; schoolName: string; events: Event[]; teams: Team[]; learners: Learner[];
  sportName: Map<string, string>; canManage: boolean;
}) {
  const qc = useQueryClient();
  const [eventId, setEventId] = useState("");
  const [learnerId, setLearnerId] = useState("");
  const [teamId, setTeamId] = useState("");
  const event = events.find((e) => e.id === eventId);
  const eventTeams = teams.filter((t) => t.sport_id === event?.sport_id);

  const { data: regs } = useQuery({
    queryKey: ["registrations", eventId],
    enabled: !!eventId,
    queryFn: async () => {
      const { data, error } = await supabase.from("event_registrations").select("*").eq("event_id", eventId).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["registrations", eventId] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function register() {
    const learner = learners.find((l) => l.id === learnerId);
    if (!event || !learner) return;
    const conflicts = eligibilityConflicts(learner, event);
    const { error } = await supabase.from("event_registrations").insert({
      school_id: sid, event_id: event.id, learner_id: learner.id, team_id: teamId || null,
      assessment_number: learner.assessment_number, grade: learner.grade, represented_school: schoolName,
      status: conflicts.length ? "flagged" : "registered",
      eligibility_note: conflicts.length ? conflicts.join(" ") : null,
      registered_by: userId,
    });
    if (error) {
      toast.error(error.code === "23505" ? "This learner is already registered for this event." : error.message);
    } else {
      if (conflicts.length) toast.warning(`Registered with eligibility concerns — flagged for review: ${conflicts.join(" ")}`);
      else toast.success("Learner registered.");
      setLearnerId(""); setTeamId("");
      refresh();
    }
  }

  async function setStatus(id: string, status: "approved" | "rejected") {
    const { error } = await supabase.from("event_registrations").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  const flagged = (regs ?? []).filter((r) => r.status === "flagged");
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <Select value={eventId} onValueChange={setEventId}>
          <SelectTrigger className="w-full max-w-md"><SelectValue placeholder="Choose an event" /></SelectTrigger>
          <SelectContent>{events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name} · {sportName.get(e.sport_id)}</SelectItem>)}</SelectContent>
        </Select>
        {!event ? <EmptyState>Choose an event to register learners.</EmptyState> : (
          <>
            <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3">
              <Select value={learnerId} onValueChange={setLearnerId}>
                <SelectTrigger className="w-64"><SelectValue placeholder="Learner" /></SelectTrigger>
                <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={teamId} onValueChange={setTeamId}>
                <SelectTrigger className="w-44"><SelectValue placeholder="Team (optional)" /></SelectTrigger>
                <SelectContent>{eventTeams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
              </Select>
              <Button onClick={register} disabled={!learnerId}>Register</Button>
            </div>
            <p className="text-xs text-muted-foreground">Each learner is identified by their permanent Assessment Number and the school they represent at this event. Eligibility concerns (age group, category, grade) are flagged for review instead of silently blocking.</p>
            <div className="space-y-2">
              {(regs ?? []).map((r) => (
                <div key={r.id} className="rounded-xl border bg-card p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{learnerName.get(r.learner_id) ?? "Former learner"} <span className="text-xs text-muted-foreground">· {r.assessment_number} · {r.grade} · {r.represented_school}</span></p>
                    <Badge variant={r.status === "flagged" ? "destructive" : r.status === "rejected" ? "outline" : "secondary"}>{r.status}</Badge>
                  </div>
                  {r.eligibility_note && <p className="mt-1 text-xs text-destructive">{r.eligibility_note}</p>}
                  {r.status === "flagged" && canManage && (
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setStatus(r.id, "approved")}><Check className="mr-1 h-3 w-3" />Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => setStatus(r.id, "rejected")}><X className="mr-1 h-3 w-3" />Reject</Button>
                    </div>
                  )}
                </div>
              ))}
              {!!regs && !regs.length && <EmptyState>No registrations yet for this event.</EmptyState>}
            </div>
          </>
        )}
      </div>
      <div>
        {!!flagged.length && (
          <div className="rounded-xl border border-destructive/40 bg-card p-4 text-sm">
            <h3 className="font-semibold text-destructive">{flagged.length} registration{flagged.length === 1 ? "" : "s"} flagged for eligibility review</h3>
            <p className="mt-1 text-muted-foreground">Only school management can approve or reject flagged registrations.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Results & Incidents ----------------

function ResultsTab({ sid, userId, events, teams, sportName, teamName, canManage }: {
  sid: string; userId: string; events: Event[]; teams: Team[]; sportName: Map<string, string>; teamName: Map<string, string>; canManage: boolean;
}) {
  const qc = useQueryClient();
  const [eventId, setEventId] = useState("");
  const [result, setResult] = useState({ kind: "learner", refId: "", position: "", score: "", medal: "", achievement: "", participated: true });
  const [incident, setIncident] = useState({ learner_id: "", incident: "", action_taken: "" });

  const { data } = useQuery({
    queryKey: ["event-results", eventId],
    enabled: !!eventId,
    queryFn: async () => {
      const [r, i, reg] = await Promise.all([
        supabase.from("event_results").select("*").eq("event_id", eventId),
        supabase.from("disciplinary_incidents").select("*").eq("event_id", eventId).order("created_at", { ascending: false }),
        supabase.from("event_registrations").select("learner_id, assessment_number, status").eq("event_id", eventId),
      ]);
      const ids = [...new Set((reg.data ?? []).map((x) => x.learner_id))];
      const { data: learnerRows } = ids.length
        ? await supabase.from("learners").select("id, first_name, last_name").in("id", ids)
        : { data: [] as { id: string; first_name: string; last_name: string }[] };
      return { results: r.data ?? [], incidents: i.data ?? [], registrations: reg.data ?? [], learners: learnerRows ?? [] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["event-results", eventId] });
  const learnerName = new Map((data?.learners ?? []).map((l) => [l.id, `${l.first_name} ${l.last_name}`]));
  const registeredLearners = (data?.registrations ?? []).filter((r) => r.status !== "rejected");

  async function addResult() {
    if (!eventId || !result.refId) return;
    const { error } = await supabase.from("event_results").insert({
      school_id: sid, event_id: eventId,
      learner_id: result.kind === "learner" ? result.refId : null,
      team_id: result.kind === "team" ? result.refId : null,
      position: result.position ? Number(result.position) : null,
      score: result.score.trim() || null,
      medal: result.medal || null,
      participated: result.participated,
      achievement: result.achievement.trim() || null,
    });
    if (error) toast.error(error.message);
    else { setResult({ kind: "learner", refId: "", position: "", score: "", medal: "", achievement: "", participated: true }); refresh(); }
  }
  async function removeResult(id: string) {
    const { error } = await supabase.from("event_results").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }
  async function addIncident() {
    if (!eventId || !incident.learner_id || !incident.incident.trim()) return;
    const { error } = await supabase.from("disciplinary_incidents").insert({
      school_id: sid, event_id: eventId, learner_id: incident.learner_id,
      incident: incident.incident.trim(), action_taken: incident.action_taken.trim() || null, recorded_by: userId,
    });
    if (error) toast.error(error.message);
    else { setIncident({ learner_id: "", incident: "", action_taken: "" }); toast.success("Incident recorded — pending approval."); refresh(); }
  }
  async function approveIncident(id: string) {
    const { error } = await supabase.from("disciplinary_incidents").update({ status: "approved", approved_by: userId, approved_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="space-y-4">
      <Select value={eventId} onValueChange={setEventId}>
        <SelectTrigger className="w-full max-w-md"><SelectValue placeholder="Choose an event" /></SelectTrigger>
        <SelectContent>{events.map((e) => <SelectItem key={e.id} value={e.id}>{e.name} · {sportName.get(e.sport_id)}</SelectItem>)}</SelectContent>
      </Select>
      {!eventId ? <EmptyState>Choose an event to record results and incidents.</EmptyState> : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <h2 className="font-semibold">Results</h2>
            {(data?.results ?? []).map((r) => (
              <div key={r.id} className="flex items-start justify-between rounded-xl border bg-card p-3 text-sm">
                <div>
                  <p className="font-medium">{r.learner_id ? learnerName.get(r.learner_id) ?? "Learner" : `Team: ${teamName.get(r.team_id!) ?? ""}`} — {resultLabel(r)}</p>
                  <p className="text-xs text-muted-foreground">{[r.score && `Score: ${r.score}`, r.achievement, !r.participated && "Did not participate"].filter(Boolean).join(" · ")}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label="Delete result" onClick={() => removeResult(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            ))}
            <div className="space-y-2 rounded-xl border bg-card p-3">
              <h3 className="text-sm font-semibold">Add result</h3>
              <div className="flex flex-wrap gap-2">
                <Select value={result.kind} onValueChange={(v) => setResult((r) => ({ ...r, kind: v, refId: "" }))}>
                  <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="learner">Individual</SelectItem><SelectItem value="team">Team</SelectItem></SelectContent>
                </Select>
                {result.kind === "learner" ? (
                  <Select value={result.refId} onValueChange={(v) => setResult((r) => ({ ...r, refId: v }))}>
                    <SelectTrigger className="w-56"><SelectValue placeholder="Registered learner" /></SelectTrigger>
                    <SelectContent>{registeredLearners.map((r) => <SelectItem key={r.learner_id} value={r.learner_id}>{learnerName.get(r.learner_id) ?? r.assessment_number}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Select value={result.refId} onValueChange={(v) => setResult((r) => ({ ...r, refId: v }))}>
                    <SelectTrigger className="w-56"><SelectValue placeholder="Team" /></SelectTrigger>
                    <SelectContent>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                <Input className="w-24" placeholder="Position" value={result.position} onChange={(e) => setResult((r) => ({ ...r, position: e.target.value }))} />
                <Select value={result.medal} onValueChange={(v) => setResult((r) => ({ ...r, medal: v === "none" ? "" : v }))}>
                  <SelectTrigger className="w-28"><SelectValue placeholder="Medal" /></SelectTrigger>
                  <SelectContent><SelectItem value="none">No medal</SelectItem><SelectItem value="gold">Gold</SelectItem><SelectItem value="silver">Silver</SelectItem><SelectItem value="bronze">Bronze</SelectItem></SelectContent>
                </Select>
              </div>
              <Input placeholder="Score / time (optional)" value={result.score} onChange={(e) => setResult((r) => ({ ...r, score: e.target.value }))} />
              <Input placeholder="Achievement note (optional)" value={result.achievement} onChange={(e) => setResult((r) => ({ ...r, achievement: e.target.value }))} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={result.participated} onChange={(e) => setResult((r) => ({ ...r, participated: e.target.checked }))} /> Participated
              </label>
              <Button onClick={addResult} disabled={!result.refId}>Save result</Button>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold">Disciplinary incidents</h2>
            {(data?.incidents ?? []).map((i) => (
              <div key={i.id} className="rounded-xl border bg-card p-3 text-sm">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{learnerName.get(i.learner_id) ?? "Learner"}</p>
                  <Badge variant={i.status === "approved" ? "secondary" : "outline"}>{i.status}</Badge>
                </div>
                <p className="mt-1">{i.incident}</p>
                {i.action_taken && <p className="mt-1 text-xs text-muted-foreground">Action: {i.action_taken}</p>}
                {i.status === "pending" && canManage && <Button size="sm" variant="outline" className="mt-2" onClick={() => approveIncident(i.id)}><Check className="mr-1 h-3 w-3" />Approve</Button>}
              </div>
            ))}
            <div className="space-y-2 rounded-xl border bg-card p-3">
              <h3 className="text-sm font-semibold">Record incident (visible after management approval)</h3>
              <Select value={incident.learner_id} onValueChange={(v) => setIncident((i) => ({ ...i, learner_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Registered learner" /></SelectTrigger>
                <SelectContent>{registeredLearners.map((r) => <SelectItem key={r.learner_id} value={r.learner_id}>{learnerName.get(r.learner_id) ?? r.assessment_number}</SelectItem>)}</SelectContent>
              </Select>
              <Textarea rows={2} placeholder="What happened?" value={incident.incident} onChange={(e) => setIncident((i) => ({ ...i, incident: e.target.value }))} />
              <Input placeholder="Action taken (optional)" value={incident.action_taken} onChange={(e) => setIncident((i) => ({ ...i, action_taken: e.target.value }))} />
              <Button onClick={addIncident} disabled={!incident.learner_id || !incident.incident.trim()}>Record incident</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Reports ----------------

function ReportsTab({ sid, schoolName, sports, teams, events, sportName, teamName }: {
  sid: string; schoolName: string; sports: Sport[]; teams: Team[]; events: Event[]; sportName: Map<string, string>; teamName: Map<string, string>;
}) {
  const [report, setReport] = useState("schedule");
  const [teamId, setTeamId] = useState("");

  const { data } = useQuery({
    queryKey: ["sports-report", sid],
    queryFn: async () => {
      const [reg, res] = await Promise.all([
        supabase.from("event_registrations").select("*").eq("school_id", sid),
        supabase.from("event_results").select("*").eq("school_id", sid),
      ]);
      const learnerIds = [...new Set((reg.data ?? []).map((r) => r.learner_id))];
      const { data: learnerRows } = learnerIds.length
        ? await supabase.from("learners").select("id, first_name, last_name").in("id", learnerIds)
        : { data: [] as { id: string; first_name: string; last_name: string }[] };
      return { registrations: reg.data ?? [], results: res.data ?? [], learners: learnerRows ?? [] };
    },
  });
  const learnerName = new Map((data?.learners ?? []).map((l) => [l.id, `${l.first_name} ${l.last_name}`]));
  const eventById = new Map(events.map((e) => [e.id, e]));

  const teamRoster = useMemo(() => {
    if (!teamId || !data) return [];
    const seen = new Map<string, { name: string; assessment: string; grade: string; events: string[] }>();
    data.registrations.filter((r) => r.team_id === teamId && r.status !== "rejected").forEach((r) => {
      const e = seen.get(r.learner_id) ?? { name: learnerName.get(r.learner_id) ?? "Former learner", assessment: r.assessment_number, grade: r.grade, events: [] };
      const ev = eventById.get(r.event_id);
      if (ev && !e.events.includes(ev.name)) e.events.push(ev.name);
      seen.set(r.learner_id, e);
    });
    return [...seen.values()];
  }, [teamId, data, learnerName, eventById]);

  const medals = useMemo(() => {
    const tally = { gold: 0, silver: 0, bronze: 0 };
    data?.results.forEach((r) => { if (r.medal) tally[r.medal as keyof typeof tally]++; });
    return tally;
  }, [data]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Select value={report} onValueChange={setReport}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="schedule">Competition schedule</SelectItem>
            <SelectItem value="team">Team list</SelectItem>
            <SelectItem value="results">Results table</SelectItem>
            <SelectItem value="school">School sports report</SelectItem>
          </SelectContent>
        </Select>
        {report === "team" && (
          <Select value={teamId} onValueChange={setTeamId}>
            <SelectTrigger className="w-56"><SelectValue placeholder="Choose a team" /></SelectTrigger>
            <SelectContent>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print</Button>
      </div>
      <p className="text-xs text-muted-foreground print:hidden">Reports contain children's personal details — share them only with authorised school staff and officials. Learner photographs are never included.</p>

      <div className="rounded-xl border bg-card p-6">
        <ReportLetterhead title="Sports and Talents Report" printOnly />
        <h2 className="text-lg font-bold print:hidden">{schoolName}</h2>

        {report === "schedule" && (
          <>
            <h3 className="mt-1 font-semibold">Competition schedule</h3>
            {!events.length ? <p className="mt-2 text-sm text-muted-foreground">No events yet.</p> : (
              <table className="mt-3 w-full text-sm">
                <thead className="border-b text-left text-muted-foreground"><tr>{["Event", "Sport", "Level", "Dates", "Venue", "Category"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {[...events].sort((a, b) => (a.start_date ?? "").localeCompare(b.start_date ?? "")).map((e) => (
                    <tr key={e.id}>
                      <td className="p-2 font-medium">{e.name}</td>
                      <td className="p-2">{sportName.get(e.sport_id)}</td>
                      <td className="p-2">{LEVEL_LABELS[e.level as keyof typeof LEVEL_LABELS] ?? e.level}</td>
                      <td className="p-2">{e.start_date ?? "—"}{e.end_date && e.end_date !== e.start_date ? ` → ${e.end_date}` : ""}</td>
                      <td className="p-2">{e.venue ?? "—"}</td>
                      <td className="p-2">{e.age_group} · {GENDER_LABELS[e.gender_category as keyof typeof GENDER_LABELS] ?? e.gender_category}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {report === "team" && (
          <>
            <h3 className="mt-1 font-semibold">Team list — {teamName.get(teamId) ?? "choose a team"}</h3>
            {!teamId ? <p className="mt-2 text-sm text-muted-foreground">Choose a team above.</p> : !teamRoster.length ? <p className="mt-2 text-sm text-muted-foreground">No learners registered with this team yet.</p> : (
              <table className="mt-3 w-full text-sm">
                <thead className="border-b text-left text-muted-foreground"><tr>{["Learner", "Assessment No.", "Grade", "Events"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {teamRoster.map((r) => (
                    <tr key={r.assessment + r.name}>
                      <td className="p-2 font-medium">{r.name}</td>
                      <td className="p-2">{r.assessment}</td>
                      <td className="p-2">{r.grade}</td>
                      <td className="p-2">{r.events.join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {report === "results" && (
          <>
            <h3 className="mt-1 font-semibold">Results table</h3>
            {!data?.results.length ? <p className="mt-2 text-sm text-muted-foreground">No results recorded yet.</p> : (
              <table className="mt-3 w-full text-sm">
                <thead className="border-b text-left text-muted-foreground"><tr>{["Event", "Entry", "Result", "Score", "Achievement"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y">
                  {data.results.map((r) => (
                    <tr key={r.id}>
                      <td className="p-2">{eventById.get(r.event_id)?.name ?? ""}</td>
                      <td className="p-2 font-medium">{r.learner_id ? learnerName.get(r.learner_id) ?? "Learner" : `Team: ${teamName.get(r.team_id!) ?? ""}`}</td>
                      <td className="p-2">{resultLabel(r)}</td>
                      <td className="p-2">{r.score ?? "—"}</td>
                      <td className="p-2">{r.achievement ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}

        {report === "school" && (
          <>
            <h3 className="mt-1 font-semibold">School sports report</h3>
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{sports.length}</p><p className="text-muted-foreground">Sports</p></div>
              <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{teams.length}</p><p className="text-muted-foreground">Teams</p></div>
              <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{events.length}</p><p className="text-muted-foreground">Events</p></div>
              <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{data?.registrations.length ?? 0}</p><p className="text-muted-foreground">Registrations</p></div>
            </div>
            <p className="mt-4 text-sm font-medium">Medals: 🥇 {medals.gold} · 🥈 {medals.silver} · 🥉 {medals.bronze}</p>
            <h4 className="mt-4 text-sm font-semibold">Participation by event</h4>
            <table className="mt-2 w-full text-sm">
              <thead className="border-b text-left text-muted-foreground"><tr>{["Event", "Level", "Registered", "Results"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="p-2 font-medium">{e.name}</td>
                    <td className="p-2">{LEVEL_LABELS[e.level as keyof typeof LEVEL_LABELS] ?? e.level}</td>
                    <td className="p-2">{data?.registrations.filter((r) => r.event_id === e.id && r.status !== "rejected").length ?? 0}</td>
                    <td className="p-2">{data?.results.filter((r) => r.event_id === e.id).length ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}
