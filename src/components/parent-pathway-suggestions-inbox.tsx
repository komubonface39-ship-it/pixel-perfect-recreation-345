import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

type Suggestion = {
  id: string;
  learner_id: string;
  parent_user_id: string;
  suggested_pathway: string;
  reason: string;
  learner_interests: string | null;
  observed_strengths: string | null;
  supporting_examples: string | null;
  status: string;
  school_response: string | null;
  created_at: string;
  learners?: { first_name: string; last_name: string; assessment_number: string; grade: string } | null;
};

export function ParentPathwaySuggestionsInbox({ schoolId, canManage, userId }: {
  schoolId: string;
  canManage: boolean;
  userId: string;
}) {
  const qc = useQueryClient();
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState("");

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["parent-pathway-suggestions-inbox", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("parent_pathway_suggestions")
        .select("id, learner_id, parent_user_id, suggested_pathway, reason, learner_interests, observed_strengths, supporting_examples, status, school_response, created_at, learners(first_name,last_name,assessment_number,grade)")
        .eq("school_id", schoolId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Suggestion[];
    },
  });

  async function review(item: Suggestion) {
    if (!canManage) return;
    setSavingId(item.id);
    const { error } = await (supabase as any)
      .from("parent_pathway_suggestions")
      .update({
        status: statuses[item.id] || item.status,
        school_response: responses[item.id]?.trim() || null,
        reviewed_by: userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", item.id)
      .eq("school_id", schoolId);
    setSavingId("");
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Parent pathway suggestion review saved.");
    qc.invalidateQueries({ queryKey: ["parent-pathway-suggestions-inbox", schoolId] });
  }

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading parent pathway suggestions…</p>;
  if (error) return <p className="text-sm text-destructive">Parent suggestions could not be loaded. Check migration 0081 and school permissions.</p>;

  return <div className="space-y-3">
    <div><h2 className="text-lg font-semibold">Parent Pathway Suggestions</h2><p className="text-sm text-muted-foreground">Review parent observations alongside learner assessment results, interests, competencies and teacher evidence. Parent suggestions are advisory and do not automatically change a learner’s pathway.</p></div>
    {!data.length ? <p className="rounded-lg border p-4 text-sm text-muted-foreground">No parent pathway suggestions have been submitted.</p> : data.map((item) => {
      const learner = item.learners;
      return <Card key={item.id}>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">{learner ? `${learner.first_name} ${learner.last_name}` : "Linked learner"}</CardTitle><Badge variant={item.status === "considered" ? "default" : "secondary"}>{item.status}</Badge></div>
          {learner && <p className="text-xs text-muted-foreground">{learner.grade} · Assessment No. {learner.assessment_number}</p>}
          <p className="text-xs text-muted-foreground">Submitted {new Date(item.created_at).toLocaleString()}</p>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><b>Suggested pathway:</b> {item.suggested_pathway}</p>
          <p><b>Parent’s reason:</b> {item.reason}</p>
          {item.learner_interests && <p><b>Interests observed:</b> {item.learner_interests}</p>}
          {item.observed_strengths && <p><b>Observed strengths:</b> {item.observed_strengths}</p>}
          {item.supporting_examples && <p><b>Examples:</b> {item.supporting_examples}</p>}
          {item.school_response && <p className="rounded-md bg-muted p-2"><b>Previous school response:</b> {item.school_response}</p>}
          {canManage && <div className="space-y-2 border-t pt-3">
            <div><Label>Review outcome</Label><select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={statuses[item.id] || item.status} onChange={(e) => setStatuses((old) => ({ ...old, [item.id]: e.target.value }))}><option value="reviewed">Reviewed</option><option value="considered">Considered in guidance</option><option value="noted">Noted for discussion</option></select></div>
            <div><Label>Response to parent</Label><Textarea rows={2} value={responses[item.id] ?? item.school_response ?? ""} onChange={(e) => setResponses((old) => ({ ...old, [item.id]: e.target.value }))} placeholder="Explain how the school considered the suggestion or what follow-up is planned." /></div>
            <Button size="sm" onClick={() => review(item)} disabled={savingId === item.id}>{savingId === item.id ? "Saving…" : "Save review and response"}</Button>
          </div>}
        </CardContent>
      </Card>;
    })}
  </div>;
}
