import { ReportLetterhead } from "@/components/report-letterhead";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, Trash2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import {
  CSL_STATUS_LABELS, CSL_LEVELS, CSL_LEVEL_LABELS, DEFAULT_RUBRIC,
  nextStatuses, summarizeAttendance, checkEvidenceFile,
  type CslStatus, type CslLevel,
} from "@/lib/csl";
import { PageHeader, EmptyState } from "@/components/page-header";
import { EvidencePhotoGrid } from "@/components/evidence-photos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/community-service")({
  head: () => ({ meta: [{ title: brandTitle("Community Service Learning") }, { name: "description", content: "Plan community service projects, track participation and reflections, assess with school rubrics and print project summaries." }, { property: "og:title", content: brandTitle("Community Service Learning") }, { property: "og:description", content: "Plan community service projects, track participation and reflections, assess with school rubrics and print project summaries." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: CommunityService,
});

type Project = {
  id: string; title: string; community_need: string; learning_objectives: string | null;
  location: string | null; start_date: string | null; end_date: string | null;
  planned_activities: string | null; grades: string[];
  status: CslStatus; approved_at: string | null;
};
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type Teacher = { id: string; first_name: string; last_name: string };

function CommunityService() {
  const { school, canManage, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [projectId, setProjectId] = useState("");

  const { data: base } = useQuery({
    queryKey: ["csl-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [p, l, t, r] = await Promise.all([
        supabase.from("csl_projects").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
        supabase.from("csl_rubrics").select("*").eq("school_id", sid!).eq("active", true).order("sort_order"),
      ]);
      return {
        projects: (p.data ?? []) as Project[],
        learners: (l.data ?? []) as Learner[],
        teachers: (t.data ?? []) as Teacher[],
        rubrics: r.data ?? [],
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["csl-base", sid] });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const project = base?.projects.find((p) => p.id === projectId) ?? null;
  const criteria = base?.rubrics.length
    ? base.rubrics.map((r) => ({ criterion: r.criterion, description: r.description ?? "" }))
    : DEFAULT_RUBRIC.map((c) => ({ criterion: c.criterion, description: c.description }));

  async function setStatus(p: Project, status: CslStatus) {
    const payload: { status: CslStatus; approved_by?: string; approved_at?: string } = { status };
    if (status === "approved") { payload.approved_by = userId; payload.approved_at = new Date().toISOString(); }
    const { error } = await supabase.from("csl_projects").update(payload).eq("id", p.id);
    if (error) toast.error(error.message);
    else { toast.success(`Project marked as ${CSL_STATUS_LABELS[status]}.`); refresh(); }
  }

  return (
    <>
      <PageHeader title="Community Service Learning" subtitle="Community projects linked to learning objectives — private to your school." />
      <Tabs defaultValue="projects">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="participants">Participants & Groups</TabsTrigger>
          <TabsTrigger value="sessions">Sessions & Tasks</TabsTrigger>
          <TabsTrigger value="reflections">Reflections & Feedback</TabsTrigger>
          <TabsTrigger value="assessment">Assessment</TabsTrigger>
          <TabsTrigger value="summary">Summary & Evidence</TabsTrigger>
        </TabsList>

        <div className="mb-4 print:hidden">
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger className="w-full max-w-md"><SelectValue placeholder="Choose a project" /></SelectTrigger>
            <SelectContent>{base?.projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title} · {CSL_STATUS_LABELS[p.status]}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <TabsContent value="projects">
          <ProjectsTab sid={sid!} userId={userId} projects={base?.projects ?? []} canManage={canManage} refresh={refresh} onPick={setProjectId} onStatus={setStatus} />
        </TabsContent>
        <TabsContent value="participants">
          <ParticipantsTab sid={sid!} project={project} learners={base?.learners ?? []} teachers={base?.teachers ?? []} />
        </TabsContent>
        <TabsContent value="sessions">
          <SessionsTab sid={sid!} project={project} learners={base?.learners ?? []} />
        </TabsContent>
        <TabsContent value="reflections">
          <ReflectionsTab sid={sid!} userId={userId} project={project} learners={base?.learners ?? []} />
        </TabsContent>
        <TabsContent value="assessment">
          <AssessmentTab sid={sid!} userId={userId} project={project} learners={base?.learners ?? []} criteria={criteria} canManage={canManage} refreshRubrics={refresh} />
        </TabsContent>
        <TabsContent value="summary">
          <SummaryTab sid={sid!} userId={userId} schoolName={school.name} project={project} learners={base?.learners ?? []} teachers={base?.teachers ?? []} criteria={criteria} canManage={canManage} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ---------------- Projects ----------------

function ProjectsTab({ sid, userId, projects, canManage, refresh, onPick, onStatus }: {
  sid: string; userId: string; projects: Project[]; canManage: boolean;
  refresh: () => void; onPick: (id: string) => void; onStatus: (p: Project, s: CslStatus) => void;
}) {
  const empty = { title: "", community_need: "", learning_objectives: "", location: "", start_date: "", end_date: "", planned_activities: "", grades: [] as string[] };
  const [draft, setDraft] = useState(empty);

  async function add() {
    if (!draft.title.trim() || !draft.community_need.trim()) return;
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) { toast.error("End date cannot be before the start date."); return; }
    const { error } = await supabase.from("csl_projects").insert({
      school_id: sid, title: draft.title.trim(), community_need: draft.community_need.trim(),
      learning_objectives: draft.learning_objectives.trim() || null, location: draft.location.trim() || null,
      start_date: draft.start_date || null, end_date: draft.end_date || null,
      planned_activities: draft.planned_activities.trim() || null, grades: draft.grades,
      created_by: userId,
    });
    if (error) toast.error(error.message);
    else { setDraft(empty); toast.success("Project created as a draft — submit it for approval when ready."); refresh(); }
  }
  async function remove(id: string) {
    const { error } = await supabase.from("csl_projects").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-semibold">Projects ({projects.length})</h2>
        {!projects.length ? <EmptyState>No projects yet — plan the first one.</EmptyState> : projects.map((p) => (
          <div key={p.id} className="rounded-xl border bg-card p-3 text-sm">
            <button onClick={() => onPick(p.id)} className="block w-full text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{p.title}</p>
                <Badge variant={p.status === "approved" || p.status === "active" ? "default" : p.status === "cancelled" ? "destructive" : "secondary"}>{CSL_STATUS_LABELS[p.status]}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {p.location ?? "no location"} · {p.start_date ?? "no date"}{p.end_date && p.end_date !== p.start_date ? ` → ${p.end_date}` : ""}
                {!!p.grades.length ? ` · ${p.grades.join(", ")}` : ""}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Need: {p.community_need}</p>
            </button>
            <div className="mt-2 flex flex-wrap gap-2">
              {nextStatuses(p.status, p.approved_at).map((s) => {
                if (s === "approved" && !canManage) return null;
                return <Button key={s} size="sm" variant={s === "cancelled" ? "ghost" : "outline"} onClick={() => onStatus(p, s)}>{CSL_STATUS_LABELS[s]}</Button>;
              })}
              {p.status === "pending_approval" && !canManage && <p className="text-xs text-muted-foreground">Waiting for headteacher / management approval.</p>}
              {canManage && (p.status === "draft" || p.status === "cancelled") && (
                <Button size="sm" variant="ghost" aria-label={`Delete ${p.title}`} onClick={() => remove(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Plan a project</h2>
        <Input placeholder="Project title (e.g. Grade 8 river clean-up)" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        <Textarea rows={2} placeholder="Community need addressed (e.g. polluted river bank near the market)" value={draft.community_need} onChange={(e) => setDraft((d) => ({ ...d, community_need: e.target.value }))} />
        <Textarea rows={2} placeholder="Learning objectives" value={draft.learning_objectives} onChange={(e) => setDraft((d) => ({ ...d, learning_objectives: e.target.value }))} />
        <Input placeholder="Location / community" value={draft.location} onChange={(e) => setDraft((d) => ({ ...d, location: e.target.value }))} />
        <div className="flex items-center gap-2 text-sm">
          <Input type="date" className="w-full" value={draft.start_date} onChange={(e) => setDraft((d) => ({ ...d, start_date: e.target.value }))} />
          <span>to</span>
          <Input type="date" className="w-full" value={draft.end_date} onChange={(e) => setDraft((d) => ({ ...d, end_date: e.target.value }))} />
        </div>
        <Textarea rows={2} placeholder="Planned activities" value={draft.planned_activities} onChange={(e) => setDraft((d) => ({ ...d, planned_activities: e.target.value }))} />
        <div>
          <p className="mb-1 text-sm font-medium">Participating grades (none selected = all)</p>
          <div className="grid grid-cols-3 gap-1 text-xs sm:grid-cols-4">
            {GRADES.map((g) => (
              <label key={g} className="flex items-center gap-1">
                <input type="checkbox" checked={draft.grades.includes(g)} onChange={(e) => setDraft((d) => ({ ...d, grades: e.target.checked ? [...d.grades, g] : d.grades.filter((x) => x !== g) }))} />
                {g}
              </label>
            ))}
          </div>
        </div>
        <Button onClick={add} disabled={!draft.title.trim() || !draft.community_need.trim()}><Plus className="mr-2 h-4 w-4" />Create draft project</Button>
      </div>
    </div>
  );
}

// ---------------- Participants & Groups ----------------

function ParticipantsTab({ sid, project, learners, teachers }: { sid: string; project: Project | null; learners: Learner[]; teachers: Teacher[] }) {
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [groupId, setGroupId] = useState("none");
  const [role, setRole] = useState("member");
  const [groupName, setGroupName] = useState("");
  const [teacherId, setTeacherId] = useState("");

  const { data } = useQuery({
    queryKey: ["csl-participants", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const [p, g, s] = await Promise.all([
        supabase.from("csl_participants").select("*").eq("project_id", project!.id).order("created_at"),
        supabase.from("csl_groups").select("*").eq("project_id", project!.id).order("name"),
        supabase.from("csl_supervisors").select("*").eq("project_id", project!.id),
      ]);
      return { participants: p.data ?? [], groups: g.data ?? [], supervisors: s.data ?? [] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["csl-participants", project?.id] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));
  const teacherName = new Map(teachers.map((t) => [t.id, `${t.first_name} ${t.last_name}`]));
  const groupNameMap = new Map((data?.groups ?? []).map((g) => [g.id, g.name]));

  async function addGroup() {
    if (!project || !groupName.trim()) return;
    const { error } = await supabase.from("csl_groups").insert({ school_id: sid, project_id: project.id, name: groupName.trim() });
    if (error) toast.error(error.code === "23505" ? "A group with that name already exists." : error.message);
    else { setGroupName(""); refresh(); }
  }
  async function addSupervisor() {
    if (!project || !teacherId) return;
    const { error } = await supabase.from("csl_supervisors").insert({ school_id: sid, project_id: project.id, teacher_id: teacherId });
    if (error) toast.error(error.code === "23505" ? "That teacher already supervises this project." : error.message);
    else { setTeacherId(""); refresh(); }
  }
  async function add() {
    const learner = learners.find((l) => l.id === learnerId);
    if (!project || !learner) return;
    if (project.grades.length && !project.grades.includes(learner.grade)) {
      toast.warning(`${learner.grade} is not among this project's participating grades (${project.grades.join(", ")}).`);
      return;
    }
    const { error } = await supabase.from("csl_participants").insert({
      school_id: sid, project_id: project.id, learner_id: learner.id,
      assessment_number: learner.assessment_number, grade: learner.grade,
      group_id: groupId === "none" ? null : groupId, role,
    });
    if (error) toast.error(error.code === "23505" ? "This learner is already registered for this project." : error.message);
    else { setLearnerId(""); refresh(); }
  }
  async function removeParticipant(id: string) {
    const { error } = await supabase.from("csl_participants").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  if (!project) return <EmptyState>Choose a project above to manage participants.</EmptyState>;
  const eligible = project.grades.length ? learners.filter((l) => project.grades.includes(l.grade)) : learners;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2 print:hidden">
        <div className="space-y-2 rounded-xl border bg-card p-3">
          <h3 className="text-sm font-semibold">Learner groups</h3>
          <div className="flex gap-2">
            <Input placeholder="Group name (e.g. Team Amani)" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
            <Button variant="outline" onClick={addGroup} disabled={!groupName.trim()}>Add group</Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(data?.groups ?? []).map((g) => <Badge key={g.id} variant="secondary">{g.name}</Badge>)}
            {!!data && !data.groups.length && <p className="text-xs text-muted-foreground">No groups yet — learners can also participate individually.</p>}
          </div>
          <h3 className="pt-2 text-sm font-semibold">Supervising teachers</h3>
          <div className="flex gap-2">
            <Select value={teacherId} onValueChange={setTeacherId}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Choose teacher" /></SelectTrigger>
              <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}</SelectContent>
            </Select>
            <Button variant="outline" onClick={addSupervisor} disabled={!teacherId}>Assign</Button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(data?.supervisors ?? []).map((s) => <Badge key={s.id} variant="outline">{teacherName.get(s.teacher_id) ?? "Teacher"}</Badge>)}
          </div>
        </div>

        <div className="space-y-2 rounded-xl border bg-card p-3">
          <h3 className="text-sm font-semibold">Register a learner</h3>
          <Select value={learnerId} onValueChange={setLearnerId}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Learner (by name / Assessment No.)" /></SelectTrigger>
            <SelectContent>{eligible.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex gap-2">
            <Select value={groupId} onValueChange={setGroupId}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Group (optional)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Individual (no group)</SelectItem>
                {(data?.groups ?? []).map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="member">Member</SelectItem><SelectItem value="leader">Leader</SelectItem></SelectContent>
            </Select>
          </div>
          <Button onClick={add} disabled={!learnerId}>Register</Button>
        </div>
      </div>

      <div className="space-y-2">
        {(data?.participants ?? []).map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
            <p className="font-medium">
              {learnerName.get(p.learner_id) ?? "Former learner"}{" "}
              <span className="text-xs text-muted-foreground">· {p.assessment_number} · {p.grade}</span>
            </p>
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{p.group_id ? groupNameMap.get(p.group_id) ?? "Group" : "Individual"}</Badge>
              {p.role === "leader" && <Badge>Leader</Badge>}
              <Button size="sm" variant="ghost" aria-label="Remove participant" onClick={() => removeParticipant(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
          </div>
        ))}
        {!!data && !data.participants.length && <EmptyState>No participants registered yet.</EmptyState>}
      </div>
    </div>
  );
}

// ---------------- Sessions & Tasks ----------------

function SessionsTab({ sid, project, learners }: { sid: string; project: Project | null; learners: Learner[] }) {
  const qc = useQueryClient();
  const [sessionDate, setSessionDate] = useState("");
  const [activity, setActivity] = useState("");
  const [openSession, setOpenSession] = useState("");

  const { data: sessions } = useQuery({
    queryKey: ["csl-sessions", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase.from("csl_sessions").select("*").eq("project_id", project!.id).order("session_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: attendance } = useQuery({
    queryKey: ["csl-attendance", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const ids = (sessions ?? []).map((s) => s.id);
      if (!ids.length) return [];
      const { data, error } = await supabase.from("csl_attendance").select("*").in("session_id", ids);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: participants } = useQuery({
    queryKey: ["csl-participants", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase.from("csl_participants").select("*").eq("project_id", project!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["csl-sessions", project?.id] }); qc.invalidateQueries({ queryKey: ["csl-attendance", project?.id] }); };
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function addSession() {
    if (!project || !sessionDate || !activity.trim()) return;
    const { error } = await supabase.from("csl_sessions").insert({ school_id: sid, project_id: project.id, session_date: sessionDate, activity: activity.trim() });
    if (error) toast.error(error.message);
    else { setSessionDate(""); setActivity(""); refresh(); }
  }
  async function mark(sessionId: string, learnerId: string, status: "present" | "absent") {
    const existing = (attendance ?? []).find((a) => a.session_id === sessionId && a.learner_id === learnerId);
    const payload = { status };
    const { error } = existing
      ? await supabase.from("csl_attendance").update(payload).eq("id", existing.id)
      : await supabase.from("csl_attendance").insert({ school_id: sid, session_id: sessionId, learner_id: learnerId, ...payload });
    if (error) toast.error(error.message); else refresh();
  }
  async function saveTasks(rowId: string, tasks: string) {
    const { error } = await supabase.from("csl_attendance").update({ tasks_completed: tasks.trim() || null }).eq("id", rowId);
    if (error) toast.error(error.message); else refresh();
  }

  if (!project) return <EmptyState>Choose a project above to record sessions.</EmptyState>;
  const summary = summarizeAttendance((attendance ?? []) as { learner_id: string; status: "present" | "absent" }[]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3 print:hidden">
        <Input type="date" className="w-44" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
        <Input className="min-w-48 flex-1" placeholder="Activity (e.g. Tree planting at the market)" value={activity} onChange={(e) => setActivity(e.target.value)} />
        <Button onClick={addSession} disabled={!sessionDate || !activity.trim()}><Plus className="mr-2 h-4 w-4" />Add session</Button>
      </div>

      {(sessions ?? []).map((s) => {
        const rows = (attendance ?? []).filter((a) => a.session_id === s.id);
        const open = openSession === s.id;
        return (
          <div key={s.id} className="rounded-xl border bg-card p-3 text-sm">
            <button className="flex w-full items-center justify-between text-left" onClick={() => setOpenSession(open ? "" : s.id)}>
              <p className="font-medium">{s.session_date} — {s.activity}</p>
              <Badge variant="secondary">{rows.filter((r) => r.status === "present").length}/{(participants ?? []).length} present</Badge>
            </button>
            {open && (
              <div className="mt-3 space-y-2">
                {(participants ?? []).map((p) => {
                  const row = rows.find((r) => r.learner_id === p.learner_id);
                  return (
                    <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
                      <p className="min-w-40 font-medium">{learnerName.get(p.learner_id) ?? "Former learner"}</p>
                      <div className="flex gap-1">
                        <Button size="sm" variant={row?.status === "present" ? "default" : "outline"} onClick={() => mark(s.id, p.learner_id, "present")}>Present</Button>
                        <Button size="sm" variant={row?.status === "absent" ? "destructive" : "outline"} onClick={() => mark(s.id, p.learner_id, "absent")}>Absent</Button>
                      </div>
                      {row && (
                        <Input
                          className="min-w-48 flex-1" placeholder="Tasks completed"
                          defaultValue={row.tasks_completed ?? ""}
                          onBlur={(e) => { if (e.target.value !== (row.tasks_completed ?? "")) saveTasks(row.id, e.target.value); }}
                        />
                      )}
                    </div>
                  );
                })}
                {!(participants ?? []).length && <p className="text-xs text-muted-foreground">Register participants first.</p>}
              </div>
            )}
          </div>
        );
      })}
      {!!sessions && !sessions.length && <EmptyState>No sessions recorded yet.</EmptyState>}

      {!!summary.length && (
        <div className="rounded-xl border bg-card p-4">
          <h3 className="font-semibold">Participation summary</h3>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="border-b text-left text-muted-foreground"><tr>{["Learner", "Present", "Absent", "Rate"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {summary.map((s) => (
                  <tr key={s.learner_id}>
                    <td className="p-2 font-medium">{learnerName.get(s.learner_id) ?? "Former learner"}</td>
                    <td className="p-2">{s.present}</td>
                    <td className="p-2">{s.absent}</td>
                    <td className="p-2">{s.rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------- Reflections & Feedback ----------------

function ReflectionsTab({ sid, userId, project, learners }: { sid: string; userId: string; project: Project | null; learners: Learner[] }) {
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [kind, setKind] = useState<"progress" | "final">("progress");
  const [reflection, setReflection] = useState("");
  const [collaboration, setCollaboration] = useState("");

  const { data: reflections } = useQuery({
    queryKey: ["csl-reflections", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase.from("csl_reflections").select("*").eq("project_id", project!.id).order("updated_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: participants } = useQuery({
    queryKey: ["csl-participants", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase.from("csl_participants").select("*").eq("project_id", project!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["csl-reflections", project?.id] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function add() {
    if (!project || !learnerId || !reflection.trim()) return;
    const { error } = await supabase.from("csl_reflections").upsert({
      school_id: sid, project_id: project.id, learner_id: learnerId, kind,
      reflection: reflection.trim(), collaboration: collaboration.trim() || null, recorded_by: userId,
    }, { onConflict: "project_id,learner_id,kind" });
    if (error) toast.error(error.message);
    else { setLearnerId(""); setReflection(""); setCollaboration(""); toast.success("Reflection saved."); refresh(); }
  }
  async function saveFeedback(id: string, feedback: string) {
    const { error } = await supabase.from("csl_reflections").update({ teacher_feedback: feedback.trim() || null }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Feedback saved."); refresh(); }
  }

  if (!project) return <EmptyState>Choose a project above to record reflections.</EmptyState>;

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border bg-card p-3 print:hidden">
        <h3 className="text-sm font-semibold">Record a reflection</h3>
        <div className="flex flex-wrap gap-2">
          <Select value={learnerId} onValueChange={setLearnerId}>
            <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="Learner" /></SelectTrigger>
            <SelectContent>{(participants ?? []).map((p) => <SelectItem key={p.id} value={p.learner_id}>{learnerName.get(p.learner_id) ?? "Former learner"} · {p.assessment_number}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={kind} onValueChange={(v) => setKind(v as "progress" | "final")}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="progress">Progress update</SelectItem><SelectItem value="final">Final reflection</SelectItem></SelectContent>
          </Select>
        </div>
        <Textarea rows={3} placeholder="Reflection — what the learner did, learned and would do differently" value={reflection} onChange={(e) => setReflection(e.target.value)} />
        <Textarea rows={2} placeholder="Collaboration notes (optional) — how the learner worked with the group and community" value={collaboration} onChange={(e) => setCollaboration(e.target.value)} />
        <Button onClick={add} disabled={!learnerId || !reflection.trim()}>Save reflection</Button>
      </div>

      {(reflections ?? []).map((r) => (
        <div key={r.id} className="rounded-xl border bg-card p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{learnerName.get(r.learner_id) ?? "Former learner"}</p>
            <Badge variant={r.kind === "final" ? "default" : "secondary"}>{r.kind === "final" ? "Final reflection" : "Progress update"}</Badge>
          </div>
          <p className="mt-2 whitespace-pre-line">{r.reflection}</p>
          {r.collaboration && <p className="mt-1 text-muted-foreground">Collaboration: {r.collaboration}</p>}
          <div className="mt-2">
            <Textarea
              rows={2} defaultValue={r.teacher_feedback ?? ""}
              placeholder="Teacher feedback (saved on leaving the field)"
              onBlur={(e) => { if (e.target.value !== (r.teacher_feedback ?? "")) saveFeedback(r.id, e.target.value); }}
            />
          </div>
        </div>
      ))}
      {!!reflections && !reflections.length && <EmptyState>No reflections recorded yet.</EmptyState>}
    </div>
  );
}

// ---------------- Assessment ----------------

function AssessmentTab({ sid, userId, project, learners, criteria, canManage, refreshRubrics }: {
  sid: string; userId: string; project: Project | null; learners: Learner[];
  criteria: { criterion: string; description: string }[]; canManage: boolean; refreshRubrics: () => void;
}) {
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [newCriterion, setNewCriterion] = useState("");

  const { data: assessments } = useQuery({
    queryKey: ["csl-assessments", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase.from("csl_assessments").select("*").eq("project_id", project!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: participants } = useQuery({
    queryKey: ["csl-participants", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const { data, error } = await supabase.from("csl_participants").select("*").eq("project_id", project!.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["csl-assessments", project?.id] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function setLevel(learner: string, criterion: string, level: CslLevel) {
    if (!project) return;
    const { error } = await supabase.from("csl_assessments").upsert({
      school_id: sid, project_id: project.id, learner_id: learner, criterion, level, assessed_by: userId,
    }, { onConflict: "project_id,learner_id,criterion" });
    if (error) toast.error(error.message); else refresh();
  }
  async function saveFeedback(id: string, feedback: string) {
    const { error } = await supabase.from("csl_assessments").update({ feedback: feedback.trim() || null }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }
  async function addCriterion() {
    if (!newCriterion.trim()) return;
    const { error } = await supabase.from("csl_rubrics").insert({ school_id: sid, criterion: newCriterion.trim(), sort_order: criteria.length });
    if (error) toast.error(error.code === "23505" ? "That criterion already exists." : error.message);
    else { setNewCriterion(""); refreshRubrics(); }
  }

  if (!project) return <EmptyState>Choose a project above to assess learners.</EmptyState>;
  const shown = learnerId ? (participants ?? []).filter((p) => p.learner_id === learnerId) : (participants ?? []);

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Assessment uses your school's own rubric below — these descriptors are a school-approved guidance tool, not an official curriculum grading scale.
      </p>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="All participants" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All participants</SelectItem>
            {(participants ?? []).map((p) => <SelectItem key={p.id} value={p.learner_id}>{learnerName.get(p.learner_id) ?? "Former learner"}</SelectItem>)}
          </SelectContent>
        </Select>
        {canManage && (
          <>
            <Input className="w-full sm:w-64" placeholder="New rubric criterion (management)" value={newCriterion} onChange={(e) => setNewCriterion(e.target.value)} />
            <Button variant="outline" onClick={addCriterion} disabled={!newCriterion.trim()}>Add criterion</Button>
          </>
        )}
      </div>

      <div className="space-y-3">
        {shown.map((p) => (
          <div key={p.id} className="rounded-xl border bg-card p-3 text-sm">
            <p className="font-medium">{learnerName.get(p.learner_id) ?? "Former learner"} <span className="text-xs text-muted-foreground">· {p.assessment_number}</span></p>
            <div className="mt-2 space-y-2">
              {criteria.map((c) => {
                const row = (assessments ?? []).find((a) => a.learner_id === p.learner_id && a.criterion === c.criterion);
                return (
                  <div key={c.criterion} className="rounded-lg border p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{c.criterion}</p>
                        {c.description && <p className="text-xs text-muted-foreground">{c.description}</p>}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {CSL_LEVELS.map((l) => (
                          <Button key={l} size="sm" variant={row?.level === l ? "default" : "outline"} onClick={() => setLevel(p.learner_id, c.criterion, l)}>
                            {CSL_LEVEL_LABELS[l]}
                          </Button>
                        ))}
                      </div>
                    </div>
                    {row && (
                      <Input
                        className="mt-2" placeholder="Feedback (optional)"
                        defaultValue={row.feedback ?? ""}
                        onBlur={(e) => { if (e.target.value !== (row.feedback ?? "")) saveFeedback(row.id, e.target.value); }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {!shown.length && <EmptyState>No participants to assess yet.</EmptyState>}
      </div>
    </div>
  );
}

// ---------------- Summary & Evidence (printable) ----------------

function SummaryTab({ sid, userId, schoolName, project, learners, teachers, criteria, canManage }: {
  sid: string; userId: string; schoolName: string; project: Project | null;
  learners: Learner[]; teachers: Teacher[]; criteria: { criterion: string; description: string }[]; canManage: boolean;
}) {
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);

  const { data } = useQuery({
    queryKey: ["csl-summary", project?.id],
    enabled: !!project,
    queryFn: async () => {
      const [p, g, s, r, a, e] = await Promise.all([
        supabase.from("csl_participants").select("*").eq("project_id", project!.id),
        supabase.from("csl_groups").select("*").eq("project_id", project!.id),
        supabase.from("csl_supervisors").select("*").eq("project_id", project!.id),
        supabase.from("csl_reflections").select("*").eq("project_id", project!.id),
        supabase.from("csl_assessments").select("*").eq("project_id", project!.id),
        supabase.from("csl_evidence").select("*").eq("project_id", project!.id).order("created_at"),
      ]);
      const sessionRows = await supabase.from("csl_sessions").select("id").eq("project_id", project!.id);
      const sessionIds = (sessionRows.data ?? []).map((x) => x.id);
      const att = sessionIds.length
        ? await supabase.from("csl_attendance").select("*").in("session_id", sessionIds)
        : { data: [] as never[] };
      const learnerIds = [...new Set((p.data ?? []).map((x) => x.learner_id))];
      const ce = learnerIds.length
        ? await supabase.from("club_evidence").select("id, path, file_name, caption, learner_id, club_id, clubs(name)").eq("school_id", sid).in("learner_id", learnerIds).order("created_at")
        : { data: [] as never[] };
      return {
        clubEvidence: ce.data ?? [],
        participants: p.data ?? [], groups: g.data ?? [], supervisors: s.data ?? [],
        reflections: r.data ?? [], assessments: a.data ?? [], evidence: e.data ?? [],
        attendance: att.data ?? [], sessionCount: sessionIds.length,
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["csl-summary", project?.id] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));
  const teacherName = new Map(teachers.map((t) => [t.id, `${t.first_name} ${t.last_name}`]));
  const groupNameMap = new Map((data?.groups ?? []).map((g) => [g.id, g.name]));

  async function upload(file: File) {
    if (!project) return;
    const check = checkEvidenceFile(file);
    if (!check.ok) { toast.error(check.reason); return; }
    setUploading(true);
    const path = `${sid}/${project.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const up = await supabase.storage.from("csl-evidence").upload(path, file);
    if (up.error) { setUploading(false); toast.error(`Upload failed: ${up.error.message}`); return; }
    const { error } = await supabase.from("csl_evidence").insert({
      school_id: sid, project_id: project.id, file_name: file.name, path, uploaded_by: userId,
    });
    setUploading(false);
    if (error) toast.error(error.message);
    else { toast.success("Evidence uploaded — visible only to authorised school staff."); refresh(); }
  }
  async function openEvidence(path: string) {
    const { data: signed, error } = await supabase.storage.from("csl-evidence").createSignedUrl(path, 60);
    if (error || !signed) { toast.error(error?.message ?? "Could not open the file."); return; }
    window.open(signed.signedUrl, "_blank", "noopener");
  }
  async function removeEvidence(id: string, path: string) {
    const { error } = await supabase.from("csl_evidence").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    await supabase.storage.from("csl-evidence").remove([path]);
    refresh();
  }

  if (!project) return <EmptyState>Choose a project above to see its summary.</EmptyState>;
  const attendanceSummary = summarizeAttendance((data?.attendance ?? []) as { learner_id: string; status: "present" | "absent" }[]);
  const attendanceByLearner = new Map(attendanceSummary.map((s) => [s.learner_id, s]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print summary</Button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <Upload className="h-4 w-4" /> {uploading ? "Uploading…" : "Upload evidence (photo/PDF, max 10 MB)"}
          <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={uploading}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </label>
      </div>
      <p className="text-xs text-muted-foreground print:hidden">
        Evidence may contain children's personal information — it is stored privately and only authorised school staff can open it. Deletion is restricted to school management.
      </p>

      {!!(data?.evidence.length) && (
        <div className="rounded-xl border bg-card p-3 print:hidden">
          <h3 className="text-sm font-semibold">Evidence files ({data!.evidence.length})</h3>
          <div className="mt-2 space-y-1 text-sm">
            {data!.evidence.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2">
                <button className="text-left underline-offset-2 hover:underline" onClick={() => openEvidence(e.path)}>{e.file_name}</button>
                {canManage && <Button size="sm" variant="ghost" aria-label={`Delete ${e.file_name}`} onClick={() => removeEvidence(e.id, e.path)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border bg-card p-6">
        <ReportLetterhead title="Community Service Learning Report" showTerm printOnly />
        <h2 className="text-lg font-bold">{project.title}</h2>
        <p className="text-sm text-muted-foreground">
          {schoolName} · {project.location ?? "no location"} · {project.start_date ?? "no date"}{project.end_date && project.end_date !== project.start_date ? ` → ${project.end_date}` : ""} · {CSL_STATUS_LABELS[project.status]}
        </p>
        <p className="mt-1 text-sm">Community need: {project.community_need}</p>
        {project.learning_objectives && <p className="mt-1 text-sm">Learning objectives: {project.learning_objectives}</p>}
        {project.planned_activities && <p className="mt-1 text-sm">Planned activities: {project.planned_activities}</p>}
        {!!(data?.supervisors.length) && <p className="mt-1 text-sm">Supervisors: {data!.supervisors.map((s) => teacherName.get(s.teacher_id)).filter(Boolean).join(", ")}</p>}
        <p className="mt-1 text-sm">Sessions held: {data?.sessionCount ?? 0}</p>

        <h3 className="mt-5 font-semibold">Participants ({data?.participants.length ?? 0})</h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b text-left text-muted-foreground"><tr>{["Learner", "Assessment No.", "Grade", "Group", "Role", "Attendance"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {(data?.participants ?? []).map((p) => {
                const att = attendanceByLearner.get(p.learner_id);
                return (
                  <tr key={p.id}>
                    <td className="p-2 font-medium">{learnerName.get(p.learner_id) ?? "Former learner"}</td>
                    <td className="p-2">{p.assessment_number}</td>
                    <td className="p-2">{p.grade}</td>
                    <td className="p-2">{p.group_id ? groupNameMap.get(p.group_id) ?? "—" : "Individual"}</td>
                    <td className="p-2">{p.role}</td>
                    <td className="p-2">{att ? `${att.present}/${att.total} (${att.rate}%)` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!!(data?.reflections.length) && (
          <>
            <h3 className="mt-5 font-semibold">Reflections & teacher feedback</h3>
            <div className="mt-2 space-y-2 text-sm">
              {data!.reflections.map((r) => (
                <div key={r.id} className="rounded-lg border p-2">
                  <p className="font-medium">{learnerName.get(r.learner_id) ?? "Former learner"} · {r.kind === "final" ? "Final reflection" : "Progress update"}</p>
                  <p className="mt-1 whitespace-pre-line">{r.reflection}</p>
                  {r.collaboration && <p className="mt-1 text-muted-foreground">Collaboration: {r.collaboration}</p>}
                  {r.teacher_feedback && <p className="mt-1">Teacher feedback: {r.teacher_feedback}</p>}
                </div>
              ))}
            </div>
          </>
        )}

        {!!(data?.assessments.length) && (
          <>
            <h3 className="mt-5 font-semibold">Rubric assessment (school-approved rubric — not an official grading scale)</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr><th className="p-2 font-medium">Learner</th>{criteria.map((c) => <th key={c.criterion} className="p-2 font-medium">{c.criterion}</th>)}</tr>
                </thead>
                <tbody className="divide-y">
                  {(data?.participants ?? []).map((p) => {
                    const rows = (data?.assessments ?? []).filter((a) => a.learner_id === p.learner_id);
                    if (!rows.length) return null;
                    return (
                      <tr key={p.id}>
                        <td className="p-2 font-medium">{learnerName.get(p.learner_id) ?? "Former learner"}</td>
                        {criteria.map((c) => {
                          const row = rows.find((r) => r.criterion === c.criterion);
                          return <td key={c.criterion} className="p-2">{row ? CSL_LEVEL_LABELS[row.level as CslLevel] : "—"}</td>;
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <EvidencePhotoGrid bucket="csl-evidence" title="Community project field photos"
          empty="No field photos uploaded for this project yet."
          photos={(data?.evidence ?? []).map((e) => ({ id: e.id, path: e.path, file_name: e.file_name, caption: e.caption, label: e.learner_id ? learnerName.get(e.learner_id) : undefined }))} />
        <EvidencePhotoGrid bucket="club-evidence" title="Clubs & Societies Evidence"
          empty="No club or society photos recorded for these learners."
          photos={(data?.clubEvidence ?? []).map((e) => ({ id: e.id, path: e.path, file_name: e.file_name, caption: e.caption, label: [(e.clubs as { name: string } | null)?.name, e.learner_id ? learnerName.get(e.learner_id) : undefined].filter(Boolean).join(" · ") }))} />
      </div>
    </div>
  );
}
