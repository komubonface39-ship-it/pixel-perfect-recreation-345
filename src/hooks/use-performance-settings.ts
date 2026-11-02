import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { bandsForGrade, type PerformanceBand, type PerformanceSettings, type EducationLevel } from "@/lib/performance-settings";

export function usePerformanceSettings(schoolId: string | undefined) {
  const query = useQuery({
    queryKey: ["performance-settings", schoolId], enabled: !!schoolId,
    queryFn: async (): Promise<PerformanceSettings> => {
      if (!schoolId) return {};
      const { data, error } = await supabase.from("performance_level_settings").select("level,bands").eq("school_id", schoolId);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((r) => [r.level as EducationLevel, r.bands as unknown as PerformanceBand[]]));
    },
  });
  return { ...query, settings: query.data ?? {}, forGrade: (grade: string) => query.isSuccess ? bandsForGrade(query.data, grade) : [] };
}