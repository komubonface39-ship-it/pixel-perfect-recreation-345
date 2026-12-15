import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import {
  applyGeneratedContent,
  createRecordRows,
  preserveRecordSources,
  recordsCalendar,
  recordsContentSchema,
  safeRemark,
  syncRecordSchedule,
} from "./planner-records";
import type { SchemeContent } from "./curriculum-planner";
import { loadCurriculumCalendar } from "./curriculum-calendar.server";
import { applySavedTermDates } from "./scheme-term-dates";

type Context = {
  supabase: import("@supabase/supabase-js").SupabaseClient<Database>;
  userId: string;
};
async function assertAdmin(ctx: Context) {
  const { data, error } = await ctx.supabase.rpc("is_system_admin", { _uid: ctx.userId });
  if (error || !data) throw new Error("Only the System Administrator can access Records of Work.");
}
const location = z.object({ id: z.string().uuid(), schoolId: z.string().uuid() });

export const createPlannerRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        schemeId: z.string().uuid(),
        schoolId: z.string().uuid(),
        teacher: z.string().max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: scheme, error } = await sb
      .from("cl_generated_docs")
      .select("*")
      .eq("id", data.schemeId)
      .eq("kind", "scheme")
      .eq("status", "approved")
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (error || !scheme?.design_id)
      throw new Error("Choose an approved scheme linked to a curriculum design for this school.");
    const { data: design } = await sb
      .from("cl_documents")
      .select("*")
      .eq("id", scheme.design_id)
      .eq("doc_type", "curriculum_design")
      .maybeSingle();
    if (!design || design.grade !== scheme.grade || design.learning_area !== scheme.learning_area)
      throw new Error("The curriculum design does not match the scheme.");
    const { data: entries, error: entryError } = await sb
      .from("cl_curriculum_entries")
      .select("*")
      .eq("document_id", design.id)
      .eq("status", "approved")
      .order("position");
    if (entryError || !entries?.length)
      throw new Error("Review and approve the curriculum entries first.");
    const source = scheme.content as unknown as SchemeContent;
    const content = recordsContentSchema.parse({
      scheme_version: scheme.version,
      scheme_title: scheme.title,
      design_title: design.title,
      teacher: data.teacher,
      class_name: source.stream ?? "",
      ...(source.teaching_days ? { teaching_days: source.teaching_days } : {}),
      ...(source.teacher_id ? { teacher_id: source.teacher_id } : {}),
      ...(source.term_start ? { term_start: source.term_start } : {}),
      ...(source.term_end ? { term_end: source.term_end } : {}),
      ...(source.daily_lesson_slots ? { daily_lesson_slots: source.daily_lesson_slots } : {}),
      ...(source.calendar_signature ? { calendar_signature: source.calendar_signature } : {}),
      ...(source.class_id ? { class_id: source.class_id } : {}),
      rows: createRecordRows(source, entries),
      special_entries: recordsCalendar(source),
    });
    const { data: saved, error: saveError } = await sb
      .from("cl_generated_docs")
      .insert({
        kind: "records_of_work",
        title: `${scheme.learning_area} ${scheme.grade} — Term ${scheme.term} ${scheme.academic_year} Records of Work`,
        school_id: data.schoolId,
        scheme_id: scheme.id,
        design_id: design.id,
        grade: scheme.grade,
        learning_area: scheme.learning_area,
        academic_year: scheme.academic_year,
        term: scheme.term,
        content: content as unknown as NonNullable<
          Database["public"]["Tables"]["cl_generated_docs"]["Insert"]["content"]
        >,
      })
      .select("id")
      .single();
    if (saveError || !saved) throw new Error("Records of Work could not be saved.");
    return saved;
  });

export const loadPlannerRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => location.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: doc, error } = await context.supabase
      .from("cl_generated_docs")
      .select("*")
      .eq("id", data.id)
      .eq("school_id", data.schoolId)
      .eq("kind", "records_of_work")
      .single();
    if (error || !doc) throw new Error("Records of Work not found for this school.");
    return doc;
  });
