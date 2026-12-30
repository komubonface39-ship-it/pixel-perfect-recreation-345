
import { ReportLetterhead, ReportSignatures } from "@/components/report-letterhead";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { WeightedGuidanceTable } from "@/components/weighted-guidance-table";
import { ActivityEvidence } from "@/components/progress/activity-evidence";
import { CareerConversationTab, CareerConversationEvidence } from "@/components/career-guidance-conversations";
import { CareerLearnerContributionEvidence } from "@/components/career-learner-contribution-evidence";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, Trash2, Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { loadTeacherScope } from "@/lib/teacher-scope";
import { GRADES } from "@/lib/grades";
import { summarizeSubjects } from "@/lib/report-summary";
import {
  PATHWAYS,
  QUESTION_CATEGORIES,
  DEFAULT_QUESTIONS,
  DEFAULT_CAREERS,
  weightedGuidance,
  validateWeights,
  isGradeEligible,
  questionsFor,
  scorePathways,
  academicByPathway,
  suggestedPathways,
  pathwayRawScores,
  type CareerQuestion,
  type Pathway,
} from "@/lib/career-guidance";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/career")({
  head: () => ({
    meta: [
      { title: brandTitle("Career Guidance") },
      {
        name: "description",
        content:
          "Learner interest questionnaires, career exploration, pathway guidance and termly progress tracking.",
      },
      { property: "og:title", content: brandTitle("Career Guidance") },
      {
        property: "og:description",
        content:
          "Learner interest questionnaires, career exploration, pathway guidance and termly progress tracking.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CareerGuidance,
});

type Learner = {
  id: string;
  first_name: string;
  last_name: string;
  admission_number: string;
  assessment_number: string;
  grade: string;
  stream: string | null;
};

function CareerGuidance() {
  const { school, canManage, userId, roles } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();

  const [termId, setTermId] = useState("");
  const [learnerId, setLearnerId] = useState("");

  const { data: base } = useQuery({
    queryKey: ["career-base", sid, userId, roles],
    enabled: !!sid,
    queryFn: async () => {
      const [s, q, t, l, c, classes] = await Promise.all([
        supabase
          .from("career_settings")
          .select("*")
          .eq("school_id", sid!)
          .maybeSingle(),
        supabase
          .from("career_questions")
          .select("*")
          .eq("school_id", sid!)
          .order("sort_order"),
        supabase
          .from("academic_terms")
          .select("*")
          .eq("school_id", sid!)
          .order("year", { ascending: false })
          .order("term", { ascending: false }),
        supabase
          .from("learners")
          .select(
            "id, first_name, last_name, admission_number, assessment_number, grade, stream",
          )
          .eq("school_id", sid!)
          .eq("status", "active")
          .order("last_name"),
        supabase
          .from("career_catalog")
          .select("*")
          .eq("school_id", sid!)
          .order("title"),
        supabase
          .from("classes")
          .select("id, grade, stream")
          .eq("school_id", sid!),
      ]);

      const restrictedTeacher = roles.includes("teacher") || roles.includes("class_teacher");
      const scope = restrictedTeacher ? await loadTeacherScope(sid!, userId) : null;
      const allowedClassIds = new Set(scope?.classTeacherClassIds ?? []);
      const teacherClasses = (classes.data ?? []).filter((row) => allowedClassIds.has(row.id));
      const scopedLearners = restrictedTeacher
        ? ((l.data ?? []) as Learner[]).filter((learner) =>
            teacherClasses.some((row) =>
              row.grade.trim() === learner.grade.trim() &&
              (row.stream ?? "").trim().toLowerCase() === (learner.stream ?? "").trim().toLowerCase()
            )
          )
        : (l.data ?? []) as Learner[];
      return {
        settings: s.data,
        questions: (q.data ?? []) as (CareerQuestion & {
          school_id: string;
        })[],
        terms: t.data ?? [],
        learners: scopedLearners,
        catalog: c.data ?? [],
        restrictedTeacher,
      };
    },
  });

  useEffect(() => {
    if (base && !termId) {
      setTermId(
        base.terms.find((t) => t.is_current)?.id ??
          base.terms[0]?.id ??
          "",
      );
    }
  }, [base, termId]);

  const settings = base?.settings ?? null;
  const eligibleGrades = settings?.eligible_grades ?? GRADES.slice(3);
  const academicWeight = settings?.academic_weight ?? 40;
  const interestWeight = settings?.interest_weight ?? 60;

  const term = base?.terms.find((t) => t.id === termId);

  const eligibleLearners = useMemo(
    () =>
      (base?.learners ?? []).filter((l) =>
        isGradeEligible(l.grade, eligibleGrades),
      ),
    [base, eligibleGrades],
  );

  const learner =
    eligibleLearners.find((l) => l.id === learnerId) ?? null;

  const applicable = useMemo(
    () =>
      learner
        ? questionsFor(
            base?.questions ?? [],
            learner.grade,
            term?.term ?? null,
          )
        : [],
    [base, learner, term],
  );

  const refresh = () =>
    qc.invalidateQueries({ queryKey: ["career-base", sid] });

  if (!school) {
    return <EmptyState>Choose or register a school first.</EmptyState>;
  }

  return (
    <>
      <PageHeader
        title="Career Guidance"
        subtitle="Discover learner interests, strengths and career possibilities. Pathway suggestions support discussion and are never a final placement decision."
      />

      <Tabs defaultValue="questionnaire">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="questionnaire">
            Questionnaires
          </TabsTrigger>
          <TabsTrigger value="conversation">
            Teacher Conversation
          </TabsTrigger>
          <TabsTrigger value="review">
            Review & Comments
          </TabsTrigger>
          <TabsTrigger value="explore">
            Explore Careers
          </TabsTrigger>
          <TabsTrigger value="summary">
            Learner Summary
          </TabsTrigger>
          {canManage && (
            <TabsTrigger value="settings">
              Settings
            </TabsTrigger>
          )}
        </TabsList>

        <div className="mb-4 flex flex-wrap gap-3 print:hidden">
          <Select value={termId} onValueChange={setTermId}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="Term" />
            </SelectTrigger>
            <SelectContent>
              {base?.terms.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.year} · Term {t.term}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={learnerId} onValueChange={setLearnerId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder="Choose a learner" />
            </SelectTrigger>
            <SelectContent>
              {eligibleLearners.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.last_name} {l.first_name} · {l.grade}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <TabsContent value="questionnaire">
          <QuestionnaireTab
            sid={sid!}
            userId={userId}
            learner={learner}
            termId={termId}
            questions={applicable}
          />
        </TabsContent>

        <TabsContent value="conversation">
          <CareerConversationTab schoolId={sid!} learner={learner} termId={termId} userId={userId} />
        </TabsContent>

        <TabsContent value="review">
          <ReviewTab
            sid={sid!}
            userId={userId}
            learners={eligibleLearners}
            termId={termId}
            questions={base?.questions ?? []}
          />
        </TabsContent>

        <TabsContent value="explore">
          <ExploreTab
            sid={sid!}
            canManage={canManage}
            catalog={base?.catalog ?? []}
            refresh={refresh}
          />
        </TabsContent>

        <TabsContent value="summary">
          <SummaryTab
            sid={sid!}
            learner={learner}
            termId={termId}
            termLabel={
              term ? `${term.year} · Term ${term.term}` : ""
            }
            questions={base?.questions ?? []}
            applicable={applicable}
            settings={settings}
            schoolName={school.name}
            termStartDate={term?.start_date ?? null}
            termEndDate={term?.end_date ?? null}
          />
        </TabsContent>

        {canManage && (
          <TabsContent value="settings">
            <SettingsTab
              sid={sid!}
              settings={settings}
              questions={base?.questions ?? []}
              refresh={refresh}
            />
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

// ---------------- Questionnaires ----------------

function QuestionnaireTab({
  sid,
  userId,
  learner,
  termId,
  questions,
}: {
  sid: string;
  userId: string;
  learner: Learner | null;
  termId: string;
  questions: CareerQuestion[];
}) {
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const { data: existing } = useQuery({
    queryKey: ["career-responses", learner?.id, termId],
    enabled: !!learner && !!termId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("career_responses")
        .select("*")
        .eq("learner_id", learner!.id)
        .eq("term_id", termId);

      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const map: Record<string, string> = {};
    existing?.forEach((r) => {
      map[r.question_id] = r.answer;
    });
    setAnswers(map);
  }, [existing]);

  if (!learner) {
    return (
      <EmptyState>
        Choose a learner in an eligible grade to start a questionnaire.
      </EmptyState>
    );
  }

  if (!termId) {
    return <EmptyState>Choose a term first.</EmptyState>;
  }

  if (!questions.length) {
    return (
      <EmptyState>
        No active questions apply to {learner.grade} this term. A school
        administrator can add questions under Settings.
      </EmptyState>
    );
  }

  const answered = questions.filter((q) =>
    (answers[q.id] ?? "").trim(),
  ).length;

  async function save() {
    setSaving(true);

    const byQuestion = new Map(
      (existing ?? []).map((r) => [r.question_id, r]),
    );

    let failed = 0;
    let saved = 0;

    for (const q of questions) {
      const answer = (answers[q.id] ?? "").trim();
      const prior = byQuestion.get(q.id);

      if (!answer) continue;
      if (prior && prior.answer === answer) continue;

      const payload = {
        school_id: sid,
        learner_id: learner!.id,
        question_id: q.id,
        term_id: termId,
        answer,
        recorded_by: userId,
        updated_at: new Date().toISOString(),
      };

      const { error } = prior
        ? await supabase
            .from("career_responses")
            .update(payload)
            .eq("id", prior.id)
        : await supabase.from("career_responses").insert(payload);

      if (error) {
        failed++;
        toast.error(error.message);
      } else {
        saved++;
      }
    }

    setSaving(false);

    if (failed) {
      toast.error(
        `${failed} answer${failed === 1 ? "" : "s"} could not be saved.`,
      );
    } else if (!saved) {
      toast.warning("No new answers to save yet.");
    } else {
      toast.success(
        `${saved} answer${saved === 1 ? "" : "s"} saved.`,
      );
    }

    qc.invalidateQueries({
      queryKey: ["career-responses", learner!.id, termId],
    });
  }

  return (
    <div className="max-w-2xl space-y-4">
      <div className="rounded-xl border bg-gradient-to-r from-primary/10 via-card to-secondary p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Career Adventure
        </p>
        <h2 className="mt-1 text-xl font-bold">
          Discover what makes you unique, {learner.first_name}!
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Think about what you enjoy, what you do well and the kind of
          difference you would like to make.
        </p>
        <div className="mt-4 flex items-center justify-between text-sm">
          <span className="font-medium">Your discovery progress</span>
          <span className="font-semibold tabular-nums">
            {answered} of {questions.length}
          </span>
        </div>
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-background"
          role="progressbar"
          aria-valuenow={answered}
          aria-valuemin={0}
          aria-valuemax={questions.length}
        >
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{
              width: `${(answered / questions.length) * 100}%`,
            }}
          />
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        {learner.first_name} {learner.last_name} · {learner.grade} ·
        Assessment No. {learner.assessment_number}
      </p>

      <div className="grid gap-3 sm:grid-cols-3">
        {PATHWAYS.map((pathway, index) => (
          <div
            key={pathway}
            className="rounded-xl border bg-card p-3 text-center"
          >
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary">
              {index + 1}
            </div>
            <p className="text-sm font-semibold">{pathway}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Explore your possibilities
            </p>
          </div>
        ))}
      </div>

      {questions.map((q, i) => (
        <div
          key={q.id}
          className="rounded-xl border bg-card p-4 transition-shadow hover:shadow-sm"
        >
          <div className="mb-2 flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {i + 1}
            </span>
            <div>
              <p className="text-sm font-semibold">{q.question}</p>
              <p className="mt-1 text-xs capitalize text-muted-foreground">
                {q.category}
                {q.pathway ? ` · ${q.pathway}` : ""}
                {q.grade !== "All" ? ` · ${q.grade}` : ""}
              </p>
            </div>
          </div>

          {q.options.length ? (
            <Select
              value={answers[q.id] ?? ""}
              onValueChange={(v) =>
                setAnswers((a) => ({ ...a, [q.id]: v }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose your answer" />
              </SelectTrigger>
              <SelectContent>
                {q.options.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Textarea
              value={answers[q.id] ?? ""}
              onChange={(e) =>
                setAnswers((a) => ({
                  ...a,
                  [q.id]: e.target.value,
                }))
              }
              placeholder="Write your thoughts here…"
              rows={3}
            />
          )}
        </div>
      ))}

      <div className="rounded-xl border bg-secondary/40 p-4">
        <p className="text-sm font-medium">
          Every learner has unique abilities.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          There are no wrong interests. Your answers help teachers
          understand how to support your learning and career exploration.
        </p>
      </div>

      <Button onClick={save} disabled={saving} className="w-full sm:w-auto">
        {saving ? "Saving your answers…" : "Save my answers"}
      </Button>
    </div>
  );
}

// ---------------- Review & Comments ----------------

function ReviewTab({
  sid,
  userId,
  learners,
  termId,
  questions,
}: {
  sid: string;
  userId: string;
  learners: Learner[];
  termId: string;
  questions: (CareerQuestion & { school_id: string })[];
}) {
  const qc = useQueryClient();
  const [openId, setOpenId] = useState("");
  const [comment, setComment] = useState("");

  const { data } = useQuery({
    queryKey: ["career-review", sid, termId],
    enabled: !!termId,
    queryFn: async () => {
      const [r, c] = await Promise.all([
        supabase
          .from("career_responses")
          .select("learner_id, question_id, answer, updated_at")
          .eq("school_id", sid)
          .eq("term_id", termId),
        supabase
          .from("career_comments")
          .select("*")
          .eq("school_id", sid)
          .eq("term_id", termId)
          .order("created_at", { ascending: false }),
      ]);

      return {
        responses: r.data ?? [],
        comments: c.data ?? [],
      };
    },
  });

  const byLearner = useMemo(() => {
    const map = new Map<string, { count: number; last: string }>();

    data?.responses.forEach((r) => {
      const e = map.get(r.learner_id) ?? {
        count: 0,
        last: r.updated_at,
      };

      e.count++;

      if (r.updated_at > e.last) e.last = r.updated_at;
      map.set(r.learner_id, e);
    });

    return map;
  }, [data]);

  const completed = learners.filter((l) => byLearner.has(l.id));
  const open = learners.find((l) => l.id === openId);
  const openAnswers =
    data?.responses.filter((r) => r.learner_id === openId) ?? [];
  const openComments =
    data?.comments.filter((c) => c.learner_id === openId) ?? [];

  const questionText = new Map(
    questions.map((q) => [q.id, q.question]),
  );

  async function addComment() {
    const text = comment.trim();

    if (!text || !open) return;

    const { error } = await supabase.from("career_comments").insert({
      school_id: sid,
      learner_id: open.id,
      term_id: termId,
      author_id: userId,
      comment: text,
    });

    if (error) {
      toast.error(error.message);
    } else {
      setComment("");
      toast.success("Guidance comment added.");
      qc.invalidateQueries({
        queryKey: ["career-review", sid, termId],
      });
    }
  }

  if (!termId) {
    return <EmptyState>Choose a term first.</EmptyState>;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <h2 className="mb-2 font-semibold">
          Completed questionnaires this term ({completed.length})
        </h2>

        {!completed.length ? (
          <EmptyState>
            No questionnaires recorded for this term yet.
          </EmptyState>
        ) : (
          <div className="divide-y rounded-xl border bg-card">
            {completed.map((l) => {
              const e = byLearner.get(l.id)!;

              return (
                <button
                  key={l.id}
                  onClick={() => setOpenId(l.id)}
                  className={`flex w-full items-center justify-between p-3 text-left text-sm hover:bg-secondary ${
                    openId === l.id ? "bg-secondary" : ""
                  }`}
                >
                  <span>
                    <span className="font-medium">
                      {l.last_name} {l.first_name}
                    </span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {l.grade}
                    </span>
                  </span>
                  <Badge variant="secondary">
                    {e.count} answers
                  </Badge>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div>
        {!open ? (
          <EmptyState>
            Select a learner to review answers and add guidance comments.
          </EmptyState>
        ) : (
          <div className="space-y-4">
            <h2 className="font-semibold">
              {open.first_name} {open.last_name} — answers
            </h2>

            <div className="space-y-2 rounded-xl border bg-card p-4 text-sm">
              {openAnswers.map((r) => (
                <div key={r.question_id}>
                  <p className="text-muted-foreground">
                    {questionText.get(r.question_id) ??
                      "(question removed)"}
                  </p>
                  <p className="font-medium">{r.answer}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold">
                Guidance comments
              </h3>

              {openComments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border bg-card p-3 text-sm"
                >
                  <p>{c.comment}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(c.created_at).toLocaleString()}
                  </p>
                </div>
              ))}

              <div className="flex gap-2">
                <Textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Add a guidance comment for this learner…"
                  rows={2}
                />
                <Button
                  onClick={addComment}
                  disabled={!comment.trim()}
                >
                  Add
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------- Explore Careers ----------------

function ExploreTab({
  sid,
  canManage,
  catalog,
  refresh,
}: {
  sid: string;
  canManage: boolean;
  catalog: {
    id: string;
    title: string;
    pathway: string;
    description: string | null;
    subjects: string[];
  }[];
  refresh: () => void;
}) {
  const [filter, setFilter] = useState<string>("all");

  const [draft, setDraft] = useState({
    title: "",
    pathway: "STEM" as Pathway,
    description: "",
    subjects: "",
  });

  const shown = catalog.filter(
    (c) => filter === "all" || c.pathway === filter,
  );

  async function loadDefaults() {
    const { error } = await supabase
      .from("career_catalog")
      .insert(
        DEFAULT_CAREERS.map((c) => ({
          ...c,
          school_id: sid,
        })),
      );

    if (error) {
      toast.error(error.message);
    } else {
      toast.success(
        "Suggested careers added — edit or remove any of them.",
      );
      refresh();
    }
  }

  async function addCareer() {
    if (!draft.title.trim()) return;

    const { error } = await supabase.from("career_catalog").insert({
      school_id: sid,
      title: draft.title.trim(),
      pathway: draft.pathway,
      description: draft.description.trim() || null,
      subjects: draft.subjects
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });

    if (error) {
      toast.error(error.message);
    } else {
      setDraft({
        title: "",
        pathway: "STEM",
        description: "",
        subjects: "",
      });
      refresh();
    }
  }

  async function remove(id: string) {
    const { error } = await supabase
      .from("career_catalog")
      .delete()
      .eq("id", id);

    if (error) {
      toast.error(error.message);
    } else {
      refresh();
    }
  }

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Learners can explore careers freely. The three senior-school
        pathways are STEM, Social Sciences, and Arts and Sports Science.
        Exploring a career here is not a placement decision.
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All pathways</SelectItem>
            {PATHWAYS.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {canManage && !catalog.length && (
          <Button variant="outline" onClick={loadDefaults}>
            <Download className="mr-2 h-4 w-4" />
            Load suggested careers
          </Button>
        )}
      </div>

      {!shown.length ? (
        <EmptyState>
          {catalog.length
            ? "No careers in this pathway yet."
            : "No careers yet. A school administrator can load the suggested list or add careers."}
        </EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{c.title}</p>

                {canManage && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${c.title}`}
                    onClick={() => remove(c.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>

              <Badge variant="secondary" className="mt-1">
                {c.pathway}
              </Badge>

              {c.description && (
                <p className="mt-2 text-sm text-muted-foreground">
                  {c.description}
                </p>
              )}

              {!!c.subjects.length && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Related learning areas: {c.subjects.join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {canManage && (
        <div className="max-w-xl space-y-2 rounded-xl border bg-card p-4">
          <h3 className="text-sm font-semibold">Add a career</h3>

          <div className="flex gap-2">
            <Input
              placeholder="Career title"
              value={draft.title}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  title: e.target.value,
                }))
              }
            />

            <Select
              value={draft.pathway}
              onValueChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  pathway: v as Pathway,
                }))
              }
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PATHWAYS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Input
            placeholder="Short description"
            value={draft.description}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                description: e.target.value,
              }))
            }
          />

          <Input
            placeholder="Related learning areas, comma separated"
            value={draft.subjects}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                subjects: e.target.value,
              }))
            }
          />

          <Button
            onClick={addCareer}
            disabled={!draft.title.trim()}
          >
            <Plus className="mr-2 h-4 w-4" />
            Add career
          </Button>
        </div>
      )}
    </div>
  );
}

// ---------------- Learner Summary ----------------

function SummaryTab({
  sid,
  learner,
  termId,
  termLabel,
  questions,
  applicable,
  settings,
  schoolName,
  termStartDate,
  termEndDate,
}: {
  sid: string;
  learner: Learner | null;
  termId: string;
  termLabel: string;
  questions: CareerQuestion[];
  applicable: CareerQuestion[];
  settings: {
    academic_weight: number;
    interest_weight: number;
    disclaimer: string;
  } | null;
  schoolName: string;
  termStartDate?: string | null;
  termEndDate?: string | null;
}) {
  const academicWeight = settings?.academic_weight ?? 40;
  const interestWeight = settings?.interest_weight ?? 60;
  const disclaimer = settings?.disclaimer ?? "";

  const qc = useQueryClient();
  const [recording, setRecording] = useState(false);

  const { data } = useQuery({
    queryKey: ["career-summary", learner?.id, termId],
    enabled: !!learner && !!termId,
    queryFn: async () => {
      const [r, c, a, m, s, saved] = await Promise.all([
        supabase
          .from("career_responses")
          .select("question_id, answer, updated_at")
          .eq("learner_id", learner!.id)
          .eq("term_id", termId),
        supabase
          .from("career_comments")
          .select("comment, created_at")
          .eq("learner_id", learner!.id)
          .eq("term_id", termId)
          .order("created_at"),
        supabase
          .from("assessments")
          .select("id, subject_id, max_score")
          .eq("school_id", sid)
          .eq("term_id", termId),
        supabase
          .from("assessment_marks")
          .select("assessment_id, score")
          .eq("learner_id", learner!.id),
        supabase
          .from("subjects")
          .select("id, name")
          .eq("school_id", sid),
        supabase
          .from("career_assessment_results")
          .select("*")
          .eq("learner_id", learner!.id)
          .eq("term_id", termId)
          .maybeSingle(),
      ]);

      return {
        responses: r.data ?? [],
        comments: c.data ?? [],
        assessments: a.data ?? [],
        marks: m.data ?? [],
        subjects: s.data ?? [],
        saved: saved.data,
      };
    },
  });

  if (!learner) {
    return (
      <EmptyState>
        Choose a learner to see their guidance summary.
      </EmptyState>
    );
  }

  if (!data) {
    return <p className="text-muted-foreground">Loading…</p>;
  }

  const subjectNames = new Map(
    data.subjects.map((s) => [s.id, s.name]),
  );

  const summaries = summarizeSubjects(
    data.assessments,
    data.marks,
  );

  const byPathway = academicByPathway(
    summaries,
    subjectNames,
  );

  const questionSet = applicable.length
    ? applicable
    : questions;

  const scores = scorePathways({
    questions: questionSet,
    responses: data.responses,
    academicByPathway: byPathway,
    academicWeight,
    interestWeight,
  });

  const ranked = suggestedPathways(scores);
  const raws = pathwayRawScores(
    questionSet,
    data.responses,
  );

 const weighted = weightedGuidance(
  byPathway,
  Object.fromEntries(
    scores.map((x) => [
      x.pathway,
      x.interestPercent,
    ]),
  ),
  academicWeight,
  interestWeight,
); 

  const recommended = weighted.recommended;

  const secondary = weighted.close
    ? (
        [...weighted.rows].sort(
          (a, b) =>
            (b.finalScore ?? 0) - (a.finalScore ?? 0),
        )[1]?.pathway ?? null
      )
    : null;

  const questionText = new Map(
    questions.map((q) => [q.id, q.question]),
  );

  async function recordResults() {
    if (!learner || !data?.responses.length) return;

    setRecording(true);

    const completedAt = data.responses.reduce(
      (latest, r) =>
        r.updated_at > latest ? r.updated_at : latest,
      data.responses[0]!.updated_at,
    );

    const raw = (p: Pathway) =>
      raws.find((x) => x.pathway === p)!;

    const pct = (p: Pathway) =>
      scores.find((x) => x.pathway === p)?.interestPercent ??
      null;

    const { error } = await supabase
      .from("career_assessment_results")
      .upsert(
        {
          school_id: sid,
          learner_id: learner.id,
          term_id: termId,
          stem_raw: raw("STEM").raw,
          stem_max: raw("STEM").max,
          social_raw: raw("Social Sciences").raw,
          social_max: raw("Social Sciences").max,
          arts_raw: raw("Arts and Sports Science").raw,
          arts_max: raw("Arts and Sports Science").max,
          stem_pct: pct("STEM"),
          social_pct: pct("Social Sciences"),
          arts_pct: pct("Arts and Sports Science"),
          recommended_pathway: recommended,
          secondary_pathway: secondary,
          guidance_note: weighted.explanation,
          completed_at: completedAt,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "learner_id,term_id" },
      );

    setRecording(false);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Career assessment results recorded.");
      qc.invalidateQueries({
        queryKey: ["career-summary", learner.id, termId],
      });
    }
  }

  const latestResponse = data.responses.length
    ? data.responses.reduce(
        (latest, r) =>
          r.updated_at > latest ? r.updated_at : latest,
        data.responses[0]!.updated_at,
      )
    : null;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex justify-end gap-2 print:hidden">
        {!!data.responses.length && (
          <Button
            variant="outline"
            onClick={recordResults}
            disabled={recording}
          >
            {recording
              ? "Recording…"
              : data.saved
                ? "Update recorded results"
                : "Record these results"}
          </Button>
        )}

        <Button
          variant="outline"
          onClick={() => window.print()}
        >
          <Printer className="mr-2 h-4 w-4" />
          Print summary
        </Button>
      </div>

      <div className="rounded-xl border bg-card p-6">
        <ReportLetterhead
          title="Career Assessment Report"
          termLabel={
            termLabel ? `Academic year ${termLabel}` : ""
          }
          printOnly
        />

        <h2 className="text-lg font-bold">
          {learner.first_name} {learner.last_name}
        </h2>

        <p className="text-sm text-muted-foreground">
          {schoolName} · {learner.grade} · Assessment No.{" "}
          {learner.assessment_number} · {termLabel}
        </p>

        <h3 className="mt-6 font-semibold">
          Pathway scores
        </h3>

        {!data.responses.length ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Career assessment not yet completed for this term.
          </p>
        ) : (
          <>
            <table className="mt-2 w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border px-2 py-1 text-left">
                    Pathway
                  </th>
                  <th className="border px-2 py-1">Score</th>
                  <th className="border px-2 py-1">Out of</th>
                  <th className="border px-2 py-1">Percent</th>
                  <th className="border px-2 py-1">Rank</th>
                </tr>
              </thead>

              <tbody>
                {raws.map((r) => {
                  const rank = ranked.findIndex(
                    (x) => x.pathway === r.pathway,
                  );

                  return (
                    <tr key={r.pathway}>
                      <td className="border px-2 py-1 font-medium">
                        {r.pathway}
                      </td>
                      <td className="border px-2 py-1 text-center tabular-nums">
                        {r.answered ? r.raw : "—"}
                      </td>
                      <td className="border px-2 py-1 text-center tabular-nums">
                        {r.max || "—"}
                      </td>
                      <td className="border px-2 py-1 text-center tabular-nums">
                        {r.percent != null
                          ? `${r.percent}%`
                          : "—"}
                      </td>
                      <td className="border px-2 py-1 text-center">
                        {rank >= 0 ? rank + 1 : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {data.saved && (
              <p className="mt-1 text-xs text-muted-foreground">
                Results recorded{" "}
                {new Date(data.saved.updated_at).toLocaleString()}{" "}
                · assessment completed{" "}
                {data.saved.completed_at
                  ? new Date(
                      data.saved.completed_at,
                    ).toLocaleDateString()
                  : "—"}
                .
              </p>
            )}
          </>
        )}

        <h3 className="mt-6 font-semibold">
          Pathway guidance ({academicWeight}% academic +{" "}
          {interestWeight}% interests)
        </h3>

        <div className="mt-2">
          <WeightedGuidanceTable
            g={weighted}
            meta={`${termLabel}${
              latestResponse
                ? ` · assessment last answered ${new Date(
                    latestResponse,
                  ).toLocaleDateString()}`
                : ""
            }`}
          />
        </div>

        <p className="mt-3 rounded-lg bg-secondary p-3 text-xs text-muted-foreground">
          {disclaimer
            ? `${disclaimer} `
            : ""}
          The blend used here is a school-configured guidance
          model ({interestWeight}% interests + {academicWeight}%
          academic performance). It is not an official government
          placement formula. A learner's interests, demonstrated
          competencies, strengths and aspirations should all be
          considered during guidance discussions.
        </p>
        <h3 className="mt-6 font-semibold">
          How Academic Performance Contributes to Career Pathways
        </h3>

        <div className="mt-2 space-y-4 rounded-lg border p-4 text-sm">
          <div>
            <h4 className="font-semibold">Primary School</h4>

            <p className="mt-1 text-xs text-muted-foreground">
              Grades 1–3
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>STEM:</strong> Mathematics and Environmental Activities.</li>
              <li><strong>Social Sciences:</strong> English, Kiswahili and Religious Education.</li>
              <li><strong>Arts and Sports Science:</strong> Creative Activities.</li>
            </ul>

            <p className="mt-2 text-xs text-muted-foreground">
              Grades 4–6
            </p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>STEM:</strong> Mathematics, Science and Technology, and Agriculture and Nutrition.</li>
              <li><strong>Social Sciences:</strong> Social Studies, English, Kiswahili and Religious Education.</li>
              <li><strong>Arts and Sports Science:</strong> Creative Arts and Physical and Health Education.</li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold">Junior School (Grades 7–9)</h4>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li><strong>STEM:</strong> Mathematics, Integrated Science and Agriculture.</li>
              <li><strong>Social Sciences:</strong> Social Studies, English, Kiswahili and Religious Education.</li>
              <li><strong>Arts and Sports Science:</strong> Creative Arts and Sports.</li>
            </ul>
          </div>

          <p className="text-xs text-muted-foreground">
            The learner’s grade determines the relevant learning areas.
            Academic performance is combined with learner interests using
            the school’s configured weights. This is a guidance aid,
            not an official placement formula.
          </p>
        </div>
        <h3 className="mt-6 font-semibold">Practical competencies from assessed curriculum activities</h3>
        <p className="text-xs text-muted-foreground">These teacher-recorded EE/ME/AE/BE observations provide additional pathway evidence alongside academic performance and learner interests. Learning areas are grouped as indicative pathway links; they do not make an automatic placement decision.</p>
        <ActivityEvidence schoolId={sid} learnerId={learner.id} termId={termId} />

        <h3 className="mt-6 font-semibold">Learner activities and pathway contribution</h3>
        <p className="text-xs text-muted-foreground">Evidence consolidated from Learner Administration, Sports, Community Service Learning, Leadership & Duties, and Attendance.</p>
        <CareerLearnerContributionEvidence
          schoolId={sid}
          learner={learner}
          termStartDate={termStartDate}
          termEndDate={termEndDate}
        />

        <h3 className="mt-6 font-semibold">Teacher–Learner Career Discovery Conversations</h3>
        <p className="text-xs text-muted-foreground">Recorded discussion evidence, learner reflections, observed competencies and career interests to support professional guidance.</p>
        <CareerConversationEvidence schoolId={sid} learnerId={learner.id} termId={termId} />

        <h3 className="mt-6 font-semibold">
          Interests & reflections
        </h3>

        {!data.responses.length ? (
          <p className="mt-1 text-sm text-muted-foreground">
            No answers recorded this term.
          </p>
        ) : (
          <div className="mt-2 space-y-2 text-sm">
            {data.responses.map((r) => (
              <div key={r.question_id}>
                <p className="text-muted-foreground">
                  {questionText.get(r.question_id) ??
                    "(question removed)"}
                </p>
                <p className="font-medium">{r.answer}</p>
              </div>
            ))}
          </div>
        )}

        {!!data.comments.length && (
          <>
            <h3 className="mt-6 font-semibold">
              Guidance comments
            </h3>

            <div className="mt-2 space-y-2 text-sm">
              {data.comments.map((c, i) => (
                <div
                  key={i}
                  className="rounded-lg border p-3"
                >
                  <p>{c.comment}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {new Date(
                      c.created_at,
                    ).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </>
        )}
        <ReportSignatures roles={["Headteacher", "Official school stamp"]} />
      </div>
    </div>
  );
}

// ---------------- Settings (school administrators) ----------------

function SettingsTab({
  sid,
  settings,
  questions,
  refresh,
}: {
  sid: string;
  settings: {
    academic_weight: number;
    interest_weight: number;
    eligible_grades: string[];
    disclaimer: string;
  } | null;
  questions: (CareerQuestion & { school_id: string })[];
  refresh: () => void;
}) {
  const [weights, setWeights] = useState({
    academic: String(settings?.academic_weight ?? 40),
    interest: String(settings?.interest_weight ?? 60),
  });

  const [grades, setGrades] = useState<string[]>(
    settings?.eligible_grades ?? GRADES.slice(3),
  );

  const [disclaimer, setDisclaimer] = useState(
    settings?.disclaimer ?? "",
  );

  const [draft, setDraft] = useState({
    question: "",
    grade: "All",
    term: "any",
    pathway: "general",
    category: "interest",
    options: "",
  });

  useEffect(() => {
    setWeights({
      academic: String(settings?.academic_weight ?? 40),
      interest: String(settings?.interest_weight ?? 60),
    });

    setGrades(
      settings?.eligible_grades ?? GRADES.slice(3),
    );

    setDisclaimer(settings?.disclaimer ?? "");
  }, [settings]);

  const weightError = validateWeights(
    Number(weights.academic),
    Number(weights.interest),
  );

  async function saveSettings() {
    if (weightError) {
      toast.error(weightError);
      return;
    }

    const payload = {
      school_id: sid,
      academic_weight: Number(weights.academic),
      interest_weight: Number(weights.interest),
      eligible_grades: grades,
      disclaimer: disclaimer.trim(),
      updated_at: new Date().toISOString(),
    };

    const { error } = settings
      ? await supabase
          .from("career_settings")
          .update(payload)
          .eq("school_id", sid)
      : await supabase
          .from("career_settings")
          .insert(payload);

    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Guidance settings saved.");
      refresh();
    }
  }

  async function loadDefaultQuestions() {
    const { error } = await supabase
      .from("career_questions")
      .insert(
        DEFAULT_QUESTIONS.map((q) => ({
          ...q,
          school_id: sid,
        })),
      );

    if (error) {
      toast.error(error.message);
    } else {
      toast.success(
        "Default questionnaire loaded — edit or remove any question.",
      );
      refresh();
    }
  }

  async function addQuestion() {
    if (!draft.question.trim()) return;

    const { error } = await supabase
      .from("career_questions")
      .insert({
        school_id: sid,
        question: draft.question.trim(),
        grade: draft.grade,
        term:
          draft.term === "any"
            ? null
            : Number(draft.term),
        pathway:
          draft.pathway === "general"
            ? null
            : draft.pathway,
        category: draft.category,
        options: draft.options
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean),
        sort_order:
          (questions.at(-1)?.sort_order ?? 0) + 1,
      });

    if (error) {
      toast.error(error.message);
    } else {
      setDraft({
        question: "",
        grade: "All",
        term: "any",
        pathway: "general",
        category: "interest",
        options: "",
      });
      refresh();
    }
  }

  async function toggle(
    q: CareerQuestion & { school_id: string },
  ) {
    const { error } = await supabase
      .from("career_questions")
      .update({ active: !q.active })
      .eq("id", q.id);

    if (error) {
      toast.error(error.message);
    } else {
      refresh();
    }
  }

  async function removeQuestion(id: string) {
    const { error } = await supabase
      .from("career_questions")
      .delete()
      .eq("id", id);

    if (error) {
      toast.error(error.message);
    } else {
      refresh();
    }
  }

  return (
    <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">
          Guidance model & eligibility
        </h2>

        <p className="text-xs text-muted-foreground">
          This weighting is your school's own guidance model.
          It is not an official government placement formula.
        </p>

        <div className="flex items-center gap-2 text-sm">
          <span>Academic performance</span>
          <Input
            className="w-20"
            value={weights.academic}
            onChange={(e) =>
              setWeights((w) => ({
                ...w,
                academic: e.target.value,
              }))
            }
          />
          <span>% + Interests</span>
          <Input
            className="w-20"
            value={weights.interest}
            onChange={(e) =>
              setWeights((w) => ({
                ...w,
                interest: e.target.value,
              }))
            }
          />
          <span>%</span>
        </div>

        {weightError && (
          <p className="text-sm text-destructive">
            {weightError}
          </p>
        )}

        <div>
          <p className="mb-2 text-sm font-medium">
            Eligible grades
          </p>

          <div className="grid grid-cols-3 gap-2 text-sm">
            {GRADES.map((g) => (
              <label
                key={g}
                className="flex items-center gap-2"
              >
                <Checkbox
                  checked={grades.includes(g)}
                  onCheckedChange={(on) =>
                    setGrades((gs) =>
                      on
                        ? [...gs, g]
                        : gs.filter((x) => x !== g),
                    )
                  }
                />
                {g}
              </label>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1 text-sm font-medium">
            Disclaimer shown on summaries
          </p>
          <Textarea
            rows={3}
            value={disclaimer}
            onChange={(e) => setDisclaimer(e.target.value)}
          />
        </div>

        <Button
          onClick={saveSettings}
          disabled={!!weightError}
        >
          Save settings
        </Button>
      </div>

      <div className="space-y-4 rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">
            Questions ({questions.length})
          </h2>

          {!questions.length && (
            <Button
              variant="outline"
              size="sm"
              onClick={loadDefaultQuestions}
            >
              <Download className="mr-2 h-4 w-4" />
              Load default questionnaire
            </Button>
          )}
        </div>

        <div className="max-h-72 space-y-2 overflow-y-auto text-sm">
          {questions.map((q) => (
            <div
              key={q.id}
              className="flex items-start justify-between gap-2 rounded-lg border p-2"
            >
              <div>
                <p
                  className={
                    q.active
                      ? ""
                      : "text-muted-foreground line-through"
                  }
                >
                  {q.question}
                </p>

                <p className="text-xs text-muted-foreground">
                  {q.category}
                  {q.pathway ? ` · ${q.pathway}` : ""} ·{" "}
                  {q.grade}
                  {q.term ? ` · Term ${q.term}` : ""}
                </p>
              </div>

              <div className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggle(q)}
                >
                  {q.active ? "Disable" : "Enable"}
                </Button>

                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete question"
                  onClick={() => removeQuestion(q.id)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-semibold">
            Add a question
          </h3>

          <Textarea
            rows={2}
            placeholder="Question text"
            value={draft.question}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                question: e.target.value,
              }))
            }
          />

          <div className="flex flex-wrap gap-2">
            <Select
              value={draft.grade}
              onValueChange={(v) =>
                setDraft((d) => ({ ...d, grade: v }))
              }
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All grades</SelectItem>
                {GRADES.map((g) => (
                  <SelectItem key={g} value={g}>
                    {g}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={draft.term}
              onValueChange={(v) =>
                setDraft((d) => ({ ...d, term: v }))
              }
            >
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any term</SelectItem>
                {[1, 2, 3].map((t) => (
                  <SelectItem
                    key={t}
                    value={String(t)}
                  >
                    Term {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={draft.pathway}
              onValueChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  pathway: v,
                }))
              }
            >
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="general">
                  General
                </SelectItem>
                {PATHWAYS.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={draft.category}
              onValueChange={(v) =>
                setDraft((d) => ({
                  ...d,
                  category: v,
                }))
              }
            >
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QUESTION_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Input
            placeholder="Answer options, comma separated (leave empty for free text)"
            value={draft.options}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                options: e.target.value,
              }))
            }
          />

          <Button
            onClick={addQuestion}
            disabled={!draft.question.trim()}
          >
            <Plus className="mr-2 h-4 w-4" />
            Add question
          </Button>
        </div>
      </div>
    </div>
  );
}
