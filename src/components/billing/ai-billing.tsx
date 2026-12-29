import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { School } from "@/lib/school-context";
import { AI_KINDS, STATE_LABELS, addDays, aiState, currentAiSubscription, kes, outstanding, todayIso } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InvoicesPanel, type PanelInvoice } from "./invoices-panel";
import { Tile } from "./management-billing";
import { AI_KEY, useAiBilling, type AiInvoice, type AiPackage, type AiSubscription } from "./use-billing";

const day = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const aiInvoiceRow = (i: AiInvoice): PanelInvoice => ({ id: i.id, invoice_no: i.invoice_no, school_id: i.school_id, description: i.description, lines: [[i.description, kes(i.total)]], total: i.total, status: i.status, due_on: i.due_on, created_at: i.created_at });

export function AiUsageBars({ sub }: { sub: AiSubscription }) {
  return (
    <dl className="mt-2 grid gap-2 sm:grid-cols-3">
      {AI_KINDS.map(({ kind, label }) => {
        const quota = sub[`${kind}_quota`]; const used = sub[`${kind}_used`];
        const pct = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 100;
        return (
          <div key={kind}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium">{Math.max(0, quota - used)} left of {quota}</dd>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${label} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className={pct >= 100 ? "h-full bg-destructive" : "h-full bg-primary"} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </dl>
  );
}

type Assign = { package_id: string; year: string; term: string; starts: string; expires: string; invoice: boolean };
type Credits = { schemes: string; lesson_plans: string; uploads: string };

/** System Administrator view of AI Planner billing. Holds no school management figures. */
export function AiBilling({ schools }: { schools: School[] }) {
  const qc = useQueryClient();
  const q = useAiBilling();
  const today = todayIso();
  const [edits, setEdits] = useState<Record<string, Partial<Record<"price" | "schemes" | "lesson_plans" | "uploads", string>>>>({});
  const [assigning, setAssigning] = useState<School | null>(null);
  const [assign, setAssign] = useState<Assign>({ package_id: "", year: String(new Date().getFullYear()), term: "1", starts: today, expires: addDays(today, 120), invoice: true });
  const [topping, setTopping] = useState<AiSubscription | null>(null);
  const [topup, setTopup] = useState<Credits & { amount: string; note: string }>({ schemes: "", lesson_plans: "", uploads: "", amount: "", note: "" });
  const [adjusting, setAdjusting] = useState<AiSubscription | null>(null);
  const [adjust, setAdjust] = useState<Credits & { expires: string; status: string }>({ schemes: "", lesson_plans: "", uploads: "", expires: "", status: "active" });
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading AI Planner billing…</p>;
  if (q.error || !q.data) return <p className="text-sm text-destructive">AI Planner billing could not be loaded.</p>;
  const d = q.data;
  const done = (error: { message: string } | null, message: string) => { if (error) { toast.error(error.message); return false; } toast.success(message); qc.invalidateQueries({ queryKey: AI_KEY }); return true; };
  const listed = schools.filter((s) => s.status !== "pending");
  const name = (id: string) => schools.find((s) => s.id === id)?.name ?? "School";
  const current = (id: string) => currentAiSubscription(d.subscriptions.filter((s) => s.school_id === id));
  const activeCount = listed.filter((s) => aiState(current(s.id), today) === "active").length;
  const collected = d.payments.filter((p) => p.status === "confirmed").reduce((s, p) => s + Number(p.amount), 0);

  async function savePackage(p: AiPackage) {
    const e = edits[p.id]; if (!e) return;
    const patch = { price: Number(e.price ?? p.price), schemes: Number(e.schemes ?? p.schemes), lesson_plans: Number(e.lesson_plans ?? p.lesson_plans), uploads: Number(e.uploads ?? p.uploads) };
    if (Object.values(patch).some((v) => !Number.isFinite(v) || v < 0)) { toast.error("Enter numbers of zero or more."); return; }
    if (done((await supabase.from("ai_packages").update(patch).eq("id", p.id)).error, `${p.name} package saved. Schools already on it keep their current limits.`)) setEdits(({ [p.id]: _, ...rest }) => rest);
  }
  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, message: string, close: () => void) {
    if (busy) return;
    setBusy(true);
    const { error } = await action();
    setBusy(false);
    if (done(error, message)) close();
  }
  const whole = (s: string) => Math.max(0, Math.floor(Number(s || 0)));

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3 print:hidden">
        <Tile label="Schools with active AI Planner" value={`${activeCount} of ${listed.length}`} />
        <Tile label="Outstanding (AI Planner)" value={kes(outstanding(d.invoices.filter((i) => i.status !== "void"), d.payments))} />
        <Tile label="Payments confirmed" value={kes(collected)} />
      </div>

      <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="AI API usage costs">
        <div>
          <h3 className="font-semibold">OpenAI API usage (recorded from deployment)</h3>
          <p className="text-sm text-muted-foreground">Provider-reported tokens with an estimated USD cost using the saved model rates. This tracker currently records Curriculum Planner structured-generation calls; historical usage is unavailable.</p>
        </div>
        {d.apiCosts ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Tile label="Estimated API spend" value={`${Number(d.apiCosts.estimated_cost_usd ?? 0).toFixed(4)} USD`} />
            <Tile label="API requests recorded" value={String(d.apiCosts.request_count ?? 0)} />
            <Tile label="Input / output tokens" value={`${Number(d.apiCosts.input_tokens ?? 0).toLocaleString()} / ${Number(d.apiCosts.output_tokens ?? 0).toLocaleString()}`} />
          </div>
        ) : <p className="text-sm text-muted-foreground">No provider usage has been recorded yet.</p>}
        <p className="text-xs text-muted-foreground">School-level cost attribution and KES profit calculations are not shown until each AI integration supplies a verified school ID and a configured exchange rate. Do not treat this partial total as the full OpenAI invoice.</p>
      </section>

      <section className="rounded-xl border bg-card p-4 print:hidden" aria-label="AI Planner packages">
        <h3 className="font-semibold">Termly AI packages</h3>
        <p className="text-sm text-muted-foreground">Price and what each package allows in one term.</p>
        <ul className="mt-3 space-y-3">
          {d.packages.map((p) => {
            const e = edits[p.id] ?? {};
            const field = (key: "price" | "schemes" | "lesson_plans" | "uploads", label: string) => (
              <div><Label htmlFor={`${p.id}-${key}`} className="text-xs">{label}</Label><Input id={`${p.id}-${key}`} type="number" min={0} value={e[key] ?? String(p[key])} onChange={(ev) => setEdits({ ...edits, [p.id]: { ...e, [key]: ev.target.value } })} /></div>
            );
            return (
              <li key={p.id} className="rounded-lg border p-3">
                <p className="font-medium">{p.name}</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {field("price", "Price (KES)")}{field("schemes", "Schemes")}{field("lesson_plans", "Lesson plans")}{field("uploads", "Uploads")}
                  <div className="flex items-end"><Button size="sm" className="w-full" disabled={!edits[p.id]} onClick={() => savePackage(p)}>Save</Button></div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2 print:hidden" aria-label="AI Planner subscriptions">
        <h3 className="text-base font-semibold">Schools</h3>
        <ul className="space-y-2">
          {listed.map((s) => {
            const sub = current(s.id); const state = aiState(sub, today);
            return (
              <li key={s.id} className="rounded-xl border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold">{s.name}</p>
                  <Badge variant={state === "active" ? "default" : state === "none" ? "outline" : "secondary"}>{STATE_LABELS[state]}</Badge>
                </div>
                {sub ? (
                  <>
                    <p className="mt-1 text-muted-foreground">{sub.package_name} · Term {sub.term} {sub.academic_year} · {day(sub.starts_on)} to {day(sub.expires_on)}</p>
                    <AiUsageBars sub={sub} />
                  </>
                ) : <p className="mt-1 text-muted-foreground">No AI package. AI features are off for this school; its other pages work as usual.</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => { setAssign({ package_id: sub?.package_id ?? d.packages[0]?.id ?? "", year: String(new Date().getFullYear()), term: String(sub?.term ?? 1), starts: today, expires: addDays(today, 120), invoice: true }); setAssigning(s); }}>{sub ? "Renew or change package" : "Assign package"}</Button>
                  {sub && <Button size="sm" variant="outline" onClick={() => { setTopup({ schemes: "", lesson_plans: "", uploads: "", amount: "", note: "" }); setTopping(sub); }}>Add top-up</Button>}
                  {sub && <Button size="sm" variant="outline" onClick={() => { setAdjust({ schemes: String(sub.schemes_quota), lesson_plans: String(sub.lesson_plans_quota), uploads: String(sub.uploads_quota), expires: sub.expires_on, status: sub.status }); setAdjusting(sub); }}>Adjust limits</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <InvoicesPanel system="AI Curriculum Planner Subscription" invoices={d.invoices.map(aiInvoiceRow)} payments={d.payments} schoolName={name} canEdit
        onPay={async (invoice, p) => done((await supabase.from("ai_payments").insert({ invoice_id: invoice.id, school_id: invoice.school_id, ...p })).error, "AI payment confirmed.")}
        onVoid={async (invoice) => { done((await supabase.from("ai_invoices").update({ status: "void" }).eq("id", invoice.id)).error, "Invoice cancelled."); }}
        onReverse={async (p) => { done((await supabase.from("ai_payments").update({ status: "reversed" }).eq("id", p.id)).error, "Payment reversed."); }} />

      <section className="print:hidden" aria-label="Recent AI usage">
        <h3 className="mb-2 text-base font-semibold">Recent AI use</h3>
        {d.usage.length === 0 ? <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">No AI credits used yet.</p> : (
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {d.usage.map((u) => <li key={u.id} className="px-3 py-2">{new Date(u.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · {name(u.school_id)} · {AI_KINDS.find((k) => k.kind === u.kind)?.label} · {u.detail}{u.refunded_at ? " · returned (did not complete)" : ""}</li>)}
          </ul>
        )}
      </section>

      <Dialog open={!!assigning} onOpenChange={(o) => !o && setAssigning(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>AI Planner package</DialogTitle><DialogDescription>{assigning?.name}. A new package starts with fresh limits and replaces the current one.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Package</Label>
              <Select value={assign.package_id} onValueChange={(v) => setAssign({ ...assign, package_id: v })}>
                <SelectTrigger aria-label="AI package"><SelectValue placeholder="Choose package" /></SelectTrigger>
                <SelectContent>{d.packages.filter((p) => p.active).map((p) => <SelectItem key={p.id} value={p.id}>{p.name} · {kes(p.price)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="a-year">Year</Label><Input id="a-year" type="number" value={assign.year} onChange={(e) => setAssign({ ...assign, year: e.target.value })} /></div>
            <div>
              <Label>Term</Label>
              <Select value={assign.term} onValueChange={(v) => setAssign({ ...assign, term: v })}>
                <SelectTrigger aria-label="Term"><SelectValue /></SelectTrigger>
                <SelectContent>{["1", "2", "3"].map((t) => <SelectItem key={t} value={t}>Term {t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label htmlFor="a-start">Starts</Label><Input id="a-start" type="date" value={assign.starts} onChange={(e) => setAssign({ ...assign, starts: e.target.value })} /></div>
            <div><Label htmlFor="a-end">Expires</Label><Input id="a-end" type="date" value={assign.expires} onChange={(e) => setAssign({ ...assign, expires: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={assign.invoice} onCheckedChange={(v) => setAssign({ ...assign, invoice: v === true })} />Create an AI Planner invoice for this package</label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssigning(null)}>Cancel</Button>
            <Button disabled={busy || !assign.package_id || !assign.starts || !assign.expires} onClick={() => assigning && run(() => supabase.rpc("assign_ai_package", { _school: assigning.id, _package: assign.package_id, _year: Number(assign.year), _term: Number(assign.term), _starts: assign.starts, _expires: assign.expires, _with_invoice: assign.invoice }), `AI package assigned to ${assigning.name}.`, () => setAssigning(null))}>Assign package</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!topping} onOpenChange={(o) => !o && setTopping(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add AI top-up</DialogTitle><DialogDescription>{topping ? `${name(topping.school_id)} · added to the current term's limits.` : ""}</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {AI_KINDS.map(({ kind, label }) => <div key={kind}><Label htmlFor={`t-${kind}`}>{label}</Label><Input id={`t-${kind}`} type="number" min={0} value={topup[kind]} onChange={(e) => setTopup({ ...topup, [kind]: e.target.value })} /></div>)}
            <div><Label htmlFor="t-amount">Charge (KES)</Label><Input id="t-amount" type="number" min={0} placeholder="0 = free" value={topup.amount} onChange={(e) => setTopup({ ...topup, amount: e.target.value })} /></div>
            <div className="col-span-2"><Label htmlFor="t-note">Note</Label><Input id="t-note" value={topup.note} onChange={(e) => setTopup({ ...topup, note: e.target.value })} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTopping(null)}>Cancel</Button>
            <Button disabled={busy} onClick={() => topping && run(() => supabase.rpc("ai_add_topup", { _subscription: topping.id, _schemes: whole(topup.schemes), _lesson_plans: whole(topup.lesson_plans), _uploads: whole(topup.uploads), _amount: Number(topup.amount || 0), _note: topup.note }), "Top-up added.", () => setTopping(null))}>Add top-up</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!adjusting} onOpenChange={(o) => !o && setAdjusting(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adjust AI limits</DialogTitle><DialogDescription>{adjusting ? name(adjusting.school_id) : ""}</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {AI_KINDS.map(({ kind, label }) => <div key={kind}><Label htmlFor={`j-${kind}`}>{label} allowed</Label><Input id={`j-${kind}`} type="number" min={0} value={adjust[kind]} onChange={(e) => setAdjust({ ...adjust, [kind]: e.target.value })} /></div>)}
            <div><Label htmlFor="j-exp">Expires</Label><Input id="j-exp" type="date" value={adjust.expires} onChange={(e) => setAdjust({ ...adjust, expires: e.target.value })} /></div>
            <div className="col-span-2">
              <Label>Status</Label>
              <Select value={adjust.status} onValueChange={(v) => setAdjust({ ...adjust, status: v })}>
                <SelectTrigger aria-label="AI status"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="suspended">Suspended (AI off, school pages keep working)</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjusting(null)}>Cancel</Button>
            <Button disabled={busy || !adjust.expires} onClick={() => adjusting && run(() => supabase.from("ai_subscriptions").update({ schemes_quota: whole(adjust.schemes), lesson_plans_quota: whole(adjust.lesson_plans), uploads_quota: whole(adjust.uploads), expires_on: adjust.expires, status: adjust.status }).eq("id", adjusting.id), "AI limits saved.", () => setAdjusting(null))}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