export const savePlannerRecords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    location
      .extend({ version: z.number().int().positive(), content: recordsContentSchema })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: doc } = await sb
      .from("cl_generated_docs")
      .select("*")
      .eq("id", data.id)
      .eq("school_id", data.schoolId)
      .eq("kind", "records_of_work")
      .maybeSingle();
    if (!doc || doc.version !== data.version)
      throw new Error(
        "This record was changed elsewhere. Reload before saving; your edits have not overwritten it.",
      );
    const original = recordsContentSchema.parse(doc.content);
    const content = preserveRecordSources(original, data.content);
    const { data: saved, error } = await sb
      .from("cl_generated_docs")
      .update({
        content: content as unknown as NonNullable<
          Database["public"]["Tables"]["cl_generated_docs"]["Update"]["content"]
        >,
      })
      .eq("id", doc.id)
      .eq("version", data.version)
      .select("*")
      .maybeSingle();
    if (error || !saved)
      throw new Error(
        "Save did not complete or the record changed elsewhere. Your edits are kept; reload before retrying.",
      );
    return saved;
  });
/** Applies the scheme's current weeks and breaks to an existing record without touching recorded work. */
export const syncPlannerRecordsSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => location.extend({ version: z.number().int().positive() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: doc } = await sb
      .from("cl_generated_docs")
      .select("*")
      .eq("id", data.id)
      .eq("school_id", data.schoolId)
      .eq("kind", "records_of_work")
      .maybeSingle();
    if (!doc || doc.version !== data.version || !doc.scheme_id)
      throw new Error("Save or reload the record before updating its schedule.");
    const { data: scheme } = await sb
      .from("cl_generated_docs")
      .select("version, status, content, school_id, academic_year, term, grade, learning_area")
      .eq("id", doc.scheme_id)
      .eq("kind", "scheme")
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (!scheme) throw new Error("The scheme of work for this record could not be found.");
    const before = recordsContentSchema.parse(doc.content);
    if (scheme.status !== "approved") return doc;
    const schemeContent = scheme.content as unknown as SchemeContent;
    let scheduleSource = schemeContent;
    if (schemeContent.calendar_signature) {
      if (
        scheme.academic_year === null ||
        scheme.term === null ||
        !scheme.grade ||
        !scheme.learning_area
      ) {
        throw new Error(
          "The scheme is missing its school term or curriculum details, so its calendar cannot be refreshed.",
        );
      }
      try {
        const calendar = await loadCurriculumCalendar(sb, {
          schoolId: data.schoolId,
          academicYear: scheme.academic_year,
          termNumber: scheme.term,
          grade: scheme.grade,
          learningArea: scheme.learning_area,
          mode: schemeContent.class_id ? "timetable" : "manual",
          ...(schemeContent.class_id ? { classId: schemeContent.class_id } : {}),
          ...(!schemeContent.class_id && schemeContent.daily_lesson_slots
            ? { dailyLessonSlots: schemeContent.daily_lesson_slots }
            : {}),
        });
        if (calendar.signature !== schemeContent.calendar_signature) {
          scheduleSource = applySavedTermDates(schemeContent, calendar.term, calendar.events, {
            dailyLessonSlots: calendar.dailyLessonSlots,
            calendarSignature: calendar.signature,
          });
        }
      } catch (error) {
        throw new Error(
          error instanceof Error
            ? error.message
            : "The current school calendar could not be loaded.",
        );
      }
    }
    const calendarChanged = scheduleSource.calendar_signature !== before.calendar_signature;
    if (scheme.version === before.scheme_version && !calendarChanged) return doc;
    const content = recordsContentSchema.parse(
      syncRecordSchedule(before, scheduleSource, scheme.version),
    );
    const { data: saved, error } = await sb
      .from("cl_generated_docs")
      .update({
        content: content as unknown as NonNullable<
          Database["public"]["Tables"]["cl_generated_docs"]["Update"]["content"]
        >,
      })
      .eq("id", doc.id)
      .eq("version", data.version)
      .select("*")
      .maybeSingle();
    if (error || !saved)
      throw new Error("The record changed elsewhere. Reload before updating its schedule.");
    return saved;
  });
