
import type { School } from "@/lib/school-context";
import {
  STATE_LABELS,
  aiState,
  currentAiSubscription,
  kes,
  managementState,
  outstanding,
  todayIso,
} from "@/lib/billing";
import { Badge } from "@/components/ui/badge";
import { InvoicesPanel } from "./invoices-panel";
import { AiUsageBars, aiInvoiceRow } from "./ai-billing";
import { managementInvoiceRow } from "./management-billing";
import { useAiBilling, useManagementBilling } from "./use-billing";

const day = (iso: string | null | undefined) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

/** A school's own view: two separate statements, never one combined balance. */
export function SchoolBilling({ school }: { school: School }) {
  const m = useManagementBilling(false);
  const a = useAiBilling();
  const today = todayIso();
  const name = () => school.name;

  const sub =
    m.data?.subscriptions.find((s) => s.school_id === school.id) ?? null;

  const mInvoices = (m.data?.invoices ?? []).filter(
    (i) => i.school_id === school.id,
  );

  const mState = managementState(sub, today);

  const ai = currentAiSubscription(
    (a.data?.subscriptions ?? []).filter(
      (s) => s.school_id === school.id,
    ),
  );

  const aInvoices = (a.data?.invoices ?? []).filter(
    (i) => i.school_id === school.id,
  );

  const aState = aiState(ai, today);

  return (
    <div className="space-y-8">
      <section className="space-y-3" aria-labelledby="sm-heading">
        <div className="rounded-xl border bg-card p-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="sm-heading" className="text-lg font-semibold">
              School Management Subscription
            </h2>
            <Badge variant={mState === "active" ? "default" : "secondary"}>
              {STATE_LABELS[mState]}
            </Badge>
          </div>

          <p className="mt-1 text-sm text-muted-foreground">
            Learners, staff, attendance, marks, reports, timetables and all
            other everyday school pages.
          </p>

          <p className="mt-2 text-sm">
            Expires {day(sub?.expires_on)} · Outstanding balance{" "}
            <span className="font-semibold">
              {kes(
                outstanding(
                  mInvoices.filter((i) => i.status !== "void"),
                  m.data?.payments ?? [],
                ),
              )}
            </span>
          </p>
        </div>

        <InvoicesPanel
          system="School Management Subscription"
          billingType="school_management"
          invoices={mInvoices.map(managementInvoiceRow)}
          payments={m.data?.payments ?? []}
          schoolName={name}
          canEdit={false}
        />
      </section>

      <section className="space-y-3" aria-labelledby="ai-heading">
        <div className="rounded-xl border bg-card p-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ai-heading" className="text-lg font-semibold">
              AI Curriculum Planner Subscription
            </h2>
            <Badge variant={aState === "active" ? "default" : "secondary"}>
              {STATE_LABELS[aState]}
            </Badge>
          </div>

          {ai ? (
            <>
              <p className="mt-1 text-sm text-muted-foreground">
                {ai.package_name} · Term {ai.term} {ai.academic_year} · expires{" "}
                {day(ai.expires_on)}
              </p>
              <AiUsageBars sub={ai} />
            </>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">
              No AI package yet. AI schemes, lesson plans and document reading
              are off; everything else works as usual.
            </p>
          )}

          <p className="mt-2 text-sm">
            Outstanding balance{" "}
            <span className="font-semibold">
              {kes(
                outstanding(
                  aInvoices.filter((i) => i.status !== "void"),
                  a.data?.payments ?? [],
                ),
              )}
            </span>
          </p>
        </div>

        <InvoicesPanel
          system="AI Curriculum Planner Subscription"
          billingType="ai_planner"
          invoices={aInvoices.map(aiInvoiceRow)}
          payments={a.data?.payments ?? []}
          schoolName={name}
          canEdit={false}
        />
      </section>
    </div>
  );
}
