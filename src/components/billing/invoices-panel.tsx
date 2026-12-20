
import { useState } from "react";
import { Printer } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { invoiceBalance, kes, todayIso } from "@/lib/billing";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type PanelInvoice = {
  id: string;
  invoice_no: string;
  school_id: string;
  description: string;
  lines: [string, string][];
  total: number;
  status: string;
  due_on: string | null;
  created_at: string;
};

export type PanelPayment = {
  id: string;
  invoice_id: string;
  amount: number;
  method: string;
  reference: string;
  paid_on: string;
  status: string;
};

export type PaymentInput = {
  amount: number;
  method: string;
  reference: string;
  paid_on: string;
};

const METHODS = ["M-Pesa", "Bank transfer", "Cheque", "Cash"];

const day = (iso: string | null) =>
  iso
    ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

/** Invoices and payments for one billing system. */
export function InvoicesPanel(props: {
  system: string;
  billingType?: "school_management" | "ai_planner";
  invoices: PanelInvoice[];
  payments: PanelPayment[];
  schoolName: (id: string) => string;
  canEdit: boolean;
  onPay?: (invoice: PanelInvoice, payment: PaymentInput) => Promise<boolean>;
  onVoid?: (invoice: PanelInvoice) => void;
  onReverse?: (payment: PanelPayment) => void;
}) {
  const { invoices, payments, schoolName, canEdit } = props;

  const [paying, setPaying] = useState<PanelInvoice | null>(null);
  const [viewing, setViewing] = useState<PanelInvoice | null>(null);
  const [form, setForm] = useState<PaymentInput>({
    amount: 0,
    method: "M-Pesa",
    reference: "",
    paid_on: todayIso(),
  });
  const [busy, setBusy] = useState(false);

  const [mpesaInvoice, setMpesaInvoice] = useState<PanelInvoice | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [mpesaBusy, setMpesaBusy] = useState(false);
  const [mpesaMessage, setMpesaMessage] = useState("");

  function startPay(inv: PanelInvoice) {
    setForm({
      amount: invoiceBalance(inv, payments).balance,
      method: "M-Pesa",
      reference: "",
      paid_on: todayIso(),
    });
    setPaying(inv);
  }

  function startMpesa(inv: PanelInvoice) {
    setPhoneNumber("");
    setMpesaMessage("");
    setMpesaInvoice(inv);
  }

  async function initiateMpesa() {
    if (!mpesaInvoice || !props.billingType || mpesaBusy) return;

    setMpesaBusy(true);
    setMpesaMessage("");

    try {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session?.access_token) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      const response = await fetch("/api/payments/mpesa/stk-push", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({
          invoiceId: mpesaInvoice.id,
          billingType: props.billingType,
          phoneNumber,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Could not start M-Pesa payment.");
      }

      setMpesaMessage(
        "Payment request sent successfully. Check your phone and enter your M-Pesa PIN. Your invoice will update after Safaricom confirms the payment.",
      );
    } catch (error) {
      setMpesaMessage(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred. Please try again.",
      );
    } finally {
      setMpesaBusy(false);
    }
  }

  async function confirm() {
    if (!paying || !props.onPay || busy) return;

    setBusy(true);
    const ok = await props.onPay(paying, form);
    setBusy(false);

    if (ok) setPaying(null);
  }

  if (viewing) {
    const b = invoiceBalance(viewing, payments);
    const paid = payments.filter((p) => p.invoice_id === viewing.id);

    return (
      <section className="rounded-xl border bg-card p-4 md:p-6">
        <div className="mb-4 flex flex-wrap gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setViewing(null)}
          >
            Back to invoices
          </Button>
          <Button size="sm" onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Print or save as PDF
          </Button>
        </div>

        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
            <div>
              <p className="font-display text-xl font-bold">{BRAND.product}</p>
              <p className="text-muted-foreground">{BRAND.company}</p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold">
                INVOICE {viewing.invoice_no}
              </p>
              <p>{props.system}</p>
              <p className="text-muted-foreground">
                Issued {day(viewing.created_at)} · Due {day(viewing.due_on)}
              </p>
            </div>
          </div>

          <p>
            <span className="text-muted-foreground">Billed to:</span>{" "}
            <span className="font-semibold">
              {schoolName(viewing.school_id)}
            </span>
          </p>

          <p className="font-medium">{viewing.description}</p>

          <dl className="divide-y rounded-lg border">
            {viewing.lines.map(([k, v]) => (
              <div
                key={k}
                className="flex justify-between gap-4 px-3 py-2"
              >
                <dt>{k}</dt>
                <dd className="text-right font-medium">{v}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 px-3 py-2 font-bold">
              <dt>Total</dt>
              <dd>{kes(viewing.total)}</dd>
            </div>
            <div className="flex justify-between gap-4 px-3 py-2">
              <dt>Paid</dt>
              <dd>{kes(b.paid)}</dd>
            </div>
            <div className="flex justify-between gap-4 px-3 py-2 font-bold">
              <dt>Balance</dt>
              <dd>
                {kes(b.balance)} ({b.state})
              </dd>
            </div>
          </dl>

          {paid.length > 0 && (
            <div>
              <p className="mb-1 font-semibold">Payments</p>
              <ul className="space-y-1">
                {paid.map((p) => (
                  <li key={p.id}>
                    {day(p.paid_on)} · {kes(p.amount)} · {p.method}
                    {p.reference ? ` · ${p.reference}` : ""}
                    {p.status === "reversed" ? " · reversed" : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      className="space-y-3 print:hidden"
      aria-label={`${props.system} invoices`}
    >
      <h3 className="text-base font-semibold">Invoices and payments</h3>

      {invoices.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">
          No invoices yet.
        </p>
      ) : (
        <ul className="space-y-2">
          {invoices.map((inv) => {
            const b = invoiceBalance(inv, payments);
            const mine = payments.filter((p) => p.invoice_id === inv.id);

            return (
              <li
                key={inv.id}
                className="rounded-xl border bg-card p-3 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {inv.invoice_no} · {schoolName(inv.school_id)}
                    </p>
                    <p className="text-muted-foreground">
                      {inv.description} · issued {day(inv.created_at)}
                    </p>
                  </div>

                  <Badge
                    variant={
                      b.state === "Paid"
                        ? "default"
                        : b.state === "Cancelled"
                          ? "outline"
                          : "secondary"
                    }
                  >
                    {b.state}
                  </Badge>
                </div>

                <p className="mt-2">
                  Total {kes(inv.total)} · Paid {kes(b.paid)} ·{" "}
                  <span className="font-semibold">
                    Balance {kes(b.balance)}
                  </span>
                </p>

                {mine.length > 0 && (
                  <ul className="mt-2 space-y-1 border-t pt-2 text-xs text-muted-foreground">
                    {mine.map((p) => (
                      <li
                        key={p.id}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <span>
                          {day(p.paid_on)} · {kes(p.amount)} · {p.method}
                          {p.reference ? ` · ${p.reference}` : ""}
                          {p.status === "reversed" ? " · reversed" : ""}
                        </span>

                        {canEdit &&
                          p.status === "confirmed" &&
                          props.onReverse && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 px-2 text-xs"
                              onClick={() => props.onReverse?.(p)}
                            >
                              Reverse
                            </Button>
                          )}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setViewing(inv)}
                  >
                    View / print
                  </Button>

                  {canEdit && b.balance > 0 && (
                    <Button size="sm" onClick={() => startPay(inv)}>
                      Confirm payment
                    </Button>
                  )}

                  {!canEdit &&
                    props.billingType &&
                    b.balance > 0 &&
                    inv.status !== "void" && (
                      <Button
                        size="sm"
                        onClick={() => startMpesa(inv)}
                      >
                        Pay with M-Pesa
                      </Button>
                    )}

                  {canEdit &&
                    inv.status === "issued" &&
                    b.paid === 0 &&
                    props.onVoid && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => props.onVoid?.(inv)}
                      >
                        Cancel invoice
                      </Button>
                    )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={!!mpesaInvoice}
        onOpenChange={(open) => {
          if (!open && !mpesaBusy) {
            setMpesaInvoice(null);
            setMpesaMessage("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay with M-Pesa</DialogTitle>
            <DialogDescription>
              {mpesaInvoice
                ? `${mpesaInvoice.invoice_no} · Balance ${kes(
                    invoiceBalance(mpesaInvoice, payments).balance,
                  )}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div>
              <Label htmlFor="mpesa-phone">
                M-Pesa phone number
              </Label>
              <Input
                id="mpesa-phone"
                type="tel"
                placeholder="07XXXXXXXX or 2547XXXXXXXX"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                disabled={mpesaBusy || !!mpesaMessage}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Enter the phone number that should receive the M-Pesa prompt.
              </p>
            </div>

            {mpesaMessage && (
              <p className="rounded-md border p-3 text-sm">
                {mpesaMessage}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={mpesaBusy}
              onClick={() => {
                setMpesaInvoice(null);
                setMpesaMessage("");
              }}
            >
              Close
            </Button>

            {!mpesaMessage && (
              <Button
                disabled={
                  mpesaBusy ||
                  phoneNumber.replace(/\D/g, "").length < 10
                }
                onClick={initiateMpesa}
              >
                {mpesaBusy ? "Sending request..." : "Send M-Pesa prompt"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm payment</DialogTitle>
            <DialogDescription>
              {paying
                ? `${paying.invoice_no} · ${schoolName(paying.school_id)} · ${props.system}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="pay-amount">Amount received (KES)</Label>
              <Input
                id="pay-amount"
                type="number"
                min={0}
                step="0.01"
                value={form.amount || ""}
                onChange={(e) =>
                  setForm({ ...form, amount: Number(e.target.value) })
                }
              />
            </div>

            <div>
              <Label htmlFor="pay-date">Date paid</Label>
              <Input
                id="pay-date"
                type="date"
                value={form.paid_on}
                onChange={(e) =>
                  setForm({ ...form, paid_on: e.target.value })
                }
              />
            </div>

            <div>
              <Label>Method</Label>
              <Select
                value={form.method}
                onValueChange={(v) =>
                  setForm({ ...form, method: v })
                }
              >
                <SelectTrigger aria-label="Payment method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="pay-ref">Reference</Label>
              <Input
                id="pay-ref"
                value={form.reference}
                placeholder="e.g. M-Pesa code"
                onChange={(e) =>
                  setForm({ ...form, reference: e.target.value })
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPaying(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={busy || !(form.amount > 0) || !form.paid_on}
              onClick={confirm}
            >
              Confirm payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
