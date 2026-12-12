import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { School } from "@/lib/school-context";
import { STATE_LABELS, addDays, kes, managementAmount, managementState, outstanding, todayIso } from "@/lib/billing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InvoicesPanel, type PanelInvoice } from "./invoices-panel";
import { MANAGEMENT_KEY, useManagementBilling, type SchoolInvoice, type SchoolSubscription } from "./use-billing";

type ManageForm = { plan: "per_head" | "package"; package_id: string; learner_rate: string; teacher_rate: string; discount_percent: string; status: "active" | "suspended"; starts_on: string; expires_on: string; notes: string };
const num = (s: string) => (s.trim() === "" ? null : Number(s));
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

export function managementInvoiceRow(i: SchoolInvoice): PanelInvoice {
  const lines: [string, string][] = i.plan === "package"
    ? [[`Fixed package${i.package_name ? `: ${i.package_name}` : ""}`, kes(i.subtotal)]]
    : [[`${i.learners} active learners × ${kes(i.learner_rate)}`, kes(i.learners * i.learner_rate)], [`${i.teachers} active teachers × ${kes(i.teacher_rate)}`, kes(i.teachers * i.teacher_rate)]];
  if (i.discount_amount > 0) lines.push([`Discount (${i.discount_percent}%)`, `− ${kes(i.discount_amount)}`]);
  return { id: i.id, invoice_no: i.invoice_no, school_id: i.school_id, description: `School management subscription, ${i.period_label}`, lines, total: i.total, status: i.status, due_on: i.due_on, created_at: i.created_at };
}

