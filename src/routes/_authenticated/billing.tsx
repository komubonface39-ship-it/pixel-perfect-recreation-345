import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ManagementBilling } from "@/components/billing/management-billing";
import { AiBilling } from "@/components/billing/ai-billing";
import { SchoolBilling } from "@/components/billing/school-billing";

const description = "School management and AI Planner subscriptions, invoices and payments, kept separate.";
export const Route = createFileRoute("/_authenticated/billing")({
  head: () => ({ meta: [{ title: brandTitle("Billing") }, { name: "description", content: description }, { property: "og:title", content: brandTitle("Billing") }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Billing,
});

function Billing() {
  const { isSystemAdmin, schools, school, canManage, roles } = useSchool();
  const [tab, setTab] = useState("management");
  if (isSystemAdmin) {
    return (
      <>
        <div className="print:hidden"><PageHeader title="Billing" subtitle="Two separate systems. Their prices, invoices, payments and expiry dates never mix." /></div>
        <Tabs value={tab} onValueChange={setTab} className="print:hidden">
          <TabsList className="mb-6 h-auto flex-wrap justify-start">
            <TabsTrigger value="management">School Management Billing</TabsTrigger>
            <TabsTrigger value="ai">AI Planner Billing</TabsTrigger>
          </TabsList>
        </Tabs>
        {tab === "management" ? <ManagementBilling schools={schools} /> : <AiBilling schools={schools} />}
      </>
    );
  }
  const manager = canManage || roles.some((r) => ["school_admin", "headteacher", "deputy_headteacher"].includes(r));
  return (
    <>
      <div className="print:hidden"><PageHeader title="Billing" subtitle="Your school's subscriptions, invoices and payments." /></div>
      {school && manager ? <SchoolBilling school={school} /> : <EmptyState>Billing is shown to the school administrator and head teachers.</EmptyState>}
    </>
  );
}
