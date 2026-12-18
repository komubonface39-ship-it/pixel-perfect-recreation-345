import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  GraduationCap,
  Users,
  School,
  CalendarCheck,
  FileText,
  UserPlus,
  ClipboardList,
  CalendarDays,
  ArrowUpRight,
  BookOpen,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, ROLE_LABELS } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { canViewBilling } from "@/lib/billing";
import { MySchoolBilling } from "@/components/billing/my-school-billing";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: brandTitle("Dashboard") },
      {
        name: "description",
        content: "School management dashboard and performance overview.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { school, roles, isSystemAdmin, schools, loading } = useSchool();
  const sid = school?.id;

  const { data, isLoading, error } = useQuery({
    queryKey: ["professional-dashboard", sid],
    enabled: !!sid,
    queryFn: async () => {
      if (!sid) throw new Error("Choose a school first.");

      const today = new Date();
      const dateKey = (date: Date) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, "0");
        const d = String(date.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
      };

      const todayKey = dateKey(today);
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      const startKey = dateKey(start);

      const [learners, teachers, classes, attendance, marks, activity, events] =
        await Promise.all([
          supabase
            .from("learners")
            .select("id", { count: "exact", head: true })
            .eq("school_id", sid),

          supabase
            .from("teachers")
            .select("id", { count: "exact", head: true })
            .eq("school_id", sid),

          supabase
            .from("classes")
            .select("id", { count: "exact", head: true })
            .eq("school_id", sid),

          supabase
            .from("attendance")
            .select("date,status,session")
            .eq("school_id", sid)
            .eq("session", "morning")
            .gte("date", startKey)
            .lte("date", todayKey),

          supabase
            .from("assessment_marks")
            .select(
              "score,assessments(title,max_score,subjects(name))",
            )
            .eq("school_id", sid)
            .not("score", "is", null)
            .limit(1000),

          supabase
            .from("audit_log")
            .select("id,action,entity,created_at")
            .eq("school_id", sid)
            .order("created_at", { ascending: false })
            .limit(7),

          supabase
            .from("competition_events")
            .select("id,name,start_date,end_date,venue,level")
            .eq("school_id", sid)
            .gte("start_date", todayKey)
            .order("start_date", { ascending: true })
            .limit(5),
        ]);

      for (const result of [
        learners,
        teachers,
        classes,
        attendance,
        marks,
        activity,
        events,
      ]) {
        if (result.error) throw result.error;
      }

      type AttendanceRow = {
        date: string;
        status: string;
      };

      type MarkRow = {
        score: number | null;
        assessments:
          | {
              title: string;
              max_score: number;
              subjects: { name: string } | null;
            }
          | null;
      };

      const attendanceRows =
        (attendance.data ?? []) as AttendanceRow[];

      const markRows =
        (marks.data ?? []) as unknown as MarkRow[];

      const attendanceChart = Array.from({ length: 7 }, (_, index) => {
        const day = new Date(start);
        day.setDate(start.getDate() + index);
        const key = dateKey(day);

        const records = attendanceRows.filter(
          (record) => record.date === key,
        );

        const attended = records.filter((record) =>
          ["present", "late"].includes(record.status.toLowerCase()),
        ).length;

        const absent = records.filter((record) =>
          record.status.toLowerCase() === "absent",
        ).length;

        const rate =
          records.length > 0
            ? Math.round((attended / records.length) * 100)
            : null;

        return {
          day: day.toLocaleDateString("en", { weekday: "short" }),
          rate,
          present: attended,
          absent,
        };
      });

      const subjectMap = new Map<
        string,
        { total: number; count: number }
      >();

      for (const mark of markRows) {
        const assessment = mark.assessments;

        if (
          !assessment ||
          mark.score === null ||
          !Number.isFinite(mark.score) ||
          !Number.isFinite(assessment.max_score) ||
          assessment.max_score <= 0
        ) {
          continue;
        }

        const subject =
          assessment.subjects?.name || "Other learning areas";

        const percentage =
          (mark.score / assessment.max_score) * 100;

        const existing = subjectMap.get(subject) ?? {
          total: 0,
          count: 0,
        };

        existing.total += percentage;
        existing.count += 1;
        subjectMap.set(subject, existing);
      }

      const performanceChart = Array.from(
        subjectMap.entries(),
      )
        .map(([subject, values]) => ({
          subject:
            subject.length > 13
              ? `${subject.slice(0, 12)}…`
              : subject,
          fullSubject: subject,
          average: Math.round(values.total / values.count),
        }))
        .sort((a, b) => b.average - a.average)
        .slice(0, 6);

      const todayRecords = attendanceRows.filter(
        (record) => record.date === todayKey,
      );

      const todayAttended = todayRecords.filter((record) =>
        ["present", "late"].includes(record.status.toLowerCase()),
      ).length;

      const attendanceRate =
        todayRecords.length > 0
          ? Math.round(
              (todayAttended / todayRecords.length) * 100,
            )
          : null;

      return {
        learners: learners.count ?? 0,
        teachers: teachers.count ?? 0,
        classes: classes.count ?? 0,
        attendanceRate,
        attendanceChart,
        performanceChart,
        activity: activity.data ?? [],
        events: events.data ?? [],
      };
    },
  });

  if (loading) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        Loading dashboard...
      </p>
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
          Register your school to get started.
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
      label: "Total learners",
      value: data?.learners,
      icon: GraduationCap,
      color: "bg-blue-500/10 text-blue-600",
      link: "/learners" as const,
    },
    {
      label: "Teachers",
      value: data?.teachers,
      icon: Users,
      color: "bg-amber-500/10 text-amber-600",
      link: "/teachers" as const,
    },
    {
      label: "Classes & streams",
      value: data?.classes,
      icon: School,
      color: "bg-emerald-500/10 text-emerald-600",
      link: "/classes" as const,
    },
    {
      label: "Today's attendance",
      value:
        data?.attendanceRate === null ||
        data?.attendanceRate === undefined
          ? "—"
          : `${data.attendanceRate}%`,
      icon: CalendarCheck,
      color: "bg-violet-500/10 text-violet-600",
      link: "/attendance" as const,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={`${school.name} · ${roles
          .map((role) => ROLE_LABELS[role])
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

      {school.status === "pending" && (
        <div className="rounded-xl border border-warning bg-warning/10 p-4 text-sm">
          This school is awaiting approval by a system administrator.
        </div>
      )}

      {canViewBilling(roles, isSystemAdmin) && (
        <MySchoolBilling school={school} />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
        >
          Dashboard information could not be fully loaded: {error.message}
        </div>
      )}

      {/* Statistics */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              School overview
            </p>
            <h2 className="mt-1 text-xl font-bold">
              Your school at a glance
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            Live records
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <Link
              key={card.label}
              to={card.link}
              className="group rounded-xl border bg-card p-5 shadow-sm transition-all hover:-translate-y-1 hover:shadow-md"
            >
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-muted-foreground">
                  {card.label}
                </p>
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.color}`}
                >
                  <card.icon className="h-5 w-5" />
                </span>
              </div>

              <p className="mt-5 text-3xl font-bold tracking-tight">
                {isLoading ? "..." : card.value ?? "—"}
              </p>

              <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                View details
                <ArrowUpRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Charts */}
      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Attendance overview</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Daily attendance rate · Last seven days
              </p>
            </div>
            <CalendarCheck className="h-5 w-5 text-primary" />
          </div>

          {data?.attendanceChart.some((item) => item.rate !== null) ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.attendanceChart}>
                  <defs>
                    <linearGradient
                      id="attendanceFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#2563eb"
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor="#2563eb"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    opacity={0.2}
                  />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value) => `${value}%`}
                  />
                  <Tooltip
                    formatter={(value) =>
                      value === null ? "No records" : `${value}%`
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    name="Attendance"
                    stroke="#2563eb"
                    strokeWidth={3}
                    fill="url(#attendanceFill)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
              Attendance records will appear here when available.
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">CBC performance</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Average recorded assessment scores by learning area
              </p>
            </div>
            <BookOpen className="h-5 w-5 text-primary" />
          </div>

          {data?.performanceChart.length ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.performanceChart}
                  layout="vertical"
                  margin={{ left: 8, right: 18 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    opacity={0.2}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11 }}
                    tickFormatter={(value) => `${value}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="subject"
                    width={95}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(value) => `${value}%`}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullSubject ?? ""
                    }
                  />
                  <Bar
                    dataKey="average"
                    name="Average score"
                    fill="#c49a42"
                    radius={[0, 6, 6, 0]}
                    barSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
              Academic performance will appear after assessment marks are recorded.
            </div>
          )}
        </div>
      </section>

      {/* Recent activity and events */}
      <section className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Recent school activity</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Latest recorded changes
              </p>
            </div>
            <ClipboardList className="h-5 w-5 text-primary" />
          </div>

          {data?.activity.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-3 pr-4">Activity</th>
                    <th className="py-3 pr-4">Record</th>
                    <th className="py-3">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.activity.map((item) => (
                    <tr
                      key={item.id}
                      className="border-b last:border-0"
                    >
                      <td className="py-3 pr-4 font-medium capitalize">
                        {item.action}
                      </td>
                      <td className="py-3 pr-4 capitalize text-muted-foreground">
                        {item.entity}
                      </td>
                      <td className="whitespace-nowrap py-3 text-xs text-muted-foreground">
                        {new Date(item.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              No recent activity recorded.
            </p>
          )}
        </div>

        <div className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Upcoming events</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                School sports and competitions
              </p>
            </div>
            <CalendarDays className="h-5 w-5 text-primary" />
          </div>

          {data?.events.length ? (
            <div className="space-y-3">
              {data.events.map((event) => (
                <div
                  key={event.id}
                  className="rounded-lg border p-3"
                >
                  <p className="font-medium text-sm">{event.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {event.start_date
                      ? new Date(
                          `${event.start_date}T00:00:00`,
                        ).toLocaleDateString()
                      : "Date to be confirmed"}
                    {event.venue ? ` · ${event.venue}` : ""}
                  </p>
                  {event.level && (
                    <Badge variant="secondary" className="mt-2">
                      {event.level}
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-6 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">
                No upcoming events
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Future school competitions will appear here.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Quick actions */}
      <section className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-4">
          <h2 className="font-semibold">Quick actions</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Frequently used school management tools
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Button asChild variant="outline" className="justify-start">
            <Link to="/learners">
              <UserPlus className="mr-2 h-4 w-4" />
              Register learner
            </Link>
          </Button>

          <Button asChild variant="outline" className="justify-start">
            <Link to="/teachers">
              <Users className="mr-2 h-4 w-4" />
              Add teacher
            </Link>
          </Button>

          <Button asChild variant="outline" className="justify-start">
            <Link to="/attendance">
              <CalendarCheck className="mr-2 h-4 w-4" />
              Record attendance
            </Link>
          </Button>

          <Button asChild variant="outline" className="justify-start">
            <Link to="/reports">
              <FileText className="mr-2 h-4 w-4" />
              Report cards
            </Link>
          </Button>
        </div>
      </section>

      {isSystemAdmin && (
        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Platform overview</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Schools registered on Worshipper Edu
              </p>
            </div>
            <School className="h-5 w-5 text-primary" />
          </div>
          <p className="mt-4 text-3xl font-bold">{schools.length}</p>
          <p className="text-xs text-muted-foreground">
            Registered schools
          </p>
        </section>
      )}
    </div>
  );
}