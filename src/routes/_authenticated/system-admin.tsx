
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  School,
  Users,
  GraduationCap,
  Activity,
  ArrowUpRight,
  ShieldCheck,
  Filter,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { listPlatformAccounts } from "@/lib/platform-accounts.functions";
import { listSystemAuditEvents } from "@/lib/system-admin.functions";
import { getPlatformHealthSnapshot } from "@/lib/platform-health.functions";

export const Route = createFileRoute(
  "/_authenticated/system-admin"
)({
  head: () => ({
    meta: [
      { title: "System Administration | Worshipper Edu" },
      {
        name: "description",
        content: "Central school monitoring and administration.",
      },
    ],
  }),
  component: SystemAdmin,
});

function SystemAdmin() {
  const { isSystemAdmin, schools, loading, setSchoolId } = useSchool();

  const [selectedSchool, setSelectedSchool] = useState("all");
  const [selectedEntity, setSelectedEntity] = useState("all");
  const [selectedAction, setSelectedAction] = useState("all");
  const [auditPage, setAuditPage] = useState(1);
  const [accountPage, setAccountPage] = useState(1);
  const [accountSearch, setAccountSearch] = useState("");
  const loadAccounts = useServerFn(listPlatformAccounts);
  const loadAudit = useServerFn(listSystemAuditEvents);
  const loadPlatformHealth = useServerFn(getPlatformHealthSnapshot);
  const [selectedReportSchool, setSelectedReportSchool] =
    useState<string | null>(null);

  const reportQuery = useQuery({
    queryKey: ["system-school-report", selectedReportSchool],
    enabled: isSystemAdmin && !!selectedReportSchool,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        "get_system_school_report",
        { _school: selectedReportSchool! }
      );

      if (error) throw error;
      return data;
    },
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["system-admin-overview", schools.map((s) => s.id)],
    enabled: isSystemAdmin && schools.length > 0,
    queryFn: async () => {
      const schoolStats = await Promise.all(
        schools.map(async (school) => {
          const [learners, teachers, classes] = await Promise.all([
            supabase
              .from("learners")
              .select("id", { count: "exact", head: true })
              .eq("school_id", school.id),

            supabase
              .from("teachers")
              .select("id", { count: "exact", head: true })
              .eq("school_id", school.id),

            supabase
              .from("classes")
              .select("id", { count: "exact", head: true })
              .eq("school_id", school.id),
          ]);

          for (const result of [learners, teachers, classes]) {
            if (result.error) throw result.error;
          }

          return {
            id: school.id,
            name: school.name,
            status: school.status,
            learners: learners.count ?? 0,
            teachers: teachers.count ?? 0,
            classes: classes.count ?? 0,
          };
        })
      );

      const totals = schoolStats.reduce(
        (result, school) => ({
          learners: result.learners + school.learners,
          teachers: result.teachers + school.teachers,
          classes: result.classes + school.classes,
        }),
        { learners: 0, teachers: 0, classes: 0 }
      );

      return {
        schoolStats,
        totals,
      };
    },
  });

  const auditQuery = useQuery({
    queryKey: ["system-admin-audit", selectedSchool, selectedEntity, selectedAction, auditPage],
    enabled: isSystemAdmin,
    queryFn: () => loadAudit({
      data: {
        page: auditPage,
        pageSize: 25,
        schoolId: selectedSchool === "all" ? undefined : selectedSchool,
        entity: selectedEntity === "all" ? undefined : selectedEntity,
        action: selectedAction === "all" ? undefined : selectedAction,
      },
    }),
  });
  const platformHealthQuery = useQuery({
    queryKey: ["platform-health-snapshot"],
    enabled: isSystemAdmin,
    queryFn: () => loadPlatformHealth(),
    refetchInterval: 60_000,
  });
  const accountsQuery = useQuery({
    queryKey: ["platform-accounts", accountPage, accountSearch],
    enabled: isSystemAdmin,
    queryFn: () => loadAccounts({ data: { page: accountPage, pageSize: 20, search: accountSearch } }),
  });
  const accountRows = accountsQuery.data?.rows ?? [];
  const activities = auditQuery.data?.rows ?? [];
  const entityOptions = ["schools", "learners", "teachers", "classes", "school_subscriptions", "ai_subscriptions", "school_invoices", "ai_invoices"];
  const filteredActivities = activities;


  if (loading) {
    return <p className="p-6">Loading system administration...</p>;
  }

  if (!isSystemAdmin) {
    return (
      <EmptyState>
        Access denied. Only System Administrators can open this page.
      </EmptyState>
    );
  }

  if (isLoading) {
    return <p className="p-6">Loading school information...</p>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive p-4">
        <p className="font-semibold">
          Unable to load school information.
        </p>
        <p className="text-sm text-muted-foreground">
          {(error as Error).message}
        </p>
      </div>
    );
  }

  const totals = data?.totals ?? {
    learners: 0,
    teachers: 0,
    classes: 0,
  };

  const cards = [
    {
      title: "Registered Schools",
      value: schools.length,
      icon: School,
    },
    {
      title: "Total Learners",
      value: totals.learners,
      icon: GraduationCap,
    },
    {
      title: "Total Teachers",
      value: totals.teachers,
      icon: Users,
    },
    {
      title: "Total Classes",
      value: totals.classes,
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Administration"
        subtitle="Monitor schools, review activities and provide administrative support."
      />

      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-8 w-8 text-primary" />
          <div>
            <h2 className="font-semibold">
              System-wide School Oversight
            </h2>
            <p className="text-sm text-muted-foreground">
              Central overview of registered schools and their activities.
            </p>
          </div>
        </div>
      </div>

      <div id="overview-metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-xl border bg-card p-4"
            >
              <Icon className="mb-3 h-6 w-6 text-primary" />
              <p className="text-2xl font-bold">
                {card.value.toLocaleString()}
              </p>
              <p className="text-sm text-muted-foreground">
                {card.title}
              </p>
            </div>
          );
        })}
      </div>


      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Platform Command Centre</h2>
          <p className="text-sm text-muted-foreground">Central access to the platform's administrative workspaces.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { title: "School Registry", detail: "Review applications, school profiles and school status.", href: "/schools", action: "Open schools" },
            { title: "Users & Access", detail: "Search platform accounts and inspect their school-role assignments.", href: "#platform-users", action: "Open user directory" },
            { title: "Subscriptions & Billing", detail: "Manage school subscriptions and AI packages separately.", href: "/billing", action: "Open billing" },
            { title: "Platform Configuration", detail: "Review school grading, identity and official document settings.", href: "/settings", action: "Open settings" },
            { title: "Activity & Audit", detail: "Inspect recorded school activity and filter recent events.", href: "#school-activity-monitoring", action: "Review audit" },
            { title: "Platform Health", detail: "Check the availability of core data services used by this overview.", href: "#platform-health", action: "View health" },
            { title: "Support & Incidents", detail: "Open a school workspace to investigate a reported operational issue.", href: "#all-schools", action: "Find a school" },
            { title: "Administration Overview", detail: "Return to platform-wide school, learner and staff totals.", href: "#overview-metrics", action: "View overview" },
          ].map((item) => (
            <article key={item.title} className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-4">
              <div>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
              </div>
              <a className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={item.href}>{item.action} →</a>
            </article>
          ))}
        </div>
      </section>

      <section id="platform-users" className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Platform User Directory</h2>
          <p className="text-sm text-muted-foreground">Search registered accounts by profile name. Email, authentication timestamps and school-role assignments are retrieved securely on the server for this page only. This directory does not grant or revoke access.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            aria-label="Search accounts by profile name"
            className="w-full rounded-md border bg-background px-3 py-2 text-sm sm:max-w-md"
            placeholder="Search by person's name"
            value={accountSearch}
            onChange={(event) => { setAccountSearch(event.target.value); setAccountPage(1); }}
          />
          <Button type="button" variant="outline" onClick={() => { setAccountSearch(""); setAccountPage(1); }}>Clear search</Button>
        </div>
        {accountsQuery.error && <p className="rounded-lg border border-destructive p-3 text-sm text-destructive">{(accountsQuery.error as Error).message}</p>}
        <div className="divide-y rounded-xl border bg-card">
          {accountRows.map((account) => (
            <article key={account.id} className="space-y-2 p-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-semibold">{account.full_name || "Name not provided"}</h3>
                  <p className="break-all text-sm text-muted-foreground">{account.email ?? "Email unavailable"} · {account.id}</p>
                </div>
                <span className="text-xs text-muted-foreground">{account.emailConfirmedAt ? "Email confirmed" : "Email not confirmed / unavailable"}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {account.roles.length ? account.roles.map((role) => (
                  <span key={role.id} className="rounded-full bg-muted px-2 py-1 text-xs">
                    {role.role.replaceAll("_", " ")} · {role.school_name}
                  </span>
                )) : <span className="text-xs text-muted-foreground">No role assignment found</span>}
              </div>
              <p className="text-xs text-muted-foreground">
                Registered: {new Date(account.created_at).toLocaleDateString()} · Last sign-in: {account.lastSignInAt ? new Date(account.lastSignInAt).toLocaleString() : "No sign-in recorded"}
              </p>
            </article>
          ))}
          {!accountsQuery.isLoading && accountRows.length === 0 && <p className="p-4 text-sm text-muted-foreground">No accounts found for this search.</p>}
          {accountsQuery.isLoading && <p className="p-4 text-sm text-muted-foreground">Loading platform accounts...</p>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" size="sm" disabled={accountPage <= 1 || accountsQuery.isFetching} onClick={() => setAccountPage((page) => Math.max(1, page - 1))}>Previous</Button>
          <span className="text-xs text-muted-foreground">Page {accountPage} / {accountsQuery.data?.totalPages ?? 1} · {accountsQuery.data?.total ?? 0} accounts</span>
          <Button variant="outline" size="sm" disabled={accountPage >= (accountsQuery.data?.totalPages ?? 1) || accountsQuery.isFetching} onClick={() => setAccountPage((page) => page + 1)}>Next</Button>
        </div>
      </section>

      {/* ALL SCHOOLS */}
      <section id="all-schools" className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">All Schools</h2>
          <p className="text-sm text-muted-foreground">
            Select a school to open its administrative workspace.
          </p>
        </div>

        <div className="divide-y rounded-xl border bg-card">
          {(data?.schoolStats ?? []).map((school) => (
            <div
              key={school.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <h3 className="font-semibold">{school.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {school.learners} learners · {school.teachers} teachers ·{" "}
                  {school.classes} classes
                </p>
                <p className="mt-1 text-xs capitalize text-muted-foreground">
                  Status: {school.status}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setSelectedReportSchool(school.id)}
                >
                  View Report
                </Button>

                <Button
                  variant="outline"
                  onClick={() => {
                    setSchoolId(school.id);
                    window.location.href = "/dashboard";
                  }}
                >
                  Open School
                  <ArrowUpRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}

          {schools.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">
              No registered schools found.
            </p>
          )}
        </div>
      </section>

      {/* INDIVIDUAL SCHOOL REPORT */}
      {selectedReportSchool && (
        <section className="space-y-4 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Individual School Activity Report
              </h2>
              <p className="text-sm text-muted-foreground">
                {schools.find(
                  (s) => s.id === selectedReportSchool
                )?.name}
              </p>
            </div>

            <Button
              variant="outline"
              onClick={() => setSelectedReportSchool(null)}
            >
              Close Report
            </Button>
          </div>

          {reportQuery.isLoading && (
            <p>Loading school report...</p>
          )}

          {reportQuery.error && (
            <p className="text-sm text-destructive">
              {(reportQuery.error as Error).message}
            </p>
          )}

          {reportQuery.data && (
            <>
              <div className="rounded-lg bg-muted p-4">
                <p className="text-2xl font-bold">
                  {(reportQuery.data as any).total_recorded_activities?.toLocaleString()}
                </p>
                <p className="text-sm text-muted-foreground">
                  Total recorded historical activities
                </p>
              </div>

              <h3 className="font-semibold">Activity Breakdown</h3>

              <div className="divide-y rounded-lg border">
                {((reportQuery.data as any).activity_totals ?? []).map(
                  (item: any, index: number) => (
                    <div
                      key={index}
                      className="flex justify-between gap-3 p-3 text-sm"
                    >
                      <span className="capitalize">
                        {item.entity.replaceAll("_", " ")} · {item.action}
                      </span>
                      <strong>{item.total.toLocaleString()}</strong>
                    </div>
                  )
                )}
              </div>

              <h3 className="font-semibold">Latest 100 Activities</h3>

              <div className="divide-y rounded-lg border">
                {((reportQuery.data as any).recent_activity ?? []).map(
                  (item: any) => (
                    <div key={item.id} className="space-y-1 p-3">
                      <p className="text-sm font-medium capitalize">
                        {item.action} — {item.entity.replaceAll("_", " ")}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        User: {item.user_id ?? "System"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(item.created_at).toLocaleString()}
                      </p>
                    </div>
                  )
                )}
              </div>
            </>
          )}
        </section>
      )}

      {/* SCHOOL ACTIVITY MONITORING */}
      <section id="school-activity-monitoring" className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">
            School Activity Monitoring
          </h2>
          <p className="text-sm text-muted-foreground">
            Review recorded activities across all registered schools.
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 space-y-4">
          <div className="flex items-center gap-2 font-medium">
            <Filter className="h-4 w-4" />
            Activity Filters
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-sm font-medium">School</label>
              <select
                className="w-full rounded-md border bg-background p-2 text-sm"
                value={selectedSchool}
                onChange={(e) => { setSelectedSchool(e.target.value); setAuditPage(1); }}
              >
                <option value="all">All Schools</option>
                {schools.map((school) => (
                  <option key={school.id} value={school.id}>
                    {school.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">
                Activity Type
              </label>
              <select
                className="w-full rounded-md border bg-background p-2 text-sm"
                value={selectedEntity}
                onChange={(e) => { setSelectedEntity(e.target.value); setAuditPage(1); }}
              >
                <option value="all">All Activities</option>
                {entityOptions.map((entity) => (
                  <option key={entity} value={entity}>
                    {entity.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Action</label>
              <select
                className="w-full rounded-md border bg-background p-2 text-sm"
                value={selectedAction}
                onChange={(e) => { setSelectedAction(e.target.value); setAuditPage(1); }}
              >
                <option value="all">All Actions</option>
                <option value="insert">Created</option>
                <option value="update">Updated</option>
                <option value="delete">Deleted</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Showing {activities.length} of {auditQuery.data?.total ?? 0} matching records · Page {auditPage} of {auditQuery.data?.totalPages ?? 1}
            </p>

            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedSchool("all");
                setSelectedEntity("all");
                setSelectedAction("all");
                setAuditPage(1);
              }}
            >
              Clear Filters
            </Button>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          {filteredActivities.length > 0 ? (
            <div className="divide-y">
              {filteredActivities.map((item) => {
                return (
                  <div key={item.id} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold capitalize">
                        {item.action} — {item.entity.replaceAll("_", " ")}
                      </p>
                      <span className="rounded-full bg-muted px-2 py-1 text-xs capitalize">
                        {item.action}
                      </span>
                    </div>

                    <p className="text-sm font-medium">
                      {item.school_name}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      User: {item.user_name} {item.user_id ? `(${item.user_id})` : ""}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      Record ID: {item.entity_id ?? "Not recorded"}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">
              {auditQuery.isLoading ? "Loading audit records..." : "No activity records match the selected filters."}
            </p>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t p-3">
          <Button variant="outline" size="sm" disabled={auditPage <= 1 || auditQuery.isFetching} onClick={() => setAuditPage((page) => Math.max(1, page - 1))}>Previous</Button>
          <span className="text-xs text-muted-foreground">Page {auditPage} / {auditQuery.data?.totalPages ?? 1}</span>
          <Button variant="outline" size="sm" disabled={auditPage >= (auditQuery.data?.totalPages ?? 1) || auditQuery.isFetching} onClick={() => setAuditPage((page) => page + 1)}>Next</Button>
        </div>
      </section>

      <section id="platform-health" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Platform Health & Operational Telemetry</h2>
            <p className="text-sm text-muted-foreground">Aggregate operational records refresh every minute. Provider uptime and background jobs are not currently instrumented.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => platformHealthQuery.refetch()} disabled={platformHealthQuery.isFetching}>Refresh health</Button>
        </div>
        {platformHealthQuery.error && <p className="rounded-lg border border-destructive p-3 text-sm text-destructive">{(platformHealthQuery.error as Error).message}</p>}
        {platformHealthQuery.isLoading && <p className="text-sm text-muted-foreground">Loading operational telemetry...</p>}
        {platformHealthQuery.data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <article className="rounded-xl border bg-card p-4">
                <h3 className="font-semibold">Notification delivery</h3>
                <p className="mt-2 text-2xl font-bold">{platformHealthQuery.data.notifications.failed.toLocaleString()}</p>
                <p className="text-sm text-muted-foreground">Failed recipient deliveries</p>
                <p className="mt-2 text-xs text-muted-foreground">{platformHealthQuery.data.notifications.pending.toLocaleString()} pending · {platformHealthQuery.data.notifications.sent.toLocaleString()} sent</p>
                <p className="mt-2 text-xs text-muted-foreground">Latest record: {platformHealthQuery.data.notifications.latestActivityAt ? new Date(platformHealthQuery.data.notifications.latestActivityAt).toLocaleString() : "No records"}</p>
              </article>
              <article className="rounded-xl border bg-card p-4">
                <h3 className="font-semibold">Curriculum PDF extraction</h3>
                <p className="mt-2 text-2xl font-bold">{platformHealthQuery.data.curriculumDocuments.failed.toLocaleString()}</p>
                <p className="text-sm text-muted-foreground">Failed extractions</p>
                <p className="mt-2 text-xs text-muted-foreground">{platformHealthQuery.data.curriculumDocuments.processing.toLocaleString()} processing · {platformHealthQuery.data.curriculumDocuments.awaitingReview.toLocaleString()} awaiting review</p>
                <p className="mt-2 text-xs text-muted-foreground">Latest update: {platformHealthQuery.data.curriculumDocuments.latestActivityAt ? new Date(platformHealthQuery.data.curriculumDocuments.latestActivityAt).toLocaleString() : "No records"}</p>
              </article>
              <article className="rounded-xl border bg-card p-4">
                <h3 className="font-semibold">Monitoring coverage</h3>
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {Object.entries(platformHealthQuery.data.coverage).map(([name, status]) => <li key={name}><span className="font-medium capitalize text-foreground">{name.replaceAll(/([A-Z])/g, " $1").replaceAll("_", " ")}:</span> {status}</li>)}
                </ul>
              </article>
            </div>
            <p className="text-xs text-muted-foreground">Snapshot checked: {new Date(platformHealthQuery.data.checkedAt).toLocaleString()}. Counts are platform-wide. Sensitive recipient details and document error text are not displayed.</p>
          </>
        )}
      </section>

      <section id="support-centre" className="space-y-2 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Support & Incident Investigation</h2>
        <p className="text-sm text-muted-foreground">Select the affected school above and use its workspace and activity report to investigate. A central ticket queue, incident assignment and resolution history require a dedicated support workflow; this page does not currently create or track tickets.</p>
      </section>
    </div>
  );
}
