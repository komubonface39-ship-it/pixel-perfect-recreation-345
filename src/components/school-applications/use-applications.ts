import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { ApplicationStatus } from "@/lib/school-application";

type Tables = Database["public"]["Tables"];
export type ApplicationRow = Omit<Tables["school_applications"]["Row"], "status"> & { status: ApplicationStatus; schools: Tables["schools"]["Row"] | null };
export type ApplicationEvent = Tables["school_application_events"]["Row"];
export type ApplicationDocument = Tables["school_application_documents"]["Row"];

export const APPLICATIONS_KEY = ["school-applications"] as const;

/** Applications the signed-in user may see: their own, or all of them for a System Administrator (enforced by the database). */
export function useSchoolApplications() {
  return useQuery({
    queryKey: APPLICATIONS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("school_applications").select("*, schools(*)").order("submitted_at", { ascending: false });
      if (error) throw error;
      return data as unknown as ApplicationRow[];
    },
  });
}

export function useApplicationDocuments(applicationId: string | undefined) {
  return useQuery({
    queryKey: ["school-application-docs", applicationId],
    enabled: !!applicationId,
    queryFn: async () => {
      const { data, error } = await supabase.from("school_application_documents").select("*").eq("application_id", applicationId!).order("created_at");
      if (error) throw error;
      return data;
    },
  });
}

export async function openApplicationDocument(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from("school-applications").createSignedUrl(path, 120);
  if (error || !data) return error?.message ?? "The document could not be opened.";
  window.open(data.signedUrl, "_blank", "noopener");
  return null;
}
