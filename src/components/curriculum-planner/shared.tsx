import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type ClDocument = Database["public"]["Tables"]["cl_documents"]["Row"];
export type ClEntry = Database["public"]["Tables"]["cl_curriculum_entries"]["Row"];
export type ClGenerated = Database["public"]["Tables"]["cl_generated_docs"]["Row"];

export const BUCKET = "curriculum-library";

export function useClDocuments() {
  return useQuery({
    queryKey: ["cl-documents"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cl_documents").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

export function useGeneratedDocs() {
  return useQuery({
    queryKey: ["cl-generated"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cl_generated_docs")
        .select("id, kind, title, grade, learning_area, academic_year, term, week, lesson, status, version, scheme_id, school_id, design_id, created_at, updated_at")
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
      return data ?? { id: true, default_weeks: 12, default_lessons_per_week: 5, default_duration_minutes: 40, teacher_name: "", updated_at: "" };
    },
  });
}

/** School name and (when enabled) logo for printed documents. */
export function usePrintIdentity(schoolId: string | null) {
  return useQuery({
    queryKey: ["cl-print-identity", schoolId],
    enabled: !!schoolId,
    queryFn: async () => {
      const [{ data: school }, { data: ps }] = await Promise.all([
        supabase.from("schools").select("name").eq("id", schoolId!).maybeSingle(),
        supabase.from("school_print_settings").select("*").eq("school_id", schoolId!).maybeSingle(),
      ]);
      let logoUrl: string | null = null;
      if (ps?.show_logo && ps.logo_path) logoUrl = (await supabase.storage.from("school_assets").createSignedUrl(ps.logo_path, 3600)).data?.signedUrl ?? null;
      return { name: school?.name ?? "", logoUrl };
    },
  });
}

export function FieldBlock({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return <div className="space-y-1.5"><Label htmlFor={htmlFor}>{label}</Label>{children}</div>;
}

export function SimpleSelect({ id, value, onChange, options, placeholder }: { id?: string; value: string; onChange: (v: string) => void; options: readonly { value: string; label: string }[]; placeholder?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id}><SelectValue placeholder={placeholder ?? "Choose"} /></SelectTrigger>
      <SelectContent>{options.filter((o) => o.value !== "").map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export const asOptions = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));

export function statusTone(s: string): "default" | "secondary" | "outline" | "destructive" {
  return s === "approved" ? "default" : s === "failed" ? "destructive" : s === "review" || s === "processing" ? "secondary" : "outline";
}
export const STATUS_LABEL: Record<string, string> = { none: "Not read", processing: "Reading…", review: "Awaiting review", failed: "Reading failed", approved: "Approved", draft: "Draft" };
