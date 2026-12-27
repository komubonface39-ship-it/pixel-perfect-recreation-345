import { ReportLetterhead } from "@/components/report-letterhead";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, Trash2, Check, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { CLUB_CATEGORIES, CATEGORY_LABELS, MEMBER_ROLES, ROLE_LABELS_CLUB, summarizeClubAttendance, filterMembers } from "@/lib/clubs";
import { PageHeader, EmptyState } from "@/components/page-header";
import { EvidencePhotoGrid } from "@/components/evidence-photos";
import { ClubEvidenceUpload } from "@/components/club-evidence-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/clubs")({
  head: () => ({ meta: [{ title: brandTitle("Clubs & Co-Curricular") }, { name: "description", content: "Manage clubs, societies and co-curricular activities: membership, meetings, attendance, projects and termly reports." }, { property: "og:title", content: brandTitle("Clubs & Co-Curricular") }, { property: "og:description", content: "Manage clubs, societies and co-curricular activities: membership, meetings, attendance, projects and termly reports." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Clubs,
});

type Club = { id: string; name: string; category: string; patron_id: string | null; membership_rules: string | null; allow_requests: boolean; active: boolean };
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type CalendarEvent = { id: string; title: string; start_date: string; end_date: string; teaching_effect: string };

function Clubs() {
  const { school, canManage } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [clubId, setClubId] = useState("");

  const { data: base } = useQuery({
    queryKey: ["clubs-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [c, l, t, terms, calendar] = await Promise.all([
        supabase.from("clubs").select("*").eq("school_id", sid!).order("name"),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
        supabase.from("academic_terms").select("*").eq("school_id", sid!).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("school_calendar_events").select("id, title, start_date, end_date, teaching_effect").eq("school_id", sid!).order("start_date"),
      ]);
      if (calendar.error) throw calendar.error;
      return { clubs: (c.data ?? []) as Club[], learners: (l.data ?? []) as Learner[], teachers: t.data ?? [], terms: terms.data ?? [], calendarEvents: (calendar.data ?? []) as CalendarEvent[] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["clubs-base", sid] });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const club = base?.clubs.find((c) => c.id === clubId) ?? null;
  const patronName = new Map((base?.teachers ?? []).map((t) => [t.id, `${t.first_name} ${t.last_name}`]));

  return (
    <>
      <PageHeader title="Clubs & Co-Curricular" subtitle="Clubs, societies and activities — membership, meetings, projects and termly reports, private to your school." />
      <Tabs defaultValue="clubs">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="clubs">Clubs</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="meetings">Meetings & Attendance</TabsTrigger>
          <TabsTrigger value="activities">Activities</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <div className="mb-4 print:hidden">
          <Select value={clubId} onValueChange={setClubId}>
            <SelectTrigger className="w-full max-w-md"><SelectValue placeholder="Choose a club" /></SelectTrigger>
            <SelectContent>{base?.clubs.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} · {CATEGORY_LABELS[c.category] ?? c.category}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <TabsContent value="clubs">
          <ClubsTab sid={sid!} clubs={base?.clubs ?? []} teachers={base?.teachers ?? []} canManage={canManage} refresh={refresh} onPick={setClubId} />
        </TabsContent>
        <TabsContent value="members">
          <MembersTab sid={sid!} club={club} learners={base?.learners ?? []} patronName={patronName} />
        </TabsContent>
        <TabsContent value="meetings">
          <MeetingsTab sid={sid!} club={club} calendarEvents={base?.calendarEvents ?? []} />
        </TabsContent>
        <TabsContent value="activities">
          <ActivitiesTab sid={sid!} club={club} terms={base?.terms ?? []} calendarEvents={base?.calendarEvents ?? []} />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab sid={sid!} schoolName={school.name} clubs={base?.clubs ?? []} club={club} terms={base?.terms ?? []} patronName={patronName} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ---------------- Clubs ----------------

function ClubsTab({ sid, clubs, teachers, canManage, refresh, onPick }: { sid: string; clubs: Club[]; teachers: { id: string; first_name: string; last_name: string }[]; canManage: boolean; refresh: () => void; onPick: (id: string) => void }) {
  const [draft, setDraft] = useState({ name: "", category: "club", patron_id: "", membership_rules: "", allow_requests: false });
  const patronName = new Map(teachers.map((t) => [t.id, `${t.first_name} ${t.last_name}`]));

  async function add() {
    if (!draft.name.trim()) return;
    const { error } = await supabase.from("clubs").insert({
      school_id: sid, name: draft.name.trim(), category: draft.category,
      patron_id: draft.patron_id || null, membership_rules: draft.membership_rules.trim() || null,
      allow_requests: draft.allow_requests,
    });
    if (error) toast.error(error.message);
    else { setDraft({ name: "", category: "club", patron_id: "", membership_rules: "", allow_requests: false }); refresh(); }
  }
  async function remove(id: string) {
    const { error } = await supabase.from("clubs").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-semibold">Clubs & activities ({clubs.length})</h2>
        {!clubs.length ? <EmptyState>No clubs yet — create the first one.</EmptyState> : clubs.map((c) => (
          <button key={c.id} onClick={() => onPick(c.id)} className="block w-full rounded-xl border bg-card p-3 text-left text-sm hover:bg-secondary">
            <div className="flex items-center justify-between">
              <p className="font-medium">{c.name}</p>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{CATEGORY_LABELS[c.category] ?? c.category}</Badge>
                {c.allow_requests && <Badge variant="outline">open to requests</Badge>}
                {canManage && <span role="button" aria-label={`Delete ${c.name}`} className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent" onClick={(e) => { e.stopPropagation(); remove(c.id); }}><Trash2 className="h-4 w-4 text-destructive" /></span>}
              </div>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Patron: {c.patron_id ? patronName.get(c.patron_id) : "not assigned"}</p>
            {c.membership_rules && <p className="mt-1 text-xs text-muted-foreground">Rules: {c.membership_rules}</p>}
          </button>
        ))}
      </div>
      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Create a club or activity</h2>
        <Input placeholder="Name (e.g. Debate Society, Environmental Club)" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
        <div className="flex flex-wrap gap-2">
          <Select value={draft.category} onValueChange={(v) => setDraft((d) => ({ ...d, category: v }))}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>{CLUB_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={draft.patron_id} onValueChange={(v) => setDraft((d) => ({ ...d, patron_id: v }))}>
            <SelectTrigger className="w-48"><SelectValue placeholder="Patron / supervisor" /></SelectTrigger>
            <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Textarea rows={2} placeholder="Membership rules (e.g. open to Grades 6–8, tryout required)" value={draft.membership_rules} onChange={(e) => setDraft((d) => ({ ...d, membership_rules: e.target.value }))} />
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={draft.allow_requests} onCheckedChange={(v) => setDraft((d) => ({ ...d, allow_requests: v }))} />
          Allow membership requests (staff approve each request)
        </label>
        <Button onClick={add} disabled={!draft.name.trim()}><Plus className="mr-2 h-4 w-4" />Create club</Button>
      </div>
    </div>
  );
}

// ---------------- Members ----------------

function MembersTab({ sid, club, learners, patronName }: { sid: string; club: Club | null; learners: Learner[]; patronName: Map<string, string> }) {
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [role, setRole] = useState("member");
  const [search, setSearch] = useState("");

  const { data: members } = useQuery({
    queryKey: ["club-members", club?.id],
    enabled: !!club,
    queryFn: async () => {
      const { data, error } = await supabase.from("club_memberships").select("*").eq("club_id", club!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["club-members", club?.id] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function join(asRequest: boolean) {
    const learner = learners.find((l) => l.id === learnerId);
    if (!club || !learner) return;
    const { error } = await supabase.from("club_memberships").insert({
      school_id: sid, club_id: club.id, learner_id: learner.id,
      assessment_number: learner.assessment_number, grade: learner.grade,
      role, status: asRequest ? "pending" : "active",
    });
    if (error) toast.error(error.code === "23505" ? "This learner already has an active or pending membership in this club." : error.message);
    else { setLearnerId(""); toast.success(asRequest ? "Request recorded — pending staff approval." : "Member added."); refresh(); }
  }
  async function approve(id: string) {
    const { error } = await supabase.from("club_memberships").update({ status: "active" }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }
  async function endMembership(id: string) {
    const comment = window.prompt("End-of-term comment (optional):") ?? "";
    const { error } = await supabase.from("club_memberships").update({ status: "ended", ended_at: new Date().toISOString().slice(0, 10), end_comment: comment.trim() || null }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  if (!club) return <EmptyState>Choose a club above to manage its members.</EmptyState>;
  const rows = (members ?? []).map((m) => ({ ...m, name: learnerName.get(m.learner_id) ?? "Former learner" }));
  const shown = filterMembers(rows, search);
  const active = shown.filter((m) => m.status !== "ended");
  const past = shown.filter((m) => m.status === "ended");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search by name, assessment no. or grade" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="space-y-2">
          {active.map((m) => (
            <div key={m.id} className="rounded-xl border bg-card p-3 text-sm">
              <div className="flex items-center justify-between">
                <p className="font-medium">{m.name} <span className="text-xs text-muted-foreground">· {m.assessment_number} · {m.grade}</span></p>
                <Badge variant={m.status === "pending" ? "outline" : "secondary"}>{m.status === "pending" ? "pending approval" : ROLE_LABELS_CLUB[m.role] ?? m.role}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Joined {m.joined_at}</p>
              <div className="mt-2 flex gap-2">
                {m.status === "pending" && <Button size="sm" variant="outline" onClick={() => approve(m.id)}><Check className="mr-1 h-3 w-3" />Approve</Button>}
                {m.status === "active" && <Button size="sm" variant="ghost" onClick={() => endMembership(m.id)}>End membership</Button>}
              </div>
            </div>
          ))}
          {!active.length && <EmptyState>No active members match.</EmptyState>}
        </div>
        {!!past.length && (
          <>
            <h3 className="pt-2 text-sm font-semibold">Past memberships (kept for history)</h3>
            <div className="space-y-2">
              {past.map((m) => (
                <div key={m.id} className="rounded-xl border bg-card p-3 text-sm opacity-75">
                  <p className="font-medium">{m.name} <span className="text-xs text-muted-foreground">· {m.assessment_number} · {m.grade} at the time</span></p>
                  <p className="text-xs text-muted-foreground">{m.joined_at} → {m.ended_at}{m.end_comment ? ` · "${m.end_comment}"` : ""}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Add a member</h2>
        {club.membership_rules && <p className="text-xs text-muted-foreground">Membership rules: {club.membership_rules}</p>}
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger><SelectValue placeholder="Learner (by name / Assessment No.)" /></SelectTrigger>
          <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>{MEMBER_ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS_CLUB[r]}</SelectItem>)}</SelectContent>
        </Select>
        <div className="flex gap-2">
          <Button onClick={() => join(false)} disabled={!learnerId}>Add directly</Button>
          {club.allow_requests && <Button variant="outline" onClick={() => join(true)} disabled={!learnerId}>Record as request</Button>}
        </div>
        {!club.allow_requests && <p className="text-xs text-muted-foreground">This club does not accept membership requests; staff add members directly.</p>}
      </div>
    </div>
  );
}

// ---------------- Meetings & Attendance ----------------

function MeetingsTab({ sid, club, calendarEvents }: { sid: string; club: Club | null; calendarEvents: CalendarEvent[] }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState({ meeting_date: "", topic: "", notes: "" });
  const [openMeeting, setOpenMeeting] = useState("");
  const meetingConflicts = calendarEvents.filter((event) => draft.meeting_date && event.start_date <= draft.meeting_date && event.end_date >= draft.meeting_date && event.teaching_effect !== "no_block");

  const { data: meetings } = useQuery({
    queryKey: ["club-meetings", club?.id],
    enabled: !!club,
    queryFn: async () => {
      const { data, error } = await supabase.from("club_meetings").select("*").eq("club_id", club!.id).order("meeting_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: attendance } = useQuery({
    queryKey: ["club-attendance", openMeeting],
    enabled: !!openMeeting,
    queryFn: async () => {
      const { data, error } = await supabase.from("club_attendance").select("*").eq("meeting_id", openMeeting);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: members } = useQuery({
    queryKey: ["club-members", club?.id],
    enabled: !!club,
    queryFn: async () => {
      const { data } = await supabase.from("club_memberships").select("learner_id, assessment_number, grade").eq("club_id", club!.id).eq("status", "active");
      const ids = (data ?? []).map((m) => m.learner_id);
      const { data: learnerRows } = ids.length
        ? await supabase.from("learners").select("id, first_name, last_name").in("id", ids)
        : { data: [] as { id: string; first_name: string; last_name: string }[] };
      return { memberships: data ?? [], learners: learnerRows ?? [] };
    },
  });

  async function addMeeting() {
    if (!club || !draft.meeting_date || !draft.topic.trim()) return;
    const { error } = await supabase.from("club_meetings").insert({ school_id: sid, club_id: club.id, meeting_date: draft.meeting_date, topic: draft.topic.trim(), notes: draft.notes.trim() || null });
    if (error) toast.error(error.message);
    else { setDraft({ meeting_date: "", topic: "", notes: "" }); qc.invalidateQueries({ queryKey: ["club-meetings", club.id] }); }
  }
  async function mark(learnerId: string, status: "present" | "absent" | "excused") {
    const existing = attendance?.find((a) => a.learner_id === learnerId);
    const payload = { school_id: sid, meeting_id: openMeeting, learner_id: learnerId, status };
    const { error } = existing
      ? await supabase.from("club_attendance").update({ status }).eq("id", existing.id)
      : await supabase.from("club_attendance").insert(payload);
    if (error) toast.error(error.message);
    else qc.invalidateQueries({ queryKey: ["club-attendance", openMeeting] });
  }

  if (!club) return <EmptyState>Choose a club above to manage meetings.</EmptyState>;
  const learnerName = new Map((members?.learners ?? []).map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <h2 className="font-semibold">Activity calendar</h2>
        {!meetings?.length ? <EmptyState>No meetings scheduled yet.</EmptyState> : meetings.map((m) => (
          <button key={m.id} onClick={() => setOpenMeeting(m.id)} className={`block w-full rounded-xl border bg-card p-3 text-left text-sm hover:bg-secondary ${openMeeting === m.id ? "ring-2 ring-primary" : ""}`}>
            <p className="font-medium">{m.topic}</p>
            <p className="text-xs text-muted-foreground">{m.meeting_date}{m.notes ? ` · ${m.notes}` : ""}</p>
          </button>
        ))}
        <div className="space-y-2 rounded-xl border bg-card p-3">
          <h3 className="text-sm font-semibold">Schedule a meeting</h3>
          <Input type="date" value={draft.meeting_date} onChange={(e) => setDraft((d) => ({ ...d, meeting_date: e.target.value }))} />
          {meetingConflicts.length > 0 && <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><p className="font-medium">Check the academic calendar for this meeting date.</p><ul className="list-disc pl-5">{meetingConflicts.map((event) => <li key={event.id}>{event.title} ({event.teaching_effect.replaceAll("_", " ")})</li>)}</ul><p className="text-xs text-muted-foreground">Warning only; the meeting date is not changed.</p></div>}
          <Input placeholder="Topic / activity" value={draft.topic} onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))} />
          <Input placeholder="Notes (optional)" value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
          <Button onClick={addMeeting} disabled={!draft.meeting_date || !draft.topic.trim()}>Schedule</Button>
        </div>
      </div>
      <div>
        {!openMeeting ? <EmptyState>Select a meeting to mark attendance.</EmptyState> : (
          <div className="space-y-2">
            <h2 className="font-semibold">Attendance — {meetings?.find((m) => m.id === openMeeting)?.topic}</h2>
            {!members?.memberships.length ? <EmptyState>No active members in this club.</EmptyState> : members.memberships.map((m) => {
              const current = attendance?.find((a) => a.learner_id === m.learner_id)?.status;
              return (
                <div key={m.learner_id} className="flex items-center justify-between rounded-xl border bg-card p-3 text-sm">
                  <p className="font-medium">{learnerName.get(m.learner_id) ?? m.assessment_number}</p>
                  <div className="flex gap-1">
                    {(["present", "absent", "excused"] as const).map((s) => (
                      <Button key={s} size="sm" variant={current === s ? "default" : "outline"} onClick={() => mark(m.learner_id, s)}>{s}</Button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Activities ----------------

function ActivitiesTab({ sid, club, terms, calendarEvents }: { sid: string; club: Club | null; terms: { id: string; year: number; term: number }[]; calendarEvents: CalendarEvent[] }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState({ kind: "participation", title: "", learner_id: "", term_id: "", activity_date: "", notes: "" });
  const activityConflicts = calendarEvents.filter((event) => draft.activity_date && event.start_date <= draft.activity_date && event.end_date >= draft.activity_date && event.teaching_effect !== "no_block");

  const { data } = useQuery({
    queryKey: ["club-activities", club?.id],
    enabled: !!club,
    queryFn: async () => {
      const [a, m] = await Promise.all([
        supabase.from("club_activities").select("*").eq("club_id", club!.id).order("created_at", { ascending: false }).limit(50),
        supabase.from("club_memberships").select("learner_id, assessment_number").eq("club_id", club!.id).eq("status", "active"),
      ]);
      const ids = [...new Set((a.data ?? []).map((x) => x.learner_id).filter(Boolean))] as string[];
      const { data: learnerRows } = ids.length
        ? await supabase.from("learners").select("id, first_name, last_name").in("id", ids)
        : { data: [] as { id: string; first_name: string; last_name: string }[] };
      return { activities: a.data ?? [], members: m.data ?? [], learners: learnerRows ?? [] };
    },
  });
  const learnerName = new Map((data?.learners ?? []).map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function add() {
    if (!club || !draft.title.trim()) return;
    const { error } = await supabase.from("club_activities").insert({
      school_id: sid, club_id: club.id, kind: draft.kind, title: draft.title.trim(),
      learner_id: draft.learner_id || null, term_id: draft.term_id || null,
      activity_date: draft.activity_date || null, notes: draft.notes.trim() || null,
    });
    if (error) toast.error(error.message);
    else { setDraft({ kind: "participation", title: "", learner_id: "", term_id: "", activity_date: "", notes: "" }); qc.invalidateQueries({ queryKey: ["club-activities", club.id] }); }
  }

  if (!club) return <EmptyState>Choose a club above to record activities.</EmptyState>;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-semibold">Projects, participation & achievements</h2>
        {!data?.activities.length ? <EmptyState>Nothing recorded yet.</EmptyState> : data.activities.map((a) => (
          <div key={a.id} className="rounded-xl border bg-card p-3 text-sm">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{a.kind}</Badge>
              <p className="font-medium">{a.title}</p>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {a.learner_id ? `${learnerName.get(a.learner_id) ?? "Learner"} · ` : "Whole club · "}{a.activity_date ?? "no date"}
            </p>
            {a.notes && <p className="mt-1 text-xs text-muted-foreground">{a.notes}</p>}
          </div>
        ))}
      </div>
      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Record an activity</h2>
        <div className="flex flex-wrap gap-2">
          <Select value={draft.kind} onValueChange={(v) => setDraft((d) => ({ ...d, kind: v }))}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="participation">Participation</SelectItem><SelectItem value="project">Project</SelectItem><SelectItem value="achievement">Achievement</SelectItem></SelectContent>
          </Select>
          <Select value={draft.learner_id} onValueChange={(v) => setDraft((d) => ({ ...d, learner_id: v }))}>
            <SelectTrigger className="w-56"><SelectValue placeholder="Member (or whole club)" /></SelectTrigger>
            <SelectContent>{(data?.members ?? []).map((m) => <SelectItem key={m.learner_id} value={m.learner_id}>{m.assessment_number}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={draft.term_id} onValueChange={(v) => setDraft((d) => ({ ...d, term_id: v }))}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Term" /></SelectTrigger>
            <SelectContent>{terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Input placeholder="Title (e.g. Inter-house drama festival — 2nd place)" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        {activityConflicts.length > 0 && <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><p className="font-medium">Check the academic calendar for this activity date.</p><ul className="list-disc pl-5">{activityConflicts.map((event) => <li key={event.id}>{event.title} ({event.teaching_effect.replaceAll("_", " ")})</li>)}</ul><p className="text-xs text-muted-foreground">Warning only; the activity date is not changed.</p></div>}
        <Input type="date" value={draft.activity_date} onChange={(e) => setDraft((d) => ({ ...d, activity_date: e.target.value }))} />
        <Textarea rows={2} placeholder="Notes (optional)" value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
        <Button onClick={add} disabled={!draft.title.trim()}>Save activity</Button>
      </div>
    </div>
  );
}

// ---------------- Reports ----------------

function ReportsTab({ sid, schoolName, clubs, club, terms, patronName }: {
  sid: string; schoolName: string; clubs: Club[]; club: Club | null;
  terms: { id: string; year: number; term: number; start_date: string | null; end_date: string | null }[];
  patronName: Map<string, string>;
}) {
  const [termId, setTermId] = useState("");
  const [search, setSearch] = useState("");
  const term = terms.find((t) => t.id === termId);

  const { data } = useQuery({
    queryKey: ["club-report", club?.id],
    enabled: !!club,
    queryFn: async () => {
      const [m, mt, at, ac] = await Promise.all([
        supabase.from("club_memberships").select("*").eq("club_id", club!.id),
        supabase.from("club_meetings").select("*").eq("club_id", club!.id).order("meeting_date"),
        supabase.from("club_attendance").select("*").eq("school_id", sid),
        supabase.from("club_activities").select("*").eq("club_id", club!.id),
      ]);
      const ev = await supabase.from("club_evidence").select("*").eq("club_id", club!.id).order("created_at");
      const ids = [...new Set((m.data ?? []).map((x) => x.learner_id))];
      const { data: learnerRows } = ids.length
        ? await supabase.from("learners").select("id, first_name, last_name").in("id", ids)
        : { data: [] as { id: string; first_name: string; last_name: string }[] };
      return { members: m.data ?? [], meetings: mt.data ?? [], attendance: at.data ?? [], activities: ac.data ?? [], learners: learnerRows ?? [], evidence: ev.data ?? [] };
    },
  });

  if (!club) return <EmptyState>Choose a club above to see its reports.</EmptyState>;
  const learnerName = new Map((data?.learners ?? []).map((l) => [l.id, `${l.first_name} ${l.last_name}`]));
  const termMeetings = (data?.meetings ?? []).filter((m) => !term?.start_date || (m.meeting_date >= term.start_date && (!term.end_date || m.meeting_date <= term.end_date)));
  const meetingIds = new Set(termMeetings.map((m) => m.id));
  const termAttendance = (data?.attendance ?? []).filter((a) => meetingIds.has(a.meeting_id)).map((a) => ({ learner_id: a.learner_id, status: a.status as "present" | "absent" | "excused" }));
  const attendanceSummary = summarizeClubAttendance(termAttendance, termMeetings.length);
  const termActivities = (data?.activities ?? []).filter((a) => !termId || a.term_id === termId);
  const memberRows = filterMembers(
    (data?.members ?? []).map((m) => ({ ...m, name: learnerName.get(m.learner_id) ?? "Former learner" })),
    search,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Select value={termId} onValueChange={setTermId}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Whole year" /></SelectTrigger>
          <SelectContent>{terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.year} · Term {t.term}</SelectItem>)}</SelectContent>
        </Select>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="w-64 pl-9" placeholder="Search members" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print termly report</Button>
      </div>
      <ClubEvidenceUpload sid={sid} clubId={club.id} members={(data?.members ?? []).map((m) => ({ id: m.learner_id, name: learnerName.get(m.learner_id) ?? m.assessment_number }))} />
      <p className="text-xs text-muted-foreground print:hidden">This report contains children's personal details — share it only with authorised staff.</p>

      <div className="rounded-xl border bg-card p-6">
        <ReportLetterhead title="Clubs and Societies Report" termLabel={term ? `Academic year ${term.year} · Term ${term.term}` : "All terms"} printOnly />
        <h2 className="text-lg font-bold">{club.name} — {schoolName}</h2>
        <p className="text-sm text-muted-foreground">
          {CATEGORY_LABELS[club.category] ?? club.category} · Patron: {club.patron_id ? patronName.get(club.patron_id) : "not assigned"} · {term ? `${term.year} Term ${term.term}` : "All terms"}
        </p>

        <h3 className="mt-5 font-semibold">Membership list ({memberRows.length})</h3>
        <table className="mt-2 w-full text-sm">
          <thead className="border-b text-left text-muted-foreground"><tr>{["Learner", "Assessment No.", "Grade", "Role", "Joined", "Status"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y">
            {memberRows.map((m) => (
              <tr key={m.id}>
                <td className="p-2 font-medium">{m.name}</td>
                <td className="p-2">{m.assessment_number}</td>
                <td className="p-2">{m.grade}</td>
                <td className="p-2">{ROLE_LABELS_CLUB[m.role] ?? m.role}</td>
                <td className="p-2">{m.joined_at}</td>
                <td className="p-2">{m.status}{m.end_comment ? ` — "${m.end_comment}"` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3 className="mt-5 font-semibold">Meeting attendance ({termMeetings.length} meetings)</h3>
        {!termMeetings.length ? <p className="mt-1 text-sm text-muted-foreground">No meetings in this period.</p> : (
          <table className="mt-2 w-full text-sm">
            <thead className="border-b text-left text-muted-foreground"><tr>{["Learner", "Present", "Excused", "Absent", "Rate"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {memberRows.filter((m) => attendanceSummary.has(m.learner_id)).map((m) => {
                const s = attendanceSummary.get(m.learner_id)!;
                return (
                  <tr key={m.id}>
                    <td className="p-2 font-medium">{m.name}</td>
                    <td className="p-2">{s.present}</td><td className="p-2">{s.excused}</td><td className="p-2">{s.absent}</td>
                    <td className={`p-2 font-semibold ${s.rate < 80 ? "text-destructive" : ""}`}>{s.rate}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <h3 className="mt-5 font-semibold">Activities & achievements</h3>
        {!termActivities.length ? <p className="mt-1 text-sm text-muted-foreground">None recorded in this period.</p> : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {termActivities.map((a) => (
              <li key={a.id}><span className="font-medium">{a.title}</span> <span className="text-muted-foreground">({a.kind}{a.learner_id ? ` · ${learnerName.get(a.learner_id) ?? "learner"}` : ""}{a.activity_date ? ` · ${a.activity_date}` : ""})</span></li>
            ))}
          </ul>
        )}

        <EvidencePhotoGrid bucket="club-evidence" title="Clubs & Societies Evidence"
          empty="No photos uploaded for this club yet."
          photos={(data?.evidence ?? []).map((e) => ({ id: e.id, path: e.path, file_name: e.file_name, caption: e.caption, label: e.learner_id ? learnerName.get(e.learner_id) : undefined }))} />
      </div>
    </div>
  );
}
