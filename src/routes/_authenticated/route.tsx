import { BRAND } from "@/lib/brand";
import { BrandIdentity } from "@/components/brand-identity";
import { createFileRoute, redirect, Outlet, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LayoutDashboard, Grid3x3, CalendarClock, Medal, School, GraduationCap, Users, Layers, UserCog, LogOut, Menu, BookOpen, CalendarCheck, ClipboardList, FileText, BarChart3, Compass, Trophy, Drama, Bus, HeartHandshake, LibraryBig, UsersRound, ContactRound, Backpack, KeyRound, Megaphone, PieChart, Settings, Sparkles, NotebookPen } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SchoolProvider, useSchool } from "@/lib/school-context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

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

const nav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/schools", label: "Schools", icon: School },
  { to: "/learners", label: "Learners", icon: GraduationCap },
  { to: "/teachers", label: "Teachers", icon: Users },
  { to: "/classes", label: "Classes & Streams", icon: Layers },
  { to: "/academics", label: "Subjects & Terms", icon: BookOpen },
  { to: "/attendance", label: "Attendance", icon: CalendarCheck },
  { to: "/attendance-report", label: "Attendance Report", icon: BarChart3 },
  { to: "/assessments", label: "Assessments & Marks", icon: ClipboardList },
  { to: "/reports", label: "Report Cards", icon: FileText },
  { to: "/end-term-reports", label: "End-Term Final Report", icon: FileText },
  { to: "/planning", label: "Schemes & Lessons", icon: NotebookPen },
  { to: "/records-of-work", label: "Records of Work", icon: ClipboardList },
  { to: "/curriculum-planner", label: "Curriculum AI Planner", icon: Sparkles, adminOnly: true },
  { to: "/progress", label: "Progress Matrix", icon: Grid3x3 },
  { to: "/timetable", label: "Timetable", icon: CalendarClock },
  { to: "/career", label: "Career Guidance", icon: Compass },
  { to: "/sports", label: "Sports & Competitions", icon: Trophy },
  { to: "/talents", label: "Sports Talents", icon: Medal },
  { to: "/clubs", label: "Clubs & Societies", icon: Drama },
  { to: "/trips", label: "Trips & Visits", icon: Bus },
  { to: "/community-service", label: "Community Service", icon: HeartHandshake },
  { to: "/library", label: "Library", icon: LibraryBig },
  { to: "/parent-portal", label: "Parent Portal", icon: UsersRound },
  { to: "/parents", label: "Parents & Guardians", icon: ContactRound },
  { to: "/learner-portal", label: "Learner Portal", icon: Backpack },
  { to: "/learner-access", label: "Learner Access", icon: KeyRound },
  { to: "/notifications", label: "Notifications", icon: Megaphone },
  { to: "/analytics", label: "Reports & Analytics", icon: PieChart },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/staff", label: "Staff Access", icon: UserCog },
] as const;

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  const { schools, school, setSchoolId, email, isSystemAdmin } = useSchool();
  const navigate = useNavigate();
  const qc = useQueryClient();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto bg-sidebar p-4 text-sidebar-foreground">
      <Link to="/dashboard" className="shrink-0 px-1"><BrandIdentity provider /></Link>
      {schools.length > 0 && (
        <Select value={school?.id ?? ""} onValueChange={setSchoolId}>
          <SelectTrigger className="border-sidebar-border bg-sidebar-accent text-sidebar-accent-foreground">
            <SelectValue placeholder="Choose school" />
          </SelectTrigger>
          <SelectContent>
            {schools.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <nav className="flex flex-1 flex-col gap-1">
        {nav.filter((n) => !("adminOnly" in n) || isSystemAdmin).map((n) => (
          <Link
            key={n.to}
            to={n.to}
            onClick={onNavigate}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sidebar-accent"
            activeProps={{ className: "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary" }}
          >
            <n.icon className="h-4 w-4" />
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="space-y-2 border-t border-sidebar-border pt-3 text-xs">
        <p className="truncate opacity-80">{email}</p>
        {isSystemAdmin && <Badge variant="secondary">System Administrator</Badge>}
        <Button variant="ghost" size="sm" className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" onClick={signOut}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );
}

function Shell() {
  const [open, setOpen] = useState(false);
  const { school } = useSchool();
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 md:block print:hidden">
        <SidebarBody />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b bg-card px-4 py-3 md:hidden print:hidden">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu"><Menu /></Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 bg-sidebar p-0 text-sidebar-foreground">
              <SidebarBody onNavigate={() => setOpen(false)} />
            </SheetContent>
          </Sheet>
          <BrandIdentity compact />
          <span className="truncate font-sans font-bold">{school?.name ?? BRAND.product}</span>
        </header>
        <main className="flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
