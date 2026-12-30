import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Props = { schoolId: string };

export function Grade2PromotionAssessmentEditor({ schoolId }: Props) {
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [values, setValues] = useState<Record<string, { score: string; comment: string }>>({});
  const [saving, setSaving] = useState(false);

  const { data, isPending, error } = useQuery({
    queryKey: ["grade2-promotion-assessments", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const historyResult = await supabase.from("learner_history")
        .select("learner_id")
        .eq("school_id", schoolId)
        .eq("event", "grade")
        .eq("from_value", "Grade 2")
        .eq("to_value", "Grade 3");
      if (historyResult.error) throw historyResult.error;
      const promotedIds = [...new Set((historyResult.data ?? []).map((row) => row.learner_id))];
      if (!promotedIds.length) return { learners: [], assessments: [] };

      const [learnersResult, classesResult] = await Promise.all([
        supabase.from("learners").select("id,first_name,last_name,assessment_number")
          .eq("school_id", schoolId).eq("grade", "Grade 3").eq("status", "active")
          .in("id", promotedIds).order("last_name"),
        supabase.from("classes").select("id").eq("school_id", schoolId).eq("grade", "Grade 2"),
      ]);
      if (learnersResult.error) throw learnersResult.error;
      if (classesResult.error) throw classesResult.error;
      const classIds = (classesResult.data ?? []).map((row) => row.id);
      if (!classIds.length) return { learners: learnersResult.data ?? [], assessments: [] };

      const assessmentsResult = await supabase.from("assessments")
        .select("id,title,kind,max_score,class_id,term_id")
        .eq("school_id", schoolId).in("class_id", classIds)
        .order("created_at", { ascending: false });
      if (assessmentsResult.error) throw assessmentsResult.error;
      return { learners: learnersResult.data ?? [], assessments: assessmentsResult.data ?? [] };
    },
  });

  const selectedLearner = data?.learners.find((learner) => learner.id === learnerId) ?? data?.learners[0];
  const assessmentIds = useMemo(() => (data?.assessments ?? []).map((item) => item.id), [data?.assessments]);
  const { data: marks = [], isPending: marksPending } = useQuery({
    queryKey: ["grade2-promoted-learner-marks", schoolId, selectedLearner?.id, assessmentIds],
    enabled: !!selectedLearner && assessmentIds.length > 0,
    queryFn: async () => {
      const { data: rows, error: marksError } = await supabase.from("assessment_marks")
        .select("assessment_id,score,comment")
        .eq("school_id", schoolId).eq("learner_id", selectedLearner!.id)
        .in("assessment_id", assessmentIds);
      if (marksError) throw marksError;
      return rows ?? [];
    },
  });

  useEffect(() => {
    if (!data?.learners.length) { setLearnerId(""); return; }
    if (!data.learners.some((learner) => learner.id === learnerId)) setLearnerId(data.learners[0].id);
  }, [data, learnerId]);

  useEffect(() => {
    const next: typeof values = {};
    for (const assessment of data?.assessments ?? []) {
      const mark = marks.find((row) => row.assessment_id === assessment.id);
      next[assessment.id] = { score: mark?.score == null ? "" : String(mark.score), comment: mark?.comment ?? "" };
    }
    setValues(next);
  }, [data?.assessments, marks]);

  if (isPending) return <p className="text-sm text-muted-foreground">Checking Grade 2 promotion history…</p>;
  if (error) return <EmptyState>Could not load promoted learners’ Grade 2 assessments.</EmptyState>;
  if (!data?.learners.length) return null;
  if (!data.assessments.length) return <EmptyState>No Grade 2 assessments were found for this school.</EmptyState>;

  async function save() {
    if (!selectedLearner) return;
    for (const assessment of data!.assessments) {
      const value = values[assessment.id] ?? { score: "", comment: "" };
      if (value.score !== "" && (!Number.isFinite(Number(value.score)) || Number(value.score) < 0 || Number(value.score) > Number(assessment.max_score))) {
        toast.error(`Enter a valid mark from 0 to ${assessment.max_score} for “${assessment.title}”.`);
        return;
      }
    }
    setSaving(true);
    const rows = data!.assessments.map((assessment) => {
      const value = values[assessment.id] ?? { score: "", comment: "" };
      return {
        assessment_id: assessment.id,
        learner_id: selectedLearner.id,
        school_id: schoolId,
        score: value.score === "" ? null : Number(value.score),
        comment: value.comment || null,
      };
    });
    const { error: saveError } = await supabase.from("assessment_marks").upsert(rows, { onConflict: "assessment_id,learner_id" });
    setSaving(false);
    if (saveError) { toast.error(saveError.message); return; }
    toast.success(`Saved Grade 2 assessment corrections for ${selectedLearner.first_name} ${selectedLearner.last_name}.`);
    await qc.invalidateQueries({ queryKey: ["grade2-promoted-learner-marks", schoolId, selectedLearner.id] });
    await qc.invalidateQueries({ queryKey: ["marks"] });
    await qc.invalidateQueries({ queryKey: ["end-term-workspace", schoolId] });
  }

  return (
    <section className="mt-6 rounded-xl border bg-card p-4">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Previous Grade 2 assessments</h2>
          <p className="text-sm text-muted-foreground">Available only for learners with a recorded Grade 2 → Grade 3 promotion.</p>
        </div>
        <Badge variant="secondary">Promoted learners only</Badge>
      </div>
      <div className="mb-4 max-w-xl space-y-1.5">
        <Label htmlFor="grade2-promoted-learner">Select promoted learner</Label>
        <Select value={selectedLearner?.id ?? ""} onValueChange={setLearnerId}>
          <SelectTrigger id="grade2-promoted-learner"><SelectValue placeholder="Choose learner" /></SelectTrigger>
          <SelectContent>
            {data.learners.map((learner) => (
              <SelectItem key={learner.id} value={learner.id}>
                {learner.first_name} {learner.last_name} · {learner.assessment_number}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {marksPending ? <p className="text-sm text-muted-foreground">Loading assessment marks…</p> : (
        <div className="space-y-4">
          {data.assessments.map((assessment) => {
            const value = values[assessment.id] ?? { score: "", comment: "" };
            return (
              <div key={assessment.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1.5fr)] md:items-start">
                <div>
                  <p className="font-medium">{assessment.title}</p>
                  <p className="text-xs text-muted-foreground">{assessment.kind} · maximum {assessment.max_score}</p>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`grade2-score-${assessment.id}`}>Mark</Label>
                  <Input id={`grade2-score-${assessment.id}`} type="number" min="0" max={assessment.max_score} step="any"
                    value={value.score}
                    onChange={(event) => setValues((current) => ({ ...current, [assessment.id]: { ...value, score: event.target.value } }))} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`grade2-comment-${assessment.id}`}>Comment</Label>
                  <Textarea id={`grade2-comment-${assessment.id}`} rows={2} value={value.comment}
                    onChange={(event) => setValues((current) => ({ ...current, [assessment.id]: { ...value, comment: event.target.value } }))} />
                </div>
              </div>
            );
          })}
          <div className="flex justify-end">
            <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save Grade 2 Corrections"}</Button>
          </div>
        </div>
      )}
    </section>
  );
}
