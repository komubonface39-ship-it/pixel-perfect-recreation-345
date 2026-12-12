import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { School } from "@/lib/school-context";
import { STATE_LABELS, aiState, combinedForInfo, currentAiSubscription, invoiceBalance, invoiceToShow, kes, managementState, outstanding, paymentStatus, todayIso, type PaymentStatus, type SubscriptionState } from "@/lib/billing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PanelInvoice, PanelPayment } from "./invoices-panel";
import { aiInvoiceRow } from "./ai-billing";
import { managementInvoiceRow } from "./management-billing";
import { useAiBilling, useManagementBilling } from "./use-billing";

type Quote = {
  unavailable?: boolean; plan?: string; package_name?: string | null; learners?: number; teachers?: number;
  learner_rate?: number; teacher_rate?: number; subtotal?: number; discount_percent?: number; discount_amount?: number; total?: number; payment_instructions?: string;
};
type Line = {
  key: "management" | "ai"; title: string; amount: number | null; basis: string; state: SubscriptionState; status: PaymentStatus;
  renews: string | null; balance: number; invoice: PanelInvoice | null; payments: PanelPayment[];
};

const day = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Not set");

/**
 * Dashboard summary of what one school is charged. Render only for people allowed to see billing
 * (canViewBilling); the database refuses everyone else. The two subscriptions stay separate; the combined row is information only.
 */
