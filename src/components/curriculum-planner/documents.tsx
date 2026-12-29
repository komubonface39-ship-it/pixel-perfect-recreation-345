
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Copy,
  Eye,
  FileDown,
  History,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import {
  applySchemeRemarkSuggestions,
  type LessonPlanContent,
  type LaboratoryManualContent,
  type SchemeContent,
  type SchemeRow,
} from "@/lib/curriculum-planner";
import { useServerFn } from "@tanstack/react-start";
import { suggestSchemeRemarks } from "@/lib/curriculum-planner.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/page-header";
import { FieldBlock, SimpleSelect } from "./shared";
import {
  statusTone,
  STATUS_LABEL,
  useClSettings,
  useGeneratedDocs,
  type ClGenerated,
} from "./shared-data";
import { PrintView } from "./print-view";
import { SchemeSummaryLine } from "./calendar-entries";
import { SchedulePanel } from "./schedule-panel";
import { formatDay, movedLessonPlan, reschedule, scheduledDates } from "@/lib/scheme-calendar";
import { PlannerRecords } from "./records";

const KIND_LABEL: Record<string, string> = {
  scheme: "Scheme of work",
  lesson_plan: "Lesson plan",
  records_of_work: "Records of Work",
  presentation: "Presentation",
  laboratory_manual: "Science laboratory manual",
  curriculum_activity: "Curriculum activity & observation checklist",
};

type PresentationSlide = {
  title: string;
  content: string[];
  teacher_notes: string;
  activity: string;
};

type PresentationContent = {
  subject: string;
  grade: string;
  topic: string;
  objectives: string;
  duration: number;
  slide_count: number;
  slides: PresentationSlide[];
  selected_entry_id?: string | null;
};

