import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CheckCircle2, Loader2, ScanText, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { extractLibraryDocument } from "@/lib/curriculum-planner.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/page-header";
import { FieldBlock, SimpleSelect } from "./shared";
import { statusTone, STATUS_LABEL, useClDocuments, type ClEntry } from "./shared-data";

const TEXT_FIELDS = [
  ["specific_outcomes", "Specific learning outcomes"],
  ["key_inquiry_questions", "Key inquiry questions"],
  ["learning_experiences", "Suggested learning experiences"],
  ["core_competencies", "Core competencies"],
  ["values_text", "Values"],
  ["pcis", "PCIs"],
  ["resources", "Learning resources"],
  ["assessment_methods", "Assessment methods"],
] as const;

function EntryCard({ entry, onChanged }: { entry: ClEntry; onChanged: () => void }) {
  const [e, setE] = useState(entry);
  const dirty = JSON.stringify(e) !== JSON.stringify(entry);
  const low = entry.confidence !== null && Number(entry.confidence) < 0.6;
  async function save(status?: "approved" | "draft") {
    if (!e.strand.trim() || !e.sub_strand.trim())
      return void toast.error("Strand and sub-strand are required.");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("cl_curriculum_entries")
      .update({
        strand: e.strand,
        sub_strand: e.sub_strand,
        specific_outcomes: e.specific_outcomes,
        key_inquiry_questions: e.key_inquiry_questions,
        learning_experiences: e.learning_experiences,
        core_competencies: e.core_competencies,
        values_text: e.values_text,
        pcis: e.pcis,
        resources: e.resources,
        assessment_methods: e.assessment_methods,
        suggested_lessons: e.suggested_lessons,
        ...(status
          ? {
              status,
              approved_by: status === "approved" ? (u.user?.id ?? null) : null,
              approved_at: status === "approved" ? new Date().toISOString() : null,
            }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", e.id);
    if (error) return void toast.error("Could not save this entry.");
    toast.success(status === "approved" ? "Entry approved." : "Entry saved.");
    onChanged();
  }
  async function remove() {
    if (!confirm(`Remove “${entry.sub_strand}”?`)) return;
    const { error } = await supabase.from("cl_curriculum_entries").delete().eq("id", entry.id);
    if (error) toast.error("Could not remove the entry.");
    else onChanged();
  }
  return (
    <article
      className={`space-y-3 rounded-xl border bg-card p-4 ${low ? "border-destructive/60" : ""}`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <div className="grid min-w-0 gap-2 sm:grid-cols-[1fr_1fr_8rem]">
          <FieldBlock label="Strand" htmlFor={`s-${e.id}`}>
            <Input
              id={`s-${e.id}`}
              value={e.strand}
              onChange={(x) => setE({ ...e, strand: x.target.value })}
            />
          </FieldBlock>
          <FieldBlock label="Sub-strand" htmlFor={`ss-${e.id}`}>
            <Input
              id={`ss-${e.id}`}
              value={e.sub_strand}
              onChange={(x) => setE({ ...e, sub_strand: x.target.value })}
            />
          </FieldBlock>
          <FieldBlock label="Lessons" htmlFor={`l-${e.id}`}>
            <Input
              id={`l-${e.id}`}
              inputMode="numeric"
              value={e.suggested_lessons ?? ""}
              onChange={(x) => {
                const n = parseInt(x.target.value, 10);
                setE({ ...e, suggested_lessons: Number.isFinite(n) && n > 0 ? n : null });
              }}
            />
          </FieldBlock>
        </div>
        <Badge variant={statusTone(entry.status)}>
          {STATUS_LABEL[entry.status] ?? entry.status}
        </Badge>
      </div>
      {low && (
        <p className="text-xs text-destructive">
          Low reading confidence ({Math.round(Number(entry.confidence) * 100)}%) — check this
          against the PDF.
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {TEXT_FIELDS.map(([k, label]) => (
          <FieldBlock key={k} label={label} htmlFor={`${k}-${e.id}`}>
            <Textarea
              id={`${k}-${e.id}`}
              rows={3}
              value={e[k]}
              placeholder="Not stated in the design"
              onChange={(x) => setE({ ...e, [k]: x.target.value })}
            />
          </FieldBlock>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={!dirty} onClick={() => save()}>
          Save
        </Button>
        {entry.status !== "approved" ? (
          <Button size="sm" onClick={() => save("approved")}>
            <CheckCircle2 className="mr-1 h-4 w-4" />
            Approve
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => save("draft")}>
            Return to draft
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Remove ${entry.sub_strand}`}
          onClick={remove}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </article>
  );
}

export function DesignsTab() {
  const qc = useQueryClient();
  const extract = useServerFn(extractLibraryDocument);
  const { data: docs = [] } = useClDocuments();
  const designs = docs.filter((d) => d.doc_type === "curriculum_design");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const doc = designs.find((d) => d.id === id) ?? null;
  const entries = useQuery({
    queryKey: ["cl-entries", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cl_curriculum_entries")
        .select("*")
        .eq("document_id", id)
        .order("position");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["cl-entries", id] });
    qc.invalidateQueries({ queryKey: ["cl-documents"] });
  };

  async function read() {
    setBusy(true);
    try {
      const r = await extract({ data: { documentId: id } });
      if (r.ok) toast.success(`${r.count} sub-strands read. Review and approve them below.`);
      else toast.error(r.error);
    } catch {
      toast.error("Reading failed. Please try again.");
    } finally {
      setBusy(false);
      refresh();
    }
  }
  async function approveAll() {
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("cl_curriculum_entries")
      .update({
        status: "approved",
        approved_by: u.user?.id ?? null,
        approved_at: new Date().toISOString(),
      })
      .eq("document_id", id)
      .eq("status", "draft");
    if (error) return void toast.error("Could not approve entries.");
    await supabase.from("cl_documents").update({ extraction_status: "approved" }).eq("id", id);
    toast.success("All entries approved — this design can now be used for generation.");
    refresh();
  }

  if (!designs.length)
    return (
      <EmptyState>
        Upload a PDF with the type “KICD curriculum design” in the Curriculum Library first.
      </EmptyState>
    );
  const list = entries.data ?? [];
  const drafts = list.filter((e) => e.status === "draft").length;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
        <FieldBlock label="Curriculum design" htmlFor="cd-pick">
          <SimpleSelect
            id="cd-pick"
            value={id}
            onChange={setId}
            placeholder="Choose a design"
            options={designs.map((d) => ({
              value: d.id,
              label: `${d.grade} · ${d.learning_area} — ${d.title}`,
            }))}
          />
        </FieldBlock>
        {doc && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={read} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ScanText className="mr-2 h-4 w-4" />
              )}
              {busy
                ? "Reading the PDF… this can take a few minutes"
                : list.length
                  ? "Read again"
                  : "Read curriculum"}
            </Button>
            {drafts > 0 && (
              <Button variant="outline" onClick={approveAll}>
                Approve all ({drafts})
              </Button>
            )}
          </div>
        )}
      </div>
      {doc && (
        <p className="text-sm text-muted-foreground">
          Status:{" "}
          <Badge variant={statusTone(doc.extraction_status)}>
            {STATUS_LABEL[doc.extraction_status] ?? doc.extraction_status}
          </Badge>
          {doc.extraction_error ? ` — ${doc.extraction_error}` : ""}. Reading again replaces draft
          entries only; approved entries are kept. Empty fields mean the design did not state them.
        </p>
      )}
      {doc &&
        (entries.isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !list.length ? (
          <EmptyState>
            No entries yet. Click “Read curriculum” to extract strands and sub-strands.
          </EmptyState>
        ) : (
          list.map((e) => (
            <EntryCard key={`${e.id}-${e.updated_at}`} entry={e} onChanged={refresh} />
          ))
        ))}
    </div>
  );
}
