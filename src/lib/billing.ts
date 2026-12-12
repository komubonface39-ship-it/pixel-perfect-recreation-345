/** Shared rules for the two billing systems. School management and AI Planner figures are never added together. */

export type AiCreditKind = "schemes" | "lesson_plans" | "uploads";
export const AI_KINDS: { kind: AiCreditKind; label: string }[] = [
  { kind: "schemes", label: "Schemes of work" },
  { kind: "lesson_plans", label: "Lesson plans" },
  { kind: "uploads", label: "Document uploads" },
];

export type SubscriptionState = "none" | "active" | "expired" | "suspended" | "upcoming";
export const STATE_LABELS: Record<SubscriptionState, string> = { none: "Not set up", active: "Active", expired: "Expired", suspended: "Suspended", upcoming: "Not started" };

export const kes = (n: number) => `KES ${Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const todayIso = (now = new Date()) => new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
const money = (n: number) => Math.round(n * 100) / 100;

/** School management fee for one period: active learners and teachers at their rates, or a fixed package, less the discount. */
export function managementAmount(i: { plan: "per_head" | "package"; learners: number; teachers: number; learnerRate: number; teacherRate: number; packageAmount?: number | null; discountPercent?: number | null }) {
  const subtotal = money(i.plan === "package" ? Number(i.packageAmount ?? 0) : i.learners * i.learnerRate + i.teachers * i.teacherRate);
  const pct = Math.min(100, Math.max(0, Number(i.discountPercent ?? 0)));
  const discount = money((subtotal * pct) / 100);
  return { subtotal, discount, total: money(subtotal - discount) };
}

export type PaymentLike = { invoice_id: string; amount: number; status: string };
export type InvoiceLike = { id: string; total: number; status: string };
/** Paid and outstanding amounts for one invoice; reversed payments and cancelled invoices count for nothing. */
export function invoiceBalance(invoice: InvoiceLike, payments: PaymentLike[]) {
  const paid = money(payments.filter((p) => p.invoice_id === invoice.id && p.status === "confirmed").reduce((s, p) => s + Number(p.amount), 0));
  const balance = invoice.status === "void" ? 0 : money(Math.max(0, Number(invoice.total) - paid));
  const state = invoice.status === "void" ? "Cancelled" : balance === 0 ? "Paid" : paid > 0 ? "Part paid" : "Unpaid";
  return { paid, balance, state } as const;
}
export const outstanding = (invoices: InvoiceLike[], payments: PaymentLike[]) => money(invoices.reduce((s, inv) => s + invoiceBalance(inv, payments).balance, 0));

/** Status of a school management subscription. Only an explicit suspension closes school pages; expiry is a warning. */
export function managementState(sub: { status: string; starts_on: string | null; expires_on: string | null } | null | undefined, today: string): SubscriptionState {
  if (!sub) return "none";
  if (sub.status === "suspended") return "suspended";
  if (sub.expires_on && sub.expires_on < today) return "expired";
  if (sub.starts_on && sub.starts_on > today) return "upcoming";
  return "active";
}

export type AiSubscriptionLike = {
  status: string; starts_on: string; expires_on: string; created_at?: string;
  schemes_quota: number; lesson_plans_quota: number; uploads_quota: number;
  schemes_used: number; lesson_plans_used: number; uploads_used: number;
};
/** The subscription AI work is charged to: the school's latest one that has not been replaced. */
export function currentAiSubscription<T extends AiSubscriptionLike>(subs: T[]): T | null {
  return [...subs].filter((s) => s.status !== "ended").sort((a, b) => b.expires_on.localeCompare(a.expires_on) || (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0] ?? null;
}
export function aiState(sub: AiSubscriptionLike | null | undefined, today: string): SubscriptionState {
  if (!sub) return "none";
  if (sub.status === "suspended") return "suspended";
  if (today > sub.expires_on) return "expired";
  if (today < sub.starts_on) return "upcoming";
  return "active";
}
export function aiRemaining(sub: AiSubscriptionLike, kind: AiCreditKind): number {
  return Math.max(0, sub[`${kind}_quota`] - sub[`${kind}_used`]);
}
/** Whether AI work of this kind may run today. Mirrors the database rule that actually enforces it. */
export function aiAllowed(sub: AiSubscriptionLike | null | undefined, kind: AiCreditKind, today: string): boolean {
  return !!sub && aiState(sub, today) === "active" && aiRemaining(sub, kind) > 0;
}

const BILLING_OPEN_PATHS = ["/dashboard", "/schools", "/billing"];
/** A suspended school management subscription closes school pages for its staff, except where they see what is owed. AI billing never closes pages. */
export function billingBlocked(pathname: string, managementSuspended: boolean, isSystemAdmin: boolean): boolean {
  if (isSystemAdmin || !managementSuspended) return false;
  return !BILLING_OPEN_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export const BILLING_VIEW_ROLES = ["school_admin", "headteacher", "deputy_headteacher"] as const;
/** Billing is confidential: only the System Administrator and a school's administrator or head teachers see it. The database enforces the same rule. */
export function canViewBilling(roles: readonly string[], isSystemAdmin: boolean): boolean {
  return isSystemAdmin || roles.some((r) => (BILLING_VIEW_ROLES as readonly string[]).includes(r));
}

export type PaymentStatus = "No invoice yet" | "Paid" | "Part paid" | "Unpaid";
/** Payment status of ONE subscription from its own invoices and payments; cancelled invoices are ignored. */
export function paymentStatus(invoices: InvoiceLike[], payments: PaymentLike[]): PaymentStatus {
  const live = invoices.filter((i) => i.status !== "void");
  if (live.length === 0) return "No invoice yet";
  const balances = live.map((i) => invoiceBalance(i, payments));
  if (balances.every((b) => b.balance === 0)) return "Paid";
  return balances.some((b) => b.paid > 0) ? "Part paid" : "Unpaid";
}
/** The invoice a school should look at first: the oldest one still owing, otherwise the newest. Expects newest-first input. */
export function invoiceToShow<T extends InvoiceLike>(invoices: T[], payments: PaymentLike[]): T | null {
  const live = invoices.filter((i) => i.status !== "void");
  return [...live].reverse().find((i) => invoiceBalance(i, payments).balance > 0) ?? live[0] ?? null;
}
/** Both subscriptions side by side. The combined figures are for information only; each system is still invoiced and paid on its own. */
export function combinedForInfo(management: { amount: number; outstanding: number }, ai: { amount: number; outstanding: number }) {
  return { amount: money(management.amount + ai.amount), outstanding: money(management.outstanding + ai.outstanding) };
}