export const suggestPlannerRemark = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    location
      .extend({
        version: z.number().int().positive(),
        index: z.number().int().nonnegative(),
        actualWork: z.string().max(12000),
        activities: z.string().max(12000),
        evidence: z.string().max(12000),
        status: z.enum(["Covered", "Partially Covered", "Not Covered", "Postponed"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: doc } = await context.supabase
      .from("cl_generated_docs")
      .select("*")
      .eq("id", data.id)
      .eq("school_id", data.schoolId)
      .eq("kind", "records_of_work")
      .maybeSingle();
    if (!doc || doc.version !== data.version)
      throw new Error("Reload the saved record before requesting a remark.");
    const content = recordsContentSchema.parse(doc.content);
    const source = content.rows[data.index];
    if (!source || !doc.design_id) throw new Error("Curriculum-linked lesson not found.");
    const { data: entry } = await context.supabase
      .from("cl_curriculum_entries")
      .select("*")
      .eq("id", source.entry_id)
      .eq("document_id", doc.design_id)
      .eq("status", "approved")
      .maybeSingle();
    if (!entry)
      throw new Error(
        "This curriculum entry is no longer approved. Review it before suggesting a remark.",
      );
    const row = {
      ...source,
      specific_outcomes: entry.specific_outcomes,
      learning_experiences: entry.learning_experiences,
      assessment_methods: entry.assessment_methods,
      actual_work: data.actualWork,
      actual_activities: data.activities,
      assessment_evidence: data.evidence,
      status: data.status,
    };
    const safe = safeRemark(row);
    if (safe) return { ok: true as const, remark: safe };
    const { generateRecordRemark } = await import("./planner-records-remark.server");
    return generateRecordRemark(row);
  });
/** Fills WORK COVERED, outcomes, activities and remark suggestions for a range of lessons; teacher fields are untouched. */
export const generatePlannerRecordContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    location
      .extend({
        version: z.number().int().positive(),
        start: z.number().int().nonnegative(),
        count: z.number().int().min(1).max(15),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: doc } = await sb
      .from("cl_generated_docs")
      .select("*")
      .eq("id", data.id)
      .eq("school_id", data.schoolId)
      .eq("kind", "records_of_work")
      .maybeSingle();
    if (!doc || doc.version !== data.version || !doc.design_id)
      return {
        ok: false as const,
        error: "Save or reload the record before generating lesson content.",
      };
    const content = recordsContentSchema.parse(doc.content);
    const slice = content.rows.slice(data.start, data.start + data.count);
    if (!slice.length) return { ok: false as const, error: "No lessons in that range." };
    const ids = [...new Set(slice.map((r) => r.entry_id))];
    const { data: entries } = await sb
      .from("cl_curriculum_entries")
      .select("*")
      .eq("document_id", doc.design_id)
      .eq("status", "approved")
      .in("id", ids);
    if ((entries?.length ?? 0) !== ids.length)
      return {
        ok: false as const,
        error: "Some curriculum entries are no longer approved. Review them first.",
      };
    const rows = slice.map((r) => {
      const e = entries!.find((x) => x.id === r.entry_id)!;
      return {
        ...r,
        specific_outcomes: e.specific_outcomes,
        learning_experiences: e.learning_experiences,
      };
    });
    const { generateLessonContent } = await import("./planner-records-content.server");
    const result = await generateLessonContent(rows);
    if (!result.ok) return result;
    const next = {
      ...content,
      rows: applyGeneratedContent(content.rows, data.start, result.items),
    };
    const { data: saved, error } = await sb
      .from("cl_generated_docs")
      .update({
        content: next as unknown as NonNullable<
          Database["public"]["Tables"]["cl_generated_docs"]["Update"]["content"]
        >,
      })
      .eq("id", doc.id)
      .eq("version", data.version)
      .select("*")
      .maybeSingle();
    if (error || !saved)
      return {
        ok: false as const,
        error: "The record changed elsewhere. Reload before generating.",
      };
    return { ok: true as const, doc: saved };
  });
