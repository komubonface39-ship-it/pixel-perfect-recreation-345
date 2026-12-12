import { classLabel } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, GRADES } from "@/lib/school-context";
import {
  ANNOUNCEMENT_STATUS_LABELS,
  CHANNELS,
  CHANNEL_LABELS,
  estimatePaidMessages,
  validateAnnouncement,
  type AnnounceChannel,
  type AnnouncementStatus,
  type Audience,
} from "@/lib/announce";
import {
  approveAnnouncement,
  createAnnouncement,
  getAnnounceProviderStatus,
  previewAnnouncement,
  retryAnnouncementRecipient,
  sendAnnouncement,
} from "@/lib/announce.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [{ title: brandTitle("Notifications & Communication") }, { name: "description", content: "Create, approve and send targeted school announcements with delivery tracking." }, { property: "og:title", content: brandTitle("Notifications & Communication") }, { property: "og:description", content: "Create, approve and send targeted school announcements with delivery tracking." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: NotificationsPage,
});

type Announcement = {
  id: string; title: string; body: string; priority: string; status: AnnouncementStatus;
  channels: string[]; audience: Audience; scheduled_for: string | null;
  created_by: string | null; approved_by: string | null; sent_by: string | null;
  sent_at: string | null; created_at: string;
};
type RecipientRow = {
  id: string; announcement_id: string; recipient_kind: string; channel: string;
  status: string; error: string | null; sent_at: string | null;
};
type Template = { id: string; name: string; channel: string; body: string };
type ClassRow = { id: string; grade: string; stream: string | null };

