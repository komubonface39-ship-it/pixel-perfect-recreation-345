import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";

type Learner = {
  id: string;
  first_name: string;
  last_name: string;
  admission_number: string;
  assessment_number: string;
  grade: string;
  stream: string | null;
};

function dateLabel(value?: string | null) {
  if (!value) return "Date not recorded";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB");
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border p-4">
    <h3 className="mb-3 font-semibold">{title}</h3>
    {children}
  </section>;
}

export function CareerLearnerContributionEvidence({
  schoolId, learner, termStartDate, termEndDate,
}: {
  schoolId: string;
  learner: Learner;
  termStartDate?: string | null;
  termEndDate?: string | null;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["career-contribution-evidence", schoolId, learner.id, termStartDate, termEndDate],
    enabled: !!schoolId && !!learner.id,
    queryFn: async () => {
      const inTerm = (date?: string | null) =>
        !date || ((!termStartDate || date >= termStartDate) && (!termEndDate || date <= termEndDate));

      const [
        attendanceResult, rosterResult, registrationsResult, resultsResult,
        participantsResult, appointmentsResult, assignedDutiesResult,
        dutyRosterResult, membershipsResult,
      ] = await Promise.all([
        (supabase as any).from("attendance").select("id,date,status,reason").eq("school_id", schoolId).eq("learner_id", learner.id).order("date", { ascending: false }),
        (supabase as any).from("team_rosters").select("id,team_id,position,joined_at").eq("school_id", schoolId).eq("learner_id", learner.id).order("joined_at", { ascending: false }),
        (supabase as any).from("event_registrations").select("id,event_id,team_id,status,created_at,eligibility_note").eq("school_id", schoolId).eq("learner_id", learner.id).order("created_at", { ascending: false }),
        (supabase as any).from("event_results").select("id,event_id,position,score,medal,participated,achievement,created_at").eq("school_id", schoolId).eq("learner_id", learner.id).order("created_at", { ascending: false }),
        (supabase as any).from("csl_participants").select("id,project_id,group_id,role,created_at").eq("school_id", schoolId).eq("learner_id", learner.id).order("created_at", { ascending: false }),
        (supabase as any).from("learner_leadership_appointments").select("id,structure_type,role_title,appointment_method,class_at_appointment,school_year,term_start,term_end,status,notes").eq("school_id", schoolId).eq("learner_id", learner.id).order("created_at", { ascending: false }),
        (supabase as any).from("learner_assigned_duties").select("id,title,description,due_date,status").eq("school_id", schoolId).eq("learner_id", learner.id).order("created_at", { ascending: false }),
        (supabase as any).from("learner_duty_roster").select("id,duty_type,duty_title,area_id,duty_date,start_time,end_time,status,notes").eq("school_id", schoolId).eq("learner_id", learner.id).order("duty_date", { ascending: false }),
        (supabase as any).from("club_memberships").select("id,club_id,role,status,clubs(name)").eq("school_id", schoolId).eq("learner_id", learner.id).order("created_at", { ascending: false }),
      ]);

      const results = [attendanceResult, rosterResult, registrationsResult, resultsResult, participantsResult, appointmentsResult, assignedDutiesResult, dutyRosterResult, membershipsResult];
      for (const result of results) if (result.error) throw result.error;

      const roster = rosterResult.data ?? [];
      const registrations = registrationsResult.data ?? [];
      const sportEventIds = [...new Set([...registrations.map((r: any) => r.event_id), ...(resultsResult.data ?? []).map((r: any) => r.event_id)])];
      const teamIds = [...new Set(roster.map((r: any) => r.team_id).filter(Boolean))];
      const projectIds = [...new Set((participantsResult.data ?? []).map((p: any) => p.project_id))];
      const areaIds = [...new Set((dutyRosterResult.data ?? []).map((d: any) => d.area_id).filter(Boolean))];

      const [teamsResult, eventsResult, projectsResult, groupsResult, sessionsResult, reflectionsResult, assessmentsResult, areasResult] = await Promise.all([
        teamIds.length ? (supabase as any).from("sport_teams").select("id,name,sport_id").eq("school_id", schoolId).in("id", teamIds) : Promise.resolve({ data: [], error: null }),
        sportEventIds.length ? (supabase as any).from("competition_events").select("id,name,sport_id,level,start_date,end_date").eq("school_id", schoolId).in("id", sportEventIds) : Promise.resolve({ data: [], error: null }),
        projectIds.length ? (supabase as any).from("csl_projects").select("id,title,location,start_date,end_date,status,community_need").eq("school_id", schoolId).in("id", projectIds) : Promise.resolve({ data: [], error: null }),
        projectIds.length ? (supabase as any).from("csl_groups").select("id,project_id,name").eq("school_id", schoolId).in("project_id", projectIds) : Promise.resolve({ data: [], error: null }),
        projectIds.length ? (supabase as any).from("csl_sessions").select("id,project_id,session_date,activity,notes").eq("school_id", schoolId).in("project_id", projectIds).order("session_date", { ascending: false }) : Promise.resolve({ data: [], error: null }),
        projectIds.length ? (supabase as any).from("csl_reflections").select("id,project_id,kind,reflection,collaboration,teacher_feedback,updated_at").eq("school_id", schoolId).eq("learner_id", learner.id).in("project_id", projectIds) : Promise.resolve({ data: [], error: null }),
        projectIds.length ? (supabase as any).from("csl_assessments").select("id,project_id,criterion,level,feedback,updated_at").eq("school_id", schoolId).eq("learner_id", learner.id).in("project_id", projectIds) : Promise.resolve({ data: [], error: null }),
        areaIds.length ? (supabase as any).from("learner_duty_areas").select("id,name,location_details").eq("school_id", schoolId).in("id", areaIds) : Promise.resolve({ data: [], error: null }),
      ]);
      for (const result of [teamsResult, eventsResult, projectsResult, groupsResult, sessionsResult, reflectionsResult, assessmentsResult, areasResult]) if (result.error) throw result.error;

      const teamIdsForSport = [...new Set((teamsResult.data ?? []).map((t: any) => t.sport_id))];
      const eventSportIds = [...new Set((eventsResult.data ?? []).map((e: any) => e.sport_id))];
      const sportIds = [...new Set([...teamIdsForSport, ...eventSportIds])];
      const sportsResult = sportIds.length
        ? await (supabase as any).from("sports").select("id,name").eq("school_id", schoolId).in("id", sportIds)
        : { data: [], error: null };
      if (sportsResult.error) throw sportsResult.error;

      const sessionIds = (sessionsResult.data ?? []).map((s: any) => s.id);
      const cslAttendanceResult = sessionIds.length
        ? await (supabase as any).from("csl_attendance").select("session_id,status,tasks_completed").eq("school_id", schoolId).eq("learner_id", learner.id).in("session_id", sessionIds)
        : { data: [], error: null };
      if (cslAttendanceResult.error) throw cslAttendanceResult.error;

      const attendance = (attendanceResult.data ?? []).filter((a: any) => inTerm(a.date));
      const teams = teamsResult.data ?? [];
      const events = eventsResult.data ?? [];
      const projects = projectsResult.data ?? [];
      const sessions = (sessionsResult.data ?? []).filter((s: any) => inTerm(s.session_date));
      const sessionAttendance = cslAttendanceResult.data ?? [];
      const teamMap = new Map(teams.map((t: any) => [t.id, t]));
      const eventMap = new Map(events.map((e: any) => [e.id, e]));
      const sportMap = new Map((sportsResult.data ?? []).map((s: any) => [s.id, s.name]));
      const projectMap = new Map(projects.map((p: any) => [p.id, p]));
      const groupMap = new Map((groupsResult.data ?? []).map((g: any) => [g.id, g.name]));
      const areaMap = new Map((areasResult.data ?? []).map((a: any) => [a.id, a.name]));

      return {
        attendance,
        attendanceTotal: attendance.length,
        present: attendance.filter((a: any) => a.status === "present").length,
        late: attendance.filter((a: any) => a.status === "late").length,
        absent: attendance.filter((a: any) => a.status === "absent").length,
        authorized: attendance.filter((a: any) => a.status === "authorized").length,
        teams: roster.filter((r: any) => inTerm(r.joined_at)).map((r: any) => ({ ...r, team: teamMap.get(r.team_id), sportName: sportMap.get((teamMap.get(r.team_id) as any)?.sport_id) })),
        registrations: registrations.filter((r: any) => {
          const event = eventMap.get(r.event_id) as any;
          return event && inTerm(event.start_date ?? r.created_at?.slice(0, 10));
        }).map((r: any) => {
          const event = eventMap.get(r.event_id) as any;
          return { ...r, event, sportName: sportMap.get(event?.sport_id) ?? "Sport" };
        }),
        sportsResults: (resultsResult.data ?? []).filter((r: any) => {
          const event = eventMap.get(r.event_id) as any;
          return event && inTerm(event.start_date ?? r.created_at?.slice(0, 10));
        }).map((r: any) => {
          const event = eventMap.get(r.event_id) as any;
          return { ...r, event, sportName: sportMap.get(event?.sport_id) ?? "Sport" };
        }),
        communityProjects: (participantsResult.data ?? []).filter((p: any) => projectMap.has(p.project_id)).map((p: any) => ({
          ...p, project: projectMap.get(p.project_id), groupName: groupMap.get(p.group_id),
          sessions: sessions.filter((s: any) => s.project_id === p.project_id),
          attended: sessionAttendance.filter((a: any) => sessions.some((s: any) => s.id === a.session_id && s.project_id === p.project_id) && a.status === "present").length,
          sessionAttendance: sessionAttendance.filter((a: any) => sessions.some((s: any) => s.id === a.session_id && s.project_id === p.project_id)),
          reflections: (reflectionsResult.data ?? []).filter((r: any) => r.project_id === p.project_id && inTerm(r.updated_at?.slice(0, 10))),
          assessments: (assessmentsResult.data ?? []).filter((a: any) => a.project_id === p.project_id && inTerm(a.updated_at?.slice(0, 10))),
        })),
        appointments: (appointmentsResult.data ?? []).filter((a: any) => (!termStartDate || !a.term_end || a.term_end >= termStartDate) && (!termEndDate || !a.term_start || a.term_start <= termEndDate)),
        assignedDuties: assignedDutiesResult.data ?? [],
        dutyRoster: (dutyRosterResult.data ?? []).filter((d: any) => inTerm(d.duty_date)).map((d: any) => ({ ...d, areaName: areaMap.get(d.area_id) })),
        memberships: membershipsResult.data ?? [],
      };
    },
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading learner contribution evidence…</p>;
  if (error) return <p role="alert" className="text-sm text-destructive">Could not load learner contribution evidence: {(error as Error).message}</p>;
  if (!data) return null;

  const attendanceDenominator = data.attendanceTotal - data.authorized;
  const attendanceRate = attendanceDenominator > 0 ? Math.round(((data.present + data.late) / attendanceDenominator) * 100) : null;
  const period = termStartDate || termEndDate
    ? `Selected term${termStartDate ? ` · ${dateLabel(termStartDate)}` : ""}${termEndDate ? ` to ${dateLabel(termEndDate)}` : ""}`
    : "Available school records";

  return <div className="space-y-4">
    <div className="print:break-inside-avoid">
      <h3 className="text-base font-bold">Learner participation, contribution & pathway development</h3>
      <p className="text-xs text-muted-foreground">{period}. Evidence is drawn from existing Worshipper Edu records; missing records are not treated as lack of ability or participation.</p>
    </div>

    <Section title="1. Learner Administration">
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p><b>Learner:</b> {learner.first_name} {learner.last_name}</p>
        <p><b>Assessment number:</b> {learner.assessment_number || "—"}</p>
        <p><b>Admission number:</b> {learner.admission_number || "—"}</p>
        <p><b>Current grade / class:</b> {learner.grade}{learner.stream ? ` · ${learner.stream}` : ""}</p>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Identity and class details are sourced from Learner Administration.</p>
    </Section>

    <Section title="2. Participation in Sports & Competitions">
      {!data.teams.length && !data.registrations.length && !data.sportsResults.length ? <p className="text-sm text-muted-foreground">No sports team, event or competition records found for this period.</p> : <div className="space-y-2 text-sm">
        {data.teams.map((r: any) => <div key={r.id} className="rounded-lg border p-2">
          <p className="font-medium">{r.sportName ?? "Sport"} · {r.team?.name ?? "Team"}</p>
          <p className="text-xs text-muted-foreground">Team position: {r.position || "Member"} · Joined {dateLabel(r.joined_at)}</p>
        </div>)}
        {data.registrations.map((r: any) => <div key={r.id} className="rounded-lg border p-2">
          <p className="font-medium">{r.event?.name ?? "Competition"} · {r.sportName ?? "Sport"}</p>
          <p className="text-xs text-muted-foreground">{r.event?.level ?? "Level not recorded"} · Registration: {r.status}</p>
          {r.eligibility_note && <p className="text-xs">Eligibility note: {r.eligibility_note}</p>}
        </div>)}
        {data.sportsResults.map((r: any) => <div key={r.id} className="rounded-lg border p-2">
          <p className="font-medium">{r.event?.name ?? "Competition"} · {r.sportName ?? "Sport"} · {r.medal ? `${r.medal} medal` : r.position ? `Position ${r.position}` : r.participated ? "Participated" : "Did not participate"}</p>
          {r.score && <p className="text-xs text-muted-foreground">Score: {r.score}</p>}
          {r.achievement && <p className="text-xs">{r.achievement}</p>}
        </div>)}
      </div>}
      <p className="mt-2 text-xs text-muted-foreground">Pathway contribution: teamwork, discipline, resilience, physical development, coaching and competitive performance may be evidenced by these activities. Teachers should interpret the evidence in context.</p>
    </Section>

    <Section title="3. Community Service Learning & Community Contribution">
      {!data.communityProjects.length ? <p className="text-sm text-muted-foreground">No community service participation records found for this period.</p> : <div className="space-y-3 text-sm">
        {data.communityProjects.map((p: any) => <div key={p.id} className="rounded-lg border p-3">
          <p className="font-medium">{p.project.title}</p>
          <p className="text-xs text-muted-foreground">{p.project.location || "Location not recorded"} · {p.project.status} · Role: {p.role}{p.groupName ? ` · Group: ${p.groupName}` : ""}</p>
          <p className="mt-1 text-xs">Community need: {p.project.community_need}</p>
          <p className="mt-1 text-xs">Sessions in period: {p.sessions.length} · Attended: {p.attended}</p>
          {p.sessionAttendance.map((a: any, i: number) => <p key={i} className="text-xs text-muted-foreground">{a.status === "present" ? "Attended" : "Absent"}{a.tasks_completed ? ` · Tasks: ${a.tasks_completed}` : ""}</p>)}
          {p.reflections.map((r: any) => <div key={r.id} className="mt-2 border-t pt-2">
            <p className="font-medium">{r.kind === "final" ? "Final reflection" : "Progress reflection"}</p>
            <p className="whitespace-pre-line">{r.reflection}</p>
            {r.collaboration && <p className="text-xs">Collaboration: {r.collaboration}</p>}
            {r.teacher_feedback && <p className="text-xs">Teacher feedback: {r.teacher_feedback}</p>}
          </div>)}
          {p.assessments.map((a: any) => <p key={a.id} className="mt-1 text-xs">Assessment: {a.criterion} — {a.level}{a.feedback ? ` · ${a.feedback}` : ""}</p>)}
        </div>)}
      </div>}
      <p className="mt-2 text-xs text-muted-foreground">Pathway contribution: citizenship, empathy, collaboration, problem-solving, environmental awareness, initiative and service leadership.</p>
    </Section>

    <Section title="4. Leadership Appointments, Responsibilities & Duties">
      {!data.appointments.length && !data.assignedDuties.length && !data.dutyRoster.length ? <p className="text-sm text-muted-foreground">No leadership appointments or duty records found for this period.</p> : <div className="space-y-2 text-sm">
        {data.appointments.map((a: any) => <div key={a.id} className="rounded-lg border p-2">
          <p className="font-medium">{a.role_title}</p>
          <p className="text-xs text-muted-foreground">{a.appointment_method} · {a.school_year || "School year not recorded"} · {a.status}{a.class_at_appointment ? ` · Class ${a.class_at_appointment}` : ""}</p>
          {a.notes && <p className="mt-1 text-xs">{a.notes}</p>}
        </div>)}
        {data.assignedDuties.map((d: any) => <div key={d.id} className="rounded-lg border p-2">
          <p className="font-medium">{d.title} · <Badge variant="secondary">{d.status}</Badge></p>
          {d.description && <p className="text-xs">{d.description}</p>}
          <p className="text-xs text-muted-foreground">Due: {dateLabel(d.due_date)}</p>
        </div>)}
        {data.dutyRoster.map((d: any) => <div key={d.id} className="rounded-lg border p-2">
          <p className="font-medium">{d.duty_title} · <Badge variant="secondary">{d.status}</Badge></p>
          <p className="text-xs text-muted-foreground">{d.duty_type} · {d.areaName || "Area not recorded"} · {dateLabel(d.duty_date)}{d.start_time ? ` · ${d.start_time}` : ""}{d.end_time ? `–${d.end_time}` : ""}</p>
          {d.notes && <p className="text-xs">{d.notes}</p>}
        </div>)}
      </div>}
      <p className="mt-2 text-xs text-muted-foreground">Pathway contribution: leadership, accountability, organisation, communication, service, teamwork and reliability.</p>
    </Section>

    <Section title="5. Attendance & Engagement">
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-lg bg-muted/50 p-2"><p className="text-xs text-muted-foreground">Attendance rate</p><p className="text-lg font-semibold">{attendanceRate === null ? "—" : `${attendanceRate}%`}</p></div>
        <div className="rounded-lg bg-muted/50 p-2"><p className="text-xs text-muted-foreground">Present</p><p className="text-lg font-semibold">{data.present}</p></div>
        <div className="rounded-lg bg-muted/50 p-2"><p className="text-xs text-muted-foreground">Late</p><p className="text-lg font-semibold">{data.late}</p></div>
        <div className="rounded-lg bg-muted/50 p-2"><p className="text-xs text-muted-foreground">Absent</p><p className="text-lg font-semibold">{data.absent}</p></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Attendance is contextual evidence of engagement and consistency, not a measure of talent or career suitability. Authorised absences are reported separately ({data.authorized}).</p>
    </Section>

    <Section title="6. Clubs & Other Co-curricular Participation">
      {!data.memberships.length ? <p className="text-sm text-muted-foreground">No active club or society memberships found.</p> : <div className="flex flex-wrap gap-2">{data.memberships.map((m: any) => <Badge key={m.id} variant="secondary">{m.clubs?.name ?? "Club"} · {m.role || "Member"} · {m.status}</Badge>)}</div>}
      <p className="mt-2 text-xs text-muted-foreground">Use this evidence to identify interests, collaboration, initiative and emerging talents.</p>
    </Section>

    <div className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
      <b>Guidance interpretation:</b> These records show participation and contribution, not an automatic career score. A teacher or career guide should connect specific examples to demonstrated competencies, learner interests and possible pathways. A missing record means evidence has not been recorded in the source module; it does not mean the learner lacks the ability or interest.
    </div>
  </div>;
}

