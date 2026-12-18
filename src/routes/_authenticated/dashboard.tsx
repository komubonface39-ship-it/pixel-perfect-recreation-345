
import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  GraduationCap, Users, School, CalendarCheck, FileText,
  UserPlus, ClipboardList, CalendarDays, ArrowUpRight,
  BookOpen, Wallet, Sparkles, Presentation, ChartNoAxesCombined,
  LibraryBig, Trophy, Bell, ArrowRight, Activity,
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

      const [learners, teachers, classes, attendance, marks, activity, events] =
        await Promise.all([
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
        const attended = records.filter((r) => ["present", "late"].includes(r.status.toLowerCase())).length;

        return {
          day: day.toLocaleDateString("en", { weekday: "short" }),
          rate: records.length ? Math.round((attended / records.length) * 100) : null,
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
        if (!assessment || mark.score === null ||
          !Number.isFinite(mark.score) ||
          !Number.isFinite(assessment.max_score) ||
          assessment.max_score <= 0) continue;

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
        ["present", "late"].includes(r.status.toLowerCase()),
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
        <PageHeader title={`Welcome to ${BRAND.product}`} subtitle="You're not linked to a school yet." />
        <EmptyState>
          Register your school to get started.
          <div className="mt-4">
            <Button asChild><Link to="/schools">Register a school</Link></Button>
          </div>
        </EmptyState>
      </>
    );
  }

  const cards = [
    { label: "Total learners", value: data?.learners, icon: GraduationCap, color: "bg-blue-100 text-blue-700", link: "/learners" as const },
    { label: "Teachers", value: data?.teachers, icon: Users, color: "bg-amber-100 text-amber-700", link: "/teachers" as const },
    { label: "Classes", value: data?.classes, icon: School, color: "bg-emerald-100 text-emerald-700", link: "/classes" as const },
    { label: "Attendance", value: data?.attendanceRate == null ? "—" : `${data.attendanceRate}%`, icon: CalendarCheck, color: "bg-violet-100 text-violet-700", link: "/attendance" as const },
    { label: "Fees & billing", value: "View balance", icon: Wallet, color: "bg-rose-100 text-rose-700", link: "/billing" as const },
  ];

  const modules = [
    { title: "AI Curriculum Planner", description: "Curriculum designs and planning", icon: Sparkles, link: "/curriculum-planner" },
    { title: "AI Slide Generator", description: "Create learning presentations", icon: Presentation, link: "/ai-slides" },
    { title: "Online Assessments", description: "Set assessments and record marks", icon: ClipboardList, link: "/assessments" },
    { title: "Reports & Analytics", description: "View school performance", icon: ChartNoAxesCombined, link: "/analytics" },
    { title: "Finance & Fees", description: "Manage school billing", icon: Wallet, link: "/billing" },
    { title: "Parent Portal", description: "Family and learner access", icon: Users, link: "/parent-portal" },
    { title: "School Library", description: "Manage learning resources", icon: LibraryBig, link: "/library" },
    { title: "Sports & Activities", description: "Manage school activities", icon: Trophy, link: "/sports" },
  ];

  const quickActions = [
    { label: "Register learner", icon: UserPlus, link: "/learners" },
    { label: "Record attendance", icon: CalendarCheck, link: "/attendance" },
    { label: "Create assessment", icon: ClipboardList, link: "/assessments" },
    { label: "Generate lesson slides", icon: Presentation, link: "/ai-slides" },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={`${school.name} · ${roles.map((role) => ROLE_LABELS[role]).join(", ") || (isSystemAdmin ? "System Administrator" : "")}`}
        action={
          <Badge variant={school.status === "active" ? "default" : "secondary"} className="capitalize">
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
        <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Dashboard information could not be fully loaded: {error.message}
        </div>
      )}

      {/* Compact welcome banner */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-[#102b50] via-[#173f70] to-[#24618a] p-5 text-white shadow-lg sm:p-8">
        <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full border-[24px] border-white/5 sm:h-64 sm:w-64" />
        <div className="relative max-w-2xl">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300 sm:text-xs">
            Worshipper Edu · School workspace
          </p>
          <h2 className="mt-2 text-2xl font-bold leading-tight sm:mt-3 sm:text-3xl">
            Welcome back!
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100 sm:text-base">
            Manage your school, support teaching and learning, and follow your school's progress from one place.
          </p>
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
            <Button asChild size="sm" className="bg-amber-400 text-slate-950 hover:bg-amber-300">
              <Link to="/learners">Manage learners <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20">
              <Link to="/analytics">View reports</Link>
            </Button>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-blue-100 sm:mt-5">
            <School className="h-4 w-4 text-amber-300" />
            <span>{school.name}</span>
          </div>
        </div>
      </section>

      {/* Summary cards */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">School overview</h2>
          <span className="text-xs text-muted-foreground">Live records</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
          {cards.map((card) => (
            <Link
              key={card.label}
              to={card.link}
              className="group min-w-0 rounded-xl border bg-card p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md sm:p-4"
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-xs font-medium text-muted-foreground sm:text-sm">{card.label}</p>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.color}`}>
                  <card.icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 break-words text-xl font-bold sm:text-2xl">
                {isLoading ? "..." : card.value ?? "—"}
              </p>
              <p className="mt-1 text-[10px] text-primary sm:text-xs">Open module <ArrowUpRight className="inline h-3 w-3" /></p>
            </Link>
          ))}
        </div>
      </section>

      {/* Charts and quick actions */}
      <section className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="grid min-w-0 gap-4 lg:grid-cols-2 xl:grid-cols-1">
          <div className="min-w-0 rounded-xl border bg-card p-3 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Attendance overview</h2>
                <p className="mt-1 text-xs text-muted-foreground">Daily attendance · Last seven days</p>
              </div>
              <CalendarCheck className="h-5 w-5 text-primary" />
            </div>
            {data?.attendanceChart.some((item) => item.rate !== null) ? (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.attendanceChart}>
                    <defs>
                      <linearGradient id="attendanceFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip formatter={(value) => value == null ? "No records" : `${value}%`} />
                    <Area type="monotone" dataKey="rate" name="Attendance" stroke="#2563eb" strokeWidth={3} fill="url(#attendanceFill)" connectNulls={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-52 items-center justify-center rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
                Attendance records will appear here when available.
              </div>
            )}
          </div>

          <div className="min-w-0 rounded-xl border bg-card p-3 shadow-sm sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Academic performance</h2>
                <p className="mt-1 text-xs text-muted-foreground">Average assessment scores by learning area</p>
              </div>
              <BookOpen className="h-5 w-5 text-primary" />
            </div>
            {data?.performanceChart.length ? (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.performanceChart} layout="vertical" margin={{ left: 4, right: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.2} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                    <YAxis type="category" dataKey="subject" width={82} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value) => `${value}%`} labelFormatter={(_, payload) => payload?.[0]?.payload?.fullSubject ?? ""} />
                    <Bar dataKey="average" name="Average score" fill="#c49a42" radius={[0, 6, 6, 0]} barSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex h-52 items-center justify-center rounded-lg bg-muted/30 text-center text-sm text-muted-foreground">
                Academic performance will appear after assessment marks are recorded.
              </div>
            )}
          </div>
        </div>

        <aside className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <h2 className="font-semibold">Quick actions</h2>
              <p className="text-xs text-muted-foreground">Frequently used tools</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
            {quickActions.map((item) => (
              <Link key={item.label} to={item.link} className="flex items-center gap-3 rounded-lg border p-3 text-sm transition hover:border-primary hover:bg-muted/50">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="flex-1 font-medium">{item.label}</span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-amber-950">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Bell className="h-4 w-4" /> Stay informed
            </div>
            <p className="mt-1 text-xs">Check school notifications and important updates.</p>
            <Button asChild size="sm" variant="outline" className="mt-2 border-amber-300 bg-white text-amber-950 hover:bg-amber-100">
              <Link to="/notifications">View notifications</Link>
            </Button>
          </div>
        </aside>
      </section>

      {/* Recent activity and events */}
      <section className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 rounded-xl border bg-card p-3 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Recent activities</h2>
              <p className="mt-1 text-xs text-muted-foreground">Latest recorded changes</p>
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
                    <tr key={item.id} className="border-b last:border-0">
                      <td className="py-3 pr-4 font-medium capitalize">{item.action}</td>
                      <td className="py-3 pr-4 capitalize text-muted-foreground">{item.entity}</td>
                      <td className="whitespace-nowrap py-3 text-xs text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No recent activity recorded.</p>
          )}
        </div>

        <div className="rounded-xl border bg-card p-3 shadow-sm sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Upcoming events</h2>
              <p className="mt-1 text-xs text-muted-foreground">School sports and competitions</p>
            </div>
            <CalendarDays className="h-5 w-5 text-primary" />
          </div>
          {data?.events.length ? (
            <div className="space-y-3">
              {data.events.map((event) => (
                <div key={event.id} className="rounded-lg border p-3">
                  <p className="text-sm font-medium">{event.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {event.start_date ? new Date(`${event.start_date}T00:00:00`).toLocaleDateString() : "Date to be confirmed"}
                    {event.venue ? ` · ${event.venue}` : ""}
                  </p>
                  {event.level && <Badge variant="secondary" className="mt-2">{event.level}</Badge>}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-6 text-center">
              <CalendarDays className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">No upcoming events</p>
              <p className="mt-1 text-xs text-muted-foreground">Future school competitions will appear here.</p>
            </div>
          )}
        </div>
      </section>

      {/* Modules at a glance */}
      <section>
        <div className="mb-3">
          <h2 className="text-lg font-bold">Modules at a glance</h2>
          <p className="mt-1 text-xs text-muted-foreground">Your main school management and learning tools.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {modules.map((module) => (
            <Link key={module.title} to={module.link} className="group min-w-0 rounded-xl border bg-card p-3 shadow-sm transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-md sm:p-4">
              <div className="flex items-center justify-between gap-1">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <module.icon className="h-5 w-5" />
                </span>
                <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
              </div>
              <h3 className="mt-3 text-sm font-semibold">{module.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{module.description}</p>
            </Link>
          ))}
        </div>
      </section>

      {isSystemAdmin && (
        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold">Platform overview</h2>
              <p className="mt-1 text-xs text-muted-foreground">Schools registered on Worshipper Edu</p>
            </div>
            <School className="h-5 w-5 text-primary" />
          </div>
          <p className="mt-4 text-3xl font-bold">{schools.length}</p>
          <p className="text-xs text-muted-foreground">Registered schools</p>
        </section>
      )}
    </div>
  );
}
