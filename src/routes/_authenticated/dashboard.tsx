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
      {school.status === "pending" && (
        <div className="mb-6 rounded-xl border border-warning bg-warning/10 p-4 text-sm">
          This school is awaiting approval by a system administrator. You can add records once it's approved.
        </div>
      )}
      {canViewBilling(roles, isSystemAdmin) && <MySchoolBilling school={school} />}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border bg-card p-5">
            <c.icon className="h-5 w-5 text-primary" />
            <p className="mt-3 font-display text-3xl font-bold">{c.value ?? "–"}</p>
            <p className="text-sm text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Quick actions</h2>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button asChild variant="outline"><Link to="/learners"><UserPlus className="mr-2 h-4 w-4" />Register learner</Link></Button>
            <Button asChild variant="outline"><Link to="/teachers"><Users className="mr-2 h-4 w-4" />Add teacher</Link></Button>
            <Button asChild variant="outline"><Link to="/attendance"><Layers className="mr-2 h-4 w-4" />Attendance</Link></Button>
            <Button asChild variant="outline"><Link to="/reports"><FileText className="mr-2 h-4 w-4" />Report cards</Link></Button>
          </div>
        </section>
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-lg font-semibold">Recent activity</h2>
          {activity && activity.length > 0 ? (
            <ul className="mt-3 divide-y text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex justify-between py-2">
                  <span className="capitalize">{a.action} · {a.entity}</span>
                  <span className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">No activity yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