export function MySchoolBilling({ school }: { school: School }) {
  const m = useManagementBilling(false);
  const a = useAiBilling();
  const quote = useQuery({
    queryKey: ["billing", "quote", school.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_school_billing_quote", { _school: school.id });
      if (error) throw new Error(error.message);
      return (data ?? {}) as Quote;
    },
  });
  const [open, setOpen] = useState<{ line: Line; mode: "invoice" | "pay" } | null>(null);

  if (m.isLoading || a.isLoading || quote.isLoading) return <section className="mb-6 rounded-xl border bg-card p-5 text-sm text-muted-foreground" aria-label="My School Billing">Loading billing…</section>;
  if (m.error || a.error || quote.error) return <section className="mb-6 rounded-xl border bg-card p-5 text-sm" aria-label="My School Billing">Billing could not be loaded. Please reload the page.</section>;

  const today = todayIso();
  const q = quote.data ?? {};
  const sub = m.data?.subscriptions.find((s) => s.school_id === school.id) ?? null;
  const mInvoices = (m.data?.invoices ?? []).filter((i) => i.school_id === school.id);
  const mPayments = (m.data?.payments ?? []).filter((p) => p.school_id === school.id);
  const ai = currentAiSubscription((a.data?.subscriptions ?? []).filter((s) => s.school_id === school.id));
  const aInvoices = (a.data?.invoices ?? []).filter((i) => i.school_id === school.id);
  const aPayments = (a.data?.payments ?? []).filter((p) => p.school_id === school.id);

  const mBasis = q.unavailable ? "A package has not been chosen for this school yet."
    : q.plan === "package" ? `Fixed package${q.package_name ? `: ${q.package_name}` : ""}`
    : `${q.learners ?? 0} active learners × ${kes(q.learner_rate ?? 0)} + ${q.teachers ?? 0} active teachers × ${kes(q.teacher_rate ?? 0)}`;
  const mShow = invoiceToShow(mInvoices, mPayments);
  const aShow = invoiceToShow(aInvoices, aPayments);
  const lines: Line[] = [
    {
      key: "management", title: "School Management Subscription", amount: q.unavailable ? null : Number(q.total ?? 0),
      basis: mBasis + (Number(q.discount_amount ?? 0) > 0 ? `, less ${q.discount_percent}% discount` : ""),
      state: managementState(sub, today), status: paymentStatus(mInvoices, mPayments), renews: sub?.expires_on ?? null,
      balance: outstanding(mInvoices, mPayments), invoice: mShow ? managementInvoiceRow(mShow) : null, payments: mPayments,
    },
    {
      key: "ai", title: "AI Planner Subscription", amount: ai ? Number(ai.price) : null,
      basis: ai ? `${ai.package_name} package · Term ${ai.term} ${ai.academic_year}` : "No AI package chosen. AI schemes, lesson plans and document reading are off.",
      state: aiState(ai, today), status: paymentStatus(aInvoices, aPayments), renews: ai?.expires_on ?? null,
      balance: outstanding(aInvoices, aPayments), invoice: aShow ? aiInvoiceRow(aShow) : null, payments: aPayments,
    },
  ];
  const [mLine, aLine] = lines as [Line, Line];
  const both = combinedForInfo({ amount: mLine.amount ?? 0, outstanding: mLine.balance }, { amount: aLine.amount ?? 0, outstanding: aLine.balance });
  const active = open?.line;
  const activeBalance = active?.invoice ? invoiceBalance(active.invoice, active.payments) : null;

  return (
    <section className="mb-6 rounded-xl border-2 border-primary/30 bg-card p-4 md:p-5" aria-labelledby="my-billing">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="my-billing" className="font-display text-xl font-bold">My School Billing</h2>
          <p className="text-sm text-muted-foreground">Charges per term for {school.name}. Shown only to the school administrator and head teachers.</p>
        </div>
        <Button asChild variant="outline" size="sm"><Link to="/billing">All invoices</Link></Button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {lines.map((l) => (
          <article key={l.key} className="min-w-0 rounded-lg border p-4" aria-label={l.title}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold">{l.title}</h3>
              <Badge variant={l.state === "active" ? "default" : "secondary"}>{STATE_LABELS[l.state]}</Badge>
            </div>
            <p className="mt-2 font-display text-2xl font-bold">{l.amount === null ? "Not set" : kes(l.amount)}<span className="ml-1 text-sm font-normal text-muted-foreground">per term</span></p>
            <p className="text-sm text-muted-foreground">{l.basis}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <div><dt className="text-muted-foreground">Payment status</dt><dd className="font-medium">{l.status}</dd></div>
              <div><dt className="text-muted-foreground">Next renewal</dt><dd className="font-medium">{day(l.renews)}</dd></div>
              <div className="col-span-2"><dt className="text-muted-foreground">Outstanding balance</dt><dd className="text-lg font-bold">{kes(l.balance)}</dd></div>
            </dl>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setOpen({ line: l, mode: "invoice" })}>View Invoice</Button>
              <Button size="sm" onClick={() => setOpen({ line: l, mode: "pay" })}>Pay Now</Button>
            </div>
          </article>
        ))}
      </div>

      <div className="mt-4 rounded-lg bg-muted/60 p-4 text-sm">
        <p className="font-semibold">Total amount payable</p>
        <dl className="mt-2 space-y-1">
          <div className="flex justify-between gap-3"><dt>School Management</dt><dd className="text-right">{mLine.amount === null ? "Not set" : kes(mLine.amount)} per term · {kes(mLine.balance)} outstanding</dd></div>
          <div className="flex justify-between gap-3"><dt>AI Planner</dt><dd className="text-right">{aLine.amount === null ? "Not set" : kes(aLine.amount)} per term · {kes(aLine.balance)} outstanding</dd></div>
          <div className="flex justify-between gap-3 border-t pt-2 font-bold"><dt>Combined</dt><dd className="text-right">{kes(both.amount)} per term · {kes(both.outstanding)} outstanding</dd></div>
        </dl>
        <p className="mt-2 text-xs text-muted-foreground">The combined figure is for information only. Each subscription has its own invoice and is paid separately.</p>
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {active && open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.mode === "invoice" ? "Invoice" : "Pay Now"}</DialogTitle>
                <DialogDescription>{active.title} · {school.name}</DialogDescription>
              </DialogHeader>
              {!active.invoice || !activeBalance ? (
                <p className="text-sm">No invoice has been issued for this subscription yet. {active.amount !== null ? `The current charge is ${kes(active.amount)} per term; ` : ""}you will see the invoice here once it is issued.</p>
              ) : (
                <div className="space-y-3 text-sm">
                  <p className="font-semibold">Invoice {active.invoice.invoice_no}</p>
                  <p className="text-muted-foreground">{active.invoice.description} · issued {day(active.invoice.created_at)} · due {day(active.invoice.due_on)}</p>
                  {open.mode === "invoice" && (
                    <dl className="divide-y rounded-lg border">
                      {active.invoice.lines.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt>{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}
                      <div className="flex justify-between gap-4 px-3 py-2 font-bold"><dt>Total</dt><dd>{kes(active.invoice.total)}</dd></div>
                      <div className="flex justify-between gap-4 px-3 py-2"><dt>Paid</dt><dd>{kes(activeBalance.paid)}</dd></div>
                      <div className="flex justify-between gap-4 px-3 py-2 font-bold"><dt>Balance</dt><dd>{kes(activeBalance.balance)} ({activeBalance.state})</dd></div>
                    </dl>
                  )}
                  {open.mode === "pay" && (activeBalance.balance > 0 ? (
                    <>
                      <p className="rounded-lg border p-3">Amount to pay: <span className="text-lg font-bold">{kes(activeBalance.balance)}</span><br />Payment reference: <span className="font-semibold">{active.invoice.invoice_no}</span></p>
                      <div>
                        <p className="font-semibold">How to pay</p>
                        <p>Pay by M-Pesa Send Money.</p>
                        <p className="whitespace-pre-line">{q.payment_instructions?.trim() || "The M-Pesa number has not been added yet. Please contact Worshipper Technologies for the number before sending money."}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">Pay this subscription on its own, quoting the invoice number. The balance updates here once Worshipper Technologies confirms the payment.</p>
                    </>
                  ) : <p>This invoice is fully paid. Nothing is owing on this subscription.</p>)}
                </div>
              )}
              <DialogFooter>
                {active.invoice && <Button asChild variant="outline"><Link to="/billing">Open in Billing to print</Link></Button>}
                <Button onClick={() => setOpen(null)}>Close</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
