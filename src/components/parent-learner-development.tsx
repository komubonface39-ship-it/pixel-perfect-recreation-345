import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

type CareerItem = { kind: string; category: string; term_label: string; body: string; created_at: string };
type Development = {
  leadership: any[];
  sports: any[];
  clubs: any[];
  visits: any[];
  community_service: any[];
  career_assessments: any[];
  career_conversations: any[];
  pathway_suggestions: any[];
};

const PATHWAYS = ["STEM", "Social Sciences", "Arts and Sports Science", "Cross-pathway / further exploration"];

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <Card><CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader><CardContent className="space-y-2 text-sm">{children}</CardContent></Card>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export function ParentLearnerDevelopment({ learner, career = [] }: {
  learner: { id: string; school_id: string; first_name: string; last_name: string };
  career?: CareerItem[];
}) {
  const { userId } = useSchool();
  const qc = useQueryClient();
  const [pathway, setPathway] = useState(PATHWAYS[0]);
  const [reason, setReason] = useState("");
  const [interests, setInterests] = useState("");
  const [strengths, setStrengths] = useState("");
  const [examples, setExamples] = useState("");
  const [saving, setSaving] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["parent-learner-development", learner.id],
    enabled: !!learner.id,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("parent_learner_development", { _learner: learner.id });
      if (error) throw error;
      return data as Development;
    },
  });

  async function submitSuggestion() {
    if (reason.trim().length < 30) {
      toast.error("Please provide a clear reason of at least 30 characters.");
      return;
    }
    if (![interests, strengths, examples].some((value) => value.trim().length > 0)) {
      toast.error("Add at least one supporting detail: your child’s interests, observed strengths or a real example.");
      return;
    }
    setSaving(true);
    const { error } = await (supabase as any).from("parent_pathway_suggestions").insert({
      school_id: learner.school_id,
      learner_id: learner.id,
      parent_user_id: userId,
      suggested_pathway: pathway,
      reason: reason.trim(),
      learner_interests: interests.trim() || null,
      observed_strengths: strengths.trim() || null,
      supporting_examples: examples.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Your pathway suggestion has been sent to the school for review.");
    setReason(""); setInterests(""); setStrengths(""); setExamples("");
    qc.invalidateQueries({ queryKey: ["parent-learner-development", learner.id] });
  }

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading learner development and career evidence…</p>;
  if (error || !data) return <p className="text-sm text-destructive">Learner development records could not be loaded. Please refresh or contact the school.</p>;

  return <div className="mt-4 space-y-4">
    <div>
      <h3 className="text-lg font-semibold">Learner Development & Pathway Guidance</h3>
      <p className="text-sm text-muted-foreground">A view of recorded leadership, participation, visits, service and career guidance for {learner.first_name}. Only records belonging to this linked learner are shown.</p>
    </div>

    <div className="grid gap-4 md:grid-cols-2">
      <Panel title="Leadership & Responsibilities">
        {!data.leadership?.length ? <Empty>No leadership appointment has been recorded.</Empty> : data.leadership.map((x, i) => <div key={i} className="rounded-lg border p-2">
          <p className="font-medium">{x.role_title} <Badge variant="secondary">{x.status}</Badge></p>
          <p className="text-xs text-muted-foreground">{x.appointment_method} · {x.school_year || "School year not recorded"}{x.class_at_appointment ? ` · Class ${x.class_at_appointment}` : ""}</p>
          <p className="text-xs text-muted-foreground">{x.term_start || "Start not recorded"}{x.term_end ? ` – ${x.term_end}` : ""}</p>
        </div>)}
      </Panel>

      <Panel title="Sports & Competitions">
        {!data.sports?.length ? <Empty>No sports team or competition participation has been recorded.</Empty> : data.sports.map((x, i) => <div key={i} className="rounded-lg border p-2">
          <p className="font-medium">{x.name} {x.team ? `· ${x.team}` : ""}</p>
          <p className="text-xs text-muted-foreground">{x.kind} · {x.position || x.detail || "Participation recorded"}{x.date ? ` · ${x.date}` : ""}</p>
        </div>)}
      </Panel>

      <Panel title="Clubs & Societies">
        {!data.clubs?.length ? <Empty>No club membership has been recorded.</Empty> : data.clubs.map((x, i) => <div key={i} className="rounded-lg border p-2">
          <p className="font-medium">{x.name} <Badge variant="secondary">{x.status}</Badge></p>
          <p className="text-xs text-muted-foreground">{x.category} · {x.role} · Joined {x.joined_at}</p>
          {x.end_comment && <p className="text-xs">Record: {x.end_comment}</p>}
        </div>)}
      </Panel>

      <Panel title="Educational Visits & Trips">
        {!data.visits?.length ? <Empty>No approved learner visit or trip record has been found.</Empty> : data.visits.map((x, i) => <div key={i} className="rounded-lg border p-2">
          <p className="font-medium">{x.title}</p>
          <p className="text-xs text-muted-foreground">{x.destination} · {x.start_date || "Date not recorded"}{x.end_date ? ` – ${x.end_date}` : ""}</p>
          <p className="text-xs">{x.purpose}</p>
          <p className="text-xs text-muted-foreground">Trip status: {x.status} · Learner attended: {x.attended ? "Yes" : "Not recorded as attended"}</p>
        </div>)}
      </Panel>
    </div>

    <Panel title="Community Service Learning & Teacher Comments">
      {!data.community_service?.length ? <Empty>No approved community service learning participation has been recorded.</Empty> : data.community_service.map((x, i) => <div key={i} className="rounded-lg border p-3">
        <p className="font-medium">{x.project} <Badge variant="secondary">{x.status}</Badge></p>
        <p className="text-xs text-muted-foreground">{x.location || "Location not recorded"} · Role: {x.role}</p>
        <p className="text-xs">Community need: {x.community_need}</p>
        {x.reflection && <p className="mt-1">Learner reflection: {x.reflection}</p>}
        {x.collaboration && <p className="mt-1">Collaboration: {x.collaboration}</p>}
        {x.teacher_feedback && <p className="mt-1 rounded-md bg-muted p-2"><b>Teacher comment:</b> {x.teacher_feedback}</p>}
        {!!x.assessments?.length && <div className="mt-2 space-y-1">{x.assessments.map((a: any, j: number) => <p key={j} className="text-xs">{a.criterion}: {a.level}{a.feedback ? ` — ${a.feedback}` : ""}</p>)}</div>}
      </div>)}
    </Panel>

    <Panel title="Career Assessment & Guidance">
      {!career.length ? <Empty>No career questionnaire responses or teacher guidance comments are available yet.</Empty> : career.map((x, i) => <div key={i} className="rounded-lg border p-2">
        <p className="text-xs text-muted-foreground">{x.category} · {x.term_label} · {x.kind}</p>
        <p className="whitespace-pre-wrap">{x.body}</p>
      </div>)}
      {!data.career_assessments?.length ? <p className="pt-2 text-xs text-muted-foreground">No completed career pathway assessment has been recorded yet.</p> : data.career_assessments.map((x, i) => <div key={i} className="rounded-lg border p-3">
        <p className="font-medium">Career pathway assessment · {x.term}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <p className="rounded-md bg-muted p-2">STEM: {x.stem_pct == null ? "—" : `${x.stem_pct}%`}</p>
          <p className="rounded-md bg-muted p-2">Social Sciences: {x.social_pct == null ? "—" : `${x.social_pct}%`}</p>
          <p className="rounded-md bg-muted p-2">Arts & Sports Science: {x.arts_pct == null ? "—" : `${x.arts_pct}%`}</p>
        </div>
        {x.recommended_pathway && <p className="mt-2"><b>Recorded recommendation:</b> {x.recommended_pathway}{x.secondary_pathway ? ` · Also explore: ${x.secondary_pathway}` : ""}</p>}
        {x.guidance_note && <p className="mt-1">{x.guidance_note}</p>}
        <p className="mt-1 text-xs text-muted-foreground">Completed: {x.completed_at ? new Date(x.completed_at).toLocaleDateString() : "Date not recorded"}</p>
      </div>)}
      {!data.career_conversations?.length ? <p className="pt-2 text-xs text-muted-foreground">No teacher–learner career discovery conversation has been published yet.</p> : data.career_conversations.map((x, i) => <div key={i} className="rounded-lg border p-3">
        <p className="font-medium">Teacher career conversation · {x.date}</p>
        <p>{x.summary}</p>
        {!!x.competencies?.length && <p className="text-xs">Competencies: {x.competencies.join(", ")}</p>}
        {!!x.strengths?.length && <p className="text-xs">Strengths: {x.strengths.join(", ")}</p>}
        {!!x.interests?.length && <p className="text-xs">Interests: {x.interests.join(", ")}</p>}
        {!!x.possible_pathways?.length && <p className="text-xs">Pathways discussed: {x.possible_pathways.join(", ")}</p>}
        {x.teacher_evidence && <p className="text-xs">Teacher evidence: {x.teacher_evidence}</p>}
        {x.aspirations && <p className="text-xs">Learner aspirations: {x.aspirations}</p>}
        {x.follow_up && <p className="text-xs">Follow-up: {x.follow_up}</p>}
      </div>)}
      <p className="text-xs text-muted-foreground">Career assessment information is guidance for discussion. It should not be treated as a final placement decision or a guarantee of a future career.</p>
    </Panel>

    <Panel title="Suggest a Pathway for Your Child">
      <p className="text-xs text-muted-foreground">Parents can share a suggested pathway and explain the evidence behind it. The school’s career guidance team will review it alongside the learner’s interests, assessment, demonstrated competencies and teacher observations. A parent suggestion does not automatically change the school recommendation or pathway placement.</p>
      <div className="rounded-md bg-muted p-3 text-xs"><b>What counts as a valid reason?</b><ul className="mt-1 list-disc space-y-1 pl-4"><li>A sustained interest the learner shows voluntarily, not only an interest chosen by the parent.</li><li>Demonstrated strengths or competencies, with examples from schoolwork, projects, sports, leadership or service.</li><li>Relevant learning progress and willingness to practise or improve.</li><li>Real activities, experiences or career exposure that have helped the learner understand the pathway.</li></ul><p className="mt-2">Avoid basing a suggestion only on prestige, expected income, popularity or a parent’s preference. The learner’s own voice and the school’s assessment should also be considered.</p></div>
      <div className="space-y-3">
        <div><Label>Suggested pathway</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm" value={pathway} onChange={(e) => setPathway(e.target.value)}>{PATHWAYS.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
        <div><Label>Why do you suggest this pathway? (required)</Label><Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Explain the reasons in at least 30 characters and add at least one supporting interest, strength or real example." /></div>
        <div><Label>What interests has your child shown?</Label><Textarea value={interests} onChange={(e) => setInterests(e.target.value)} rows={2} placeholder="For example: science, helping people, farming, business, music, design or sport." /></div>
        <div><Label>What strengths have you observed?</Label><Textarea value={strengths} onChange={(e) => setStrengths(e.target.value)} rows={2} placeholder="Describe abilities, habits or competencies you have personally observed." /></div>
        <div><Label>Supporting examples</Label><Textarea value={examples} onChange={(e) => setExamples(e.target.value)} rows={2} placeholder="Give examples from home, projects, sports, leadership, hobbies or community activities." /></div>
        <Button onClick={submitSuggestion} disabled={saving || reason.trim().length < 30 || ![interests, strengths, examples].some((value) => value.trim().length > 0)}>{saving ? "Sending suggestion…" : "Send pathway suggestion to school"}</Button>
      </div>
      <div className="space-y-2 border-t pt-3">
        <p className="font-medium">Your submitted suggestions</p>
        {!data.pathway_suggestions?.length ? <Empty>You have not submitted a pathway suggestion yet.</Empty> : data.pathway_suggestions.map((x, i) => <div key={x.id ?? i} className="rounded-lg border p-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><b>{x.pathway}</b><Badge variant={x.status === "considered" ? "default" : "secondary"}>{x.status}</Badge></div>
          <p className="mt-1">{x.reason}</p>
          {x.school_response && <p className="mt-1 text-xs"><b>School response:</b> {x.school_response}</p>}
          <p className="mt-1 text-xs text-muted-foreground">{new Date(x.created_at).toLocaleDateString()}</p>
        </div>)}
      </div>
    </Panel>
  </div>;
}
