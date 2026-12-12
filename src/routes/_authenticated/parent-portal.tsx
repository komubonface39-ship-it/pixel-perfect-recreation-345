import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import {
  LINK_STATUS_LABELS,
  MESSAGE_STATUS_LABELS,
  RELATIONSHIP_LABELS,
  RELATIONSHIPS,
  summarizeAttendance,
  validateContactUpdate,
  type LinkStatus,
  type Relationship,
} from "@/lib/parent-portal";
import { requestParentLink } from "@/lib/parent.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/parent-portal")({
  head: () => ({ meta: [{ title: brandTitle("Parent & Guardian Portal") }, { name: "description", content: "View your child's published report cards, attendance, announcements, events and absence notifications." }, { property: "og:title", content: brandTitle("Parent & Guardian Portal") }, { property: "og:description", content: "View your child's published report cards, attendance, announcements, events and absence notifications." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: ParentPortal,
});

type LinkedLearner = {
  id: string; school_id: string; assessment_number: string; first_name: string; last_name: string;
  gender: string; grade: string; stream: string | null; status: string; relationship: string;
};
type LinkRow = { id: string; learner_id: string; status: LinkStatus; relationship: Relationship; created_at: string };
type Report = { id: string; term_id: string; teacher_comment: string | null; head_comment: string | null; approved_at: string | null };
type Announcement = { id: string; school_id: string; title: string; body: string; published_at: string | null };
type Message = { id: string; subject: string; body: string; status: string; reply: string | null; created_at: string; learner_id: string | null };
type ContactUpdate = { id: string; learner_id: string; phone: string | null; email: string | null; status: string; created_at: string };
type CareerItem = { kind: string; category: string; term_label: string; body: string; created_at: string };
type EventItem = { kind: string; title: string; event_date: string | null; end_date: string | null; venue: string | null; detail: string | null };

function ParentPortal() {
  const { userId } = useSchool();
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");

  const { data: base } = useQuery({
    queryKey: ["parent-portal", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [learners, links, announcements, messages, updates, schools] = await Promise.all([
        supabase.rpc("parent_learners"),
        supabase.from("parent_learner_links").select("id, learner_id, status, relationship, created_at").eq("parent_user_id", userId),
        supabase.from("parent_announcements").select("id, school_id, title, body, published_at").order("published_at", { ascending: false }),
        supabase.from("parent_messages").select("id, subject, body, status, reply, created_at, learner_id").eq("parent_user_id", userId).order("created_at", { ascending: false }),
        supabase.from("parent_contact_updates").select("id, learner_id, phone, email, status, created_at").eq("parent_user_id", userId).order("created_at", { ascending: false }),
        supabase.from("schools").select("id, name"),
      ]);
      if (learners.error) toast.error(learners.error.message);
      return {
        learners: (learners.data ?? []) as LinkedLearner[],
        links: (links.data ?? []) as LinkRow[],
        announcements: (announcements.data ?? []) as Announcement[],
        messages: (messages.data ?? []) as Message[],
        updates: (updates.data ?? []) as ContactUpdate[],
        schoolNames: Object.fromEntries((schools.data ?? []).map((s) => [s.id, s.name])),
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["parent-portal", userId] });

  const learners = base?.learners ?? [];
  const learner = learners.find((l) => l.id === learnerId) ?? learners[0] ?? null;
  const pendingLinks = (base?.links ?? []).filter((k) => k.status === "pending");

  return (
    <>
      <PageHeader title="Parent & Guardian Portal" subtitle="Your linked children's published school records — read only, private to your account." />

      <Tabs defaultValue="children">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="children">My Children</TabsTrigger>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="messages">Messages to School</TabsTrigger>
          <TabsTrigger value="contact">Contact Details</TabsTrigger>
          <TabsTrigger value="link">Link a Child</TabsTrigger>
        </TabsList>

        <TabsContent value="children">
          {learners.length === 0 ? (
            <EmptyState>
              No linked children yet. Use "Link a Child" to request access, or ask the school to link your account.
              {pendingLinks.length > 0 && <p className="mt-2">You have {pendingLinks.length} request(s) awaiting school approval.</p>}
            </EmptyState>
          ) : (
            <>
              <div className="mb-4">
                <Select value={learner?.id ?? ""} onValueChange={setLearnerId}>
                  <SelectTrigger className="w-full max-w-md"><SelectValue placeholder="Choose a child" /></SelectTrigger>
                  <SelectContent>
                    {learners.map((l) => (
                      <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name} · {l.grade}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {learner && <LearnerView learner={learner} schoolName={base?.schoolNames[learner.school_id] ?? ""} />}
            </>
          )}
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
                      {base.schoolNames[a.school_id] ?? "School"} · {a.published_at ? new Date(a.published_at).toLocaleDateString() : ""}
                    </p>
                  </CardHeader>
                  <CardContent className="whitespace-pre-wrap text-sm">{a.body}</CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="messages">
          <MessageComposer learners={learners} onSent={refresh} />
          <div className="mt-4 space-y-3">
            {(base?.messages ?? []).map((m) => (
              <Card key={m.id}>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base">{m.subject}</CardTitle>
                    <Badge variant={m.status === "replied" ? "default" : "secondary"}>{MESSAGE_STATUS_LABELS[m.status as keyof typeof MESSAGE_STATUS_LABELS] ?? m.status}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</p>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="whitespace-pre-wrap">{m.body}</p>
                  {m.reply && (
                    <div className="rounded-lg bg-muted p-3">
                      <p className="text-xs font-semibold text-muted-foreground">School reply</p>
                      <p className="whitespace-pre-wrap">{m.reply}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="contact">
          <ContactUpdateForm learners={learners} onSent={refresh} />
          <div className="mt-4 space-y-2">
            {(base?.updates ?? []).map((u) => {
              const l = learners.find((x) => x.id === u.learner_id);
              return (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                  <span>{l ? `${l.first_name} ${l.last_name}` : "Learner"} · {[u.phone, u.email].filter(Boolean).join(" / ")}</span>
                  <Badge variant={u.status === "approved" ? "default" : u.status === "rejected" ? "destructive" : "secondary"}>{u.status}</Badge>
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="link">
          <LinkRequestForm onSent={refresh} />
          {pendingLinks.length > 0 && (
            <p className="mt-4 text-sm text-muted-foreground">{pendingLinks.length} request(s) awaiting school approval. The school verifies your identity before access is granted.</p>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

function LearnerView({ learner, schoolName }: { learner: LinkedLearner; schoolName: string }) {
  const { data } = useQuery({
    queryKey: ["parent-learner", learner.id],
    queryFn: async () => {
      const [reports, attendance, notifications, career, events, terms] = await Promise.all([
        supabase.rpc("parent_report_cards", { _learner: learner.id }),
        supabase.rpc("parent_attendance_summary", { _learner: learner.id }),
        supabase.rpc("parent_absence_notifications", { _learner: learner.id }),
        supabase.rpc("parent_career_summary", { _learner: learner.id }),
        supabase.rpc("parent_upcoming_events", { _learner: learner.id }),
        supabase.from("academic_terms").select("id, year, term"),
      ]);
      for (const r of [reports, attendance, notifications, career, events]) if (r.error) toast.error(r.error.message);
      return {
        reports: (reports.data ?? []) as Report[],
        attendance: summarizeAttendance((attendance.data ?? []) as { status: string; days: number }[]),
        notifications: (notifications.data ?? []) as { id: string; date: string; channel: string; sent_at: string | null }[],
        career: (career.data ?? []) as CareerItem[],
        events: (events.data ?? []) as EventItem[],
        termNames: Object.fromEntries((terms.data ?? []).map((t) => [t.id, `${t.year} Term ${t.term}`])),
      };
    },
  });

  const att = data?.attendance;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{learner.first_name} {learner.last_name}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {schoolName} · {classLabel(learner.grade, learner.stream, " ")} · Assessment No. {learner.assessment_number} · {RELATIONSHIP_LABELS[learner.relationship as Relationship] ?? learner.relationship}
          </p>
        </CardHeader>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Attendance Summary</CardTitle></CardHeader>
          <CardContent className="text-sm">
            {!att || att.total === 0 ? (
              <p className="text-muted-foreground">No attendance recorded yet.</p>
            ) : (
              <div className="space-y-1">
                <p>Present: {att.present} · Late: {att.late} · Absent: {att.absent} · Authorised: {att.authorized}</p>
                <p className="font-semibold">Attendance rate: {att.rate}%{att.rate !== null && att.rate < 80 ? " — below 80%, please contact the school" : ""}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Upcoming Events</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!data?.events.length ? (
              <p className="text-muted-foreground">No upcoming events for this grade.</p>
            ) : (
              data.events.map((e, i) => (
                <div key={i} className="rounded-lg border p-2">
                  <p className="font-medium">{e.title} <Badge variant="outline" className="ml-1">{e.kind}</Badge></p>
                  <p className="text-xs text-muted-foreground">
                    {e.event_date ?? "Date TBC"}{e.end_date && e.end_date !== e.event_date ? ` → ${e.end_date}` : ""}{e.venue ? ` · ${e.venue}` : ""}{e.detail ? ` · ${e.detail}` : ""}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Published Report Cards</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {!data?.reports.length ? (
            <p className="text-muted-foreground">No published report cards yet. Draft reports are only visible once the school approves them.</p>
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
          <CardHeader className="pb-2"><CardTitle className="text-base">Career Guidance Summary</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {!data?.career.length ? (
              <p className="text-muted-foreground">No career guidance records yet.</p>
            ) : (
              data.career.slice(0, 12).map((c, i) => (
                <div key={i} className="rounded-lg border p-2">
                  <p className="text-xs text-muted-foreground">{c.category} · {c.term_label}</p>
                  <p>{c.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Absence Notifications Sent</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {!data?.notifications.length ? (
              <p className="text-muted-foreground">No absence notifications sent.</p>
            ) : (
              data.notifications.map((n) => (
                <p key={n.id}>{n.date} · {n.channel.toUpperCase()} · sent {n.sent_at ? new Date(n.sent_at).toLocaleString() : ""}</p>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MessageComposer({ learners, onSent }: { learners: LinkedLearner[]; onSent: () => void }) {
  const { userId } = useSchool();
  const [learnerId, setLearnerId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!subject.trim() || !body.trim()) { toast.error("Add a subject and message."); return; }
    const learner = learners.find((l) => l.id === learnerId);
    if (learnerId && !learner) { toast.error("Choose a linked child."); return; }
    const schoolId = learner?.school_id ?? learners[0]?.school_id;
    if (!schoolId) { toast.error("Link a child first so the school can be identified."); return; }
    setBusy(true);
    const { error } = await supabase.from("parent_messages").insert({
      school_id: schoolId, learner_id: learner?.id ?? null, parent_user_id: userId,
      subject: subject.trim(), body: body.trim(),
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Message sent to the school."); setSubject(""); setBody(""); onSent(); }
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Send a message or request to the school</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger><SelectValue placeholder="About which child? (optional)" /></SelectTrigger>
          <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name}</SelectItem>)}</SelectContent>
        </Select>
        <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Textarea placeholder="Your message or request…" value={body} onChange={(e) => setBody(e.target.value)} rows={3} />
        <Button onClick={send} disabled={busy}>{busy ? "Sending…" : "Send message"}</Button>
      </CardContent>
    </Card>
  );
}

function ContactUpdateForm({ learners, onSent }: { learners: LinkedLearner[]; onSent: () => void }) {
  const { userId } = useSchool();
  const [learnerId, setLearnerId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const learner = learners.find((l) => l.id === learnerId);
    if (!learner) { toast.error("Choose a linked child."); return; }
    const errors = validateContactUpdate({ phone, email });
    if (errors.length) { toast.error(errors[0]); return; }
    setBusy(true);
    const { error } = await supabase.from("parent_contact_updates").insert({
      school_id: learner.school_id, learner_id: learner.id, parent_user_id: userId,
      phone: phone.trim() || null, email: email.trim() || null,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success("Submitted. The school reviews and applies approved changes."); setPhone(""); setEmail(""); onSent(); }
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Request a contact detail update</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">Changes take effect only after school management reviews and approves them.</p>
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger><SelectValue placeholder="Choose a child" /></SelectTrigger>
          <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name}</SelectItem>)}</SelectContent>
        </Select>
        <Input placeholder="New phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Input placeholder="New email address" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Button onClick={submit} disabled={busy}>{busy ? "Submitting…" : "Submit for review"}</Button>
      </CardContent>
    </Card>
  );
}

function LinkRequestForm({ onSent }: { onSent: () => void }) {
  const [schoolCode, setSchoolCode] = useState("");
  const [assessmentNumber, setAssessmentNumber] = useState("");
  const [relationship, setRelationship] = useState<Relationship>("parent");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!schoolCode.trim() || !assessmentNumber.trim()) { toast.error("Enter the school code and Assessment Number."); return; }
    setBusy(true);
    try {
      await requestParentLink({ data: { schoolCode, assessmentNumber, relationship } });
      toast.success("Request sent. The school will verify your identity and approve the link.");
      setSchoolCode(""); setAssessmentNumber(""); onSent();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Request failed.");
    }
    setBusy(false);
  }

  return (
    <Card className="max-w-lg">
      <CardHeader className="pb-2"><CardTitle className="text-base">Request access to your child's records</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Enter the school code and your child's permanent Assessment Number. The school verifies your identity before granting access — you may be asked to confirm in person.
        </p>
        <Input placeholder="School code (e.g. ELM-001)" value={schoolCode} onChange={(e) => setSchoolCode(e.target.value)} />
        <Input placeholder="Learner's Assessment Number" value={assessmentNumber} onChange={(e) => setAssessmentNumber(e.target.value)} />
        <Select value={relationship} onValueChange={(v) => setRelationship(v as Relationship)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{RELATIONSHIPS.map((r) => <SelectItem key={r} value={r}>{RELATIONSHIP_LABELS[r]}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={submit} disabled={busy}>{busy ? "Sending…" : "Request link"}</Button>
      </CardContent>
    </Card>
  );
}
