import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { generateLaboratoryManual } from "@/lib/curriculum-planner.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FieldBlock, SimpleSelect } from "./shared";
import { EmptyState } from "@/components/page-header";

type ApprovedEntry = {
  id: string; strand: string; sub_strand: string; specific_outcomes: string; learning_experiences: string; assessment_methods: string;
  cl_documents: { title: string; grade: string; learning_area: string } | null;
};

export function LaboratoryManualTab({ onOpen }: { onOpen: (id: string) => void }) {
  const { school } = useSchool();
  const qc = useQueryClient();
  const run = useServerFn(generateLaboratoryManual);
  const [entryId, setEntryId] = useState("");
  const [activityType, setActivityType] = useState("hands_on");
  const [resources, setResources] = useState("");
  const [activityBrief, setActivityBrief] = useState("");
  const [groupSize, setGroupSize] = useState("5");
  const [duration, setDuration] = useState("60");
  const [localContext, setLocalContext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const entries = useQuery({
    queryKey: ["cl-lab-approved-entries"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cl_curriculum_entries")
        .select("id, strand, sub_strand, specific_outcomes, learning_experiences, assessment_methods, cl_documents!inner(title, grade, learning_area)")
        .eq("status", "approved")
        .order("position");
      if (error) throw error;
      return ((data ?? []) as unknown as ApprovedEntry[]).filter((e) => /science/i.test(e.cl_documents?.learning_area ?? ""));
    },
  });
  const selected = entries.data?.find((e) => e.id === entryId);

  useEffect(() => {
    setActivityBrief(selected?.learning_experiences?.trim() ?? "");
  }, [entryId, selected?.learning_experiences]);

  async function generate() {
    setError("");
    if (!school?.id) return setError("Select an active school first.");
    if (!selected) return setError("Choose an approved curriculum sub-strand.");
    const g = Number(groupSize), mins = Number(duration);
    if (!Number.isInteger(g) || g < 1 || g > 100) return setError("Enter a learner group size from 1 to 100.");
    if (!Number.isInteger(mins) || mins < 10 || mins > 240) return setError("Duration must be between 10 and 240 minutes.");
    setBusy(true);
    try {
      const result = await run({ data: {
        entryId, schoolId: school.id,
        activityType: activityType as "hands_on" | "demonstration" | "fieldwork" | "simulation",
        availableResources: resources, activityBrief, learnerGroupSize: g, durationMinutes: mins, localContext,
      }});
      if (!result.ok) { setError(result.error); return; }
      toast.success("STEM laboratory manual generated and saved.");
      qc.invalidateQueries({ queryKey: ["cl-generated"] });
      onOpen(result.id);
    } catch {
      setError("The manual could not be generated. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <div>
        <h2 className="font-semibold">Science Laboratory Manual Generator</h2>
        <p className="mt-1 text-sm text-muted-foreground">Generate a Science practical-work manual from an approved Science curriculum design. Includes a performance checklist with EE, ME, AE and BE descriptors. Review every activity and complete the school's risk assessment before learners begin.</p>
      </div>
      {entries.isLoading ? <p className="text-sm text-muted-foreground">Loading approved curriculum entries…</p> :
        entries.isError ? <EmptyState>Approved curriculum entries could not be loaded. Refresh and try again.</EmptyState> :
        !entries.data?.length ? <EmptyState>No approved Science curriculum entries found. Approve a Science curriculum design first.</EmptyState> :
        <>
          <FieldBlock label="Approved curriculum sub-strand" htmlFor="lab-entry">
            <SimpleSelect id="lab-entry" value={entryId} onChange={setEntryId}
              options={entries.data.map((e) => ({ value: e.id, label: `${e.cl_documents?.learning_area ?? "Learning area"} · ${e.cl_documents?.grade ?? ""} · ${e.strand} / ${e.sub_strand}` }))} />
          </FieldBlock>
          {selected && <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <p><b>Approved design:</b> {selected.cl_documents?.title}</p>
            <p><b>Learning outcome:</b> {selected.specific_outcomes || "Not stated in the approved entry."}</p><p><b>Official assessment guidance:</b> {selected.assessment_methods || "Not stated in the approved entry; proposed checklist requires teacher review."}</p>
          </div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <FieldBlock label="Suggested practical activity — edit before generating" htmlFor="lab-activity-brief">
            <Textarea
              id="lab-activity-brief"
              rows={4}
              value={activityBrief}
              onChange={(e) => setActivityBrief(e.target.value)}
              placeholder="A suggested activity based on the approved sub-strand learning experiences will appear here. Review and adapt it to your learners and available resources."
            />
            <p className="text-xs text-muted-foreground">
              This starts with the learning experiences in the approved curriculum entry. You can change, add to or replace the suggestion. The manual will follow your edited activity.
            </p>
          </FieldBlock>
          <FieldBlock label="Practical activity type" htmlFor="lab-type">
              <SimpleSelect id="lab-type" value={activityType} onChange={setActivityType} options={[
                { value: "hands_on", label: "Learner hands-on practical" },
                { value: "demonstration", label: "Teacher-led demonstration" },
                { value: "fieldwork", label: "Field observation / investigation" },
                { value: "simulation", label: "Simulation / model activity" },
              ]}/>
            </FieldBlock>
            <FieldBlock label="Learners per group" htmlFor="lab-group">
              <Input id="lab-group" type="number" min="1" max="100" value={groupSize} onChange={(e) => setGroupSize(e.target.value)} />
            </FieldBlock>
            <FieldBlock label="Activity duration (minutes)" htmlFor="lab-duration">
              <Input id="lab-duration" type="number" min="10" max="240" value={duration} onChange={(e) => setDuration(e.target.value)} />
            </FieldBlock>
          </div>
          <FieldBlock label="Available apparatus and materials (optional)" htmlFor="lab-resources">
            <Textarea id="lab-resources" rows={3} value={resources} onChange={(e) => setResources(e.target.value)} placeholder="List what the school actually has. The generator will not assume unavailable equipment." />
          </FieldBlock>
          <FieldBlock label="Local school context (optional)" htmlFor="lab-context">
            <Textarea id="lab-context" rows={2} value={localContext} onChange={(e) => setLocalContext(e.target.value)} placeholder="For example: school garden, nearby stream, limited laboratory facilities…" />
          </FieldBlock>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button onClick={generate} disabled={busy || !entryId || !school?.id}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Sparkles className="mr-2 h-4 w-4"/>}
            {busy ? "Preparing practical manual…" : "Generate laboratory manual"}
          </Button>
          <p className="text-xs text-muted-foreground">Generated manuals are saved in My Documents. AI-generated safety guidance is not a substitute for a qualified teacher's risk assessment or school safety procedures.</p>
        </>
      }
    </section>
  );
}