/** System Administrator view of school management billing. Holds no AI Planner figures. */
export function ManagementBilling({ schools }: { schools: School[] }) {
  const qc = useQueryClient();
  const q = useManagementBilling(true);
  const today = todayIso();
  const [rates, setRates] = useState<{ learner: string; teacher: string } | null>(null);
  const [payHow, setPayHow] = useState<string | null>(null);
  const [pkg, setPkg] = useState({ name: "", amount: "" });
  const [managing, setManaging] = useState<School | null>(null);
  const [form, setForm] = useState<ManageForm | null>(null);
  const [invoicing, setInvoicing] = useState<School | null>(null);
  const [inv, setInv] = useState({ label: "", start: "", end: "", due: "" });
  const [busy, setBusy] = useState(false);

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading school management billing…</p>;
  if (q.error || !q.data) return <p className="text-sm text-destructive">School management billing could not be loaded.</p>;
  const d = q.data;
  const refresh = () => { qc.invalidateQueries({ queryKey: MANAGEMENT_KEY }); qc.invalidateQueries({ queryKey: ["billing", "blocked"] }); qc.invalidateQueries({ queryKey: ["billing", "quote"] }); };
  const done = (error: { message: string } | null, message: string) => { if (error) { toast.error(error.message); return false; } toast.success(message); refresh(); return true; };
  const defaults = { learner: Number(d.settings?.learner_rate ?? 0), teacher: Number(d.settings?.teacher_rate ?? 0) };
  const listed = schools.filter((s) => s.status !== "pending");
  const name = (id: string) => schools.find((s) => s.id === id)?.name ?? "School";
  const subOf = (id: string) => d.subscriptions.find((s) => s.school_id === id) ?? null;
  const countOf = (id: string) => d.counts.find((c) => c.school_id === id) ?? { learners: 0, teachers: 0 };

  function fee(schoolId: string, sub: Pick<SchoolSubscription, "plan" | "package_id" | "learner_rate" | "teacher_rate" | "discount_percent"> | null) {
    const c = countOf(schoolId);
    return managementAmount({
      plan: sub?.plan === "package" ? "package" : "per_head", learners: c.learners, teachers: c.teachers,
      learnerRate: Number(sub?.learner_rate ?? defaults.learner), teacherRate: Number(sub?.teacher_rate ?? defaults.teacher),
      packageAmount: d.packages.find((p) => p.id === sub?.package_id)?.amount ?? 0, discountPercent: sub?.discount_percent ?? 0,
    });
  }
  const activeInvoices = d.invoices.filter((i) => i.status !== "void");
  const collected = d.payments.filter((p) => p.status === "confirmed").reduce((s, p) => s + Number(p.amount), 0);

  function openManage(s: School) {
    const sub = subOf(s.id);
    setForm({
      plan: sub?.plan === "package" ? "package" : "per_head", package_id: sub?.package_id ?? "", learner_rate: sub?.learner_rate?.toString() ?? "", teacher_rate: sub?.teacher_rate?.toString() ?? "",
      discount_percent: (sub?.discount_percent ?? 0).toString(), status: sub?.status === "suspended" ? "suspended" : "active", starts_on: sub?.starts_on ?? today, expires_on: sub?.expires_on ?? addDays(today, 120), notes: sub?.notes ?? "",
    });
    setManaging(s);
  }
  async function saveManage() {
    if (!managing || !form || busy) return;
    if (form.plan === "package" && !form.package_id) { toast.error("Choose a package."); return; }
    if (form.expires_on && form.starts_on && form.expires_on < form.starts_on) { toast.error("The expiry date must be after the start date."); return; }
    setBusy(true);
    const { error } = await supabase.from("school_subscriptions").upsert({
      school_id: managing.id, plan: form.plan, package_id: form.plan === "package" ? form.package_id : null, learner_rate: num(form.learner_rate), teacher_rate: num(form.teacher_rate),
      discount_percent: Number(form.discount_percent || 0), status: form.status, starts_on: form.starts_on || null, expires_on: form.expires_on || null, notes: form.notes, updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (done(error, `${managing.name}: school management subscription saved.`)) setManaging(null);
  }
  async function createInvoice() {
    if (!invoicing || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("create_school_invoice", { _school: invoicing.id, _period_label: inv.label, _period_start: (inv.start || null) as never, _period_end: (inv.end || null) as never, _due_on: (inv.due || null) as never, _notes: "" });
    setBusy(false);
    if (done(error, `Invoice created for ${invoicing.name}.`)) setInvoicing(null);
  }
  const preview = managing && form ? fee(managing.id, { plan: form.plan, package_id: form.package_id || null, learner_rate: num(form.learner_rate), teacher_rate: num(form.teacher_rate), discount_percent: Number(form.discount_percent || 0) }) : null;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3 print:hidden">
        <Tile label="Schools with a subscription" value={`${d.subscriptions.length} of ${listed.length}`} />
        <Tile label="Outstanding (school management)" value={kes(outstanding(activeInvoices, d.payments))} />
        <Tile label="Payments confirmed" value={kes(collected)} />
      </div>

      <section className="grid gap-4 lg:grid-cols-2 print:hidden">
        <div className="rounded-xl border bg-card p-4">
          <h3 className="font-semibold">Standard rates per term</h3>
          <p className="text-sm text-muted-foreground">Used for every school without a special rate or fixed package.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><Label htmlFor="rate-l">Per learner (KES)</Label><Input id="rate-l" type="number" min={0} value={rates?.learner ?? defaults.learner} onChange={(e) => setRates({ learner: e.target.value, teacher: rates?.teacher ?? String(defaults.teacher) })} /></div>
            <div><Label htmlFor="rate-t">Per teacher (KES)</Label><Input id="rate-t" type="number" min={0} value={rates?.teacher ?? defaults.teacher} onChange={(e) => setRates({ learner: rates?.learner ?? String(defaults.learner), teacher: e.target.value })} /></div>
          </div>
          <Button className="mt-3" size="sm" disabled={!rates} onClick={async () => {
            if (!rates) return;
            const { error } = await supabase.from("billing_settings").update({ learner_rate: Number(rates.learner || 0), teacher_rate: Number(rates.teacher || 0), updated_at: new Date().toISOString() }).eq("id", true);
            if (done(error, "Standard rates saved.")) setRates(null);
          }}>Save rates</Button>
          <div className="mt-4 border-t pt-3">
            <Label htmlFor="pay-how">How schools pay</Label>
            <p className="text-xs text-muted-foreground">Shown to school administrators under Pay Now for both subscriptions.</p>
            <Textarea id="pay-how" className="mt-1" rows={3} placeholder="M-Pesa Send Money number and the registered name" value={payHow ?? d.settings?.payment_instructions ?? ""} onChange={(e) => setPayHow(e.target.value)} />
            <Button className="mt-2" size="sm" variant="outline" disabled={payHow === null} onClick={async () => {
              const { error } = await supabase.from("billing_settings").update({ payment_instructions: (payHow ?? "").trim() || null, updated_at: new Date().toISOString() }).eq("id", true);
              if (done(error, "Payment details saved.")) setPayHow(null);
            }}>Save payment details</Button>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <h3 className="font-semibold">Fixed packages</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {d.packages.length === 0 && <li className="text-muted-foreground">No fixed packages yet.</li>}
            {d.packages.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className={p.active ? "" : "text-muted-foreground line-through"}>{p.name} · {kes(p.amount)} per term</span>
                <Button variant="ghost" size="sm" onClick={async () => { const { error } = await supabase.from("school_packages").update({ active: !p.active }).eq("id", p.id); done(error, p.active ? "Package retired." : "Package restored."); }}>{p.active ? "Retire" : "Restore"}</Button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1"><Label htmlFor="pkg-name">Package name</Label><Input id="pkg-name" value={pkg.name} onChange={(e) => setPkg({ ...pkg, name: e.target.value })} /></div>
            <div className="w-28"><Label htmlFor="pkg-amount">KES</Label><Input id="pkg-amount" type="number" min={0} value={pkg.amount} onChange={(e) => setPkg({ ...pkg, amount: e.target.value })} /></div>
            <Button size="sm" disabled={!pkg.name.trim() || pkg.amount === ""} onClick={async () => { const { error } = await supabase.from("school_packages").insert({ name: pkg.name.trim(), amount: Number(pkg.amount) }); if (done(error, "Package added.")) setPkg({ name: "", amount: "" }); }}>Add</Button>
          </div>
        </div>
      </section>

      <section className="space-y-2 print:hidden" aria-label="School management subscriptions">
        <h3 className="text-base font-semibold">Schools</h3>
        <ul className="space-y-2">
          {listed.map((s) => {
            const sub = subOf(s.id); const c = countOf(s.id); const f = fee(s.id, sub); const state = managementState(sub, today);
            const owed = outstanding(activeInvoices.filter((i) => i.school_id === s.id), d.payments);
            return (
              <li key={s.id} className="rounded-xl border bg-card p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 font-semibold">{s.name}</p>
                  <Badge variant={state === "active" ? "default" : state === "none" ? "outline" : "secondary"}>{STATE_LABELS[state]}</Badge>
                </div>
                <p className="mt-1 text-muted-foreground">{c.learners} active learners · {c.teachers} active teachers · {sub?.plan === "package" ? "Fixed package" : "Per learner and teacher"}{sub && sub.discount_percent > 0 ? ` · ${sub.discount_percent}% discount` : ""}</p>
                <p className="mt-1">Fee this term <span className="font-semibold">{kes(f.total)}</span> · Expires {day(sub?.expires_on ?? null)} · Balance <span className="font-semibold">{kes(owed)}</span></p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => openManage(s)}>{sub ? "Manage subscription" : "Set up subscription"}</Button>
                  <Button size="sm" onClick={() => { setInv({ label: `Term ${Math.min(3, Math.floor(new Date().getMonth() / 4) + 1)} ${new Date().getFullYear()}`, start: sub?.starts_on ?? "", end: sub?.expires_on ?? "", due: addDays(today, 14) }); setInvoicing(s); }}>Create invoice</Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <InvoicesPanel system="School Management Subscription" invoices={d.invoices.map(managementInvoiceRow)} payments={d.payments} schoolName={name} canEdit
        onPay={async (invoice, p) => done((await supabase.from("school_payments").insert({ invoice_id: invoice.id, school_id: invoice.school_id, ...p })).error, "Payment confirmed.")}
        onVoid={async (invoice) => { done((await supabase.from("school_invoices").update({ status: "void" }).eq("id", invoice.id)).error, "Invoice cancelled."); }}
        onReverse={async (p) => { done((await supabase.from("school_payments").update({ status: "reversed" }).eq("id", p.id)).error, "Payment reversed."); }} />

      <Dialog open={!!managing} onOpenChange={(o) => !o && setManaging(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>School management subscription</DialogTitle><DialogDescription>{managing?.name}</DialogDescription></DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Charged by</Label>
                <Select value={form.plan} onValueChange={(v) => setForm({ ...form, plan: v as ManageForm["plan"] })}>
                  <SelectTrigger aria-label="Charged by"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="per_head">Learners and teachers</SelectItem><SelectItem value="package">Fixed package</SelectItem></SelectContent>
                </Select>
              </div>
              {form.plan === "package" ? (
                <div>
                  <Label>Package</Label>
                  <Select value={form.package_id} onValueChange={(v) => setForm({ ...form, package_id: v })}>
                    <SelectTrigger aria-label="Package"><SelectValue placeholder="Choose package" /></SelectTrigger>
                    <SelectContent>{d.packages.filter((p) => p.active || p.id === form.package_id).map((p) => <SelectItem key={p.id} value={p.id}>{p.name} · {kes(p.amount)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div><Label htmlFor="m-lr">Learner rate</Label><Input id="m-lr" type="number" min={0} placeholder={String(defaults.learner)} value={form.learner_rate} onChange={(e) => setForm({ ...form, learner_rate: e.target.value })} /></div>
                  <div><Label htmlFor="m-tr">Teacher rate</Label><Input id="m-tr" type="number" min={0} placeholder={String(defaults.teacher)} value={form.teacher_rate} onChange={(e) => setForm({ ...form, teacher_rate: e.target.value })} /></div>
                </div>
              )}
              <div><Label htmlFor="m-disc">Discount (%)</Label><Input id="m-disc" type="number" min={0} max={100} value={form.discount_percent} onChange={(e) => setForm({ ...form, discount_percent: e.target.value })} /></div>
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as ManageForm["status"] })}>
                  <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="suspended">Suspended</SelectItem></SelectContent>
                </Select>
              </div>
              <div><Label htmlFor="m-start">Starts</Label><Input id="m-start" type="date" value={form.starts_on} onChange={(e) => setForm({ ...form, starts_on: e.target.value })} /></div>
              <div><Label htmlFor="m-end">Expires</Label><Input id="m-end" type="date" value={form.expires_on} onChange={(e) => setForm({ ...form, expires_on: e.target.value })} /></div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, expires_on: addDays(form.expires_on || today, 30) })}>Extend 30 days</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, status: "active", starts_on: today, expires_on: addDays(today, 120) })}>Renew for a term</Button>
              </div>
              <div className="sm:col-span-2"><Label htmlFor="m-notes">Notes</Label><Textarea id="m-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
              {form.status === "suspended" && <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-2 text-sm sm:col-span-2">Suspending closes this school's pages for its staff until you set it back to Active. Records are kept.</p>}
              {preview && <p className="text-sm sm:col-span-2">Fee this term: <span className="font-semibold">{kes(preview.total)}</span>{preview.discount > 0 ? ` (after ${kes(preview.discount)} discount)` : ""}</p>}
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setManaging(null)}>Cancel</Button><Button disabled={busy} onClick={saveManage}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!invoicing} onOpenChange={(o) => !o && setInvoicing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create school management invoice</DialogTitle><DialogDescription>{invoicing ? `${invoicing.name}: ${kes(fee(invoicing.id, subOf(invoicing.id)).total)} from today's active learners and teachers.` : ""}</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Label htmlFor="i-label">Billing period</Label><Input id="i-label" value={inv.label} onChange={(e) => setInv({ ...inv, label: e.target.value })} /></div>
            <div><Label htmlFor="i-start">From</Label><Input id="i-start" type="date" value={inv.start} onChange={(e) => setInv({ ...inv, start: e.target.value })} /></div>
            <div><Label htmlFor="i-end">To</Label><Input id="i-end" type="date" value={inv.end} onChange={(e) => setInv({ ...inv, end: e.target.value })} /></div>
            <div><Label htmlFor="i-due">Due date</Label><Input id="i-due" type="date" value={inv.due} onChange={(e) => setInv({ ...inv, due: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setInvoicing(null)}>Cancel</Button><Button disabled={busy || !inv.label.trim()} onClick={createInvoice}>Create invoice</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function Tile({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>;
}
