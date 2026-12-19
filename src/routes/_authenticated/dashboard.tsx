
import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  GraduationCap, Users, School, CalendarCheck, ClipboardList,
  UserPlus, ArrowUpRight, Wallet, Presentation,
  ChartNoAxesCombined, Trophy, Bell, CalendarDays,
  Activity, Layers, FileText, Coins, ShieldCheck, LayoutGrid,
} from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, PieChart, Pie, Cell,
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
      { name: "description", content: "Worshipper Edu dashboard." },
    ],
  }),
  component: Dashboard,
});

const COLORS = ["#16a34a", "#1685e8", "#eab308", "#ef4444"];

function Dashboard() {
  const {
    school,
    roles,
    isSystemAdmin,
    schools,
    loading,
  } = useSchool();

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
        supabase.from("learners")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid),

        supabase.from("teachers")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid),

        supabase.from("classes")
          .select("id", { count: "exact", head: true })
          .eq("school_id", sid),

        supabase.from("attendance")
          .select("date,status,session")
          .eq("school_id", sid)
          .eq("session", "morning")
          .gte("date", startKey)
          .lte("date", todayKey),

        supabase.from("assessment_marks")
          .select("score,assessments(title,max_score,subjects(name))")
          .eq("school_id", sid)
          .not("score", "is", null)
          .limit(1000),

        supabase.from("audit_log")
          .select("id,action,entity,created_at")
          .eq("school_id", sid)
          .order("created_at", { ascending: false })
          .limit(7),

        supabase.from("competition_events")
          .select("id,name,start_date,end_date,venue,level")
          .eq("school_id", sid)
          .gte("start_date", todayKey)
          .order("start_date", { ascending: true })
          .limit(5),
      ]);

      for (const result of [
        learners, teachers, classes, attendance, marks, activity, events,
      ]) {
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

      const subjectMap = new Map<
        string,
        { total: number; count: number }
      >();

      const scoreBands = [
        { name: "Exceeding (85–100%)", value: 0 },
        { name: "Meeting (70–84%)", value: 0 },
        { name: "Approaching (50–69%)", value: 0 },
        { name: "Below (0–49%)", value: 0 },
      ];

      let scoreTotal = 0;
      let scoreCount = 0;

      for (const mark of (marks.data ?? []) as unknown as MarkRow[]) {
        const assessment = mark.assessments;

        if (
          !assessment ||
          mark.score === null ||
          !Number.isFinite(mark.score) ||
          !Number.isFinite(assessment.max_score) ||
          assessment.max_score <= 0
        ) continue;

        const percentage = Math.max(
          0,
          Math.min(100, (mark.score / assessment.max_score) * 100),
        );

        scoreTotal += percentage;
        scoreCount += 1;

        const subject =
          assessment.subjects?.name || "Other learning areas";

        const current = subjectMap.get(subject) ??
          { total: 0, count: 0 };

        current.total += percentage;
        current.count += 1;
        subjectMap.set(subject, current);

        const bandIndex =
          percentage >= 85 ? 0 :
          percentage >= 70 ? 1 :
          percentage >= 50 ? 2 : 3;

        const band = scoreBands[bandIndex];
        if (band) band.value += 1;
      }

      const performanceChart = Array.from(subjectMap.entries())
        .map(([subject, values]) => ({
          subject: subject.length > 13
            ? `${subject.slice(0, 12)}…`
            : subject,
          fullSubject: subject,
          average: Math.round(values.total / values.count),
        }))
        .sort((a, b) => b.average - a.average)
        .slice(0, 6);

      const validAttendance = attendanceChart.filter(
        (item) => item.rate !== null,
      );

      const attendanceRate = validAttendance.length
        ? Math.round(
            validAttendance.reduce(
              (sum, item) => sum + (item.rate ?? 0),
              0,
            ) / validAttendance.length,
          )
        : null;

      return {
        learners: learners.count ?? 0,
        teachers: teachers.count ?? 0,
        classes: classes.count ?? 0,
        attendanceRate,
        attendanceChart,
        performanceChart,
        averageScore: scoreCount
          ? Math.round(scoreTotal / scoreCount)
          : null,
        scoreBands,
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

  // Identify the signed-in user's role.
  const welcomeRole = isSystemAdmin
    ? "System Administrator"
    : roles.includes("learner")
      ? "Learner"
      : roles.includes("parent")
        ? "Parent / Guardian"
        : roles.includes("headteacher")
          ? "Headteacher"
          : roles.includes("deputy_headteacher")
            ? "Deputy Headteacher"
            : roles.includes("school_admin")
              ? "Administrator"
              : roles.includes("class_teacher")
                ? "Class Teacher"
                : roles.includes("career_teacher")
                  ? "Career Guidance Teacher"
                  : roles.includes("sports_coordinator")
                    ? "Sports Coordinator"
                    : roles.includes("librarian")
                      ? "Librarian"
                      : roles.includes("teacher")
                        ? "Teacher"
                        : roles.includes("competition_official")
                          ? "Competition Official"
                          : "User";

  const roleLabel = roles
    .map((role) => ROLE_LABELS[role])
    .join(", ") ||
    (isSystemAdmin ? "System Administrator" : "School Administrator");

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
      label: "Total Learners",
      value: data?.learners,
      icon: GraduationCap,
      color: "bg-sky-100 text-sky-700",
      link: "/learners" as const,
      trend: "Registered learners",
    },
    {
      label: "Teachers",
      value: data?.teachers,
      icon: Users,
      color: "bg-purple-100 text-purple-700",
      link: "/teachers" as const,
      trend: "Teaching staff",
    },
    {
      label: "Classes",
      value: data?.classes,
      icon: School,
      color: "bg-amber-100 text-amber-700",
      link: "/classes" as const,
      trend: "School classes",
    },
    {
      label: "Attendance Rate",
      value: data?.attendanceRate == null
        ? "—"
        : `${data.attendanceRate}%`,
      icon: ShieldCheck,
      color: "bg-emerald-100 text-emerald-700",
      link: "/attendance" as const,
      trend: "Seven-day average",
    },
    {
      label: "Outstanding Fees",
      value: "View balance",
      icon: Coins,
      color: "bg-rose-100 text-rose-700",
      link: "/billing" as const,
      trend: "Open finance records",
    },
  ];

  const quickActions = [
    {
      label: "Register Learner",
      icon: UserPlus,
      link: "/learners",
      color: "bg-emerald-600 hover:bg-emerald-700",
    },
    {
      label: "Record Attendance",
      icon: CalendarCheck,
      link: "/attendance",
      color: "bg-blue-600 hover:bg-blue-700",
    },
    {
      label: "Create Assessment",
      icon: ClipboardList,
      link: "/assessments",
      color: "bg-violet-600 hover:bg-violet-700",
    },
    {
      label: "Generate Lesson Slides",
      icon: Presentation,
      link: "/ai-slides",
      color: "bg-orange-500 hover:bg-orange-600",
    },
  ];

  const modules = [
    {
      title: "AI Curriculum Planner",
      icon: Layers,
      link: "/curriculum-planner",
      color: "bg-sky-100 text-blue-700",
    },
    {
      title: "AI Slide Generator",
      icon: Presentation,
      link: "/ai-slides",
      color: "bg-purple-100 text-purple-700",
    },
    {
      title: "Online Assessments",
      icon: ClipboardList,
      link: "/assessments",
      color: "bg-emerald-100 text-emerald-700",
    },
    {
      title: "Reports & Analytics",
      icon: ChartNoAxesCombined,
      link: "/analytics",
      color: "bg-amber-100 text-amber-700",
    },
    {
      title: "Finance & Fees",
      icon: Wallet,
      link: "/billing",
      color: "bg-rose-100 text-rose-700",
    },
    {
      title: "Parent Portal",
      icon: Users,
      link: "/parent-portal",
      color: "bg-sky-100 text-blue-700",
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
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

      {/* Role-aware welcome banner */}
      <section className="relative isolate min-h-[190px] overflow-hidden rounded-2xl border bg-[#eef5ff] shadow-sm sm:min-h-[178px]">
        <div className="absolute inset-0 bg-gradient-to-r from-[#f4f8ff] via-[#f4f8ff]/95 to-transparent" />

        <div className="absolute inset-y-0 right-0 w-full sm:w-[58%]">
          <img
            src="https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1200&q=85"
            alt="Learners in a classroom"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#eef5ff] via-[#eef5ff]/70 to-transparent" />
        </div>

        <div className="relative z-10 flex min-h-[190px] items-center p-5 sm:min-h-[178px] sm:px-7 sm:py-6">
          <div className="max-w-xl">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
              Worshipper Edu
            </p>

            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-[#08264f] sm:text-3xl">
              Welcome, {welcomeRole}!{" "}
              <span aria-hidden="true">👋</span>
            </h2>

            <p className="mt-1 text-base font-semibold text-[#102b50] sm:text-lg">
              {school.name}
            </p>

            <p className="mt-2 text-xs font-medium text-slate-600 sm:text-sm">
              {roles.includes("learner")
                ? "Keep learning, discovering your strengths and working towards your dreams."
                : roles.includes("parent")
                  ? "Follow your child's learning journey and stay connected with the school."
                  : roles.includes("teacher") ||
                      roles.includes("class_teacher")
                    ? "Support learning, inspire learners and help every child grow."
                    : "Manage your school, support teaching and learning, and follow your school's progress."}
            </p>

            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-[#102b50]">
              <span className="rounded-full bg-white/85 px-3 py-1.5 shadow-sm">
                <CalendarDays className="mr-1 inline h-3.5 w-3.5" />
                {new Date().toLocaleDateString("en", {
                  month: "long",
                  year: "numeric",
                })}
              </span>

              <span className="rounded-full bg-white/85 px-3 py-1.5 shadow-sm">
                {welcomeRole}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Statistics */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
        {cards.map((card) => (
          <Link
            key={card.label}
            to={card.link}
            className="group flex min-h-[112px] min-w-0 items-start gap-3 rounded-xl border border-slate-100 bg-card p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-4"
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.color}`}>
              <card.icon className="h-5 w-5" />
            </span>

            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-muted-foreground sm:text-xs">
                {card.label}
              </p>
              <p className="mt-1 break-words text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                {isLoading ? "..." : card.value ?? "—"}
              </p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {card.trend}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {/* Charts and quick actions */}
      <section className="grid gap-4 xl:grid-cols-[1fr_1fr_285px]">
        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <CalendarCheck className="h-5 w-5 text-[#08264f]" />
            <div>
              <h2 className="font-bold text-[#08264f]">Attendance Overview</h2>
              <p className="text-xs text-muted-foreground">
                Daily attendance · Last seven days
              </p>
            </div>
          </div>

          {data?.attendanceChart.some((item) => item.rate !== null) ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.attendanceChart}
                  margin={{ top: 12, right: 5, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => value == null ? "No records" : `${value}%`} />
                  <Bar dataKey="rate" name="Attendance" fill="#1685e8" radius={[6, 6, 0, 0]} barSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
              Attendance records will appear here when available.
            </div>
          )}
        </div>

        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <ChartNoAxesCombined className="h-5 w-5 text-[#08264f]" />
            <div>
              <h2 className="font-bold text-[#08264f]">Academic Performance</h2>
              <p className="text-xs text-muted-foreground">
                Recorded assessment results
              </p>
            </div>
          </div>

          {data?.averageScore !== null && data?.averageScore !== undefined ? (
            <>
              <div className="relative h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: "Average score", value: data.averageScore },
                        { name: "Remaining", value: 100 - data.averageScore },
                      ]}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="68%"
                      outerRadius="88%"
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      <Cell fill="#16a34a" />
                      <Cell fill="#e5e7eb" />
                    </Pie>
                    <Tooltip formatter={(value) => `${value}%`} />
                  </PieChart>
                </ResponsiveContainer>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-extrabold text-[#08264f]">
                    {data.averageScore}%
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Average Score
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {data.scoreBands.map((band, index) => {
                  const total = data.scoreBands.reduce(
                    (sum, item) => sum + item.value,
                    0,
                  );
                  const percentage = total
                    ? Math.round((band.value / total) * 100)
                    : 0;

                  return (
                    <div key={band.name} className="flex items-center gap-2 text-xs">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: COLORS[index] }}
                      />
                      <span className="min-w-0 flex-1 text-muted-foreground">
                        {band.name}
                      </span>
                      <span className="font-bold tabular-nums">
                        {percentage}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex h-56 items-center justify-center rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
              Academic performance will appear after assessment marks are recorded.
            </div>
          )}
        </div>

        <aside className="rounded-xl border bg-sky-50/70 p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-700" />
            <div>
              <h2 className="font-bold text-[#08264f]">Quick Actions</h2>
              <p className="text-xs text-muted-foreground">
                Frequently used tools
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {quickActions.map((item) => (
              <Link
                key={item.label}
                to={item.link}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 ${item.color}`}
              >
                <item.icon className="h-5 w-5 shrink-0" />
                <span className="flex-1">{item.label}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0" />
              </Link>
            ))}
          </div>

          <div className="mt-4 rounded-lg border border-sky-100 bg-white p-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#08264f]">
              <Bell className="h-4 w-4" />
              Stay informed
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Check important school updates.
            </p>
            <Button asChild size="sm" variant="outline" className="mt-2 w-full">
              <Link to="/notifications">View notifications</Link>
            </Button>
          </div>
        </aside>
      </section>

      {/* Recent activity and modules */}
      <section className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#08264f]" />
              <div>
                <h2 className="font-bold text-[#08264f]">Recent Activities</h2>
                <p className="text-xs text-muted-foreground">
                  Latest recorded changes
                </p>
              </div>
            </div>
            <Link to="/analytics" className="text-xs font-semibold text-blue-700 hover:underline">
              View all
            </Link>
          </div>

          {data?.activity.length ? (
            <div className="divide-y">
              {data.activity.slice(0, 5).map((item, index) => (
                <div key={item.id} className="flex items-center gap-3 py-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    index % 4 === 0 ? "bg-emerald-100 text-emerald-700" :
                    index % 4 === 1 ? "bg-purple-100 text-purple-700" :
                    index % 4 === 2 ? "bg-sky-100 text-sky-700" :
                    "bg-orange-100 text-orange-700"
                  }`}>
                    {index % 4 === 0 ? <CalendarCheck className="h-4 w-4" /> :
                     index % 4 === 1 ? <ClipboardList className="h-4 w-4" /> :
                     index % 4 === 2 ? <Users className="h-4 w-4" /> :
                     <FileText className="h-4 w-4" />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium capitalize">
                      {item.action}
                    </p>
                    <p className="truncate text-xs text-muted-foreground capitalize">
                      {item.entity}
                    </p>
                  </div>

                  <span className="shrink-0 text-[10px] text-muted-foreground">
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

        <div className="min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-[#08264f]" />
            <div>
              <h2 className="font-bold text-[#08264f]">Modules at a Glance</h2>
              <p className="text-xs text-muted-foreground">
                Your main school management and learning tools
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {modules.map((module) => (
              <Link
                key={module.title}
                to={module.link}
                className="group flex min-h-[105px] min-w-0 flex-col items-center justify-center rounded-xl border border-transparent p-3 text-center transition hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-sm sm:min-h-[120px]"
              >
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${module.color}`}>
                  <module.icon className="h-6 w-6" />
                </span>
                <h3 className="mt-2 text-xs font-bold text-[#102b50] sm:text-sm">
                  {module.title}
                </h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Upcoming events */}
      <section className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#08264f]" />
          <div>
            <h2 className="font-bold text-[#08264f]">Upcoming School Events</h2>
            <p className="text-xs text-muted-foreground">
              Sports and competitions
            </p>
          </div>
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
          <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
            No upcoming events recorded.
          </p>
        )}
      </section>

      {isSystemAdmin && (
        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <School className="h-5 w-5 text-primary" />
            <div>
              <h2 className="font-semibold">Platform Overview</h2>
              <p className="text-xs text-muted-foreground">
                Schools registered on Worshipper Edu
              </p>
            </div>
          </div>
          <p className="mt-4 text-3xl font-bold">{schools.length}</p>
          <p className="text-xs text-muted-foreground">Registered schools</p>
        </section>
      )}
    </div>
  );
}