export function DocumentsTab({ onOpen }: { onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const { data: docs = [], isLoading, isError } = useGeneratedDocs();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("all");
  const [removing, setRemoving] = useState<{ id: string; title: string } | null>(null);

  const shown = useMemo(
    () =>
      docs.filter(
        (d) =>
          (kind === "all" || d.kind === kind) &&
          (!q.trim() ||
            `${d.title} ${d.grade} ${d.learning_area}`
              .toLowerCase()
              .includes(q.trim().toLowerCase())),
      ),
    [docs, q, kind],
  );

  async function duplicate(id: string) {
    const { data: d, error: fetchError } = await supabase
      .from("cl_generated_docs")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError || !d) {
      toast.error("Could not copy the document.");
      return;
    }

    const {
      id: _i,
      created_at: _c,
      updated_at: _u,
      version: _v,
      approved_at: _a,
      created_by: _b,
      ...rest
    } = d;

    const { data: n, error } = await supabase
      .from("cl_generated_docs")
      .insert({ ...rest, title: `${d.title} (copy)`, status: "draft" })
      .select("id")
      .single();

    if (error || !n) {
      toast.error("Could not copy the document.");
      return;
    }

    toast.success("Copy created as a draft.");
    qc.invalidateQueries({ queryKey: ["cl-generated"] });
    onOpen(n.id);
  }

  async function remove() {
    if (!removing) return;

    const { error } = await supabase
      .from("cl_generated_docs")
      .delete()
      .eq("id", removing.id);

    if (error) {
      toast.error("Could not delete the document.");
      return;
    }

    toast.success("Document deleted.");
    setRemoving(null);
    qc.invalidateQueries({ queryKey: ["cl-generated"] });
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <Input
          aria-label="Search my documents"
          placeholder="Search title, grade, learning area…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        <SimpleSelect
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: "All documents" },
            { value: "scheme", label: "Schemes of work" },
            { value: "lesson_plan", label: "Lesson plans" },
            { value: "records_of_work", label: "Records of Work" },
            { value: "presentation", label: "Presentations" },
            { value: "laboratory_manual", label: "Science laboratory manuals" },
            { value: "curriculum_activity", label: "Activities & observation checklists" },
          ]}
        />
      </div>

      {isError ? (
        <EmptyState>
          Documents could not be loaded. Please refresh and try again.
        </EmptyState>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !shown.length ? (
        <EmptyState>
          No documents found. Generate a scheme, lesson plan, presentation, activity or Science laboratory manual to get started.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {shown.map((d) => (
            <li
              key={d.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-card p-3 sm:flex"
            >
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => onOpen(d.id)}
              >
                <p className="truncate font-medium">{d.title}</p>
                <p className="text-xs text-muted-foreground">
                  {KIND_LABEL[d.kind] ?? d.kind} · v{d.version} · updated{" "}
                  {new Date(d.updated_at).toLocaleString()}
                </p>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <Badge variant={statusTone(d.status)}>
                  {STATUS_LABEL[d.status] ?? d.status}
                </Badge>

                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Duplicate ${d.title}`}
                  onClick={() => duplicate(d.id)}
                >
                  <Copy className="h-4 w-4" />
                </Button>

                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${d.title}`}
                  onClick={() => setRemoving({ id: d.id, title: d.title })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this document?</AlertDialogTitle>
            <AlertDialogDescription>
              “{removing?.title}” and its saved history will be permanently removed.
              Lesson plans made from a scheme are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const ROW_FIELDS: [keyof SchemeRow, string][] = [
  ["strand", "Strand"],
  ["sub_strand", "Sub-strand"],
  ["specific_outcomes", "Lesson Learning Outcomes"],
  ["learning_experiences", "Learning Experiences"],
  ["key_inquiry_questions", "Key Inquiry Questions"],
  ["resources", "Learning Resources"],
  ["assessment_methods", "Assessment Methods"],
];

const PLAN_FIELDS: [keyof LessonPlanContent, string][] = [
  ["date", "Date"],
  ["duration", "Duration"],
  ["strand", "Strand"],
  ["sub_strand", "Sub-strand"],
  ["specific_outcomes", "Specific learning outcomes"],
  ["key_inquiry_questions", "Key inquiry questions"],
  ["core_competencies", "Core competencies"],
  ["values", "Values"],
  ["pcis", "PCIs"],
  ["resources", "Learning resources"],
  ["assessment_methods", "Assessment methods"],
];

const PLAN_EXTRA: [keyof LessonPlanContent, string][] = [
  ["differentiated_learning", "Differentiated learning"],
  ["remedial_activities", "Remedial activities"],
  ["enrichment_activities", "Enrichment activities"],
  ["homework", "Homework"],
  ["teacher_reflection", "Teacher's remarks and reflection"],
  ["lesson_evaluation", "Lesson evaluation"],
];

export function DocumentEditor({
  id,
  onBack,
  onLessonFromScheme,
}: {
  id: string;
  onBack: () => void;
  onLessonFromScheme: (schemeId: string) => void;
}) {
  const qc = useQueryClient();
  const { isSystemAdmin } = useSchool();
  const { data: settings } = useClSettings();

  const q = useQuery({
    queryKey: ["cl-doc", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cl_generated_docs")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;
      return data;
    },
  });

  const [doc, setDoc] = useState<ClGenerated | null>(null);
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  const suggestFn = useServerFn(suggestSchemeRemarks);

  useEffect(() => {
    if (q.data) setDoc(q.data);
  }, [q.data]);

  const versions = useQuery({
    queryKey: ["cl-versions", id],
    enabled: history,
    queryFn: async () =>
      (
        await supabase
          .from("cl_doc_versions")
          .select("*")
          .eq("doc_id", id)
          .order("version", { ascending: false })
      ).data ?? [],
  });

  if (q.isError) return <EmptyState>This document could not be opened.</EmptyState>;

  if (!doc || !q.data) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (doc.kind === "records_of_work") {
    return <PlannerRecords presetId={id} onBack={onBack} />;
  }

  const original = q.data;

  const dirty =
    JSON.stringify(doc.content) !== JSON.stringify(original.content) ||
    doc.title !== original.title ||
    (doc.kind === "scheme" &&
      (doc.academic_year !== original.academic_year ||
        doc.term !== original.term));

  async function save(status?: "draft" | "approved") {
    if (!doc) return;

    if (!doc.title.trim()) {
      toast.error("Enter a title.");
      return;
    }

    if (
      doc.kind === "scheme" &&
      (!Number.isInteger(doc.academic_year) ||
        !doc.academic_year ||
        doc.academic_year < 2000 ||
        doc.academic_year > 2100 ||
        ![1, 2, 3].includes(Number(doc.term)))
    ) {
      toast.error("Enter a valid academic year and select Term 1, 2 or 3.");
      return;
    }

    const { data, error } = await supabase
      .from("cl_generated_docs")
      .update({
        title: doc.title.trim(),
        content: doc.content,
        status: status ?? doc.status,
        ...(doc.kind === "scheme"
          ? {
              academic_year: doc.academic_year,
              term: doc.term,
            }
          : {}),
      })
      .eq("id", doc.id)
      .eq("version", original.version)
      .select("id");

    if (error) {
      toast.error("Could not save. Please try again.");
      return;
    }

    if (!data?.length) {
      toast.error(
        "This document was changed elsewhere. Reload it before saving so nothing is overwritten.",
      );
      return;
    }

    toast.success(
      status === "approved"
        ? "Document approved."
        : "Saved. The previous version is kept in history.",
    );

    if (doc.kind === "scheme") {
      await followLessonPlans(
        original.content as unknown as SchemeContent,
        doc.content as unknown as SchemeContent,
      );
    }

    qc.invalidateQueries({ queryKey: ["cl-doc", id] });
    qc.invalidateQueries({ queryKey: ["cl-generated"] });
    qc.invalidateQueries({ queryKey: ["cl-versions", id] });
  }

  async function followLessonPlans(before: SchemeContent, after: SchemeContent) {
    const { data: plans } = await supabase
      .from("cl_generated_docs")
      .select("id, title, week, lesson, version, content")
      .eq("scheme_id", id)
      .eq("kind", "lesson_plan")
      .limit(1000);

    const today = new Date().toISOString().slice(0, 10);
    let moved = 0;

    for (const p of plans ?? []) {
      const c = p.content as unknown as LessonPlanContent;

      const to = movedLessonPlan(
        { week: p.week, lesson: p.lesson, date: c.date ?? "" },
        { ...before, rows: before.rows ?? [] },
        { ...after, rows: after.rows ?? [] },
        today,
      );

      if (!to) continue;

      const title = p.title.replace(
        `Week ${p.week} Lesson ${p.lesson}`,
        `Week ${to.week} Lesson ${to.lesson}`,
      );

      const { data } = await supabase
        .from("cl_generated_docs")
        .update({
          week: to.week,
          lesson: to.lesson,
          title,
          content: { ...c, date: to.date } as never,
        })
        .eq("id", p.id)
        .eq("version", p.version)
        .select("id");

      if (data?.length) moved++;
    }

    if (moved) {
      toast.info(
        `${moved} lesson plan${moved === 1 ? "" : "s"} not yet taught now follow${moved === 1 ? "s" : ""} the new schedule.`,
      );
      qc.invalidateQueries({ queryKey: ["cl-generated"] });
    }
  }

  const teacher = settings?.teacher_name ?? "";

  const presentation =
    doc.kind === "presentation"
      ? (doc.content as unknown as PresentationContent)
      : null;

  if (preview) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" onClick={() => setPreview(false)}>
            <ArrowLeft className="mr-1 h-4 w-4" />
            Back to editing
          </Button>

          <Button onClick={() => window.print()}>
            <Printer className="mr-1 h-4 w-4" />
            Print
          </Button>

          <Button variant="outline" onClick={() => window.print()}>
            <FileDown className="mr-1 h-4 w-4" />
            Download PDF
          </Button>

          <p className="w-full text-xs text-muted-foreground">
            To download a PDF, choose “Save as PDF” as the printer. Paper size is A4
            {doc.kind === "scheme" ? " landscape" : ""}.
          </p>
        </div>

        <div className="cl-preview-scroll overflow-x-auto rounded-xl border">
          {presentation ? (
            <div className="space-y-5 bg-muted/30 p-4">
              {(presentation.slides ?? []).map((slide, index) => (
                <article
                  key={index}
                  className="mx-auto aspect-[16/9] max-w-5xl rounded-2xl border-4 border-blue-900 bg-[#FFF9ED] p-5 shadow-lg"
                >
                  <p className="text-xs font-bold text-blue-800">
                    WORSHIPPER EDU · SLIDE {index + 1} OF {presentation.slides.length}
                  </p>

                  <h2 className="my-4 text-2xl font-black text-purple-900">
                    {slide.title}
                  </h2>

                  <ul className="list-disc space-y-2 pl-6">
                    {(slide.content ?? []).map((point, pointIndex) => (
                      <li key={pointIndex}>{point}</li>
                    ))}
                  </ul>

                  <div className="mt-5 rounded-xl bg-green-100 p-3">
                    <strong>Learner activity</strong>
                    <p>{slide.activity}</p>
                  </div>

                  {slide.teacher_notes && (
                    <p className="mt-4 border-t pt-3 text-sm text-muted-foreground">
                      <strong>Teacher notes:</strong> {slide.teacher_notes}
                    </p>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <PrintView doc={doc} teacher={teacher} />
          )}
        </div>
      </div>
    );
  }

  const scheme =
    doc.kind === "scheme"
      ? (doc.content as unknown as SchemeContent)
      : null;

  const plan =
    doc.kind === "lesson_plan"
      ? (doc.content as unknown as LessonPlanContent)
      : null;

  const setContent = (
    c: SchemeContent | LessonPlanContent | PresentationContent,
  ) => setDoc({ ...doc, content: c as never });

  const setRow = (i: number, k: keyof SchemeRow, v: string | number) =>
    scheme &&
    setContent({
      ...scheme,
      rows: scheme.rows.map((r, j) =>
        j === i ? { ...r, [k]: v } : r,
      ),
    });

  async function suggestRemarks() {
    if (!scheme || !doc) return;

    if (dirty) {
      toast.error("Save your changes before suggesting remarks.");
      return;
    }

    setSuggesting(true);
    let rows = scheme.rows;

    try {
      for (let from = 0; from < scheme.rows.length; from += 20) {
        const r = await suggestFn({
          data: { id: doc.id, version: original.version, from, count: 20 },
        });

        if (!r.ok) {
          toast.error(r.error);
          break;
        }

        rows = applySchemeRemarkSuggestions(rows, r.items);
        setContent({ ...scheme, rows });
      }

      toast.success(
        "Remark suggestions are ready. Your own remarks were not changed; save to keep suggestions.",
      );
    } catch {
      toast.error("Remarks could not be suggested. Your scheme is unchanged.");
    } finally {
      setSuggesting(false);
    }
  }

  function updatePresentationSlide(
    index: number,
    changes: Partial<PresentationSlide>,
  ) {
    if (!presentation) return;

    setContent({
      ...presentation,
      slides: presentation.slides.map((slide, i) =>
        i === index ? { ...slide, ...changes } : slide,
      ),
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          My documents
        </Button>

        <Badge variant={statusTone(original.status)}>
          {STATUS_LABEL[original.status] ?? original.status}
        </Badge>

        <span className="text-xs text-muted-foreground">
          Version {original.version}
        </span>
      </div>

      {scheme && (
        <section className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2">
          <FieldBlock label="Academic year" htmlFor="scheme-academic-year">
            <Input
              id="scheme-academic-year"
              type="number"
              min={2000}
              max={2100}
              step={1}
              value={String(doc.academic_year ?? "")}
              onChange={(e) =>
                setDoc({
                  ...doc,
                  academic_year:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </FieldBlock>

          <FieldBlock label="Term" htmlFor="scheme-term">
            <SimpleSelect
              id="scheme-term"
              value={String(doc.term ?? "")}
              onChange={(value) =>
                setDoc({ ...doc, term: Number(value) })
              }
              options={[
                { value: "1", label: "Term 1" },
                { value: "2", label: "Term 2" },
                { value: "3", label: "Term 3" },
              ]}
              placeholder="Choose term"
            />
          </FieldBlock>

          <p className="text-xs text-muted-foreground sm:col-span-2">
            Changing the year or term updates this existing scheme. Save your
            changes when ready. The calendar dates and breaks must also be
            reviewed for the selected term.
          </p>
        </section>
      )}

      <FieldBlock label="Title" htmlFor="doc-title">
        <Input
          id="doc-title"
          value={doc.title}
          onChange={(e) => setDoc({ ...doc, title: e.target.value })}
        />
      </FieldBlock>

      <div className="flex flex-wrap gap-2">
        <Button
          onClick={() => save("draft")}
          disabled={!dirty && original.status === "draft"}
        >
          <Save className="mr-1 h-4 w-4" />
          Save draft
        </Button>

        {isSystemAdmin && (
          <Button
            variant="outline"
            onClick={() => save("approved")}
            disabled={original.status === "approved" && !dirty}
          >
            Approve
          </Button>
        )}

        <Button variant="outline" onClick={() => setPreview(true)}>
          <Eye className="mr-1 h-4 w-4" />
          Print preview
        </Button>

        <Button variant="outline" onClick={() => setHistory(true)}>
          <History className="mr-1 h-4 w-4" />
          History
        </Button>

        {scheme && isSystemAdmin && (
          <Button
            variant="outline"
            onClick={suggestRemarks}
            disabled={suggesting}
          >
            <Sparkles className="mr-1 h-4 w-4" />
            {suggesting ? "Suggesting remarks…" : "Suggest remarks"}
          </Button>
        )}

        {scheme && (
          <Button
            variant="outline"
            onClick={() => onLessonFromScheme(doc.id)}
          >
            <Sparkles className="mr-1 h-4 w-4" />
            Generate lesson plan
          </Button>
        )}
      </div>

      {dirty && (
        <p className="text-xs text-muted-foreground">
          You have unsaved changes.
        </p>
      )}

      {presentation && (
        <section className="space-y-4 rounded-xl border bg-card p-3">
          <h2 className="font-semibold">Presentation details</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <FieldBlock label="Subject" htmlFor="presentation-subject">
              <Input
                id="presentation-subject"
                value={presentation.subject ?? ""}
                onChange={(e) =>
                  setContent({ ...presentation, subject: e.target.value })
                }
              />
            </FieldBlock>

            <FieldBlock label="Grade" htmlFor="presentation-grade">
              <Input
                id="presentation-grade"
                value={presentation.grade ?? ""}
                onChange={(e) =>
                  setContent({ ...presentation, grade: e.target.value })
                }
              />
            </FieldBlock>

            <FieldBlock label="Topic" htmlFor="presentation-topic">
              <Input
                id="presentation-topic"
                value={presentation.topic ?? ""}
                onChange={(e) =>
                  setContent({ ...presentation, topic: e.target.value })
                }
              />
            </FieldBlock>

            <FieldBlock label="Duration (minutes)" htmlFor="presentation-duration">
              <Input
                id="presentation-duration"
                type="number"
                min={1}
                value={String(presentation.duration ?? 40)}
                onChange={(e) =>
                  setContent({
                    ...presentation,
                    duration: Number(e.target.value),
                  })
                }
              />
            </FieldBlock>
          </div>

          <FieldBlock label="Learning objectives" htmlFor="presentation-objectives">
            <Textarea
              id="presentation-objectives"
              rows={3}
              value={presentation.objectives ?? ""}
              onChange={(e) =>
                setContent({ ...presentation, objectives: e.target.value })
              }
            />
          </FieldBlock>

          {(presentation.slides ?? []).map((slide, index) => (
            <details
              key={index}
              open={index === 0}
              className="rounded-lg border p-3"
            >
              <summary className="cursor-pointer font-semibold">
                Slide {index + 1}: {slide.title || "Untitled slide"}
              </summary>

              <div className="mt-3 space-y-3">
                <FieldBlock
                  label="Slide title"
                  htmlFor={`presentation-slide-${index}-title`}
                >
                  <Input
                    id={`presentation-slide-${index}-title`}
                    value={slide.title ?? ""}
                    onChange={(e) =>
                      updatePresentationSlide(index, { title: e.target.value })
                    }
                  />
                </FieldBlock>

                <FieldBlock
                  label="Slide content (one point per line)"
                  htmlFor={`presentation-slide-${index}-content`}
                >
                  <Textarea
                    id={`presentation-slide-${index}-content`}
                    rows={5}
                    value={(slide.content ?? []).join("\n")}
                    onChange={(e) =>
                      updatePresentationSlide(index, {
                        content: e.target.value.split("\n"),
                      })
                    }
                  />
                </FieldBlock>

                <FieldBlock
                  label="Learner activity"
                  htmlFor={`presentation-slide-${index}-activity`}
                >
                  <Textarea
                    id={`presentation-slide-${index}-activity`}
                    rows={2}
                    value={slide.activity ?? ""}
                    onChange={(e) =>
                      updatePresentationSlide(index, {
                        activity: e.target.value,
                      })
                    }
                  />
                </FieldBlock>

                <FieldBlock
                  label="Teacher notes"
                  htmlFor={`presentation-slide-${index}-notes`}
                >
                  <Textarea
                    id={`presentation-slide-${index}-notes`}
                    rows={3}
                    value={slide.teacher_notes ?? ""}
                    onChange={(e) =>
                      updatePresentationSlide(index, {
                        teacher_notes: e.target.value,
                      })
                    }
                  />
                </FieldBlock>
              </div>
            </details>
          ))}
        </section>
      )}

      {scheme && <SchemeSummaryLine scheme={scheme} />}

      {scheme && (
        <SchedulePanel doc={doc} scheme={scheme} onChange={setContent} />
      )}

      {scheme &&
        (() => {
          const dates = scheduledDates(scheme);

          return scheme.rows.map((r, i) => (
            <details
              key={i}
              className="rounded-xl border bg-card p-3"
              open={i < 2}
            >
              <summary className="cursor-pointer font-medium">
                {r.schedule_status === "unscheduled"
                  ? "Unscheduled lesson"
                  : `Week ${r.week}, Lesson ${r.lesson}`}
                {dates[i] ? ` · ${formatDay(dates[i])}` : ""} — {r.sub_strand}
              </summary>

              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {(["week", "lesson"] as const).map((k) => (
                  <FieldBlock
                    key={k}
                    label={k === "week" ? "Week" : "L.SN"}
                    htmlFor={`r${i}-${k}`}
                  >
                    <Input
                      id={`r${i}-${k}`}
                      type="number"
                      min={1}
                      value={r[k]}
                      readOnly={!!scheme.calendar_signature}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isInteger(v) && v > 0) {
                          setRow(i, k, v);
                        }
                      }}
                    />
                  </FieldBlock>
                ))}

                {ROW_FIELDS.map(([k, label]) => (
                  <FieldBlock
                    key={k}
                    label={label}
                    htmlFor={`r${i}-${k}`}
                  >
                    <Textarea
                      id={`r${i}-${k}`}
                      rows={
                        k === "strand" || k === "sub_strand"
                          ? 1
                          : k === "learning_experiences"
                            ? 8
                            : 5
                      }
                      value={String(r[k] ?? "")}
                      onChange={(e) => setRow(i, k, e.target.value)}
                    />
                  </FieldBlock>
                ))}

                <RemarkField
                  id={`r${i}-remarks`}
                  row={r}
                  onChange={(remarks, suggestion) =>
                    scheme &&
                    setContent({
                      ...scheme,
                      rows: scheme.rows.map((x, j) =>
                        j === i
                          ? {
                              ...x,
                              remarks,
                              remark_suggestion: suggestion,
                            }
                          : x,
                      ),
                    })
                  }
                />
              </div>
            </details>
          ));
        })()}

      {scheme && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const last = scheme.rows[scheme.rows.length - 1];

            const rows = [
              ...scheme.rows,
              {
                week: last?.week ?? 1,
                lesson: (last?.lesson ?? 0) + 1,
                strand: last?.strand ?? "",
                sub_strand: last?.sub_strand ?? "",
                specific_outcomes: "",
                learning_experiences: "",
                key_inquiry_questions: "",
                resources: "",
                assessment_methods: "",
                remarks: "",
              },
            ];

            setContent(
              scheme.calendar_signature
                ? reschedule({ ...scheme, rows })
                : { ...scheme, rows },
            );
          }}
        >
          <Plus className="mr-1 h-4 w-4" />
          Add lesson row
        </Button>
      )}

      {plan && (
        <div className="space-y-4">
          <section className="grid gap-3 rounded-xl border bg-card p-3 md:grid-cols-2">
            {PLAN_FIELDS.map(([k, label]) => (
              <FieldBlock
                key={k}
                label={label}
                htmlFor={`p-${k}`}
              >
                <Textarea
                  id={`p-${k}`}
                  rows={k === "date" || k === "duration" ? 1 : 3}
                  value={String(plan[k] ?? "")}
                  onChange={(e) =>
                    setContent({ ...plan, [k]: e.target.value })
                  }
                />
              </FieldBlock>
            ))}
          </section>

          <section className="space-y-3 rounded-xl border bg-card p-3">
            <h3 className="font-semibold">Teaching procedure</h3>

            {plan.procedure.map((s, i) => (
              <div
                key={i}
                className="grid gap-3 border-t pt-3 md:grid-cols-3"
              >
                <p className="font-medium md:col-span-3">{s.stage}</p>

                {(
                  [
                    "teacher_activities",
                    "learner_activities",
                    "assessment",
                  ] as const
                ).map((k) => (
                  <FieldBlock
                    key={k}
                    label={
                      k === "teacher_activities"
                        ? "Teacher activities"
                        : k === "learner_activities"
                          ? "Learner activities"
                          : "Assessment"
                    }
                    htmlFor={`st${i}-${k}`}
                  >
                    <Textarea
                      id={`st${i}-${k}`}
                      rows={6}
                      value={s[k]}
                      onChange={(e) =>
                        setContent({
                          ...plan,
                          procedure: plan.procedure.map((x, j) =>
                            j === i
                              ? { ...x, [k]: e.target.value }
                              : x,
                          ),
                        })
                      }
                    />
                  </FieldBlock>
                ))}
              </div>
            ))}
          </section>

          <section className="grid gap-3 rounded-xl border bg-card p-3 md:grid-cols-2">
            {PLAN_EXTRA.map(([k, label]) => (
              <FieldBlock
                key={k}
                label={label}
                htmlFor={`px-${k}`}
              >
                <Textarea
                  id={`px-${k}`}
                  rows={3}
                  value={String(plan[k] ?? "")}
                  onChange={(e) =>
                    setContent({ ...plan, [k]: e.target.value })
                  }
                />
              </FieldBlock>
            ))}
          </section>
        </div>
      )}

      <Dialog open={history} onOpenChange={setHistory}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Saved versions</DialogTitle>
          </DialogHeader>

          {!versions.data?.length ? (
            <p className="text-sm text-muted-foreground">
              No earlier versions yet.
            </p>
          ) : (
            <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
              {versions.data.map((v) => (
                <li
                  key={v.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border p-2 text-sm"
                >
                  <span className="min-w-0 truncate">
                    v{v.version} · {STATUS_LABEL[v.status] ?? v.status} ·{" "}
                    {new Date(v.saved_at).toLocaleString()}
                  </span>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDoc({
                        ...doc,
                        title: v.title,
                        content: v.content,
                      });
                      setHistory(false);
                      toast.info("Earlier version loaded. Save to keep it.");
                    }}
                  >
                    Load
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Remarks: teacher decides — use or edit the AI suggestion, write their own, or leave blank. */
function RemarkField({
  id,
  row,
  onChange,
}: {
  id: string;
  row: SchemeRow;
  onChange: (remarks: string, suggestion: string) => void;
}) {
  const s = row.remark_suggestion?.trim();

  return (
    <div className="space-y-2 md:col-span-2">
      <FieldBlock label="Remarks" htmlFor={id}>
        <Textarea
          id={id}
          rows={2}
          placeholder="Write your own remark, or leave blank"
          value={row.remarks ?? ""}
          onChange={(e) =>
            onChange(e.target.value, row.remark_suggestion ?? "")
          }
        />
      </FieldBlock>

      {s && s !== row.remarks.trim() && (
        <div className="rounded-lg border border-dashed bg-muted/40 p-2 text-sm">
          <p>
            <span className="font-medium">AI suggestion:</span> {s}
          </p>

          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onChange(s, s)}
            >
              Use suggestion
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                onChange(s, s);
                setTimeout(() => document.getElementById(id)?.focus(), 0);
              }}
            >
              Edit suggestion
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onChange(row.remarks, "")}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {row.remarks.trim() && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            onChange("", row.remark_suggestion ?? "")
          }
        >
          Leave blank
        </Button>
      )}
    </div>
  );
}
