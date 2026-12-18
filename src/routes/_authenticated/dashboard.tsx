
import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  GraduationCap, Users, School, CalendarCheck, UserPlus,
  ClipboardList, CalendarDays, ArrowUpRight, BookOpen,
  Wallet, Sparkles, Presentation, ChartNoAxesCombined,
  LibraryBig, Trophy, Bell, ArrowRight, Activity,
  TrendingUp, TrendingDown, Clock3, LayoutGrid,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, CartesianGrid,
  XAxis, YAxis, Tooltip, BarChart, Bar,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, ROLE_LABELS } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: brandTitle("Dashboard") },
      { name: "description", content: "Worshipper Edu school dashboard." },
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
      const dateKey = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

      const todayKey = dateKey(today);
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      const startKey = dateKey(start);

      const [
        learners,
        teachers,
        classes,
        attendance,
        marks,
        activity,
        events,
      ] = await Promise.all([
        supabase.from("learners").select("id", { count: "exact", head: true }).eq("school_id", sid),
        supabase.from("teachers").select("id", { count: "exact", head: true }).eq("school_id", sid),
        supabase.from("classes").select("id", { count: "exact", head: true }).eq("school_id", sid),
        supabase.from("attendance").select("date,status,session").eq("school_id", sid).eq("session", "morning").gte("date", startKey).lte("date", todayKey),
        supabase.from("assessment_marks").select("score,assessments(title,max_score,subjects(name))").eq("school_id", sid).not("score", "is", null).limit(1000),
        supabase.from("audit_log").select("id,action,entity,created_at").eq("school_id", sid).order("created_at", { ascending: false }).limit(7),
        supabase.from("competition_events").select("id,name,start_date,end_date,venue,level").eq("school_id", sid).gte("start_date", todayKey).order("start_date", { ascending: true }).limit(5),
      ]);

      for (const result of [learners, teachers, classes, attendance, marks, activity, events]) {
        if (result.error) throw result.error;
      }

      const attendanceRows = attendance.data ?? [];

      const attendanceChart = Array.from({ length: 7 }, (_, index) => {
        const day = new Date(start);
        day.setDate(start.getDate() + index);
        const key = dateKey(day);
        const records = attendanceRows.filter((r) => r.date === key);
        const attended = records.filter((r) =>
          ["present", "late"].includes(r.status.toLowerCase())
        ).length;

        return {
          day: day.toLocaleDateString("en", { weekday: "short" }),
          rate: records.length
            ? Math.round((attended / records.length) * 100)
            : null,
        };
      });

      type MarkRow = {
        score: number | null;
        assessments: {
          title: string;
          max_score: number;
          subjects: { name: string } | null;
        } | null;
      };

      const subjectMap = new Map<string, { total: number; count: number }>();

      for (const mark of (marks.data ?? []) as unknown as MarkRow[]) {
        const assessment = mark.assessments;

        if (
          !assessment ||
          mark.score === null ||
          !Number.isFinite(mark.score) ||
          !Number.isFinite(assessment.max_score) ||
          assessment.max_score <= 0
        ) continue;

        const subject = assessment.subjects?.name || "Other learning areas";
        const percentage = (mark.score / assessment.max_score) * 100;
        const current = subjectMap.get(subject) ?? { total: 0, count: 0 };

        current.total += percentage;
        current.count += 1;
        subjectMap.set(subject, current);
      }

      const performanceChart = Array.from(subjectMap.entries())
        .map(([subject, values]) => ({
          subject: subject.length > 13 ? `${subject.slice(0, 12)}…` : subject,
          fullSubject: subject,
          average: Math.round(values.total / values.count),
        }))
        .sort((a, b) => b.average - a.average)
        .slice(0, 6);

      const todayRecords = attendanceRows.filter((r) => r.date === todayKey);
      const todayAttended = todayRecords.filter((r) =>
        ["present", "late"].includes(r.status.toLowerCase())
      ).length;

      return {
        learners: learners.count ?? 0,
        teachers: teachers.count ?? 0,
        classes: classes.count ?? 0,
        attendanceRate: todayRecords.length
          ? Math.round((todayAttended / todayRecords.length) * 100)
          : null,
        attendanceChart,
        performanceChart,
        activity: activity.data ?? [],
        events: events.data ?? [],
      };
    },
  });

  if (loading) {
    return <p className="p-6 text-sm text-muted-foreground">Loading dashboard...</p>;
  }

  if (!school) {
    return (
      <>
        <PageHeader
          title="Welcome to Worshipper Edu"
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

  const roleLabel =
    roles.map((role) => ROLE_LABELS[role]).join(", ") ||
    (isSystemAdmin ? "System Administrator" : "School Administrator");

  const cards = [
    {
      label: "Total learners",
      value: data?.learners,
      icon: GraduationCap,
      color: "bg-sky-50 text-sky-700 border-sky-100",
      iconBg: "bg-sky-100",
      link: "/learners" as const,
    },
    {
      label: "Teachers",
      value: data?.teachers,
      icon: Users,
      color: "bg-violet-50 text-violet-700 border-violet-100",
      iconBg: "bg-violet-100",
      link: "/teachers" as const,
    },
    {
      label: "Classes",
      value: data?.classes,
      icon: School,
      color: "bg-amber-50 text-amber-700 border-amber-100",
      iconBg: "bg-amber-100",
      link: "/classes" as const,
    },
    {
      label: "Attendance rate",
      value: data?.attendanceRate == null ? "—" : `${data.attendanceRate}%`,
      icon: CalendarCheck,
      color: "bg-emerald-50 text-emerald-700 border-emerald-100",
      iconBg: "bg-emerald-100",
      link: "/attendance" as const,
    },
    {
      label: "Fees & billing",
      value: "View balance",
      icon: Wallet,
      color: "bg-rose-50 text-rose-700 border-rose-100",
      iconBg: "bg-rose-100",
      link: "/billing" as const,
    },
  ];

  const quickActions = [
    {
      label: "Register learner",
      icon: UserPlus,
      link: "/learners",
      color: "bg-emerald-600 hover:bg-emerald-700",
    },
    {
      label: "Record attendance",
      icon: CalendarCheck,
      link: "/attendance",
      color: "bg-blue-600 hover:bg-blue-700",
    },
    {
      label: "Create assessment",
      icon: ClipboardList,
      link: "/assessments",
      color: "bg-violet-600 hover:bg-violet-700",
    },
    {
      label: "Generate lesson slides",
      icon: Presentation,
      link: "/ai-slides",
      color: "bg-orange-500 hover:bg-orange-600",
    },
  ];

  const modules = [
    {
      title: "AI Curriculum Planner",
      description: "Curriculum designs and planning",
      icon: Sparkles,
      link: "/curriculum-planner",
      color: "bg-sky-50 text-sky-700",
    },
    {
      title: "AI Slide Generator",
      description: "Create learning presentations",
      icon: Presentation,
      link: "/ai-slides",
      color: "bg-violet-50 text-violet-700",
    },
    {
      title: "Online Assessments",
      description: "Set assessments and record marks",
      icon: ClipboardList,
      link: "/assessments",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      title: "Reports & Analytics",
      description: "View school performance",
      icon: ChartNoAxesCombined,
      link: "/analytics",
      color: "bg-amber-50 text-amber-700",
    },
    {
      title: "Finance & Fees",
      description: "Manage school billing",
      icon: Wallet,
      link: "/billing",
      color: "bg-rose-50 text-rose-700",
    },
    {
      title: "Parent Portal",
      description: "Family and learner access",
      icon: Users,
      link: "/parent-portal",
      color: "bg-sky-50 text-sky-700",
    },
    {
      title: "School Library",
      description: "Manage learning resources",
      icon: LibraryBig,
      link: "/library",
      color: "bg-indigo-50 text-indigo-700",
    },
    {
      title: "Sports & Activities",
      description: "Manage school activities",
      icon: Trophy,
      link: "/sports",
      color: "bg-orange-50 text-orange-700",
    },
  ];

  const averageAttendance = data?.attendanceChart.filter(
    (item) => item.rate !== null
  ) ?? [];

  return (
    <div className="space-y-5 sm:space-y-6">

      {/* Dashboard heading */}
      <PageHeader
        title="Dashboard"
        subtitle={`${school.name} · ${roleLabel}`}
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

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm"
        >
          Dashboard information could not be fully loaded: {error.message}
        </div>
      )}

      {/* Welcome banner */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-[#08264f] via-[#124778] to-[#24769a] text-white shadow-lg">
        <div className="absolute -right-12 -top-24 h-64 w-64 rounded-full border-[30px] border-white/10" />
        <div className="absolute -bottom-28 right-20 h-64 w-64 rounded-full border-[30px] border-white/10" />

        <div className="relative flex min-h-[190px] flex-col justify-center gap-5 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between lg:px-9">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">
              Worshipper Edu · School workspace
            </p>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
              Welcome, Administrator!
              <span className="ml-2 inline-block">👋</span>
            </h2>
            <p className="mt-2 text-base font-semibold text-blue-100 sm:text-lg">
              {school.name}
            </p>
            <p className="mt-2 text-sm text-blue-100/90">
              Manage your school, support teaching and learning, and follow your school's progress from one place.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                asChild
                className="bg-amber-400 font-semibold text-slate-950 hover:bg-amber-300"
              >
                <Link to="/learners">
                  Manage learners
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>

              <Button
                asChild
                variant="outline"
                className="border-white/40 bg-white/10 text-white hover:bg-white/20"
              >
                <Link to="/analytics">View reports</Link>
              </Button>
            </div>
          </div>

          <div className="hidden shrink-0 items-center justify-center lg:flex">
            <div className="flex h-36 w-36 items-center justify-center rounded-full border border-white/20 bg-white/10">
              <School className="h-20 w-20 text-amber-300" strokeWidth={1.3} />
            </div>
          </div>
        </div>
      </section>

      {/* Summary cards */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-foreground">School overview</h2>
            <p className="text-xs text-muted-foreground">Your school's key statistics</p>
          </div>
          <span className="text-xs text-muted-foreground">Live records</span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {cards.map((card) => (
            <Link
              key={card.label}
              to={card.link}
              className={`group min-w-0 rounded-xl border p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:p-4 ${card.color}`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold sm:text-sm">{card.label}</p>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${card.iconBg}`}>
                  <card.icon className="h-5 w-5" />
                </span>
              </div>

              <p className="mt-3 break-words text-2xl font-extrabold tracking-tight sm:text-3xl">
                {isLoading ? "..." : card.value ?? "—"}
              </p>

              <p className="mt-1 text-[10px] font-medium opacity-75 sm:text-xs">
                Open module <ArrowUpRight className="inline h-3 w-3" />
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Charts and quick actions */}
      <section className="grid min-w-0 gap-4 xl:grid-cols-[1.15fr_1.15fr_0.85fr]">

        {/* Attendance chart */}
        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Attendance overview</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Daily attendance · Last seven days
              </p>
            </div>
            <CalendarCheck className="h-5 w-5 text-primary" />
          </div>

          {averageAttendance.length > 0 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data?.attendanceChart ?? []}>
                  <defs>
                    <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1479e8" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#1479e8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                  <Tooltip formatter={(value) => value == null ? "No records" : `${value}%`} />
                  <Area
                    type="monotone"
                    dataKey="rate"
                    name="Attendance"
                    stroke="#1479e8"
                    strokeWidth={3}
                    fill="url(#attendanceFill)"
                    connectNulls={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg bg-muted/30 px-4 text-center text-sm text-muted-foreground">
              Attendance records will appear here when available.
            </div>
          )}
        </div>

        {/* Academic performance */}
        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Academic performance</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Average assessment scores by learning area
              </p>
            </div>
            <ChartNoAxesCombined className="h-5 w-5 text-primary" />
          </div>

          {data?.performanceChart.length ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.performanceChart}
                  layout="vertical"
                  margin={{ left: 4, right: 12 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.2} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="subject"
                    width={82}
                    tick={{ fontSize: 10 }}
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
                    barSize={16}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg bg-muted/30 px-4 text-center text-sm text-muted-foreground">
              Academic performance will appear after assessment marks are recorded.
            </div>
          )}
        </div>

        {/* Quick actions */}
        <aside className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <h2 className="font-bold text-foreground">Quick actions</h2>
              <p className="text-xs text-muted-foreground">Frequently used tools</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
            {quickActions.map((item) => (
              <Link
                key={item.label}
                to={item.link}
                className={`flex min-h-12 items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-white shadow-sm transition ${item.color}`}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                <span className="min-w-0 flex-1">{item.label}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </Link>
            ))}
          </div>

          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-amber-950">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Bell className="h-4 w-4" />
              Stay informed
            </div>
            <p className="mt-1 text-xs">
              Check school notifications and important updates.
            </p>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="mt-2 border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
            >
              <Link to="/notifications">View notifications</Link>
            </Button>
          </div>
        </aside>
      </section>

      {/* Recent activity and modules */}
      <section className="grid min-w-0 gap-4 xl:grid-cols-[1.05fr_1.35fr]">

        {/* Recent activities */}
        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Recent activities</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Latest recorded changes
              </p>
            </div>
            <ClipboardList className="h-5 w-5 text-primary" />
          </div>

          {data?.activity.length ? (
            <div className="divide-y">
              {data.activity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                    <Activity className="h-4 w-4" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold capitalize">
                      {item.action}
                    </p>
                    <p className="mt-1 text-xs capitalize text-muted-foreground">
                      {item.entity}
                    </p>
                  </div>

                  <span className="shrink-0 text-right text-[10px] text-muted-foreground sm:text-xs">
                    {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              No recent activity recorded.
            </p>
          )}
        </div>

        {/* Modules at a glance */}
        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-foreground">Modules at a glance</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Your main school management and learning tools
              </p>
            </div>
            <LayoutGrid className="h-5 w-5 text-primary" />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {modules.map((module) => (
              <Link
                key={module.title}
                to={module.link}
                className={`group flex min-w-0 flex-col items-center justify-center rounded-xl p-3 text-center transition hover:-translate-y-1 hover:shadow-md sm:p-4 ${module.color}`}
              >
                <module.icon className="h-8 w-8" />
                <h3 className="mt-2 text-xs font-bold leading-tight sm:text-sm">
                  {module.title}
                </h3>
                <p className="mt-1 hidden text-[10px] opacity-75 sm:block">
                  {module.description}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming events */}
      <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-foreground">Upcoming events</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              School sports and competitions
            </p>
          </div>
          <CalendarDays className="h-5 w-5 text-primary" />
        </div>

        {data?.events.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.events.map((event) => (
              <div key={event.id} className="rounded-lg border p-3">
                <p className="text-sm font-semibold">{event.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {event.start_date
                    ? new Date(`${event.start_date}T00:00:00`).toLocaleDateString()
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
            <p className="mt-3 text-sm font-semibold">No upcoming events</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Future school competitions will appear here.
            </p>
          </div>
        )}
      </section>

      {/* Platform overview */}
      {isSystemAdmin && (
        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold">Platform overview</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Schools registered on Worshipper Edu
              </p>
            </div>
            <School className="h-5 w-5 text-primary" />
          </div>
          <p className="mt-4 text-3xl font-extrabold">{schools.length}</p>
          <p className="text-xs text-muted-foreground">Registered schools</p>
        </section>
      )}
    </div>
  );
}
