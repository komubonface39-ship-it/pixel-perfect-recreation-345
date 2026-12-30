
import { BRAND } from "@/lib/brand";
import { BrandIdentity } from "@/components/brand-identity";
import {
  createFileRoute,
  redirect,
  Outlet,
  Link,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Backpack,
  BarChart3,
  Bell,
  BookOpen,
  Bus,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  ContactRound,
  CreditCard,
  Drama,
  FileText,
  GraduationCap,
  Grid3x3,
  HeartHandshake,
  KeyRound,
  Layers,
  LibraryBig,
  LogOut,
  Medal,
  Menu,
  School,
  Settings,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCog,
  Users,
  UsersRound,
  LayoutDashboard,
  Compass,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { checkSchoolOnboarding } from "@/lib/school-onboarding.functions";
import { ROLE_LABELS, SchoolProvider, useSchool } from "@/lib/school-context";
import { APPROVED_STAFF_ATTENDANCE_ROLES } from "@/lib/staff-attendance";
import { billingBlocked } from "@/lib/billing";
import { canAccessWorkspaceArea } from "@/lib/role-permissions";
import {
  decisionMessage,
  moduleBlocked,
  unseenDecisions,
} from "@/lib/school-application";
import {
  APPLICATIONS_KEY,
  useSchoolApplications,
} from "@/components/school-applications/use-applications";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";

function useTeacherLearnerWindow(schoolId?: string, enabled = false) {
  return useQuery({
    queryKey: ["teacher-learner-window", schoolId],
    enabled: Boolean(schoolId) && enabled,
    queryFn: async () => {
      if (!schoolId) return false;
      const { data, error } = await supabase
        .from("learner_registration_windows")
        .select("opens_at, closes_at")
        .eq("school_id", schoolId)
        .maybeSingle();
      if (error) throw error;
      const now = Date.now();
      return Boolean(data && now >= new Date(data.opens_at).getTime() && now < new Date(data.closes_at).getTime());
    },
    // Only teacher accounts need this live window check. A 15-second refresh
    // keeps access changes responsive without polling every signed-in role.
    refetchInterval: enabled ? 15_000 : false,
    staleTime: 10_000,
  });
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: () => (
    <SchoolProvider>
      <Shell />
    </SchoolProvider>
  ),
});

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "overview" },
  { to: "/schools", label: "Schools", icon: School, group: "schools" },
  { to: "/learners", label: "Learner Administration", icon: GraduationCap, group: "teaching" },
  { to: "/teachers", label: "Teachers", icon: Users, group: "school" },
  { to: "/classes", label: "Classes & Streams", icon: Layers, group: "school" },
  { to: "/academics", label: "Subjects & Terms", icon: BookOpen, group: "school" },
  { to: "/attendance", label: "Attendance", icon: CalendarCheck, group: "teaching" },
  { to: "/staff-attendance", label: "Staff Attendance", icon: CalendarCheck, group: "teaching", staffOnly: true },
  { to: "/staff-attendance-corrections", label: "Attendance Corrections", icon: CalendarCheck, group: "teaching", staffOnly: true },
  { to: "/staff-attendance-report", label: "Staff Attendance Report", icon: BarChart3, group: "teaching", staffManagerOnly: true },
  { to: "/attendance-report", label: "Attendance Report", icon: BarChart3, group: "teaching" },
  { to: "/assessments", label: "Assessments & Marks", icon: ClipboardList, group: "teaching" },
  { to: "/online-assessments", label: "Online Assessments", icon: ClipboardList, group: "teaching" },
  { to: "/reports", label: "Report Cards", icon: FileText, group: "teaching" },
  { to: "/end-term-reports", label: "End-Term Final Report", icon: FileText, group: "teaching" },
  { to: "/curriculum-planner", label: "Curriculum AI Planner", icon: Sparkles, group: "teaching", teacherOnly: true },
  { to: "/document-studio", label: "Document Studio", icon: FileText, group: "platform", adminOnly: true },
  { to: "/system-admin", label: "System Administration", icon: ShieldCheck, group: "platform", adminOnly: true },
  { to: "/staff-attendance-correction-review", label: "Attendance Correction Review", icon: ClipboardList, group: "teaching", staffManagerOrAdminOnly: true },
  { to: "/progress", label: "Progress Matrix", icon: Grid3x3, group: "teaching" },
  { to: "/timetable", label: "Timetable", icon: CalendarClock, group: "teaching" },
  { to: "/exam-timetable", label: "Examination Timetable", icon: CalendarDays, group: "teaching" },
  { to: "/career", label: "Career Guidance", icon: Compass, group: "life" },
  { to: "/sports", label: "Sports & Competitions", icon: Trophy, group: "life" },
  { to: "/talents", label: "Sports Talents", icon: Medal, group: "life" },
  { to: "/clubs", label: "Clubs & Societies", icon: Drama, group: "life" },
  { to: "/trips", label: "Trips & Visits", icon: Bus, group: "life" },
  { to: "/community-service", label: "Community Service", icon: HeartHandshake, group: "life" },
  { to: "/library", label: "Library", icon: LibraryBig, group: "life" },
  { to: "/parent-portal", label: "Parent Portal", icon: UsersRound, group: "family" },
  { to: "/parents", label: "Parents & Guardians", icon: ContactRound, group: "family" },
  { to: "/learner-portal", label: "Learner Portal", icon: Backpack, group: "family" },
  { to: "/learner-access", label: "Learner Access", icon: KeyRound, group: "family" },
  { to: "/notifications", label: "Notifications", icon: Bell, group: "family" },
  { to: "/analytics", label: "Reports & Analytics", icon: ChartNoAxesCombined, group: "insights" },
  { to: "/settings", label: "Settings", icon: Settings, group: "school" },
  { to: "/staff", label: "Staff Access", icon: UserCog, group: "school" },
  { to: "/billing", label: "Billing", icon: CreditCard, group: "school" },
  { to: "/finance", label: "Finance Management", icon: CreditCard, group: "school" },
] as const;

