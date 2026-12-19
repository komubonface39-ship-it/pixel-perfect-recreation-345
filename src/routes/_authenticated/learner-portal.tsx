import {
  Sparkles,
  Compass,
  Trophy,
  Heart,
  Lightbulb,
  Palette,
  FlaskConical,
  Users,
  CheckCircle2,
  ArrowRight,
  Star,
} from "lucide-react";
import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
  head: () => ({ meta: [{ title: brandTitle("Learner Portal") }, { name: "description", content: "View your published report cards, attendance, career guidance, clubs, sports, library loans and school announcements." }, { property: "og:title", content: brandTitle("Learner Portal") }, { property: "og:description", content: "View your published report cards, attendance, career guidance, clubs, sports, library loans and school announcements." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: LearnerPortal,
});

type MyLearner = {
  id: string; school_id: string; assessment_number: string; first_name: string; last_name: string;
  gender: string; grade: string; stream: string | null; status: string;
};
type LinkRow = { id: string; status: LearnerLinkStatus; created_at: string; supervision_note: string | null };
type Report = { id: string; term_id: string; teacher_comment: string | null; head_comment: string | null; approved_at: string | null };
type Announcement = { id: string; title: string; body: string; published_at: string | null };
type EventItem = { kind: string; title: string; event_date: string | null; end_date: string | null; venue: string | null; detail: string | null };
type Membership = { id: string; role: string; status: string; joined_at: string; club_id: string };
type Club = { id: string; name: string; category: string };
type Registration = { id: string; status: string; grade: string; event_id: string };
type SportEvent = { id: string; name: string; level: string; start_date: string | null; venue: string | null };
type Result = { id: string; position: number | null; score: string | null; medal: string | null; achievement: string | null; event_id: string };
type Loan = { id: string; due_date: string; returned_at: string | null; copy_id: string };
type Copy = { id: string; accession_number: string; resource_id: string };
type Resource = { id: string; title: string; author: string | null };
type Subject = { id: string; name: string; code: string | null };
type QuestionRow = { id: string; grade: string; term: number | null; pathway: string | null; category: string; question: string; options: unknown; active: boolean; sort_order: number };
type ResponseRow = { id: string; question_id: string; answer: string };

function LearnerPortal() {
  const { userId } = useSchool();
  const qc = useQueryClient();

  const { data: base } = useQuery({
    queryKey: ["learner-portal", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [me, links, announcements] = await Promise.all([
        supabase.rpc("learner_my_learner"),
        supabase.from("learner_links").select("id, status, created_at, supervision_note").eq("learner_user_id", userId),
        supabase.from("parent_announcements").select("id, title, body, published_at").order("published_at", { ascending: false }),
      ]);
      if (me.error) toast.error(me.error.message);
      return {
        me: ((me.data ?? []) as MyLearner[])[0] ?? null,
        links: (links.data ?? []) as LinkRow[],
        announcements: (announcements.data ?? []) as Announcement[],
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["learner-portal", userId] });

  const me = base?.me ?? null;
  const pending = (base?.links ?? []).filter((l) => l.status === "pending");

  return (
    <>
      <PageHeader title="Learner Portal" subtitle="Your published school records — read only, private to your account." />

      {!me ? (
        <div className="space-y-4">
          {pending.length > 0 && (
            <Card className="max-w-lg">
              <CardContent className="pt-4 text-sm">
                Your link request is <Badge variant="secondary">{LEARNER_LINK_STATUS_LABELS.pending}</Badge>. The school verifies your identity before access is granted — ask a teacher or your guardian to follow up.
              </CardContent>
            </Card>
          )}
          <LearnerLinkRequestForm onSent={refresh} />
        </div>
      ) : (
        <Tabs defaultValue="learning">
          <TabsList className="mb-4 flex-wrap">
            <TabsTrigger value="learning">My Learning</TabsTrigger>
            <TabsTrigger value="career">Career Questions</TabsTrigger>
            <TabsTrigger value="activities">Clubs & Sports</TabsTrigger>
            <TabsTrigger value="announcements">Announcements</TabsTrigger>
          </TabsList>

          <TabsContent value="learning"><MyLearning me={me} /></TabsContent>
          <TabsContent value="career"><CareerQuestionnaire me={me} /></TabsContent>
          <TabsContent value="activities"><MyActivities me={me} /></TabsContent>
          <TabsContent value="announcements">
            {!base?.announcements.length ? (
              <EmptyState>No announcements published yet.</EmptyState>
            ) : (
              <div className="space-y-3">
                {base.announcements.map((a) => (
                  <Card key={a.id}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{a.title}</CardTitle>
                      <p className="text-xs text-muted-foreground">{a.published_at ? new Date(a.published_at).toLocaleDateString() : ""}</p>
                    </CardHeader>
                    <CardContent className="whitespace-pre-wrap text-sm">{a.body}</CardContent>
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
      const [reports, attendance, events, terms, subjects, marks] = await Promise.all([
        supabase.rpc("parent_report_cards", { _learner: me.id }),
        supabase.rpc("parent_attendance_summary", { _learner: me.id }),
        supabase.rpc("parent_upcoming_events", { _learner: me.id }),
        supabase.from("academic_terms").select("id, year, term").eq("school_id", me.school_id),
        supabase.from("subjects").select("id, name, code").eq("school_id", me.school_id).eq("active", true).contains("grades", [me.grade]),
        supabase.from("assessment_marks").select("score, comment, assessments(title, kind, max_score, subjects(name))").eq("learner_id", me.id),
      ]);
      for (const r of [reports, attendance, events, terms, subjects, marks]) if (r.error) toast.error(r.error.message);
      return {
        reports: (reports.data ?? []) as Report[],
        rate: learnerAttendanceRate((attendance.data ?? []) as { status: string; days: number }[]),
        events: (events.data ?? []) as EventItem[],
        termNames: Object.fromEntries((terms.data ?? []).map((t) => [t.id, `${t.year} Term ${t.term}`])),
        subjects: (subjects.data ?? []) as Subject[],
        marks: (marks.data ?? []) as { score: number | null; comment: string | null; assessments: { title: string; kind: string; max_score: number; subjects: { name: string } | null } | null }[],
      };
    },
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{me.first_name} {me.last_name}</CardTitle>
          <p className="text-sm text-muted-foreground">{classLabel(me.grade, me.stream, " ")} · Assessment No. {me.assessment_number}</p>
        </CardHeader>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">My Attendance</CardTitle></CardHeader>
          <CardContent className="text-sm">
            {data?.rate == null ? (
              <p className="text-muted-foreground">No attendance recorded yet.</p>
            ) : (
              <p className="font-semibold">Attendance rate: {data.rate}%{data.rate < 80 ? " — below 80%, talk to your class teacher" : ""}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">My Learning Areas</CardTitle></CardHeader>
          <CardContent className="text-sm">
            {!data?.subjects.length ? (
              <p className="text-muted-foreground">No learning areas listed for your grade yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {data.subjects.map((s) => <Badge key={s.id} variant="outline">{s.name}</Badge>)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">My Report Cards</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!data?.reports.length ? (
            <p className="text-muted-foreground">No published report cards yet. Reports appear here once the school approves them.</p>
          ) : (
            data.reports.map((r) => (
              <div key={r.id} className="rounded-lg border p-3">
                <p className="font-medium">{data.termNames[r.term_id] ?? "Term report"} · approved {r.approved_at ? new Date(r.approved_at).toLocaleDateString() : ""}</p>
                {r.teacher_comment && <p className="mt-1"><span className="text-xs font-semibold text-muted-foreground">Class teacher: </span>{r.teacher_comment}</p>}
                {r.head_comment && <p className="mt-1"><span className="text-xs font-semibold text-muted-foreground">Headteacher: </span>{r.head_comment}</p>}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Assessment Feedback</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!data?.marks.length ? (
              <p className="text-muted-foreground">No assessment feedback recorded yet.</p>
            ) : (
              data.marks.slice(0, 12).map((m, i) => (
                <div key={i} className="rounded-lg border p-2">
                  <p className="font-medium">{m.assessments?.subjects?.name ?? "Learning area"} · {m.assessments?.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {m.score != null ? `Score ${m.score}/${m.assessments?.max_score}` : "Not scored"}{m.comment ? ` · ${m.comment}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Upcoming Events</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!data?.events.length ? (
              <p className="text-muted-foreground">No upcoming events for your grade.</p>
            ) : (
              data.events.map((e, i) => (
                <div key={i} className="rounded-lg border p-2">
                  <p className="font-medium">{e.title} <Badge variant="outline" className="ml-1">{e.kind}</Badge></p>
                  <p className="text-xs text-muted-foreground">
                    {e.event_date ?? "Date TBC"}{e.end_date && e.end_date !== e.event_date ? ` → ${e.end_date}` : ""}{e.venue ? ` · ${e.venue}` : ""}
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

function CareerQuestionnaire({ me }: { me: MyLearner }) {
  const { userId } = useSchool();
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["learner-career", me.id, me.school_id],
    queryFn: async () => {
      const [settings, terms, questions, responses] = await Promise.all([
        supabase.from("career_settings").select("eligible_grades, disclaimer").eq("school_id", me.school_id).maybeSingle(),
        supabase.from("academic_terms").select("id, year, term, is_current").eq("school_id", me.school_id),
        supabase.from("career_questions").select("*").eq("school_id", me.school_id).eq("active", true).order("sort_order"),
        supabase.from("career_responses").select("id, question_id, answer").eq("learner_id", me.id),
      ]);
      for (const r of [terms, questions, responses]) if (r.error) toast.error(r.error.message);
      const term = (terms.data ?? []).find((t) => t.is_current) ?? (terms.data ?? [])[0] ?? null;
      return {
        settings: settings.data ?? null,
        term,
        questions: (questions.data ?? []) as QuestionRow[],
        responses: (responses.data ?? []) as ResponseRow[],
      };
    },
  });

  const term = data?.term ?? null;
  const answered = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of data?.responses ?? []) map[r.question_id] = r.answer;
    return { ...map, ...answers };
  }, [data?.responses, answers]);

  const eligible = !!data?.settings && data.settings.eligible_grades.includes(me.grade);
  const applicable: CareerQuestion[] = useMemo(() => {
    const rows = (data?.questions ?? []).map((q) => ({
      ...q,
      pathway: (q.pathway ?? null) as CareerQuestion["pathway"],
      category: q.category as CareerQuestion["category"],
      options: parseCareerOptions(q.options).map((o) => o.value),
    }));
    return questionsFor(rows, me.grade, term?.term ?? null);
  }, [data?.questions, me.grade, term?.term]);

  async function save() {
    if (!term) { toast.error("No term is set up yet — ask your career teacher."); return; }
    const unanswered = applicable.filter((q) => !answered[q.id]);
    if (unanswered.length) { toast.error(`Answer all questions first (${unanswered.length} remaining).`); return; }
    setBusy(true);
    const prior = new Map((data?.responses ?? []).map((r) => [r.question_id, r.id]));
    for (const q of applicable) {
      const payload = {
        school_id: me.school_id, learner_id: me.id, question_id: q.id, term_id: term.id,
        answer: answered[q.id]!, recorded_by: userId, updated_at: new Date().toISOString(),
      };
      const existing = prior.get(q.id);
      const { error } = existing
        ? await supabase.from("career_responses").update(payload).eq("id", existing)
        : await supabase.from("career_responses").insert(payload);
      if (error) { setBusy(false); toast.error(error.message); return; }
    }
    setBusy(false);
    toast.success("Your answers are saved. Your career teacher will review them.");
    setAnswers({});
    qc.invalidateQueries({ queryKey: ["learner-career", me.id, me.school_id] });
  }

  if (!data) return <p className="text-muted-foreground">Loading…</p>;
  if (!eligible)
    return <EmptyState>Career questionnaires are not enabled for your grade yet. Your career teacher can enable them.</EmptyState>;
  if (!applicable.length)
    return <EmptyState>No career questions are set for your grade this term yet.</EmptyState>;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4 text-sm text-muted-foreground">
          {term ? `${term.year} Term ${term.term}` : ""} · These questions help your teachers understand your interests and strengths.
          They are guidance only — not a final placement decision. {data?.settings?.disclaimer ?? ""}
        </CardContent>
      </Card>
      {applicable.map((q, i) => (
        <Card key={q.id}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{i + 1}. {q.question}</CardTitle>
            <p className="text-xs text-muted-foreground capitalize">{q.category}{q.pathway ? ` · ${q.pathway}` : ""}</p>
          </CardHeader>
          <CardContent>
            <RadioGroup
              value={answered[q.id] ?? ""}
              onValueChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
              className="gap-2"
            >
              {parseCareerOptions(q.options).map((o) => (
                <div key={o.value} className="flex items-center gap-2 rounded-lg border p-2">
                  <RadioGroupItem value={o.value} id={`${q.id}-${o.value}`} />
                  <Label htmlFor={`${q.id}-${o.value}`} className="text-sm font-normal">{o.label}</Label>
                </div>
              ))}
            </RadioGroup>
          </CardContent>
        </Card>
      ))}
      <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save my answers"}</Button>
    </div>
  );
}

function MyActivities({ me }: { me: MyLearner }) {
  const { data } = useQuery({
    queryKey: ["learner-activities", me.id],
    queryFn: async () => {
      const [memberships, clubs, registrations, events, results, loans, copies, resources] = await Promise.all([
        supabase.from("club_memberships").select("id, role, status, joined_at, club_id").eq("learner_id", me.id),
        supabase.from("clubs").select("id, name, category").eq("school_id", me.school_id),
        supabase.from("event_registrations").select("id, status, grade, event_id").eq("learner_id", me.id),
        supabase.from("competition_events").select("id, name, level, start_date, venue").eq("school_id", me.school_id),
        supabase.from("event_results").select("id, position, score, medal, achievement, event_id").eq("learner_id", me.id),
        supabase.from("library_loans").select("id, due_date, returned_at, copy_id").eq("learner_id", me.id).order("issued_at", { ascending: false }),
        supabase.from("library_copies").select("id, accession_number, resource_id").eq("school_id", me.school_id),
        supabase.from("library_resources").select("id, title, author").eq("school_id", me.school_id),
      ]);
      for (const r of [memberships, clubs, registrations, events, results, loans, copies, resources]) if (r.error) toast.error(r.error.message);
      return {
        memberships: (memberships.data ?? []) as Membership[],
        clubs: Object.fromEntries(((clubs.data ?? []) as Club[]).map((c) => [c.id, c])),
        registrations: (registrations.data ?? []) as Registration[],
        events: Object.fromEntries(((events.data ?? []) as SportEvent[]).map((e) => [e.id, e])),
        results: (results.data ?? []) as Result[],
        loans: (loans.data ?? []) as Loan[],
        copies: Object.fromEntries(((copies.data ?? []) as Copy[]).map((c) => [c.id, c])),
        resources: Object.fromEntries(((resources.data ?? []) as Resource[]).map((r) => [r.id, r])),
      };
    },
  });

  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">My Clubs & Societies</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.memberships.length ? (
            <p className="text-muted-foreground">You are not registered in any club yet.</p>
          ) : (
            data.memberships.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
                <span>{data.clubs[m.club_id]?.name ?? "Club"} <span className="text-xs text-muted-foreground">· {data.clubs[m.club_id]?.category} · {m.role}</span></span>
                <Badge variant={m.status === "active" ? "default" : "secondary"}>{m.status}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">My Sports & Competitions</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.registrations.length ? (
            <p className="text-muted-foreground">No competition registrations yet.</p>
          ) : (
            data.registrations.map((r) => {
              const ev = data.events[r.event_id];
              const result = data.results.find((x) => x.event_id === r.event_id);
              return (
                <div key={r.id} className="rounded-lg border p-2">
                  <p className="font-medium">{ev?.name ?? "Event"} <Badge variant="outline" className="ml-1">{ev?.level}</Badge></p>
                  <p className="text-xs text-muted-foreground">
                    {ev?.start_date ?? "Date TBC"}{ev?.venue ? ` · ${ev.venue}` : ""} · {r.status}
                    {result ? ` · ${[result.medal, result.position ? `position ${result.position}` : null, result.score, result.achievement].filter(Boolean).join(" · ")}` : ""}
                  </p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader className="pb-2"><CardTitle className="text-base">My Library Loans</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!data?.loans.length ? (
            <p className="text-muted-foreground">No library loans yet.</p>
          ) : (
            data.loans.map((l) => {
              const copy = data.copies[l.copy_id];
              const res = copy ? data.resources[copy.resource_id] : null;
              const overdue = !l.returned_at && l.due_date < today;
              return (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2">
                  <span>{res?.title ?? "Book"}{res?.author ? ` — ${res.author}` : ""} <span className="text-xs text-muted-foreground">· due {l.due_date}</span></span>
                  <Badge variant={l.returned_at ? "secondary" : overdue ? "destructive" : "default"}>
                    {l.returned_at ? "Returned" : overdue ? "Overdue" : "On loan"}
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
    const errors = validateLearnerLinkRequest({ schoolCode, assessmentNumber });
    if (errors.length) { toast.error(errors[0]); return; }
    setBusy(true);
    try {
      await requestLearnerLink({ data: { schoolCode, assessmentNumber } });
      toast.success("Request sent. Your school will verify your identity and approve the link.");
      setSchoolCode(""); setAssessmentNumber(""); onSent();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Request failed.");
    }
    setBusy(false);
  }

  return (
    <Card className="max-w-lg">
      <CardHeader className="pb-2"><CardTitle className="text-base">Link your learner account</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Enter your school code and your permanent Assessment Number. The school verifies your identity before granting access —
          younger learners should ask a parent, guardian or teacher to help with this step.
        </p>
        <Input placeholder="School code (e.g. ELM-001)" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} />
        <Input placeholder="Your Assessment Number" value={assessmentNumber} onChange={(e) => setAssessmentNumber(e.target.value)} />
        <Button onClick={submit} disabled={busy}>{busy ? "Sending…" : "Request access"}</Button>
      </CardContent>
    </Card>
  );
}
