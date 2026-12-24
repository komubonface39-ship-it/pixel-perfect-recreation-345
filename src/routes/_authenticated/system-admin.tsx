
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  School,
  Users,
  GraduationCap,
  Activity,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";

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

      const { data: activity, error: activityError } =
        await supabase
          .from("audit_log")
          .select("id, action, entity, created_at, school_id")
          .order("created_at", { ascending: false })
          .limit(30);

      if (activityError) throw activityError;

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
        activity: activity ?? [],
      };
    },
  });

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
        <p className="font-semibold">Unable to load school information.</p>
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
              Central overview of registered schools.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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

              <Button
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  setSchoolId(school.id);
                  window.location.href = "/dashboard";
                }}
              >
                Open School
                <ArrowUpRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          ))}

          {schools.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">
              No registered schools found.
            </p>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Recent School Activities</h2>
          <p className="text-sm text-muted-foreground">
            Latest activity records available to the System Administrator.
          </p>
        </div>

        <div className="rounded-xl border bg-card">
          {data?.activity.length ? (
            <div className="divide-y">
              {data.activity.map((item) => {
                const schoolName =
                  schools.find((s) => s.id === item.school_id)?.name ??
                  "School not identified";

                return (
                  <div key={item.id} className="p-4">
                    <p className="font-medium">
                      {item.action} — {item.entity}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {schoolName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="p-4 text-sm text-muted-foreground">
              No activity records are available.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
