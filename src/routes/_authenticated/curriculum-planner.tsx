import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PlannerDashboard } from "@/components/curriculum-planner/dashboard";
import { LibraryTab } from "@/components/curriculum-planner/library";
import { DesignsTab } from "@/components/curriculum-planner/designs";
import { SchemeGeneratorTab, LessonGeneratorTab } from "@/components/curriculum-planner/generators";
import { DocumentsTab, DocumentEditor } from "@/components/curriculum-planner/documents";
import { PlannerSettings } from "@/components/curriculum-planner/settings";
import { PlannerRecords } from "@/components/curriculum-planner/records";
import { AiSlides } from "./ai-slides";
import { ActivityObservationTab } from "@/components/curriculum-planner/activity-observation";
import { LaboratoryManualTab } from "@/components/curriculum-planner/laboratory-manual";

const TABS = ["dashboard", "library", "designs", "scheme", "lesson", "activity", "laboratory", "saved", "slides", "records", "documents", "settings"] as const;
type Tab = (typeof TABS)[number];
const TITLE = "Curriculum Library & AI Planner";
const DESC = "Upload KICD curriculum designs and generate CBC schemes of work and detailed lesson plans.";

export const Route = createFileRoute("/_authenticated/curriculum-planner")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; doc?: string; scheme?: string } => {
    const tab = TABS.find((t) => t === s["tab"]);
    const doc = typeof s["doc"] === "string" ? s["doc"] : undefined;
    const scheme = typeof s["scheme"] === "string" ? s["scheme"] : undefined;
    return { ...(tab ? { tab } : {}), ...(doc ? { doc } : {}), ...(scheme ? { scheme } : {}) };
  },
  head: () => ({ meta: [{ title: `${TITLE} — Worshipper Edu` }, { name: "description", content: DESC }, { property: "og:title", content: TITLE }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CurriculumPlanner,
});

function CurriculumPlanner() {
  const { isSystemAdmin, roles, school, loading } = useSchool();
  const { tab: requestedTab, doc, scheme } = Route.useSearch();
  const navigate = Route.useNavigate();
  const go = (s: { tab?: Tab; doc?: string; scheme?: string }) => navigate({ to: ".", search: s });
  const open = (id: string) => go({ tab: isSystemAdmin ? "documents" : "saved", doc: id });

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  const canUseActivities = isSystemAdmin || roles.some((role) => ["school_admin", "headteacher", "deputy_headteacher", "teacher", "class_teacher", "career_teacher", "sports_coordinator"].includes(role));
  const isActiveSchoolTeacher = !!school && school.status === "active" && roles.some((role) => role === "teacher" || role === "class_teacher");
  const tab: Tab = requestedTab ?? (isActiveSchoolTeacher && !isSystemAdmin ? "scheme" : "dashboard");
  const teacherTabs: Tab[] = ["scheme", "lesson", "activity", "laboratory", "slides", "records", "saved"];
  const canUseTeacherPlanner = isSystemAdmin || isActiveSchoolTeacher;
  if (!isSystemAdmin && !canUseActivities && !isActiveSchoolTeacher) return (
    <EmptyState><ShieldAlert className="mx-auto mb-2 h-6 w-6" />The AI Planner is available only to staff linked to an active, registered school.</EmptyState>
  );
  if (!isSystemAdmin && isActiveSchoolTeacher && !teacherTabs.includes(tab) && !(["activity", "laboratory", "saved"].includes(tab) && canUseActivities)) {
    return <EmptyState><ShieldAlert className="mx-auto mb-2 h-6 w-6" />This section is not available to this account. Teachers linked to an active school can prepare schemes, lesson plans, activities, laboratory manuals, slides, records of work and their own saved documents.</EmptyState>;
  }
  if (!isSystemAdmin && !canUseTeacherPlanner && !(["activity", "laboratory", "saved"].includes(tab) && canUseActivities)) return (
    <EmptyState><ShieldAlert className="mx-auto mb-2 h-6 w-6" />The Curriculum Library &amp; AI Planner is available only to authorised school staff.</EmptyState>
  );
  return (
    <div className="mx-auto max-w-7xl">
      <div className="print:hidden"><PageHeader title={TITLE} subtitle={DESC} /></div>
      <Tabs value={tab} onValueChange={(v) => go({ tab: v as Tab })}>
        <TabsList className="h-auto flex-wrap justify-start print:hidden">
          {isSystemAdmin ? <>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="library">Curriculum Library</TabsTrigger>
            <TabsTrigger value="designs">Curriculum Designs</TabsTrigger>
            <TabsTrigger value="scheme">Generate Scheme of Work</TabsTrigger>
            <TabsTrigger value="lesson">Generate Lesson Plan</TabsTrigger>
            <TabsTrigger value="activity">Activities &amp; Observation</TabsTrigger>
            <TabsTrigger value="laboratory">Science Laboratory Manual</TabsTrigger>
            <TabsTrigger value="saved">Saved Activities &amp; Manuals</TabsTrigger>
            <TabsTrigger value="slides">AI Slide Generator</TabsTrigger>
            <TabsTrigger value="records">Records of Work</TabsTrigger>
            <TabsTrigger value="documents">My Documents</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </> : isActiveSchoolTeacher ? <>
            <TabsTrigger value="scheme">Generate Scheme of Work</TabsTrigger>
            <TabsTrigger value="lesson">Generate Lesson Plan</TabsTrigger>
            <TabsTrigger value="activity">Activities &amp; Observation</TabsTrigger>
            <TabsTrigger value="laboratory">Science Laboratory Manual</TabsTrigger>
            <TabsTrigger value="slides">AI Slide Generator</TabsTrigger>
            <TabsTrigger value="records">Records of Work</TabsTrigger>
            <TabsTrigger value="saved">My Teaching Documents</TabsTrigger>
          </> : <>
            <TabsTrigger value="activity">Activities &amp; Observation</TabsTrigger>
            <TabsTrigger value="laboratory">Science Laboratory Manual</TabsTrigger>
            <TabsTrigger value="saved">Saved Activities &amp; Manuals</TabsTrigger>
          </>}
        </TabsList>
        <TabsContent value="dashboard" className="mt-4"><PlannerDashboard onOpen={open} /></TabsContent>
        <TabsContent value="library" className="mt-4"><LibraryTab /></TabsContent>
        <TabsContent value="designs" className="mt-4"><DesignsTab /></TabsContent>
        <TabsContent value="scheme" className="mt-4"><SchemeGeneratorTab onOpen={open} /></TabsContent>
        <TabsContent value="lesson" className="mt-4"><LessonGeneratorTab onOpen={open} {...(scheme ? { presetScheme: scheme } : {})} /></TabsContent>
        <TabsContent value="activity" className="mt-4"><ActivityObservationTab /></TabsContent>
        <TabsContent value="laboratory" className="mt-4"><LaboratoryManualTab onOpen={open} /></TabsContent>
        <TabsContent value="saved" className="mt-4">{doc ? <DocumentEditor key={doc} id={doc} onBack={() => go({ tab: "saved" })} onLessonFromScheme={(s) => go({ tab: "lesson", scheme: s })} /> : <DocumentsTab onOpen={open} />}</TabsContent>
        <TabsContent value="slides" className="mt-4"><AiSlides /></TabsContent>
        <TabsContent value="records" className="mt-4"><PlannerRecords /></TabsContent>
        <TabsContent value="documents" className="mt-4">
          {doc ? <DocumentEditor key={doc} id={doc} onBack={() => go({ tab: "documents" })} onLessonFromScheme={(s) => go({ tab: "lesson", scheme: s })} /> : <DocumentsTab onOpen={open} />}
        </TabsContent>
        <TabsContent value="settings" className="mt-4"><PlannerSettings /></TabsContent>
      </Tabs>
    </div>
  );
}