function NotificationsPage() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;

  const { data } = useQuery({
    queryKey: ["notifications", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [announcements, recipients, templates, classes, providers] = await Promise.all([
        supabase.from("announcements").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("announcement_recipients").select("id, announcement_id, recipient_kind, channel, status, error, sent_at").eq("school_id", sid!).order("created_at", { ascending: false }).limit(300),
        supabase.from("message_templates").select("id, name, channel, body").eq("school_id", sid!).order("name"),
        supabase.from("classes").select("id, grade, stream").eq("school_id", sid!).order("grade"),
        getAnnounceProviderStatus({ data: undefined }),
      ]);
      for (const r of [announcements, recipients, templates, classes]) if (r.error) toast.error(r.error.message);
      return {
        announcements: (announcements.data ?? []) as Announcement[],
        recipients: (recipients.data ?? []) as RecipientRow[],
        templates: (templates.data ?? []) as Template[],
        classes: (classes.data ?? []) as ClassRow[],
        providers,
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications", sid] });

  if (!school) return <EmptyState>Choose a school first.</EmptyState>;

  const announcements = data?.announcements ?? [];
  const recipients = data?.recipients ?? [];
  const awaiting = announcements.filter((a) => a.status === "draft" || a.status === "scheduled");

  return (
    <>
      <PageHeader
        title="Notifications & Communication"
        subtitle="Targeted announcements with draft, approval and send steps — delivery is only marked sent when the provider confirms."
      />
      {data && !data.providers.sms && !data.providers.email && (
        <div className="mb-4 rounded-xl border border-warning bg-warning/10 p-4 text-sm">
          Email and SMS providers are not configured yet. In-app notifications work now; email needs a verified sender domain and SMS needs the Twilio connection — paid messages are only attempted once configured, and failures are recorded openly.
        </div>
      )}

      <Tabs defaultValue="compose">
        <TabsList className="mb-4 flex-wrap">
          <TabsTrigger value="compose">Compose</TabsTrigger>
          <TabsTrigger value="approvals">Approvals{awaiting.length ? ` (${awaiting.length})` : ""}</TabsTrigger>
          <TabsTrigger value="delivery">Delivery</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="compose">
          <Composer schoolId={school.id} classes={data?.classes ?? []} templates={data?.templates ?? []} onDone={refresh} />
        </TabsContent>

        <TabsContent value="approvals">
          {!announcements.length ? (
            <EmptyState>No announcements yet.</EmptyState>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <AnnouncementCard key={a.id} a={a} canManage={canManage} recipients={recipients.filter((r) => r.announcement_id === a.id)} onDone={refresh} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="delivery">
          {!recipients.length ? (
            <EmptyState>No deliveries recorded yet.</EmptyState>
          ) : (
            <div className="space-y-2">
              {recipients.map((r) => {
                const a = announcements.find((x) => x.id === r.announcement_id);
                return (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 text-sm">
                    <span>
                      <span className="font-medium">{a?.title ?? "Announcement"}</span>
                      <span className="text-xs text-muted-foreground"> · {r.recipient_kind} · {CHANNEL_LABELS[r.channel as AnnounceChannel] ?? r.channel}</span>
                      {r.error && <span className="block text-xs text-destructive">{r.error}</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <Badge variant={r.status === "sent" ? "default" : r.status === "failed" ? "destructive" : "secondary"}>{r.status}</Badge>
                      {r.status === "failed" && canManage && (
                        <Button size="sm" variant="outline" onClick={async () => {
                          try {
                            const res = await retryAnnouncementRecipient({ data: { recipientId: r.id } });
                            toast[res.status === "sent" ? "success" : "error"](res.status === "sent" ? "Delivered on retry." : "Retry failed — see the error on the row.");
                            refresh();
                          } catch (e) { toast.error(e instanceof Error ? e.message : "Retry failed."); }
                        }}>Retry</Button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="templates">
          <TemplateManager schoolId={school.id} canManage={canManage} templates={data?.templates ?? []} onDone={refresh} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Composer({ schoolId, classes, templates, onDone }: { schoolId: string; classes: ClassRow[]; templates: Template[]; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"routine" | "emergency">("routine");
  const [channels, setChannels] = useState<AnnounceChannel[]>(["in_app"]);
  const [allParents, setAllParents] = useState(true);
  const [staff, setStaff] = useState(false);
  const [grades, setGrades] = useState<string[]>([]);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [scheduledFor, setScheduledFor] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function submit() {
    const audience: Audience = {
      ...(allParents ? { all_parents: true } : {}),
      ...(staff ? { staff: true } : {}),
      ...(grades.length ? { grades } : {}),
      ...(classIds.length ? { classes: classIds } : {}),
    };
    const errors = validateAnnouncement({ title, body, channels, audience, scheduledFor: scheduledFor || null });
    if (errors.length) { toast.error(errors[0]); return; }
    setBusy(true);
    try {
      await createAnnouncement({ data: {
        schoolId, title, body, priority, channels, audience,
        scheduledFor: scheduledFor ? new Date(scheduledFor).toISOString() : null,
      } });
      toast.success(scheduledFor ? "Announcement scheduled — it can be sent after approval once the time arrives." : "Draft saved. School management approves it before sending.");
      setTitle(""); setBody(""); setGrades([]); setClassIds([]); setScheduledFor("");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the announcement.");
    }
    setBusy(false);
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader className="pb-2"><CardTitle className="text-base">New announcement</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Select value={priority} onValueChange={(v) => setPriority(v as "routine" | "emergency")}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="routine">Routine</SelectItem>
              <SelectItem value="emergency">Emergency</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {templates.length > 0 && (
          <Select onValueChange={(id) => { const t = templates.find((x) => x.id === id); if (t) setBody(t.body); }}>
            <SelectTrigger><SelectValue placeholder="Start from a template (optional)" /></SelectTrigger>
            <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
        <Textarea placeholder="Message… you can use {{name}} and {{title}} placeholders" value={body} onChange={(e) => setBody(e.target.value)} rows={4} />

        <div>
          <p className="mb-2 text-sm font-medium">Channels</p>
          <div className="flex flex-wrap gap-4">
            {CHANNELS.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <Checkbox checked={channels.includes(c)} onCheckedChange={() => toggle(channels, setChannels as (v: string[]) => void, c)} />
                {CHANNEL_LABELS[c]}
              </label>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium">Audience</p>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={allParents} onCheckedChange={(v) => setAllParents(!!v)} /> All parents of active learners
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={staff} onCheckedChange={(v) => setStaff(!!v)} /> Staff
            </label>
          </div>
          {!allParents && (
            <div className="mt-3 space-y-3">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Grades</p>
                <div className="flex flex-wrap gap-2">
                  {GRADES.map((g) => (
                    <Badge key={g} variant={grades.includes(g) ? "default" : "outline"} className="cursor-pointer" onClick={() => toggle(grades, setGrades, g)}>{g}</Badge>
                  ))}
                </div>
              </div>
              {classes.length > 0 && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Classes / streams</p>
                  <div className="flex flex-wrap gap-2">
                    {classes.map((c) => (
                      <Badge key={c.id} variant={classIds.includes(c.id) ? "default" : "outline"} className="cursor-pointer" onClick={() => toggle(classIds, setClassIds, c.id)}>
                        {classLabel(c.grade, c.stream, " ")}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Schedule for later (optional)</Label>
          <Input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
        </div>

        <p className="text-xs text-muted-foreground">
          Paid channels selected: {channels.filter((c) => c !== "in_app").length}. Estimated paid messages are shown at send time and depend on the final recipient count.
        </p>
        <Button onClick={submit} disabled={busy}>{busy ? "Saving…" : scheduledFor ? "Schedule announcement" : "Save draft"}</Button>
      </CardContent>
    </Card>
  );
}

function AnnouncementCard({ a, canManage, recipients, onDone }: { a: Announcement; canManage: boolean; recipients: RecipientRow[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ total: number; byKind: Record<string, number> } | null>(null);

  const counts = { sent: 0, failed: 0, pending: 0, skipped: 0 };
  for (const r of recipients) counts[r.status as keyof typeof counts] = (counts[r.status as keyof typeof counts] ?? 0) + 1;

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try { await fn(); toast.success(ok); onDone(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Action failed."); }
    setBusy(false);
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">{a.title}</CardTitle>
          <span className="flex gap-2">
            {a.priority === "emergency" && <Badge variant="destructive">Emergency</Badge>}
            <Badge variant={a.status === "sent" ? "default" : "secondary"}>{ANNOUNCEMENT_STATUS_LABELS[a.status]}</Badge>
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {a.channels.map((c) => CHANNEL_LABELS[c as AnnounceChannel] ?? c).join(" · ")}
          {a.scheduled_for ? ` · scheduled ${new Date(a.scheduled_for).toLocaleString()}` : ""}
          {a.sent_at ? ` · sent ${new Date(a.sent_at).toLocaleString()}` : ""}
        </p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="whitespace-pre-wrap">{a.body}</p>
        {a.status === "sent" && (
          <p className="text-xs text-muted-foreground">
            Delivered {counts.sent} · failed {counts.failed} · skipped {counts.skipped}
            {counts.failed > 0 ? " — see the Delivery tab to retry failures." : ""}
          </p>
        )}
        {preview && (
          <p className="rounded-lg bg-muted p-2 text-xs">
            Audience: {preview.total} recipient(s) — {preview.byKind["parent"] ?? 0} parents, {preview.byKind["staff"] ?? 0} staff, {preview.byKind["learner"] ?? 0} learners.
            Estimated paid messages: {estimatePaidMessages(preview.total, a.channels as AnnounceChannel[])} (SMS/email are billed by the provider).
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {["draft", "scheduled"].includes(a.status) && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => act(async () => setPreview(await previewAnnouncement({ data: { announcementId: a.id } })), "Audience resolved.")}>
              Preview recipients
            </Button>
          )}
          {canManage && ["draft", "scheduled"].includes(a.status) && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => approveAnnouncement({ data: { announcementId: a.id } }), "Approved.")}>
              Approve
            </Button>
          )}
          {canManage && a.status === "approved" && (
            <Button size="sm" disabled={busy} onClick={() => act(async () => {
              const s = await sendAnnouncement({ data: { announcementId: a.id } }) as { sent: number; failed: number; skipped: number };
              if (s.failed) throw new Error(`Sent ${s.sent}, failed ${s.failed}, skipped ${s.skipped}. Failures are listed in the Delivery tab.`);
              toast.success(`Sent ${s.sent} message(s); ${s.skipped} skipped (no contact or already sent).`);
            }, "Sent.")}>
              Send now
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function TemplateManager({ schoolId, canManage, templates, onDone }: { schoolId: string; canManage: boolean; templates: Template[]; onDone: () => void }) {
  const { userId } = useSchool();
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim() || !body.trim()) { toast.error("Add a name and body."); return; }
    setBusy(true);
    const { error } = await supabase.from("message_templates").insert({ school_id: schoolId, name: name.trim(), body: body.trim(), created_by: userId });
    setBusy(false);
    if (error) toast.error(error.code === "23505" ? "A template with that name already exists." : error.message);
    else { toast.success("Template saved."); setName(""); setBody(""); onDone(); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Saved templates</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!templates.length ? (
            <p className="text-muted-foreground">No templates yet.</p>
          ) : (
            templates.map((t) => (
              <div key={t.id} className="rounded-lg border p-2">
                <p className="font-medium">{t.name}</p>
                <p className="text-xs text-muted-foreground whitespace-pre-wrap">{t.body}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
      {canManage && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">New template</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="Template name" value={name} onChange={(e) => setName(e.target.value)} />
            <Textarea placeholder="Body — use {{name}} and {{title}} placeholders" value={body} onChange={(e) => setBody(e.target.value)} rows={4} />
            <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save template"}</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
