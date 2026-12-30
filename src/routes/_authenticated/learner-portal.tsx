
import {
  Sparkles,
  Compass,
  Heart,
  Lightbulb,
  Palette,
  CheckCircle2,
  ArrowRight,
  Star,
} from "lucide-react";
import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import {
  LEARNER_LINK_STATUS_LABELS,
  learnerAttendanceRate,
  parseCareerOptions,
  validateLearnerLinkRequest,
  type LearnerLinkStatus,
} from "@/lib/learner-portal";
import { questionsFor, type CareerQuestion } from "@/lib/career-guidance";
import { requestLearnerLink } from "@/lib/learner.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/learner-portal")({
  head: () => ({
    meta: [
      { title: brandTitle("Learner Portal") },
      {
        name: "description",
        content:
          "View your school records, career guidance, clubs, sports, library loans and announcements.",
      },
      { property: "og:title", content: brandTitle("Learner Portal") },
      {
        property: "og:description",
        content: "Explore your learning and career opportunities.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LearnerPortal,
});

type MyLearner = {
  id: string;
  school_id: string;
  assessment_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  grade: string;
  stream: string | null;
  status: string;
};

type LinkRow = {
  id: string;
  status: LearnerLinkStatus;
  created_at: string;
  supervision_note: string | null;
};

type Report = {
  id: string;
  term_id: string;
  teacher_comment: string | null;
  head_comment: string | null;
  approved_at: string | null;
};

type Announcement = {
  id: string;
  title: string;
  body: string;
  published_at: string | null;
};

type EventItem = {
  kind: string;
  title: string;
  event_date: string | null;
  end_date: string | null;
  venue: string | null;
  detail: string | null;
};

type Membership = {
  id: string;
  role: string;
  status: string;
  joined_at: string;
  club_id: string;
};

type Club = {
  id: string;
  name: string;
  category: string;
};

type Registration = {
  id: string;
  status: string;
  grade: string;
  event_id: string;
};

type SportEvent = {
  id: string;
  name: string;
  level: string;
  start_date: string | null;
  venue: string | null;
};

type Result = {
  id: string;
  position: number | null;
  score: string | null;
  medal: string | null;
  achievement: string | null;
  event_id: string;
};

type Loan = {
  id: string;
  due_date: string;
  returned_at: string | null;
  copy_id: string;
};

type Copy = {
  id: string;
  accession_number: string;
  resource_id: string;
};

type Resource = {
  id: string;
  title: string;
  author: string | null;
};

type Subject = {
  id: string;
  name: string;
  code: string | null;
};

type QuestionRow = {
  id: string;
  grade: string;
  term: number | null;
  pathway: string | null;
  category: string;
  question: string;
  options: unknown;
  active: boolean;
  sort_order: number;
};

type ResponseRow = {
  id: string;
  question_id: string;
  answer: string;
};

function LearnerPortal() {
  const { userId } = useSchool();
  const qc = useQueryClient();

  const { data: base } = useQuery({
    queryKey: ["learner-portal", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [me, links, announcements] = await Promise.all([
        supabase.rpc("learner_my_learner"),
        supabase
          .from("learner_links")
          .select("id, status, created_at, supervision_note")
          .eq("learner_user_id", userId),
        supabase
          .from("parent_announcements")
          .select("id, title, body, published_at")
          .order("published_at", { ascending: false }),
      ]);

      if (me.error) toast.error(me.error.message);

      return {
        me: ((me.data ?? []) as MyLearner[])[0] ?? null,
        links: (links.data ?? []) as LinkRow[],
        announcements: (announcements.data ?? []) as Announcement[],
      };
    },
  });

  const refresh = () =>
    qc.invalidateQueries({ queryKey: ["learner-portal", userId] });

  const me = base?.me ?? null;
  const pending = (base?.links ?? []).filter((l) => l.status === "pending");

  return (
    <>
      <PageHeader
        title="Learner Portal"
        subtitle="Learn, discover your strengths and explore your future."
      />

      {!me ? (
        <div className="space-y-4">
          {pending.length > 0 && (
            <Card className="max-w-lg">
              <CardContent className="pt-4 text-sm">
                Your link request is{" "}
                <Badge variant="secondary">
                  {LEARNER_LINK_STATUS_LABELS.pending}
                </Badge>
                . The school verifies your identity before access is granted.
                Ask a teacher or your guardian to follow up.
              </CardContent>
            </Card>
          )}
          <LearnerLinkRequestForm onSent={refresh} />
        </div>
      ) : (
        <Tabs defaultValue="learning">
          <TabsList className="mb-4 flex-wrap">
            <TabsTrigger value="learning">My Learning</TabsTrigger>
            <TabsTrigger value="exams">Online Exams</TabsTrigger>
            <TabsTrigger value="career">Career Adventure</TabsTrigger>
            <TabsTrigger value="activities">Clubs & Sports</TabsTrigger>
            <TabsTrigger value="announcements">Announcements</TabsTrigger>
          </TabsList>

          <TabsContent value="learning">
            <MyLearning me={me} />
          </TabsContent>

          <TabsContent value="exams"><LearnerOnlineExams me={me} /></TabsContent>

          <TabsContent value="career">
            <CareerQuestionnaire me={me} />
          </TabsContent>

          <TabsContent value="activities">
            <MyActivities me={me} />
          </TabsContent>

          <TabsContent value="announcements">
            {!base?.announcements.length ? (
              <EmptyState>No announcements published yet.</EmptyState>
            ) : (
              <div className="space-y-3">
                {base.announcements.map((a) => (
                  <Card key={a.id}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{a.title}</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {a.published_at
                          ? new Date(a.published_at).toLocaleDateString()
                          : ""}
                      </p>
                    </CardHeader>
                    <CardContent className="whitespace-pre-wrap text-sm">
                      {a.body}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function MyLearning({ me }: { me: MyLearner }) {
  const { data } = useQuery({
    queryKey: ["learner-learning", me.id],
    queryFn: async () => {
      const [reports, attendance, events, terms, subjects, marks, onlineExamHistory] =
        await Promise.all([
          supabase.rpc("parent_report_cards", { _learner: me.id }),
          supabase.rpc("parent_attendance_summary", { _learner: me.id }),
          supabase.rpc("parent_upcoming_events", { _learner: me.id }),
          supabase
            .from("academic_terms")
            .select("id, year, term")
            .eq("school_id", me.school_id),
          supabase
            .from("subjects")
            .select("id, name, code")
            .eq("school_id", me.school_id)
            .eq("active", true)
            .contains("grades", [me.grade]),
          supabase
            .from("assessment_marks")
            .select(
              "score, comment, assessments(title, kind, max_score, subjects(name))",
            )
            .eq("learner_id", me.id),
          (supabase as any).rpc("learner_online_exam_history", { _learner: me.id }),
        ]);

      for (const r of [reports, attendance, events, terms, subjects, marks, onlineExamHistory]) {
        if (r.error) toast.error(r.error.message);
      }

      return {
        reports: (reports.data ?? []) as Report[],
        rate: learnerAttendanceRate(
          (attendance.data ?? []) as { status: string; days: number }[],
        ),
        events: (events.data ?? []) as EventItem[],
        termNames: Object.fromEntries(
          (terms.data ?? []).map((t) => [t.id, `${t.year} Term ${t.term}`]),
        ),
        subjects: (subjects.data ?? []) as Subject[],
        marks: (marks.data ?? []) as {
          score: number | null;
          comment: string | null;
          assessments: {
            title: string;
            kind: string;
            max_score: number;
            subjects: { name: string } | null;
          } | null;
        }[],
        onlineExamHistory: (onlineExamHistory.data ?? []) as {
          exam_id: string; assessment_title: string; subject_name: string | null;
          status: string; submitted_at: string | null; score: number | null;
          max_score: number | null; percentage: number | null;
        }[],
      };
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>
            {me.first_name} {me.last_name}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {classLabel(me.grade, me.stream, " ")} · Assessment No.{" "}
            {me.assessment_number}
          </p>
        </CardHeader>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">My Attendance</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {data?.rate == null ? (
              <p className="text-muted-foreground">
                No attendance recorded yet.
              </p>
            ) : (
              <p className="font-semibold">
                Attendance rate: {data.rate}%
                {data.rate < 80
                  ? " — below 80%, talk to your class teacher"
                  : ""}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">My Learning Areas</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {!data?.subjects.length ? (
              <p className="text-muted-foreground">
                No learning areas listed for your grade yet.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.subjects.map((s) => (
                  <Badge key={s.id} variant="outline">
                    {s.name}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">My Report Cards</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!data?.reports.length ? (
            <p className="text-muted-foreground">
              No published report cards yet. Reports appear here once the
              school approves them.
            </p>
          ) : (
            data.reports.map((r) => (
              <div key={r.id} className="rounded-lg border p-3">
                <p className="font-medium">
                  {data.termNames[r.term_id] ?? "Term report"} · approved{" "}
                  {r.approved_at
                    ? new Date(r.approved_at).toLocaleDateString()
                    : ""}
                </p>
                {r.teacher_comment && (
                  <p className="mt-1">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Class teacher:{" "}
                    </span>
                    {r.teacher_comment}
                  </p>
                )}
                {r.head_comment && (
                  <p className="mt-1">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Headteacher:{" "}
                    </span>
                    {r.head_comment}
                  </p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Online Examination History</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.onlineExamHistory.length ? <p className="text-muted-foreground">No online examination records yet.</p> : data.onlineExamHistory.map((item) => (
            <div key={item.exam_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
              <div><p className="font-medium">{item.assessment_title}</p><p className="text-xs text-muted-foreground">{item.subject_name ?? "Learning area"} · {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : "Not submitted"}</p></div>
              <div className="text-right"><Badge variant={item.status === "submitted" ? "secondary" : "outline"}>{item.status}</Badge><p className="text-xs">{item.score == null ? "Score withheld" : `${item.score}/${item.max_score} (${item.percentage}%)`}</p></div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Assessment Feedback</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!data?.marks.length ? (
              <p className="text-muted-foreground">
                No assessment feedback recorded yet.
              </p>
            ) : (
              data.marks.slice(0, 12).map((m, i) => (
                <div key={i} className="rounded-lg border p-2">
                  <p className="font-medium">
                    {m.assessments?.subjects?.name ?? "Learning area"} ·{" "}
                    {m.assessments?.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {m.score != null
                      ? `Score ${m.score}/${m.assessments?.max_score}`
                      : "Not scored"}
                    {m.comment ? ` · ${m.comment}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Upcoming Events</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!data?.events.length ? (
              <p className="text-muted-foreground">
                No upcoming events for your grade.
              </p>
            ) : (
              data.events.map((e, i) => (
                <div key={i} className="rounded-lg border p-2">
                  <p className="font-medium">
                    {e.title}{" "}
                    <Badge variant="outline" className="ml-1">
                      {e.kind}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {e.event_date ?? "Date TBC"}
                    {e.end_date && e.end_date !== e.event_date
                      ? ` → ${e.end_date}`
                      : ""}
                    {e.venue ? ` · ${e.venue}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


function LearnerOnlineExams({ me }: { me: MyLearner }) {
  const qc = useQueryClient();
  const [examId, setExamId] = useState("");
  const [attemptStarted, setAttemptStarted] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ score: number; max_score: number } | null>(null);

  const { data: exams = [], isLoading } = useQuery({
    queryKey: ["learner-online-exams", me.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("online_exams")
        .select("id,duration_minutes,instructions,opens_at,closes_at,show_result,assessments(title,kind,max_score,subjects(name))")
        .eq("status", "published").eq("school_id", me.school_id);
      if (error) throw error;
      const { data: attempts, error: attemptError } = await (supabase as any).rpc("learner_online_exam_history", { _learner: me.id });
      if (attemptError) throw attemptError;
      return (data ?? []).map((e) => ({ ...e, attempt: (attempts ?? []).find((a) => a.exam_id === e.id) ?? null }));
    },
  });
  const exam = exams.find((e) => e.id === examId) ?? null;
  const { data: questions = [] } = useQuery({
    queryKey: ["learner-online-exam-questions", examId],
    enabled: !!examId && !!attemptStarted,
    queryFn: async () => {
      const { data, error } = await supabase.from("online_exam_questions").select("id,question_text,question_type,options,points,sort_order").eq("exam_id", examId).order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (!attemptStarted || !exam) return;
    const deadline = new Date(attemptStarted).getTime() + exam.duration_minutes * 60_000;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attemptStarted, exam]);

  async function start(id: string) {
    setBusy(true);
    const { data, error } = await supabase.rpc("start_online_exam", { _exam: id });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || row.expired) {
      toast.error("The time for this examination has expired.");
      await qc.invalidateQueries({ queryKey: ["learner-online-exams", me.id] });
      return;
    }
    setExamId(id);
    setAttemptStarted(row.started_at);
    setAnswers({});
    setResult(null);
  }

  async function submit() {
    if (!exam) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("submit_online_exam", { _exam: exam.id, _answers: answers });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    const row = Array.isArray(data) ? data[0] : data;
    if (row?.expired) toast.error("Time expired. Your attempt has been recorded as expired.");
    else if (exam.show_result) setResult({ score: Number(row.score), max_score: Number(row.max_score) });
    setAttemptStarted(null);
    setExamId("");
    await qc.invalidateQueries({ queryKey: ["learner-online-exams", me.id] });
    toast.success("Your examination has been submitted.");
  }

  if (attemptStarted && exam) return (
    <Card>
      <CardHeader><CardTitle className="flex flex-wrap items-center justify-between gap-2">{(exam.assessments as any)?.title ?? "Online examination"} <Badge variant={secondsLeft < 60 ? "destructive" : "secondary"}>{Math.floor(secondsLeft/60)}:{String(secondsLeft%60).padStart(2,"0")} remaining</Badge></CardTitle><p className="text-sm text-muted-foreground">{exam.instructions}</p></CardHeader>
      <CardContent className="space-y-5">
        {questions.map((q,i)=><div key={q.id} className="space-y-3 rounded-lg border p-4"><p className="font-medium">{i+1}. {q.question_text} <span className="text-xs text-muted-foreground">({q.points} points)</span></p><div className="space-y-2">{q.question_type === "short_answer" ? <textarea className="min-h-28 w-full rounded-md border bg-background p-3 text-sm" value={answers[q.id] ?? ""} onChange={(e)=>setAnswers((v)=>({...v,[q.id]:e.target.value}))} placeholder="Type your answer here…" /> : (q.options as {value:string;label:string}[]).map((o)=><label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm"><input type="radio" name={q.id} checked={answers[q.id]===o.value} onChange={()=>setAnswers((v)=>({...v,[q.id]:o.value}))}/>{o.label}</label>)}</div></div>)}
        <Button className="w-full" onClick={submit} disabled={busy || !questions.length}>{busy ? "Submitting…" : "Submit examination"}</Button>
        {secondsLeft===0 && <p className="text-sm text-destructive">Your time has expired. Submit now to record your answers.</p>}
      </CardContent>
    </Card>
  );

  return <div className="space-y-4">
    <Card><CardHeader><CardTitle className="text-base">Online examinations</CardTitle><p className="text-sm text-muted-foreground">Examinations assigned to your class appear here. Your answers are marked automatically when you submit.</p></CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading examinations…</p> : !exams.length ? <p className="text-sm text-muted-foreground">There are no published online examinations for your class.</p> : exams.map((e)=><div key={e.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3"><div className="min-w-0 flex-1"><p className="font-medium">{(e.assessments as any)?.title ?? "Online examination"}</p><p className="text-xs text-muted-foreground">{(e.assessments as any)?.subjects?.name ?? "Learning area"} · {e.duration_minutes} minutes</p></div>{e.attempt?.status==="submitted" ? <Badge variant="secondary">Submitted</Badge> : <Button size="sm" onClick={()=>start(e.id)} disabled={busy || (e.closes_at && Date.now()>new Date(e.closes_at).getTime())}> {e.attempt?.status==="in_progress" ? "Resume exam" : "Start exam"} </Button>}</div>)}
      </CardContent>
    </Card>
    {result && <Card><CardHeader><CardTitle>Examination result</CardTitle></CardHeader><CardContent><p className="text-xl font-semibold">{result.score} / {result.max_score}</p></CardContent></Card>}
  </div>;
}

function CareerQuestionnaire({ me }: { me: MyLearner }) {
  const { userId } = useSchool();
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentStage, setCurrentStage] = useState(0);
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["learner-career", me.id, me.school_id],
    queryFn: async () => {
      const [settings, terms, questions, responses, academicMarks, onlineHistory] = await Promise.all([
        supabase
          .from("career_settings")
          .select("eligible_grades, disclaimer")
          .eq("school_id", me.school_id)
          .maybeSingle(),
        supabase
          .from("academic_terms")
          .select("id, year, term, is_current")
          .eq("school_id", me.school_id),
        supabase
          .from("career_questions")
          .select("*")
          .eq("school_id", me.school_id)
          .eq("active", true)
          .order("sort_order"),
        supabase
          .from("career_responses")
          .select("id, question_id, answer")
          .eq("learner_id", me.id),
        supabase.from("assessment_marks").select("score, assessments(title, max_score, subjects(name))").eq("learner_id", me.id),
        (supabase as any).rpc("learner_online_exam_history", { _learner: me.id }),
      ]);

      for (const r of [terms, questions, responses, academicMarks, onlineHistory]) {
        if (r.error) toast.error(r.error.message);
      }

      const term =
        (terms.data ?? []).find((t) => t.is_current) ??
        (terms.data ?? [])[0] ??
        null;

      return {
        settings: settings.data ?? null,
        term,
        questions: (questions.data ?? []) as QuestionRow[],
        responses: (responses.data ?? []) as ResponseRow[],
        academicEvidence: [
          ...(academicMarks.data ?? []).map((m: any) => ({
            title: m.assessments?.title ?? "Assessment",
            subject: m.assessments?.subjects?.name ?? "Learning area",
            percentage: m.score == null || !m.assessments?.max_score || Number(m.assessments.max_score) <= 0
              ? null : (Number(m.score) / Number(m.assessments.max_score)) * 100,
            source: "School assessment",
          })),
          ...(onlineHistory.data ?? []).filter((m: any) => m.status === "submitted" && m.percentage != null).map((m: any) => ({
            title: m.assessment_title,
            subject: m.subject_name ?? "Learning area",
            percentage: Number(m.percentage),
            source: "Online examination",
          })),
        ] as { title: string; subject: string; percentage: number | null; source: string }[],
      };
    },
  });

  const term = data?.term ?? null;

  const answered = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of data?.responses ?? []) {
      map[r.question_id] = r.answer;
    }
    return { ...map, ...answers };
  }, [data?.responses, answers]);

  const eligible =
    !!data?.settings && data.settings.eligible_grades.includes(me.grade);

  const applicable: CareerQuestion[] = useMemo(() => {
    const rows = (data?.questions ?? []).map((q) => ({
      ...q,
      pathway: (q.pathway ?? null) as CareerQuestion["pathway"],
      category: q.category as CareerQuestion["category"],
      options: parseCareerOptions(q.options).map((o) => o.value),
    }));

    return questionsFor(rows, me.grade, term?.term ?? null);
  }, [data?.questions, me.grade, term?.term]);

  const academicSubjectAverages = Object.entries(
    (data?.academicEvidence ?? []).reduce((groups, item) => {
      if (item.percentage == null) return groups;
      (groups[item.subject] ??= []).push(item.percentage);
      return groups;
    }, {} as Record<string, number[]>),
  ).map(([subject, values]) => ({
    subject,
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    count: values.length,
  }));

  const stages = [
    {
      title: "Discover your interests",
      description: "Explore the things you enjoy learning and doing.",
      categories: ["interest", "subject"],
      icon: Heart,
      colour: "text-rose-600",
      background: "bg-rose-50 dark:bg-rose-950/30",
    },
    {
      title: "Explore your abilities",
      description: "Think about what you do well and what you can improve.",
      categories: ["strength"],
      icon: Lightbulb,
      colour: "text-amber-600",
      background: "bg-amber-50 dark:bg-amber-950/30",
    },
    {
      title: "Discover your talents",
      description: "Identify activities where you enjoy participating.",
      categories: ["activity"],
      icon: Palette,
      colour: "text-purple-600",
      background: "bg-purple-50 dark:bg-purple-950/30",
    },
    {
      title: "Explore your future",
      description: "Learn about the pathways you may want to explore.",
      categories: ["pathway"],
      icon: Compass,
      colour: "text-blue-600",
      background: "bg-blue-50 dark:bg-blue-950/30",
    },
  ];

  const stageQuestions = stages.map((stage) =>
    applicable.filter((q) => stage.categories.includes(q.category)),
  );

  const answeredCount = applicable.filter((q) => !!answered[q.id]).length;
  const progress =
    applicable.length > 0
      ? Math.round((answeredCount / applicable.length) * 100)
      : 0;

  const allStagesComplete = stageQuestions.every(
    (questions) =>
      questions.length === 0 ||
      questions.every((q) => !!answered[q.id]),
  );

  async function save() {
    if (!term) {
      toast.error("No term is set up yet — ask your career teacher.");
      return;
    }

    const unanswered = applicable.filter((q) => !answered[q.id]);

    if (unanswered.length) {
      toast.error(
        `Answer all questions first (${unanswered.length} remaining).`,
      );
      return;
    }

    setBusy(true);

    const prior = new Map(
      (data?.responses ?? []).map((r) => [r.question_id, r.id]),
    );

    for (const q of applicable) {
      const payload = {
        school_id: me.school_id,
        learner_id: me.id,
        question_id: q.id,
        term_id: term.id,
        answer: answered[q.id]!,
        recorded_by: userId,
        updated_at: new Date().toISOString(),
      };

      const existing = prior.get(q.id);

      const { error } = existing
        ? await supabase
            .from("career_responses")
            .update(payload)
            .eq("id", existing)
        : await supabase.from("career_responses").insert(payload);

      if (error) {
        setBusy(false);
        toast.error(error.message);
        return;
      }
    }

    setBusy(false);
    toast.success(
      "Your answers are saved. Your career teacher will review them.",
    );
    setAnswers({});
    qc.invalidateQueries({
      queryKey: ["learner-career", me.id, me.school_id],
    });
  }

  if (!data) {
    return <p className="text-muted-foreground">Loading your career adventure…</p>;
  }

  if (!eligible) {
    return (
      <EmptyState>
        Career questionnaires are not enabled for your grade yet. Your career
        teacher can enable them.
      </EmptyState>
    );
  }

  if (!applicable.length) {
    return (
      <EmptyState>
        No career questions are set for your grade this term yet.
      </EmptyState>
    );
  }

  const StageIcon = stages[currentStage]!.icon;
  const visibleQuestions = stageQuestions[currentStage] ?? [];

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden border-primary/20">
        <div className="bg-gradient-to-br from-primary/10 via-background to-purple-500/10 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl space-y-3">
              <Badge className="gap-1">
                <Sparkles className="h-3 w-3" />
                Your future starts here
              </Badge>

              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Welcome to your Career Adventure!
              </h2>

              <p className="text-sm text-muted-foreground sm:text-base">
                Discover your interests, recognise your strengths and explore
                different opportunities for your future. There is no need to
                rush. Answer honestly and enjoy the journey.
              </p>

              <p className="text-xs text-muted-foreground">
                {term ? `${term.year} · Term ${term.term}` : "Career discovery"}
              </p>
            </div>

            <div className="hidden rounded-2xl bg-primary/10 p-4 sm:block">
              <Compass className="h-12 w-12 text-primary" />
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Your discovery progress</span>
              <span className="font-semibold tabular-nums">{progress}%</span>
            </div>

            <div className="h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>

            <p className="text-xs text-muted-foreground">
              {answeredCount} of {applicable.length} questions answered
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Academic evidence for career exploration</CardTitle><p className="text-xs text-muted-foreground">Recorded school assessments and published online examination results are considered together as evidence of learning progress. This supports guidance; it does not decide a pathway on its own.</p></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!!academicSubjectAverages.length && <div className="grid gap-2 sm:grid-cols-2">{academicSubjectAverages.map((item) => <div key={item.subject} className="rounded-lg bg-muted p-3"><p className="font-medium">{item.subject}</p><p className="text-lg font-semibold tabular-nums">{item.average.toFixed(1)}% average</p><p className="text-xs text-muted-foreground">Across {item.count} scored record(s)</p></div>)}</div>}
          {!data.academicEvidence.length ? <p className="text-muted-foreground">No scored academic records are available yet.</p> : data.academicEvidence.map((item, index) => (
            <div key={`${item.source}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
              <div><p className="font-medium">{item.subject} · {item.title}</p><p className="text-xs text-muted-foreground">{item.source}</p></div>
              <span className="font-semibold tabular-nums">{item.percentage == null ? "Not scored" : `${item.percentage.toFixed(1)}%`}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map((stage, index) => {
          const Icon = stage.icon;
          const questions = stageQuestions[index] ?? [];
          const complete =
            questions.length > 0 &&
            questions.every((q) => !!answered[q.id]);
          const count = questions.filter((q) => !!answered[q.id]).length;

          return (
            <button
              type="button"
              key={stage.title}
              onClick={() => setCurrentStage(index)}
              className={`rounded-xl border p-4 text-left transition-all hover:border-primary/50 ${
                currentStage === index
                  ? "border-primary ring-2 ring-primary/20"
                  : "border-border"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`rounded-lg p-2 ${stage.background}`}>
                  <Icon className={`h-5 w-5 ${stage.colour}`} />
                </div>

                {complete && (
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                )}
              </div>

              <h3 className="mt-3 text-sm font-semibold">
                {index + 1}. {stage.title}
              </h3>

              <p className="mt-1 text-xs text-muted-foreground">
                {stage.description}
              </p>

              <p className="mt-3 text-xs font-medium text-muted-foreground">
                {count} of {questions.length} answered
              </p>
            </button>
          );
        })}
      </div>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <div className={`rounded-xl p-3 ${stages[currentStage]!.background}`}>
              <StageIcon
                className={`h-6 w-6 ${stages[currentStage]!.colour}`}
              />
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                ADVENTURE STAGE {currentStage + 1} OF 4
              </p>
              <CardTitle className="text-lg">
                {stages[currentStage]!.title}
              </CardTitle>
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            {stages[currentStage]!.description}
          </p>
        </CardHeader>

        <CardContent className="space-y-4">
          {visibleQuestions.length === 0 ? (
            <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">
              There are no questions in this stage yet. You can continue to the
              next stage.
            </p>
          ) : (
            visibleQuestions.map((q, i) => (
              <div key={q.id} className="rounded-xl border p-4">
                <div className="mb-3 flex items-start gap-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {i + 1}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold leading-relaxed">
                      {q.question}
                    </h3>

                    <p className="mt-1 text-xs capitalize text-muted-foreground">
                      {q.category}
                    </p>
                  </div>
                </div>

                <RadioGroup
                  value={answered[q.id] ?? ""}
                  onValueChange={(value) =>
                    setAnswers((previous) => ({
                      ...previous,
                      [q.id]: value,
                    }))
                  }
                  className="gap-2"
                >
                  {parseCareerOptions(q.options).map((option) => (
                    <div
                      key={option.value}
                      className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${
                        answered[q.id] === option.value
                          ? "border-primary bg-primary/5"
                          : "hover:bg-muted/50"
                      }`}
                    >
                      <RadioGroupItem
                        value={option.value}
                        id={`${q.id}-${option.value}`}
                      />
                      <Label
                        htmlFor={`${q.id}-${option.value}`}
                        className="flex-1 cursor-pointer text-sm font-normal"
                      >
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </div>
            ))
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <Button
              variant="outline"
              onClick={() => setCurrentStage((stage) => Math.max(0, stage - 1))}
              disabled={currentStage === 0}
            >
              Previous stage
            </Button>

            {currentStage < stages.length - 1 ? (
              <Button
                onClick={() =>
                  setCurrentStage((stage) =>
                    Math.min(stages.length - 1, stage + 1),
                  )
                }
              >
                Next stage
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button
                onClick={save}
                disabled={busy || !allStagesComplete}
              >
                {busy ? "Saving…" : "Complete my adventure"}
                <Star className="ml-2 h-4 w-4" />
              </Button>
            )}
          </div>

          {currentStage === stages.length - 1 && !allStagesComplete && (
            <p className="text-xs text-muted-foreground">
              Answer all the questions in the four stages before completing
              your adventure.
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-dashed">
        <CardContent className="pt-4 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            Remember: your future has many possibilities.
          </p>
          Your answers help your teachers understand your interests, abilities
          and talents. This activity is for career guidance and exploration. It
          does not make a final career or pathway placement decision.
          {data.settings?.disclaimer
            ? ` ${data.settings.disclaimer}`
            : ""}
        </CardContent>
      </Card>
    </div>
  );
}

function MyActivities({ me }: { me: MyLearner }) {
  const { data } = useQuery({
    queryKey: ["learner-activities", me.id],
    queryFn: async () => {
      const [
        memberships,
        clubs,
        registrations,
        events,
        results,
        loans,
        copies,
        resources,
      ] = await Promise.all([
        supabase
          .from("club_memberships")
          .select("id, role, status, joined_at, club_id")
          .eq("learner_id", me.id),
        supabase
          .from("clubs")
          .select("id, name, category")
          .eq("school_id", me.school_id),
        supabase
          .from("event_registrations")
          .select("id, status, grade, event_id")
          .eq("learner_id", me.id),
        supabase
          .from("competition_events")
          .select("id, name, level, start_date, venue")
          .eq("school_id", me.school_id),
        supabase
          .from("event_results")
          .select("id, position, score, medal, achievement, event_id")
          .eq("learner_id", me.id),
        supabase
          .from("library_loans")
          .select("id, due_date, returned_at, copy_id")
          .eq("learner_id", me.id)
          .order("issued_at", { ascending: false }),
        supabase
          .from("library_copies")
          .select("id, accession_number, resource_id")
          .eq("school_id", me.school_id),
        supabase
          .from("library_resources")
          .select("id, title, author")
          .eq("school_id", me.school_id),
      ]);

      for (const r of [
        memberships,
        clubs,
        registrations,
        events,
        results,
        loans,
        copies,
        resources,
      ]) {
        if (r.error) toast.error(r.error.message);
      }

      return {
        memberships: (memberships.data ?? []) as Membership[],
        clubs: Object.fromEntries(
          ((clubs.data ?? []) as Club[]).map((c) => [c.id, c]),
        ),
        registrations: (registrations.data ?? []) as Registration[],
        events: Object.fromEntries(
          ((events.data ?? []) as SportEvent[]).map((e) => [e.id, e]),
        ),
        results: (results.data ?? []) as Result[],
        loans: (loans.data ?? []) as Loan[],
        copies: Object.fromEntries(
          ((copies.data ?? []) as Copy[]).map((c) => [c.id, c]),
        ),
        resources: Object.fromEntries(
          ((resources.data ?? []) as Resource[]).map((r) => [r.id, r]),
        ),
      };
    },
  });

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">My Clubs & Societies</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.memberships.length ? (
            <p className="text-muted-foreground">
              You are not registered in any club yet.
            </p>
          ) : (
            data.memberships.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"
              >
                <span>
                  {data.clubs[m.club_id]?.name ?? "Club"}{" "}
                  <span className="text-xs text-muted-foreground">
                    · {data.clubs[m.club_id]?.category} · {m.role}
                  </span>
                </span>
                <Badge
                  variant={m.status === "active" ? "default" : "secondary"}
                >
                  {m.status}
                </Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            My Sports & Competitions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.registrations.length ? (
            <p className="text-muted-foreground">
              No competition registrations yet.
            </p>
          ) : (
            data.registrations.map((r) => {
              const ev = data.events[r.event_id];
              const result = data.results.find(
                (x) => x.event_id === r.event_id,
              );

              return (
                <div key={r.id} className="rounded-lg border p-2">
                  <p className="font-medium">
                    {ev?.name ?? "Event"}{" "}
                    <Badge variant="outline" className="ml-1">
                      {ev?.level}
                    </Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {ev?.start_date ?? "Date TBC"}
                    {ev?.venue ? ` · ${ev.venue}` : ""} · {r.status}
                    {result
                      ? ` · ${[
                          result.medal,
                          result.position
                            ? `position ${result.position}`
                            : null,
                          result.score,
                          result.achievement,
                        ]
                          .filter(Boolean)
                          .join(" · ")}`
                      : ""}
                  </p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">My Library Loans</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.loans.length ? (
            <p className="text-muted-foreground">No library loans yet.</p>
          ) : (
            data.loans.map((l) => {
              const copy = data.copies[l.copy_id];
              const res = copy ? data.resources[copy.resource_id] : null;
              const overdue = !l.returned_at && l.due_date < today;

              return (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"
                >
                  <span>
                    {res?.title ?? "Book"}
                    {res?.author ? ` — ${res.author}` : ""}{" "}
                    <span className="text-xs text-muted-foreground">
                      · due {l.due_date}
                    </span>
                  </span>
                  <Badge
                    variant={
                      l.returned_at
                        ? "secondary"
                        : overdue
                          ? "destructive"
                          : "default"
                    }
                  >
                    {l.returned_at
                      ? "Returned"
                      : overdue
                        ? "Overdue"
                        : "On loan"}
                  </Badge>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LearnerLinkRequestForm({ onSent }: { onSent: () => void }) {
  const [schoolCode, setSchoolCode] = useState("");
  const [assessmentNumber, setAssessmentNumber] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const errors = validateLearnerLinkRequest({
      schoolCode,
      assessmentNumber,
    });

    if (errors.length) {
      toast.error(errors[0]);
      return;
    }

    setBusy(true);

    try {
      await requestLearnerLink({
        data: { schoolCode, assessmentNumber },
      });

      toast.success(
        "Request sent. Your school will verify your identity and approve the link.",
      );

      setSchoolCode("");
      setAssessmentNumber("");
      onSent();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Request failed.");
    }

    setBusy(false);
  }

  return (
    <Card className="max-w-lg">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          Link your learner account
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Enter your school code and your permanent Assessment Number. The
          school verifies your identity before granting access. Younger
          learners should ask a parent, guardian or teacher to help.
        </p>

        <Input
          placeholder="School code (e.g. ELM-001)"
          value={schoolCode}
          onChange={(e) => setSchoolCode(e.target.value)}
        />

        <Input
          placeholder="Your Assessment Number"
          value={assessmentNumber}
          onChange={(e) => setAssessmentNumber(e.target.value)}
        />

        <Button onClick={submit} disabled={busy}>
          {busy ? "Sending…" : "Request access"}
        </Button>
      </CardContent>
    </Card>
  );
}
