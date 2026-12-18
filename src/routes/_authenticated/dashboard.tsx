import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  GraduationCap,
  Users,
  School,
  Layers,
  UserPlus,
  ClipboardList,
  FileText,
  ArrowUpRight,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, ROLE_LABELS } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { canViewBilling } from "@/lib/billing";
import { MySchoolBilling } from "@/components/billing/my-school-billing";
import workshop from "@/assets/hero/workshop.jpg";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: brandTitle("Dashboard") },
      {
        name: "description",
        content:
          "View school enrolment, staffing, recent activity and reports awaiting approval.",
      },
      { property: "og:title", content: brandTitle("Dashboard") },
      {
        property: "og:description",
        content:
          "View school enrolment, staffing, recent activity and reports awaiting approval.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { school, roles, isSystemAdmin, schools, loading } = useSchool();
  const sid = school?.id;

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["stats", sid],
    enabled: !!sid,
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");

      const c = (t: "learners" | "teachers" | "classes") =>
        supabase.from(t).select("id", { count: "exact", head: true }).eq("school_id", sid);

      const [l, t, k, r, ll, an] = await Promise.all([
        c("learners"),
        c("teachers"),
        c("classes"),
        supabase
          .from("report_cards")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid)
          .eq("status", "submitted"),
        supabase
          .from("learner_links")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid)
          .eq("status", "pending"),
        supabase
          .from("announcements")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid)
          .in("status", ["draft", "scheduled"]),
      ]);

      for (const result of [l, t, k, r, ll, an]) {
        if (result.error) throw result.error;
      }

      return {
        learners: l.count ?? 0,
        teachers: t.count ?? 0,
        classes: k.count ?? 0,
        reports: r.count ?? 0,
        learnerLinks: ll.count ?? 0,
        drafts: an.count ?? 0,
      };
    },
  });

  const { data: activity } = useQuery({
    queryKey: ["activity", sid],
    enabled: !!sid,
    queryFn: async () => {
      const { data } = await supabase
        .from("audit_log")
        .select("*")
        .eq("school_id", sid!)
        .order("created_at", { ascending: false })
        .limit(8);

      return data ?? [];
    },
  });

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading your workspace...</p>
      </div>
    );
  }

  if (!school) {
    return (
      <>
        <PageHeader
          title={`Welcome to ${BRAND.product}`}
          subtitle="You're not linked to a school yet."
        />
        <EmptyState>
          Register your school to get started, or ask your school administrator
          to give you access.
          <div className="mt-4">
            <Button asChild>
              <Link to="/schools">Register a school</Link>
            </Button>
          </div>
        </EmptyState>
      </>
    );
  }

  const cards = [
    {
      label: "Learners",
      value: stats?.learners,
      icon: GraduationCap,
      description: "Registered learners",
    },
    {
      label: "Teachers",
      value: stats?.teachers,
      icon: Users,
      description: "School teaching staff",
    },
    {
      label: "Classes & streams",
      value: stats?.classes,
      icon: Layers,
      description: "Organised learning groups",
    },
    {
      label: "Reports awaiting approval",
      value: stats?.reports,
      icon: FileText,
      description: "Submitted report cards",
    },
    {
      label: "Learner link requests",
      value: stats?.learnerLinks,
      icon: GraduationCap,
      description: "Requests awaiting review",
    },
    {
      label: "Announcements awaiting approval",
      value: stats?.drafts,
      icon: FileText,
      description: "Draft and scheduled notices",
    },
    ...(isSystemAdmin
      ? [
          {
            label: "Registered schools",
            value: schools.length,
            icon: School,
            description: "Schools on the platform",
          },
        ]
      : []),
  ];

  const quickActions = [
    {
      label: "Register learner",
      description: "Add a learner to your school",
      icon: UserPlus,
      to: "/learners" as const,
    },
    {
      label: "Add teacher",
      description: "Manage teaching staff",
      icon: Users,
      to: "/teachers" as const,
    },
    {
      label: "Attendance",
      description: "Open attendance records",
      icon: Layers,
      to: "/attendance" as const,
    },
    {
      label: "Report cards",
      description: "View learner reports",
      icon: FileText,
      to: "/reports" as const,
    },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        title={school.name}
        subtitle={`Code ${school.school_code} · ${roles
          .map((r) => ROLE_LABELS[r])
          .join(", ") ||
          (isSystemAdmin ? "System Administrator" : "")}`}
        action={
          <Badge
            variant={school.status === "active" ? "default" : "secondary"}
            className="capitalize"
          >
            {school.status}
          </Badge>
        }
      />

      {/* Welcome section */}
      <section
        className="relative isolate overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-lg"
        aria-label="Welcome to your school workspace"
      >
        <div className="absolute inset-0 -z-10">
          <img
            src={workshop}
            alt=""
            className="h-full w-full object-cover opacity-20"
            width={1600}
            height={912}
            decoding="async"
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-primary via-primary/95 to-primary/65" />
        </div>

        <div className="grid items-center gap-6 p-6 sm:p-8 lg:grid-cols-[1fr_auto] lg:p-10">
          <div className="max-w-2xl">
            <Badge
              variant="secondary"
              className="mb-4 border-white/20 bg-white/10 text-white"
            >
              School management workspace
            </Badge>

            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
              Your school, connected.
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-primary-foreground/80 sm:text-base">
              Manage your school operations, support teaching and learning,
              and keep important records organised in one place.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                asChild
                variant="secondary"
                className="font-semibold"
              >
                <Link to="/learners">
                  Manage learners
                  <ArrowUpRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                <Link to="/attendance">View attendance</Link>
              </Button>
            </div>
          </div>

          <div className="hidden h-28 w-28 items-center justify-center rounded-2xl border border-white/20 bg-white/10 lg:flex">
            <School className="h-14 w-14 text-white" />
          </div>
        </div>
      </section>

      {/* Pending school notice */}
      {school.status === "pending" && (
        <div className="flex items-start gap-3 rounded-xl border border-warning bg-warning/10 p-4 text-sm">
          <School
            className="mt-0.5 h-5 w-5 shrink-0 text-warning"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">School approval pending</p>
            <p className="mt-1 text-muted-foreground">
              This school is awaiting approval by a system administrator.
              You can add records once it is approved.
            </p>
          </div>
        </div>
      )}

      {/* Billing */}
      {canViewBilling(roles, isSystemAdmin) && (
        <MySchoolBilling school={school} />
      )}

      {/* Statistics */}
      <section aria-label="School overview">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              Overview
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight">
              School at a glance
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A summary of your school's records and activities.
            </p>
          </div>

          <Badge variant="outline" className="rounded-full">
            Live school records
          </Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card, index) => (
            <article
              key={card.label}
              className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-muted-foreground">
                    {card.label}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {card.description}
                  </p>
                </div>

                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    index % 2 === 0
                      ? "bg-primary/10 text-primary"
                      : "bg-accent/20 text-accent-foreground"
                  }`}
                >
                  <card.icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </div>

              <div className="mt-6">
                <p className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                  {statsLoading && card.value === undefined
                    ? "..."
                    : card.value ?? "–"}
                </p>
              </div>

              <div
                className={`absolute inset-x-0 bottom-0 h-1 ${
                  index % 2 === 0 ? "bg-primary" : "bg-accent"
                }`}
              />
            </article>
          ))}
        </div>
      </section>

      {/* Quick actions and recent activity */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Shortcuts
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight">
                Quick actions
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Get started with common school tasks.
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {quickActions.map((action) => (
              <Button
                key={action.label}
                asChild
                variant="outline"
                className="h-auto min-h-[76px] justify-start whitespace-normal rounded-xl px-4 py-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5"
              >
                <Link to={action.to}>
                  <action.icon className="mr-3 h-5 w-5 shrink-0 text-primary" />
                  <span className="flex min-w-0 flex-col items-start">
                    <span className="font-semibold">{action.label}</span>
                    <span className="mt-1 text-xs font-normal text-muted-foreground">
                      {action.description}
                    </span>
                  </span>
                </Link>
              </Button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                Audit trail
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight">
                Recent activity
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Latest recorded changes for this school.
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/20 text-accent-foreground">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>

          {activity && activity.length > 0 ? (
            <ul className="mt-5 divide-y">
              {activity.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-col gap-2 py-4 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <ClipboardList
                        className="h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </div>

                    <span className="min-w-0 break-words font-medium capitalize">
                      {a.action} · {a.entity}
                    </span>
                  </div>

                  <time
                    className="shrink-0 pl-12 text-xs text-muted-foreground sm:pl-0"
                    dateTime={a.created_at}
                  >
                    {new Date(a.created_at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed p-6 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">No recent activity</p>
              <p className="mt-1 text-xs text-muted-foreground">
                School activity will appear here when changes are recorded.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}