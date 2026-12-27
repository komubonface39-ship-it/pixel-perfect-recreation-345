import { useQuery } from "@tanstack/react-query";
import { streamValue } from "@/lib/class-match";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type ClDocument = Database["public"]["Tables"]["cl_documents"]["Row"];
export type ClEntry = Database["public"]["Tables"]["cl_curriculum_entries"]["Row"];
export type ClGenerated = Database["public"]["Tables"]["cl_generated_docs"]["Row"];

export const BUCKET = "curriculum-library";

export function useClDocuments() {
  return useQuery({
    queryKey: ["cl-documents"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cl_documents")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useGeneratedDocs() {
  return useQuery({
    queryKey: ["cl-generated"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cl_generated_docs")
        .select(
          "id, kind, title, grade, learning_area, academic_year, term, week, lesson, status, version, scheme_id, school_id, design_id, created_at, updated_at",
        )
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useClSettings() {
  return useQuery({
    queryKey: ["cl-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cl_settings").select("*").maybeSingle();
      if (error) throw error;
      return (
        data ?? {
          id: true,
          default_weeks: 12,
          default_lessons_per_week: 5,
          default_duration_minutes: 40,
          teacher_name: "",
          updated_at: "",
        }
      );
    },
  });
}

/** Live school identity and official approval assets for Curriculum Planner print/PDF documents. */
export function usePrintIdentity(schoolId: string | null) {
  return useQuery({
    queryKey: ["cl-print-identity", schoolId],
    enabled: !!schoolId,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const [{ data: school }, { data: ps }] = await Promise.all([
        supabase.from("schools").select("name, school_code, county").eq("id", schoolId!).maybeSingle(),
        supabase.from("school_print_settings")
          .select("logo_path, show_logo, headteacher_name, headteacher_signature_path, school_stamp_path, show_signature, show_stamp, po_box, postal_code, town, physical_address, official_email, alternative_email, telephone, alternative_telephone, website")
          .eq("school_id", schoolId!).maybeSingle(),
      ]);
      const [logo, signature, stamp] = await Promise.all([
        ps?.show_logo && ps.logo_path
          ? supabase.storage.from("school_assets").createSignedUrl(ps.logo_path, 3600)
          : Promise.resolve({ data: null }),
        ps?.show_signature && ps.headteacher_signature_path
          ? supabase.storage.from("school-official-assets").createSignedUrl(ps.headteacher_signature_path, 3600)
          : Promise.resolve({ data: null }),
        ps?.show_stamp && ps.school_stamp_path
          ? supabase.storage.from("school-official-assets").createSignedUrl(ps.school_stamp_path, 3600)
          : Promise.resolve({ data: null }),
      ]);
      const contacts = [
        ps?.po_box ? `P.O. Box ${ps.po_box}` : "", ps?.postal_code, ps?.town,
        ps?.physical_address, ps?.telephone, ps?.alternative_telephone,
        ps?.official_email, ps?.alternative_email, ps?.website,
      ].filter(Boolean).join(" · ");
      return {
        name: school?.name ?? "",
        schoolCode: school?.school_code ?? "",
        county: school?.county ?? "",
        contacts,
        logoUrl: logo.data?.signedUrl ?? null,
        signatureUrl: signature.data?.signedUrl ?? null,
        stampUrl: stamp.data?.signedUrl ?? null,
        headteacherName: ps?.headteacher_name ?? "",
      };
    },
  });
}

/** Registered teachers of one school, for choosing who a document belongs to. */
export function useSchoolTeachers(schoolId: string | null | undefined) {
  return useQuery({
    queryKey: ["cl-teachers", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("teachers")
        .select("id, first_name, last_name, tsc_number, designation, staff_role, signature_path")
        .eq("school_id", schoolId!)
        .order("last_name")
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

/** Teacher name, TSC number and stream for a document, read live from the staff profile. Lesson plans and records fall back to their scheme. */
export function useDocTeacher(
  doc: Pick<ClGenerated, "school_id" | "scheme_id" | "kind">,
  own: { teacher_id?: string | undefined; stream?: string | undefined },
  fallbackName: string,
) {
  const linked = useQuery({
    queryKey: ["cl-doc-link", doc.scheme_id],
    enabled: doc.kind !== "scheme" && !!doc.scheme_id && (!own.teacher_id || !own.stream),
    queryFn: async () => {
      const { data } = await supabase
        .from("cl_generated_docs")
        .select("content")
        .eq("id", doc.scheme_id!)
        .maybeSingle();
      const c = (data?.content ?? {}) as { teacher_id?: string; stream?: string };
      return { teacher_id: c.teacher_id ?? null, stream: c.stream ?? null };
    },
  });
  const teacherId = own.teacher_id ?? linked.data?.teacher_id ?? null;
  const { data: teachers = [] } = useSchoolTeachers(teacherId ? doc.school_id : null);
  const t = teachers.find((x) => x.id === teacherId);
  const signature = useQuery({
    queryKey: ["cl-teacher-signature", doc.school_id, teacherId, t?.signature_path],
    enabled: !!teacherId && !!t?.signature_path?.startsWith(`${doc.school_id}/`),
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("school-official-assets")
        .createSignedUrl(t!.signature_path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  return {
    name: t ? `${t.first_name} ${t.last_name}`.trim() : fallbackName,
    tsc: t?.tsc_number?.trim() ?? "",
    stream: streamValue(own.stream) ?? streamValue(linked.data?.stream) ?? "",
    signatureUrl: signature.data ?? null,
  };
}
export type DocTeacher = ReturnType<typeof useDocTeacher>;

export const asOptions = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));

export function statusTone(s: string): "default" | "secondary" | "outline" | "destructive" {
  return s === "approved"
    ? "default"
    : s === "failed"
      ? "destructive"
      : s === "review" || s === "processing"
        ? "secondary"
        : "outline";
}
export const STATUS_LABEL: Record<string, string> = {
  none: "Not read",
  processing: "Reading…",
  review: "Awaiting review",
  failed: "Reading failed",
  approved: "Approved",
  draft: "Draft",
};
