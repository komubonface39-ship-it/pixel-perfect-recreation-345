import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { getProviderStatus, previewAbsences, retryNotification, sendAbsenceNotifications } from "@/lib/notify-functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const today = () => new Date().toISOString().slice(0, 10);

type SettingsForm = {
  enabled: boolean;
  send_sms: boolean;
  send_email: boolean;
  timing: string;
  unexplained_only: boolean;
  sms_sender: string;
  sms_template: string;
  email_template: string;
};

const DEFAULT_SETTINGS: SettingsForm = {
  enabled: false,
  send_sms: true,
  send_email: false,
  timing: "end_of_day",
  unexplained_only: true,
  sms_sender: "",
  sms_template: "{{school}}: {{learner}} ({{class}}) was marked absent on {{date}}. Please contact the school if this is unexpected.",
  email_template: "Dear {{guardian}},\n\n{{learner}} ({{class}}) was marked absent from {{school}} on {{date}}. If this absence is expected, please let the school know.\n\nThank you.",
};

const STATUS_STYLE: Record<string, string> = {
  sent: "bg-success text-primary-foreground",
  failed: "bg-destructive text-destructive-foreground",
  pending: "bg-warning text-accent-foreground",
  skipped: "bg-secondary text-secondary-foreground",
};

export function AbsenceNotifications() {
  const { school, canManage } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [form, setForm] = useState<SettingsForm>(DEFAULT_SETTINGS);
  const [date, setDate] = useState(today());
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const providerStatus = useServerFn(getProviderStatus);
  const preview = useServerFn(previewAbsences);
  const send = useServerFn(sendAbsenceNotifications);
  const retry = useServerFn(retryNotification);

  const { data: providers } = useQuery({ queryKey: ["notify-providers"], queryFn: () => providerStatus() });

  const { data: settings } = useQuery({
    queryKey: ["notify-settings", sid],
    enabled: !!sid,
    queryFn: async () => (await supabase.from("notification_settings").select("*").eq("school_id", sid!).maybeSingle()).data,
  });
  useEffect(() => {
    if (settings) setForm({
      enabled: settings.enabled, send_sms: settings.send_sms, send_email: settings.send_email,
      timing: settings.timing, unexplained_only: settings.unexplained_only, sms_sender: settings.sms_sender ?? "",
      sms_template: settings.sms_template, email_template: settings.email_template,
    });
  }, [settings]);

  const { data: history = [] } = useQuery({
    queryKey: ["notify-history", sid],
    enabled: !!sid,
    queryFn: async () =>
      (await supabase.from("absence_notifications").select("*, learners(first_name, last_name)").eq("school_id", sid!).order("created_at", { ascending: false }).limit(50)).data ?? [],
  });

  const { data: previewData, refetch: runPreview, isFetching: previewLoading } = useQuery({
    queryKey: ["notify-preview", sid, date],
    enabled: false,
    queryFn: () => preview({ data: { schoolId: sid!, date } }),
  });

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!sid) return;
    const { error } = await supabase.from("notification_settings").upsert({ school_id: sid, ...form, sms_sender: form.sms_sender.trim() || null, updated_at: new Date().toISOString() });
    if (error) { toast.error(error.message); return; }
    toast.success("Notification settings saved");
    qc.invalidateQueries({ queryKey: ["notify-settings", sid] });
  }

  async function sendNow() {
    if (!sid) return;
    setBusy(true);
    try {
      const r = await send({ data: { schoolId: sid, date } });
      toast.success(`Done: ${r.sent} sent, ${r.failed} failed, ${r.skipped} already sent, ${r.noContact} without contact details`);
      qc.invalidateQueries({ queryKey: ["notify-history", sid] });
      qc.invalidateQueries({ queryKey: ["notify-preview", sid, date] });
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(false);
  }

  async function retryOne(id: string) {
    try {
      const r = await retry({ data: { id } });
      if (r.status === "sent") toast.success("Delivered on retry");
      else toast.error("Retry failed — see the error in the history list");
      qc.invalidateQueries({ queryKey: ["notify-history", sid] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (!school) return null;
  const channelsOn = form.send_sms || form.send_email;

  return (
    <section className="mt-8 space-y-4" id="notifications">
      <h2 className="font-display text-xl font-semibold">Parent absence notifications</h2>

      <div className="rounded-xl border bg-card p-4 text-sm">
        <p className="font-medium">Provider status</p>
        <ul className="mt-1 space-y-1 text-muted-foreground">
          <li>SMS (Twilio): {providers?.sms ? "connected" : "not connected — messages will be recorded as failed until a Twilio account is linked. Twilio bills each SMS to your own account."}</li>
          <li>Email: {providers?.email ? "ready" : "not set up — a verified sender domain is required before any email can go out."}</li>
        </ul>
      </div>

      {canManage && (
        <form onSubmit={saveSettings} className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enable notifications</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.send_sms} onChange={(e) => setForm({ ...form, send_sms: e.target.checked })} /> SMS</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.send_email} onChange={(e) => setForm({ ...form, send_email: e.target.checked })} /> Email</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.unexplained_only} onChange={(e) => setForm({ ...form, unexplained_only: e.target.checked })} /> Only unexplained absences (no reason recorded)</label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>When to send</Label>
              <Select value={form.timing} onValueChange={(v) => setForm({ ...form, timing: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="immediate">Immediately when staff send from this page</SelectItem>
                  <SelectItem value="end_of_day">End of the school day (automatic)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>SMS sender number (E.164, e.g. +254…)</Label>
              <Input value={form.sms_sender} onChange={(e) => setForm({ ...form, sms_sender: e.target.value })} placeholder="+2547XXXXXXXX" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>SMS template</Label>
              <textarea className="min-h-20 w-full rounded-md border bg-background p-2 text-sm" value={form.sms_template} onChange={(e) => setForm({ ...form, sms_template: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Email template</Label>
              <textarea className="min-h-20 w-full rounded-md border bg-background p-2 text-sm" value={form.email_template} onChange={(e) => setForm({ ...form, email_template: e.target.value })} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Placeholders: {"{{school}}"}, {"{{learner}}"}, {"{{class}}"}, {"{{date}}"}, {"{{guardian}}"} (email only)</p>
          <Button type="submit" size="sm">Save settings</Button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
        <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" onClick={() => runPreview()} disabled={!channelsOn}>Preview messages</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
            <DialogHeader><DialogTitle>Absence messages for {date}</DialogTitle></DialogHeader>
            {previewLoading || !previewData ? <p className="text-muted-foreground">Loading…</p> : (
              <div className="space-y-4 text-sm">
                {!previewData.configured && <p className="text-destructive">Notifications are not enabled yet — save the settings above first.</p>}
                {(["sms", "email"] as const).map((ch) => (
                  <div key={ch}>
                    <p className="font-semibold uppercase">{ch} ({previewData[ch].length})</p>
                    {!previewData[ch].length && <p className="text-muted-foreground">No {ch} messages for this date.</p>}
                    <ul className="mt-1 space-y-2">
                      {previewData[ch].map((p, i) => (
                        <li key={i} className="rounded-lg border p-3">
                          <p className="font-medium">{p.learnerName} <span className="font-normal text-muted-foreground">· {p.klass} · {p.recipient ?? "no contact details"}</span></p>
                          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{p.message}</p>
                          {p.already && <Badge variant="secondary" className="mt-1 capitalize">already {p.already}</Badge>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </DialogContent>
        </Dialog>
        {canManage && (
          <Button onClick={sendNow} disabled={busy || !settings?.enabled || !channelsOn}>
            {busy ? "Sending…" : `Send notifications for ${date}`}
          </Button>
        )}
        {!settings?.enabled && <p className="text-sm text-muted-foreground">Enable and save the settings first. Nothing is sent automatically until then.</p>}
      </div>

      <div className="rounded-xl border bg-card">
        <p className="border-b p-4 font-medium">Notification history</p>
        <ul className="divide-y text-sm">
          {!history.length && <li className="p-4 text-muted-foreground">No notifications yet.</li>}
          {history.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {(n as any).learners ? `${(n as any).learners.first_name} ${(n as any).learners.last_name}` : "Learner"} · {n.channel.toUpperCase()} · {n.date}
                </p>
                <p className="truncate text-xs text-muted-foreground">{n.recipient} — {n.message}</p>
                {n.error && <p className="text-xs text-destructive">{n.error}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge className={STATUS_STYLE[n.status] ?? ""}>{n.status}</Badge>
                {n.status === "failed" && canManage && <Button size="sm" variant="outline" onClick={() => retryOne(n.id)}>Retry</Button>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