function isActivePath(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`);
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { isSystemAdmin, roles, school } = useSchool();
  const needsLearnerWindow = roles.some((role) => role === "teacher" || role === "class_teacher");
  const learnerWindow = useTeacherLearnerWindow(school?.id, needsLearnerWindow);
  const canTeacherSeeLearners = learnerWindow.data === true;

  const isStaffManager = roles.some(
    (role) => role === "headteacher" || role === "deputy_headteacher"
  );

  const hasStaffAttendanceRole = roles.some((role) =>
    APPROVED_STAFF_ATTENDANCE_ROLES.includes(
      role as (typeof APPROVED_STAFF_ATTENDANCE_ROLES)[number]
    )
  );

  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const applications = useSchoolApplications();

  const awaiting = isSystemAdmin
    ? (applications.data ?? []).filter((a) => a.status === "pending").length
    : 0;

  const groups = useMemo(() => {
    const isLearner = roles.includes("learner");
    const isLibrarianOnly = roles.includes("librarian") && !isSystemAdmin;
    const isParentOnly = roles.includes("parent") && !isSystemAdmin;
    const available = navItems.filter(
      (item) =>
        // Learners do not see Student Life or school-managed parent/guardian
        // administration and learner-account provisioning links.
        (!isLearner || (!["/parent-portal", "/parents", "/learner-access"].includes(item.to) && item.group !== "life")) &&
        (!isLibrarianOnly || item.to === "/library") &&
        (!isParentOnly || item.to === "/parent-portal") &&
        (!("adminOnly" in item) || isSystemAdmin) &&
        (item.to !== "/learners" || isSystemAdmin || !roles.some((role) => role === "teacher" || role === "class_teacher") || canTeacherSeeLearners) &&
        (!("teacherOnly" in item) || (school?.status === "active" && roles.some((role) => role === "teacher" || role === "class_teacher")) || isSystemAdmin) &&
        (!("staffOnly" in item) || hasStaffAttendanceRole || isSystemAdmin) &&
        (!("staffManagerOnly" in item) || isStaffManager || isSystemAdmin) &&
        (!("staffManagerOrAdminOnly" in item) || isStaffManager || isSystemAdmin) &&
        (!(roles.includes("teacher") || roles.includes("class_teacher")) ||
          isSystemAdmin ||
          [
            "/dashboard",
            "/learners",
            "/attendance",
            "/staff-attendance",
            "/staff-attendance-corrections",
            "/attendance-report",
            "/assessments",
            "/online-assessments",
            "/reports",
            "/end-term-reports",
            "/curriculum-planner",
            "/progress",
            "/timetable",
            "/exam-timetable",
            "/career",
            "/notifications",
          ].includes(item.to)) &&
        (item.group === "schools"
          ? isSystemAdmin || roles.some((role) => ["school_admin", "headteacher", "deputy_headteacher"].includes(role))
          : canAccessWorkspaceArea(roles, item.group, isSystemAdmin))
    );

    const itemsFor = (id: string) =>
      available.filter((item) => item.group === id);

    const schoolItems = [
      ...itemsFor("school"),
      ...(!isSystemAdmin
        ? available.filter((item) => item.group === "schools")
        : []),
    ];

    const platformItems = isSystemAdmin
      ? [...itemsFor("platform"), ...itemsFor("schools")]
      : [];

    return [
      {
        id: "overview",
        label: "Overview",
        icon: LayoutDashboard,
        items: itemsFor("overview"),
      },
      ...(isSystemAdmin
        ? [
            {
              id: "platform",
              label: "Platform administration",
              icon: ShieldCheck,
              items: platformItems,
            },
          ]
        : []),
      {
        id: "school",
        label: isSystemAdmin ? "School workspace" : "School administration",
        icon: School,
        items: schoolItems,
      },
      {
        id: "teaching",
        label: "Teaching & assessment",
        icon: BookOpen,
        items: itemsFor("teaching"),
      },
      {
        id: "life",
        label: "Student life",
        icon: Trophy,
        items: itemsFor("life"),
      },
      {
        id: "family",
        label: "Family & communication",
        icon: UsersRound,
        items: itemsFor("family"),
      },
      {
        id: "insights",
        label: "Insights",
        icon: Activity,
        items: itemsFor("insights"),
      },
    ].filter((group) => group.items.length > 0);
  }, [canTeacherSeeLearners, hasStaffAttendanceRole, isStaffManager, isSystemAdmin, roles, school?.status]);

  useEffect(() => {
    const current = groups.find((group) =>
      group.items.some((item) => isActivePath(pathname, item.to))
    );

    if (current) {
      setExpanded((value) =>
        value[current.id] ? value : { ...value, [current.id]: true }
      );
    }
  }, [groups, pathname]);

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[#08264f] text-white">
      <Link
        to={roles.includes("librarian") && !isSystemAdmin ? "/library" : roles.includes("parent") && !isSystemAdmin ? "/parent-portal" : "/dashboard"}
        onClick={onNavigate}
        className="shrink-0 border-b border-white/10 px-5 py-5"
      >
        <BrandIdentity provider />
      </Link>

      <nav
        aria-label="School management navigation"
        className="flex-1 space-y-4 px-3 py-5"
      >
        {groups.map((group) => {
          const currentGroup = group.items.some((item) =>
            isActivePath(pathname, item.to)
          );

          const isExpanded = expanded[group.id] ?? currentGroup;

          return (
            <section
              key={group.id}
              className={
                group.id === "platform"
                  ? "border-b border-white/10 pb-4"
                  : ""
              }
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() =>
                  setExpanded((value) => ({
                    ...value,
                    [group.id]: !(value[group.id] ?? currentGroup),
                  }))
                }
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/70 transition hover:bg-white/10 hover:text-white"
              >
                <group.icon className="h-4 w-4 shrink-0 text-amber-300" />
                <span className="min-w-0 flex-1">{group.label}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    isExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isExpanded && (
                <div className="mt-1 space-y-1">
                  {group.items.map((item) => {
                    const active = isActivePath(pathname, item.to);

                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-3 text-sm transition-all ${
                          active
                            ? "border-amber-400 bg-[#1479e8] font-bold text-white shadow-md"
                            : "border-transparent text-blue-50/90 hover:border-white/20 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <item.icon className="h-[18px] w-[18px] shrink-0" />
                        <span className="min-w-0 flex-1">{item.label}</span>

                        {item.to === "/schools" && awaiting > 0 && (
                          <Badge
                            variant="secondary"
                            aria-label={`${awaiting} applications awaiting review`}
                          >
                            {awaiting}
                          </Badge>
                        )}
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <p className="text-xs font-medium text-blue-100/60">
          Worshipper Edu
        </p>
        <p className="mt-1 text-[10px] text-blue-100/40">
          School Management System
        </p>
      </div>
    </div>
  );
}

function Shell() {
  const [open, setOpen] = useState(false);
  const {
    school,
    schools,
    setSchoolId,
    roles,
    email,
    isSystemAdmin,
    userId,
  } = useSchool();

  const navigate = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId || isSystemAdmin) return;
    void checkSchoolOnboarding().catch((error) =>
      console.error("School onboarding check failed:", error)
    );
  }, [userId, isSystemAdmin]);

  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const learnerWindow = useTeacherLearnerWindow(school?.id);

  useEffect(() => {
    const librarianOnly = roles.includes("librarian") && !isSystemAdmin;
    const parentOnly = roles.includes("parent") && !isSystemAdmin;
    if (parentOnly) {
      if (!isActivePath(pathname, "/parent-portal")) {
        navigate({ to: "/parent-portal", replace: true });
      }
      return;
    }

    if (librarianOnly) {
      if (!isActivePath(pathname, "/library")) {
        navigate({ to: "/library", replace: true });
      }
      return;
    }

    const restrictedTeacher = roles.includes("teacher") || roles.includes("class_teacher");
    if (!restrictedTeacher || isSystemAdmin) return;
    const allowed = [
      "/dashboard",
      ...(learnerWindow.data === true ? ["/learners"] : []),
      "/attendance",
      "/staff-attendance",
      "/staff-attendance-corrections",
      "/attendance-report",
      "/assessments",
      "/online-assessments",
      "/reports",
      "/end-term-reports",
      "/curriculum-planner",
      "/progress",
      "/timetable",
      "/exam-timetable",
      "/career",
      "/notifications",
    ];
    if (learnerWindow.isPending && isActivePath(pathname, "/learners")) return;
    if (!allowed.some((path) => isActivePath(pathname, path))) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [isSystemAdmin, learnerWindow.data, learnerWindow.isPending, navigate, pathname, roles]);

  const applications = useSchoolApplications();
  const notices = unseenDecisions(applications.data ?? [], userId);
  const blocked = moduleBlocked(pathname, school?.status, isSystemAdmin);

  const own = (applications.data ?? []).find(
    (a) => a.school_id === school?.id
  );

  const suspended = useQuery({
    queryKey: ["billing", "blocked", school?.id],
    enabled: !!school && !isSystemAdmin,
    queryFn: async () =>
      (await supabase.rpc("school_billing_blocked", {
        _school: school!.id,
      })).data === true,
  });

  const unpaid = billingBlocked(
    pathname,
    suspended.data === true,
    isSystemAdmin
  );

  async function dismiss(id: string) {
    await supabase.rpc("acknowledge_school_decision", {
      _application: id,
    });
    qc.invalidateQueries({ queryKey: APPLICATIONS_KEY });
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const pageTitle =
    navItems.find((item) => isActivePath(pathname, item.to))?.label ??
    "School workspace";

  const roleLabel = roles.map((role) => ROLE_LABELS[role]).join(", ");

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-[#08264f] md:block print:hidden">
        <SidebarBody />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Compact responsive top navigation */}
        <header className="sticky top-0 z-30 border-b bg-card/95 shadow-sm backdrop-blur print:hidden">
          <div className="mx-auto flex w-full max-w-[100rem] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-5 sm:py-3 lg:px-8">
            {/* Page title and mobile navigation */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0 md:hidden"
                    aria-label="Open navigation menu"
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>

                <SheetContent
                  side="left"
                  className="w-[min(20rem,85vw)] border-r-0 bg-[#08264f] p-0 text-white md:hidden"
                >
                  <SidebarBody onNavigate={() => setOpen(false)} />
                </SheetContent>
              </Sheet>

              <BrandIdentity compact className="shrink-0 md:hidden" />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-foreground sm:text-base">
                  {pageTitle}
                </p>
                <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                  {school?.name ?? BRAND.product}
                  {school?.school_code ? ` · ${school.school_code}` : ""}
                  {isSystemAdmin
                    ? ` · System Administrator${roleLabel ? ` · ${roleLabel}` : ""}`
                    : roleLabel
                      ? ` · ${roleLabel}`
                      : ""}
                </p>
              </div>
            </div>

            {/* School selector and account actions */}
            <div className="flex w-full min-w-0 items-center gap-2 md:w-auto md:flex-none">
              {schools.length > 0 && (
                <Select
                  value={school?.id ?? ""}
                  onValueChange={setSchoolId}
                >
                  <SelectTrigger className="h-9 min-w-0 flex-1 border-input bg-background text-xs md:w-56 md:flex-none">
                    <SelectValue placeholder="Choose school" />
                  </SelectTrigger>
                  <SelectContent>
                    {schools.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {school && (
                <Badge
                  variant={school.status === "active" ? "default" : "secondary"}
                  className="hidden shrink-0 capitalize sm:inline-flex"
                >
                  {school.status}
                </Badge>
              )}

              {!(roles.includes("librarian") && !isSystemAdmin) && !(roles.includes("parent") && !isSystemAdmin) && (
                <Button
                  asChild
                  variant="outline"
                  size="icon"
                  className="h-9 w-9 shrink-0"
                  aria-label="Open notifications"
                >
                  <Link to="/notifications">
                    <Bell className="h-4 w-4" />
                  </Link>
                </Button>
              )}

              <div className="hidden min-w-0 flex-col items-end lg:flex">
                <span className="max-w-52 truncate text-xs font-medium text-foreground">
                  {email}
                </span>
                {isSystemAdmin && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                    System Administrator
                  </span>
                )}
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="h-9 shrink-0 gap-2 px-2 sm:px-3"
                onClick={signOut}
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[100rem] flex-1 p-3 sm:p-5 lg:p-8">
          {notices.map((a) => (
            <div
              key={a.id}
              role="status"
              className="mb-4 flex flex-wrap items-start gap-3 rounded-xl border border-accent bg-accent/10 p-4 text-sm print:hidden"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {decisionMessage(
                    a.status,
                    a.schools?.name ?? "your school",
                    a.schools?.platform_code
                  )}
                </p>
                {a.decision_reason && (
                  <p className="mt-1">Reason: {a.decision_reason}</p>
                )}
              </div>

              <Button asChild size="sm" variant="outline">
                <Link to="/schools">View</Link>
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => dismiss(a.id)}
              >
                Dismiss
              </Button>
            </div>
          ))}

          {unpaid ? (
            <div className="mx-auto max-w-xl rounded-xl border bg-card p-8 text-center">
              <h1 className="text-xl font-bold">
                {school?.name}: school management subscription suspended
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                School pages are closed until the subscription is reactivated.
                Your records are kept. See your invoices and balance under Billing.
              </p>
              <Button asChild className="mt-4">
                <Link to="/billing">Open Billing</Link>
              </Button>
            </div>
          ) : blocked ? (
            <div className="mx-auto max-w-xl rounded-xl border bg-card p-8 text-center">
              <h1 className="text-xl font-bold">
                {school?.name} is not active yet
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {own?.status === "rejected"
                  ? "This school's application was rejected, so its school-management pages are not available."
                  : own?.status === "cancelled"
                    ? "This school's application was cancelled, so its school-management pages are not available."
                    : own?.status === "correction_requested"
                      ? "A correction was requested on this school's application. School-management pages open once it is approved."
                      : "This school's application is awaiting review. School-management pages open once it is approved."}
              </p>
              <Button asChild className="mt-4">
                <Link to="/schools">View application</Link>
              </Button>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  );
}
