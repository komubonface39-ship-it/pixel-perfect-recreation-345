import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { GraduationCap, Users, School, Layers, UserPlus, ClipboardList, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, ROLE_LABELS } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { canViewBilling } from "@/lib/billing";
import { MySchoolBilling } from "@/components/billing/my-school-billing";
import workshop from "@/assets/hero/workshop.jpg";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: brandTitle("Dashboard") }, { name: "description", content: "View school enrolment, staffing, recent activity and reports awaiting approval." }, { property: "og:title", content: brandTitle("Dashboard") }, { property: "og:description", content: "View school enrolment, staffing, recent activity and reports awaiting approval." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { school, roles, isSystemAdmin, schools, loading } = useSchool();
  const sid = school?.id;

  const { data: stats } = useQuery({
    queryKey: ["stats", sid],
    enabled: !!sid,
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");
      const c = (t: "learners" | "teachers" | "classes") =>
        supabase.from(t).select("id", { count: "exact", head: true }).eq("school_id", sid);
      const [l, t, k, r, ll, an] = await Promise.all([
        c("learners"), c("teachers"), c("classes"),
        supabase.from("report_cards").select("id", { count: "exact", head: true }).eq("school_id", sid).eq("status", "submitted"),
        supabase.from("learner_links").select("id", { count: "exact", head: true }).eq("school_id", sid).eq("status", "pending"),
        supabase.from("announcements").select("id", { count: "exact", head: true }).eq("school_id", sid).in("status", ["draft", "scheduled"]),
      ]);
      for (const result of [l, t, k, r, ll, an]) if (result.error) throw result.error;
      return { learners: l.count ?? 0, teachers: t.count ?? 0, classes: k.count ?? 0, reports: r.count ?? 0, learnerLinks: ll.count ?? 0, drafts: an.count ?? 0 };
    },
  });

  const { data: activity } = useQuery({
    queryKey: ["activity", sid],
    enabled: !!sid,
    queryFn: async () => {
      const { data } = await supabase.from("audit_log").select("*").eq("school_id", sid!).order("created_at", { ascending: false }).limit(8);
      return data ?? [];
    },
  });

  if (loading) return <p className="text-muted-foreground">Loading…</p>;

  if (!school)
    return (
      <>
        <PageHeader title={`Welcome to ${BRAND.product}`} subtitle="You're not linked to a school yet." />
        <EmptyState>
          Register your school to get started, or ask your school administrator to give you access.
          <div className="mt-4"><Button asChild><Link to="/schools">Register a school</Link></Button></div>
        </EmptyState>
      </>
    );

  const cards = [
    { label: "Learners", value: stats?.learners, icon: GraduationCap },
    { label: "Teachers", value: stats?.teachers, icon: Users },
    { label: "Classes & streams", value: stats?.classes, icon: Layers },
    { label: "Reports awaiting approval", value: stats?.reports, icon: FileText },
    { label: "Learner link requests", value: stats?.learnerLinks, icon: GraduationCap },
    { label: "Announcements awaiting approval", value: stats?.drafts, icon: FileText },
    ...(isSystemAdmin ? [{ label: "Registered schools", value: schools.length, icon: School }] : []),
  ];

  return (
    <>
      <PageHeader
        title={school.name}
        subtitle={`Code ${school.school_code} · ${roles.map((r) => ROLE_LABELS[r]).join(", ") || (isSystemAdmin ? "System Administrator" : "")}`}
        action={<Badge variant={school.status === "active" ? "default" : "secondary"} className="capitalize">{school.status}</Badge>}
      />
      <section className="dashboard-welcome" aria-label="Welcome to your school workspace">
        <div className="dashboard-welcome-copy">
          <p>School day, in focus</p>
          <h2>Your school, connected.</h2>
          <span>Keep the people, records and everyday work of your school in view.</span>
        </div>
        <div className="dashboard-welcome-image">
          <img
            src={workshop}
            alt="Learners and teachers sharing ideas during a school workshop"
            width={1600}
            height={912}
            decoding="async"
            onError={(event) => { event.currentTarget.hidden = true; }}
          />
        </div>
      </section>
      {school.status === "pending" && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-warning bg-warning/10 p-4 text-sm">
          <School className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          This school is awaiting approval by a system administrator. You can add records once it's approved.
        </div>
      )}
      {canViewBilling(roles, isSystemAdmin) && <MySchoolBilling school={school} />}
      <section aria-label="School overview" className="mb-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Overview</p>
            <h2 className="mt-1 text-lg font-semibold">School at a glance</h2>
          </div>
          <p className="text-xs text-muted-foreground">Live counts from this school’s records</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((c, index) => (
            <article key={c.label} className="relative overflow-hidden rounded-xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium leading-snug text-muted-foreground">{c.label}</p>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${index % 2 === 0 ? "bg-primary/10 text-primary" : "bg-accent/25 text-accent-foreground"}`}>
                  <c.icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-4 font-display text-3xl font-bold tracking-tight text-foreground">{c.value ?? "–"}</p>
              <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-primary via-primary/60 to-accent" />
            </article>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Shortcuts</p>
              <h2 className="mt-1 text-lg font-semibold">Quick actions</h2>
              <p className="mt-1 text-sm text-muted-foreground">Jump into common school tasks.</p>
            </div>
            <div className="hidden h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary sm:grid">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal px-3 py-3 text-left">
              <Link to="/learners"><UserPlus className="mr-2 h-4 w-4 shrink-0" />Register learner</Link>
            </Button>
            <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal px-3 py-3 text-left">
              <Link to="/teachers"><Users className="mr-2 h-4 w-4 shrink-0" />Add teacher</Link>
            </Button>
            <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal px-3 py-3 text-left">
              <Link to="/attendance"><Layers className="mr-2 h-4 w-4 shrink-0" />Attendance</Link>
            </Button>
            <Button asChild variant="outline" className="h-auto min-h-12 justify-start whitespace-normal px-3 py-3 text-left">
              <Link to="/reports"><FileText className="mr-2 h-4 w-4 shrink-0" />Report cards</Link>
            </Button>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Audit trail</p>
              <h2 className="mt-1 text-lg font-semibold">Recent activity</h2>
              <p className="mt-1 text-sm text-muted-foreground">Latest recorded changes for this school.</p>
            </div>
            <div className="hidden h-10 w-10 place-items-center rounded-lg bg-accent/25 text-accent-foreground sm:grid">
              <ClipboardList className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
          {activity && activity.length > 0 ? (
            <ul className="mt-4 divide-y">
              {activity.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <span className="min-w-0 capitalize font-medium">{a.action} · {a.entity}</span>
                  <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.created_at}>
                    {new Date(a.created_at).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No activity yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
