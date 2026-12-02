import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { brandTitle } from "@/lib/brand";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { LEVELS } from "@/lib/timetable-engine";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAllSlots, useLogo, useSchoolData, useTimetables } from "@/components/timetable/data";
import { LevelWorkspace } from "@/components/timetable/level-workspace";
import { TimetableViews } from "@/components/timetable/views";

const DESC = "Independent automatic timetables for ECDE, Lower Primary, Upper Primary, Junior School and Senior School with school-wide teacher clash checks.";
export const Route = createFileRoute("/_authenticated/timetable")({
  head: () => ({ meta: [{ title: brandTitle("Timetable") }, { name: "description", content: DESC }, { property: "og:title", content: brandTitle("Timetable") }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Timetable,
});

function Timetable() {
  const { school, canManage } = useSchool();
  const sid = school?.id; const qc = useQueryClient();
  const data = useSchoolData(sid); const list = useTimetables(sid); const slots = useAllSlots(sid); const logo = useLogo(sid);
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  if (data.isError || list.isError || slots.isError) return <EmptyState>Timetables could not be loaded. Refresh to try again.</EmptyState>;
  if (!data.data || !list.data || !slots.data) return <p className="text-muted-foreground">Loading…</p>;
  async function uploadLogo(f: File) {
    if (!["image/png", "image/jpeg"].includes(f.type)) return void toast.error("Logo must be PNG or JPG.");
    if (f.size > 2 * 1024 * 1024) return void toast.error("Logo must be under 2 MB.");
    const path = `${sid}/logo-${Date.now()}.${f.type === "image/png" ? "png" : "jpg"}`;
    const up = await supabase.storage.from("school_assets").upload(path, f, { contentType: f.type });
    if (up.error) return void toast.error(`Upload failed: ${up.error.message}`);
    const { data: cur } = await supabase.from("school_print_settings").select("show_logo").eq("school_id", sid!).maybeSingle();
    const { error } = await supabase.from("school_print_settings").upsert({ school_id: sid!, logo_path: path, show_logo: cur?.show_logo ?? true, updated_at: new Date().toISOString() });
    if (error) return void toast.error(error.message);
    await qc.invalidateQueries({ queryKey: ["tt-logo", sid] }); toast.success("School logo saved.");
  }
  const common = { data: data.data, timetables: list.data, allSlots: slots.data, schoolName: school.name, logoUrl: logo.data ?? null, canManage };
  return <>
    <div className="print:hidden"><PageHeader title="Timetable" subtitle="Each school level has its own generator. Generating one level never changes another; teacher clashes are checked across the whole school." /></div>
    <Tabs defaultValue={canManage ? "ecde" : "views"}>
      <TabsList className="mb-3 flex h-auto flex-wrap justify-start print:hidden">
        {canManage && LEVELS.map((l) => <TabsTrigger key={l.key} value={l.key}>{l.label}</TabsTrigger>)}
        <TabsTrigger value="views">View timetables</TabsTrigger>
      </TabsList>
      {canManage && LEVELS.map((l) => <TabsContent key={l.key} value={l.key}><LevelWorkspace level={l.key} schoolId={school.id} onUploadLogo={uploadLogo} {...common} /></TabsContent>)}
      <TabsContent value="views"><TimetableViews {...common} /></TabsContent>
    </Tabs>
  </>;
}
