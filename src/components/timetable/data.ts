import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { streamLabel } from "@/lib/class-match";
import { defaultSettings, type LevelKey, type TtSettings, type TtSlot } from "@/lib/timetable-engine";
import type { Database } from "@/integrations/supabase/types";

export type TimetableRow = Database["public"]["Tables"]["timetables"]["Row"];
export type SlotRow = Database["public"]["Tables"]["timetable_slots"]["Row"];

export function useSchoolData(sid: string | undefined) {
  return useQuery({
    queryKey: ["tt-school", sid], enabled: !!sid,
    queryFn: async () => {
      const [c, s, t, a] = await Promise.all([
        supabase.from("classes").select("id, grade, stream, class_teacher_id").eq("school_id", sid!).order("grade"),
        supabase.from("subjects").select("id, name, code, grades").eq("school_id", sid!).eq("active", true).order("name"),
        supabase.from("teachers").select("id, first_name, last_name, tsc_number, subjects, status").eq("school_id", sid!).order("last_name"),
        supabase.from("subject_assignments").select("class_id, subject_id, teacher_id").eq("school_id", sid!),
      ]);
      const err = c.error ?? s.error ?? t.error ?? a.error; if (err) throw err;
      const classes = c.data ?? [];
      return {
        classes, subjects: s.data ?? [], teachers: t.data ?? [], assignments: a.data ?? [],
        classLabel: new Map(classes.map((x) => [x.id, `${x.grade} ${streamLabel(x.stream) === "No streams (single class)" ? "" : x.stream}`.trim()])),
        subjectName: new Map((s.data ?? []).map((x) => [x.id, x.name])),
        teacherName: new Map((t.data ?? []).map((x) => [x.id, `${x.first_name} ${x.last_name}`])),
      };
    },
  });
}
export type SchoolData = NonNullable<ReturnType<typeof useSchoolData>["data"]>;

export function useTimetables(sid: string | undefined) {
  return useQuery({
    queryKey: ["tt-list", sid], enabled: !!sid,
    queryFn: async () => {
      const { data, error } = await supabase.from("timetables").select("*").eq("school_id", sid!).order("academic_year", { ascending: false }).order("term", { ascending: false });
      if (error) throw error; return data;
    },
  });
}
/** Every saved lesson for the school (RLS limits non-managers to published ones). */
export function useAllSlots(sid: string | undefined) {
  return useQuery({
    queryKey: ["tt-slots", sid], enabled: !!sid,
    queryFn: async () => {
      const out: SlotRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("timetable_slots").select("*").eq("school_id", sid!).not("timetable_id", "is", null).order("id").range(from, from + 999);
        if (error) throw error; out.push(...data); if (data.length < 1000) break;
      }
      return out;
    },
  });
}
export function useLogo(sid: string | undefined) {
  return useQuery({
    queryKey: ["tt-logo", sid], enabled: !!sid,
    queryFn: async () => {
      const { data } = await supabase.from("school_print_settings").select("logo_path").eq("school_id", sid!).maybeSingle();
      if (!data?.logo_path || !data.logo_path.startsWith(`${sid}/`)) return null; // never another school's file
      return (await supabase.storage.from("school_assets").createSignedUrl(data.logo_path, 3600)).data?.signedUrl ?? null;
    },
  });
}
export function settingsOf(t: TimetableRow): TtSettings {
  const d = defaultSettings(t.level as LevelKey);
  const s = (t.settings ?? {}) as Partial<TtSettings>;
  return { ...d, ...s, logo: { ...d.logo, ...(s.logo ?? {}) } } as TtSettings;
}
export const toSlot = (r: SlotRow): TtSlot => ({ id: r.id, class_id: r.class_id, subject_id: r.subject_id, teacher_id: r.teacher_id, room: r.room, day: r.day, period: r.period, start_min: r.start_min, end_min: r.end_min, locked: r.locked, block: r.block, double_group: r.double_group });
