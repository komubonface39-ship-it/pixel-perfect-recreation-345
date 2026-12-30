import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const PATHWAYS = ["STEM", "Social Sciences", "Arts and Sports Science", "Cross-pathway / further exploration"];

type Conversation = {
  id: string;
  conversation_date: string;
  discussion_summary: string;
  learner_responses: string | null;
  observed_competencies: string[];
  strengths: string[];
  career_interests: string[];
  possible_pathways: string[];
  teacher_evidence: string | null;
  learner_aspirations: string | null;
  follow_up_actions: string | null;
  created_at: string;
};

export function CareerConversationTab({ schoolId, learner, termId, userId }: {
  schoolId: string;
  learner: { id: string; first_name: string; last_name: string; grade: string } | null;
  termId: string;
  userId: string;
}) {
  const qc = useQueryClient();
  const [date, setDate] = useState(new Date().toLocaleDateString("en-CA"));
  const [summary, setSummary] = useState("");
  const [responses, setResponses] = useState("");
  const [competencies, setCompetencies] = useState("");
  const [strengths, setStrengths] = useState("");
  const [interests, setInterests] = useState("");
  const [pathways, setPathways] = useState<string[]>([]);
  const [evidence, setEvidence] = useState("");
  const [aspirations, setAspirations] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [saving, setSaving] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["career-conversations", schoolId, learner?.id, termId],
    enabled: !!schoolId && !!learner && !!termId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("career_guidance_conversations")
        .select("*").eq("school_id", schoolId).eq("learner_id", learner!.id)
        .eq("term_id", termId).order("conversation_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Conversation[];
    },
  });

  if (!learner) return <p className="text-sm text-muted-foreground">Choose a learner to record a career discovery conversation.</p>;
  if (!termId) return <p className="text-sm text-muted-foreground">Choose an academic term first.</p>;

  function list(value: string) {
    return value.split(/[\n,;]/).map((v) => v.trim()).filter(Boolean);
  }

  async function save() {
    if (!summary.trim()) {
      toast.error("Enter a summary of the discussion.");
      return;
    }
    setSaving(true);
    const { error } = await (supabase as any).from("career_guidance_conversations").insert({
      school_id: schoolId, learner_id: learner!.id, term_id: termId,
      teacher_id: userId, conversation_date: date, discussion_summary: summary.trim(),
      learner_responses: responses.trim() || null, observed_competencies: list(competencies),
      strengths: list(strengths), career_interests: list(interests), possible_pathways: pathways,
      teacher_evidence: evidence.trim() || null, learner_aspirations: aspirations.trim() || null,
      follow_up_actions: followUp.trim() || null,
    });
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Career discovery conversation saved and added to the learner's report evidence.");
      setSummary(""); setResponses(""); setCompetencies(""); setStrengths(""); setInterests("");
      setPathways([]); setEvidence(""); setAspirations(""); setFollowUp("");
      qc.invalidateQueries({ queryKey: ["career-conversations", schoolId, learner!.id, termId] });
      qc.invalidateQueries({ queryKey: ["career-summary", learner!.id, termId] });
    }
  }

  return <div className="space-y-5">
    <div className="rounded-xl border bg-card p-4">
      <h2 className="font-semibold">Teacher–Learner Career Discovery Conversation</h2>
      <p className="mt-1 text-sm text-muted-foreground">Use an open, supportive talk to understand what the learner enjoys, how they approach tasks, where they demonstrate competencies and what they aspire to do. Record evidence rather than making a final career decision.</p>
      <p className="mt-2 text-sm font-medium">{learner.first_name} {learner.last_name} · {learner.grade}</p>
      <div className="mt-4 grid gap-3">
        <div><Label>Conversation date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><Label>Discussion summary *</Label><Textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="What did you discuss? What examples did the learner share?" /></div>
        <div><Label>Learner’s responses and reflections</Label><Textarea rows={3} value={responses} onChange={(e) => setResponses(e.target.value)} placeholder="Capture the learner’s own words, interests, motivations and explanations." /></div>
        <div><Label>Competencies demonstrated (comma or new-line separated)</Label><Textarea rows={2} value={competencies} onChange={(e) => setCompetencies(e.target.value)} placeholder="e.g. problem solving, communication, creativity, collaboration, digital literacy, leadership" /></div>
        <div><Label>Observed strengths and examples</Label><Textarea rows={3} value={strengths} onChange={(e) => setStrengths(e.target.value)} placeholder="Record specific behaviours, work samples or examples shared during the discussion." /></div>
        <div><Label>Career interests or areas the learner wants to explore</Label><Textarea rows={2} value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="e.g. health, engineering, teaching, agriculture, design, sport, entrepreneurship" /></div>
        <div><Label>Possible pathways to consider (not a placement decision)</Label>
          <div className="flex flex-wrap gap-2">{PATHWAYS.map((p) => <label key={p} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"><input type="checkbox" checked={pathways.includes(p)} onChange={(e) => setPathways((old) => e.target.checked ? [...old, p] : old.filter((x) => x !== p))} />{p}</label>)}</div>
        </div>
        <div><Label>Teacher’s competency evidence and professional observation</Label><Textarea rows={3} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="What did the learner demonstrate? Include context and evidence, not assumptions." /></div>
        <div><Label>Learner’s aspirations and goals</Label><Textarea rows={2} value={aspirations} onChange={(e) => setAspirations(e.target.value)} placeholder="What would the learner like to learn, try or become?" /></div>
        <div><Label>Recommended follow-up / support</Label><Textarea rows={2} value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="Activities, mentorship, subject exploration, parent discussion or another conversation." /></div>
        <Button onClick={save} disabled={saving || !summary.trim()}>{saving ? "Saving conversation…" : "Save conversation to career report"}</Button>
      </div>
    </div>
    <div>
      <h3 className="mb-2 font-semibold">Recorded conversations ({data.length})</h3>
      {isLoading ? <p className="text-sm text-muted-foreground">Loading conversation records…</p> : !data.length ? <p className="text-sm text-muted-foreground">No teacher conversations recorded for this learner and term yet.</p> : <div className="space-y-3">{data.map((item) => <div key={item.id} className="rounded-lg border p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2"><b>{item.conversation_date}</b><Badge variant="secondary">{item.observed_competencies?.length ?? 0} competencies</Badge></div>
        <p className="mt-2">{item.discussion_summary}</p>
        {item.learner_responses && <p className="mt-2"><b>Learner reflection:</b> {item.learner_responses}</p>}
        {!!item.observed_competencies?.length && <p className="mt-2"><b>Competencies:</b> {item.observed_competencies.join(", ")}</p>}
        {!!item.strengths?.length && <p className="mt-1"><b>Strengths:</b> {item.strengths.join(", ")}</p>}
        {!!item.career_interests?.length && <p className="mt-1"><b>Interests:</b> {item.career_interests.join(", ")}</p>}
        {!!item.possible_pathways?.length && <p className="mt-1"><b>Pathways to explore:</b> {item.possible_pathways.join(", ")}</p>}
        {item.teacher_evidence && <p className="mt-1"><b>Teacher evidence:</b> {item.teacher_evidence}</p>}
        {item.learner_aspirations && <p className="mt-1"><b>Aspirations:</b> {item.learner_aspirations}</p>}
        {item.follow_up_actions && <p className="mt-1"><b>Follow-up:</b> {item.follow_up_actions}</p>}
      </div>)}</div>}
    </div>
  </div>;
}

export function CareerConversationEvidence({ schoolId, learnerId, termId }: { schoolId: string; learnerId: string; termId: string }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["career-conversations", schoolId, learnerId, termId],
    enabled: !!schoolId && !!learnerId && !!termId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("career_guidance_conversations")
        .select("*").eq("school_id", schoolId).eq("learner_id", learnerId).eq("term_id", termId)
        .order("conversation_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Conversation[];
    },
  });
  if (isLoading) return <p className="text-xs text-muted-foreground">Loading teacher conversation evidence…</p>;
  if (!data.length) return <p className="text-xs text-muted-foreground">No teacher–learner career conversations recorded this term.</p>;
  return <div className="mt-2 space-y-3">{data.map((item) => <div key={item.id} className="rounded-lg border p-3 text-sm">
    <p className="font-semibold">{item.conversation_date} · Teacher–learner discussion</p>
    <p className="mt-1">{item.discussion_summary}</p>
    {item.learner_responses && <p className="mt-1"><b>Learner’s reflection:</b> {item.learner_responses}</p>}
    {!!item.observed_competencies?.length && <p className="mt-1"><b>Observed competencies:</b> {item.observed_competencies.join(", ")}</p>}
    {!!item.strengths?.length && <p className="mt-1"><b>Strengths:</b> {item.strengths.join(", ")}</p>}
    {!!item.career_interests?.length && <p className="mt-1"><b>Career interests:</b> {item.career_interests.join(", ")}</p>}
    {!!item.possible_pathways?.length && <p className="mt-1"><b>Pathways to consider:</b> {item.possible_pathways.join(", ")}</p>}
    {item.teacher_evidence && <p className="mt-1"><b>Teacher evidence:</b> {item.teacher_evidence}</p>}
    {item.learner_aspirations && <p className="mt-1"><b>Learner aspirations:</b> {item.learner_aspirations}</p>}
    {item.follow_up_actions && <p className="mt-1"><b>Follow-up:</b> {item.follow_up_actions}</p>}
  </div>)}</div>;
}
