import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { LINK_STATUS_LABELS, RELATIONSHIP_LABELS, RELATIONSHIPS, nextLinkStatuses, canReplyToMessage, type LinkStatus, type Relationship } from "@/lib/parent-portal";
import { linkParentToLearner, setParentLinkStatus, reviewContactUpdate } from "@/lib/parent.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/parents")({
  head: () => ({ meta: [{ title: brandTitle("Parents & Guardians") }, { name: "description", content: "Approve parent links, review contact updates, publish announcements and reply to parent messages." }, { property: "og:title", content: brandTitle("Parents & Guardians") }, { property: "og:description", content: "Approve parent links, review contact updates, publish announcements and reply to parent messages." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Parents,
});

type Link = { id: string; learner_id: string; parent_user_id: string; relationship: Relationship; status: LinkStatus; identity_note: string | null; created_at: string };
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type Announcement = { id: string; title: string; body: string; published: boolean; published_at: string | null };
type Message = { id: string; subject: string; body: string; status: string; reply: string | null; created_at: string; learner_id: string | null; parent_user_id: string };
type ContactUpdate = { id: string; learner_id: string; phone: string | null; email: string | null; status: string; created_at: string };
type AccessLog = { id: number; parent_user_id: string; action: string; entity: string; created_at: string };

function Parents() {
  const { school, canManage, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();

  const { data: base } = useQuery({
    queryKey: ["parents-admin", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [links, learners, announcements, messages, updates, log] = await Promise.all([
        supabase.from("parent_learner_links").select("id, learner_id, parent_user_id, relationship, status, identity_note, created_at").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("parent_announcements").select("id, title, body, published, published_at").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("parent_messages").select("id, subject, body, status, reply, created_at, learner_id, parent_user_id").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("parent_contact_updates").select("id, learner_id, phone, email, status, created_at").eq("school_id", sid!).order("created_at", { ascending: false }),
        canManage ? supabase.from("parent_access_log").select("id, parent_user_id, action, entity, created_at").eq("school_id", sid!).order("created_at", { ascending: false }).limit(50) : Promise.resolve({ data: [] }),
      ]);
      return {
        links: (links.data ?? []) as Link[],
        learners: (learners.data ?? []) as Learner[],
        announcements: (announcements.data ?? []) as Announcement[],
        messages: (messages.data ?? []) as Message[],
        updates: (updates.data ?? []) as ContactUpdate[],
        accessLog: (log.data ?? []) as AccessLog[],
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["parents-admin", sid] });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const learnerName = (id: string | null) => {
    const l = base?.learners.find((x) => x.id === id);
    return l ? `${l.first_name} ${l.last_name} (${l.assessment_number})` : "—";
  };

  async function setLink(link: Link, status: "approved" | "revoked") {
    try {
      await setParentLinkStatus({ data: { linkId: link.id, status } });
      toast.success(`Link ${LINK_STATUS_LABELS[status].toLowerCase()}.`);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed.");
    }
  }

  async function reviewUpdate(u: ContactUpdate, decision: "approved" | "rejected") {
    try {
      await reviewContactUpdate({ data: { updateId: u.id, decision } });
      toast.success(decision === "approved" ? "Contact details updated on the learner record." : "Request rejected.");
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed.");
    }
  }

  return (
    <>
      <PageHeader title="Parents & Guardians" subtitle="Verify and approve parent links, review contact updates, publish announcements and reply to messages." />
      <Tabs defaultValue="links">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="links">Links</TabsTrigger>
          <TabsTrigger value="messages">Messages</TabsTrigger>
          <TabsTrigger value="contact">Contact Updates</TabsTrigger>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          {canManage && <TabsTrigger value="access">Access Log</TabsTrigger>}
        </TabsList>

        <TabsContent value="links">
          {canManage && <LinkCreator learners={base?.learners ?? []} onDone={refresh} />}
          <div className="mt-4 space-y-2">
            {!base?.links.length ? (
              <EmptyState>No parent links yet. Link a parent account above, or wait for parents to request access.</EmptyState>
            ) : (
              base.links.map((k) => (
                <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                  <div>
                    <p className="font-medium">{learnerName(k.learner_id)}</p>
                    <p className="text-xs text-muted-foreground">
                      {RELATIONSHIP_LABELS[k.relationship]} · requested {new Date(k.created_at).toLocaleDateString()}
                      {k.identity_note ? ` · identity: ${k.identity_note}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={k.status === "approved" ? "default" : k.status === "revoked" ? "destructive" : "secondary"}>{LINK_STATUS_LABELS[k.status]}</Badge>
                    {canManage && nextLinkStatuses(k.status).map((s: "approved" | "revoked") => (
                      <Button key={s} size="sm" variant={s === "revoked" ? "destructive" : "default"} onClick={() => setLink(k, s)}>
                        {s === "approved" ? "Approve" : "Revoke"}
                      </Button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="messages">
          <div className="space-y-3">
            {!base?.messages.length ? (
              <EmptyState>No messages from parents yet.</EmptyState>
            ) : (
              base.messages.map((m) => <MessageCard key={m.id} message={m} learnerName={learnerName(m.learner_id)} onDone={refresh} />)
            )}
          </div>
        </TabsContent>

        <TabsContent value="contact">
          <div className="space-y-2">
            {!base?.updates.length ? (
              <EmptyState>No contact update requests.</EmptyState>
            ) : (
              base.updates.map((u) => (
                <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                  <div>
                    <p className="font-medium">{learnerName(u.learner_id)}</p>
                    <p className="text-xs text-muted-foreground">New: {[u.phone, u.email].filter(Boolean).join(" / ") || "—"} · {new Date(u.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={u.status === "approved" ? "default" : u.status === "rejected" ? "destructive" : "secondary"}>{u.status}</Badge>
                    {canManage && u.status === "pending" && (
                      <>
                        <Button size="sm" onClick={() => reviewUpdate(u, "approved")}>Approve & apply</Button>
                        <Button size="sm" variant="destructive" onClick={() => reviewUpdate(u, "rejected")}>Reject</Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        <TabsContent value="announcements">
          <AnnouncementComposer schoolId={sid!} userId={userId} onDone={refresh} />
          <div className="mt-4 space-y-2">
            {(base?.announcements ?? []).map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                <div>
                  <p className="font-medium">{a.title}</p>
                  <p className="line-clamp-2 text-xs text-muted-foreground">{a.body}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={a.published ? "default" : "secondary"}>{a.published ? "Published" : "Draft"}</Badge>
                  {!a.published && (
                    <Button size="sm" onClick={async () => {
                      const { error } = await supabase.from("parent_announcements").update({ published: true, published_by: userId, published_at: new Date().toISOString() }).eq("id", a.id);
                      if (error) toast.error(error.message); else { toast.success("Announcement published to parents."); refresh(); }
                    }}>Publish</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </TabsContent>

        {canManage && (
          <TabsContent value="access">
            <p className="mb-3 text-xs text-muted-foreground">Recent parent portal data access. Sign-in events are handled by the auth system; this log records what linked parents viewed.</p>
            <div className="space-y-1 text-sm">
              {!base?.accessLog.length ? (
                <EmptyState>No parent access recorded yet.</EmptyState>
              ) : (
                base.accessLog.map((l) => (
                  <div key={l.id} className="flex flex-wrap justify-between gap-2 rounded-lg border bg-card p-2">
                    <span>{l.action} · {l.entity}</span>
                    <span className="text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </TabsContent>
        )}
      </Tabs>
    </>
  );
}

function LinkCreator({ learners, onDone }: { learners: Learner[]; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [learnerId, setLearnerId] = useState("");
  const [relationship, setRelationship] = useState<Relationship>("parent");
  const [identityNote, setIdentityNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function link() {
    if (!email.trim() || !learnerId) { toast.error("Enter the parent's email and choose a learner."); return; }
    setBusy(true);
    try {
      await linkParentToLearner({ data: { email, learnerId, relationship, identityNote } });
      toast.success("Parent linked and approved.");
      setEmail(""); setIdentityNote(""); onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed.");
    }
    setBusy(false);
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Link a parent account (after identity verification)</CardTitle></CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        <Input placeholder="Parent's account email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger><SelectValue placeholder="Choose learner" /></SelectTrigger>
          <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name} · {l.assessment_number}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={relationship} onValueChange={(v) => setRelationship(v as Relationship)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{RELATIONSHIPS.map((r) => <SelectItem key={r} value={r}>{RELATIONSHIP_LABELS[r]}</SelectItem>)}</SelectContent>
        </Select>
        <Input placeholder="Identity check note (e.g. ID verified in office)" value={identityNote} onChange={(e) => setIdentityNote(e.target.value)} />
        <Button onClick={link} disabled={busy} className="md:col-span-2">{busy ? "Linking…" : "Link & approve"}</Button>
      </CardContent>
    </Card>
  );
}

function MessageCard({ message, learnerName, onDone }: { message: Message; learnerName: string; onDone: () => void }) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendReply(close: boolean) {
    if (!reply.trim() && !close) { toast.error("Write a reply first."); return; }
    setBusy(true);
    const { error } = await supabase.from("parent_messages").update({
      reply: reply.trim() || message.reply,
      status: close ? "closed" : "replied",
      replied_at: new Date().toISOString(),
    }).eq("id", message.id);
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success(close ? "Message closed." : "Reply sent."); setReply(""); onDone(); }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{message.subject}</CardTitle>
          <Badge variant={message.status === "open" ? "secondary" : "default"}>{message.status}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">Re: {learnerName} · {new Date(message.created_at).toLocaleString()}</p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="whitespace-pre-wrap">{message.body}</p>
        {message.reply && (
          <div className="rounded-lg bg-muted p-3">
            <p className="text-xs font-semibold text-muted-foreground">Your reply</p>
            <p className="whitespace-pre-wrap">{message.reply}</p>
          </div>
        )}
        {canReplyToMessage(message.status as never) && (
          <div className="space-y-2">
            <Textarea placeholder="Reply to the parent…" value={reply} onChange={(e) => setReply(e.target.value)} rows={2} />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => sendReply(false)} disabled={busy}>Send reply</Button>
              <Button size="sm" variant="outline" onClick={() => sendReply(true)} disabled={busy}>Close</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AnnouncementComposer({ schoolId, userId, onDone }: { schoolId: string; userId: string; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(publish: boolean) {
    if (!title.trim() || !body.trim()) { toast.error("Add a title and message."); return; }
    setBusy(true);
    const { error } = await supabase.from("parent_announcements").insert({
      school_id: schoolId, title: title.trim(), body: body.trim(),
      published: publish, published_by: publish ? userId : null, published_at: publish ? new Date().toISOString() : null,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else { toast.success(publish ? "Announcement published." : "Draft saved."); setTitle(""); setBody(""); onDone(); }
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">New announcement for parents</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea placeholder="Announcement…" value={body} onChange={(e) => setBody(e.target.value)} rows={3} />
        <div className="flex gap-2">
          <Button onClick={() => save(true)} disabled={busy}>Publish now</Button>
          <Button variant="outline" onClick={() => save(false)} disabled={busy}>Save draft</Button>
        </div>
      </CardContent>
    </Card>
  );
}
