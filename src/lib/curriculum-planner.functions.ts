import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { scheduledDates } from "./scheme-calendar";
import { applySavedTermDates } from "./scheme-term-dates";
import { loadCurriculumCalendar } from "./curriculum-calendar.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson, ENTRY_SCHEMA, LESSON_SCHEMA } from "./curriculum-planner.server";
import {
  allocateSlots,
  selectEntries,
  type ClEntryFields,
  type SchemeContent,
  type SchemeRow,
  type LessonPlanContent,
} from "./curriculum-planner";
import {
  assembleSchemeRows,
  DETAILED_SCHEME_INSTRUCTIONS,
  isSupportingDocument,
  type SupportingPage,
} from "./scheme-generation";

const MAX_EXTRACT_BYTES = 15 * 1024 * 1024;
type Ctx = {
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >;
  userId: string;
};

async function isSystemAdmin(ctx: Ctx) {
  const { data } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .eq("role", "system_admin")
    .limit(1);
  return (data ?? []).length > 0;
}

async function isActiveSchoolTeacher(ctx: Ctx, schoolId: string) {
  const { data: role } = await ctx.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", ctx.userId)
    .eq("school_id", schoolId)
    .in("role", ["teacher", "class_teacher"])
    .limit(1)
    .maybeSingle();
  if (!role) return false;
  const { data: school } = await ctx.supabase
    .from("schools")
    .select("id")
    .eq("id", schoolId)
    .eq("status", "active")
    .maybeSingle();
  return !!school;
}

const DENIED = {
  ok: false as const,
  error: "This feature is available to teachers linked to an active, registered school.",
};

/** Reads a stored curriculum design PDF (including scanned pages) and saves the entries as drafts for review. */
export const extractLibraryDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ documentId: z.string().uuid() }).parse(d))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ ok: true; count: number } | { ok: false; error: string }> => {
      if (!(await isSystemAdmin(context))) return DENIED;
      const sb = context.supabase;
      const { data: doc } = await sb
        .from("cl_documents")
        .select("*")
        .eq("id", data.documentId)
        .maybeSingle();
      if (!doc) return { ok: false, error: "Document not found." };
      if (doc.file_size > MAX_EXTRACT_BYTES)
        return {
          ok: false,
          error: "This PDF is over 15 MB. Split it into smaller parts to read it.",
        };
      await sb
        .from("cl_documents")
        .update({
          extraction_status: "processing",
          extraction_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", doc.id);
      const fail = async (error: string) => {
        await sb
          .from("cl_documents")
          .update({ extraction_status: "failed", extraction_error: error })
          .eq("id", doc.id);
        return { ok: false as const, error };
      };
      const file = await sb.storage.from("curriculum-library").download(doc.file_path);
      if (file.error || !file.data) return fail("The stored PDF could not be opened.");
      const b64 = Buffer.from(await file.data.arrayBuffer()).toString("base64");
      const result = await aiJson<{ entries: (ClEntryFields & { confidence: number })[] }>({
        schemaName: "curriculum_design",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["entries"],
          properties: { entries: { type: "array", items: ENTRY_SCHEMA } },
        },
        instructions: [
          "You read Kenyan KICD CBC curriculum design documents, including scanned pages (read them with OCR).",
          `This is the curriculum design for ${doc.learning_area}, ${doc.grade}.`,
          "For EVERY sub-strand produce one entry, in document order, with: strand, sub_strand, specific_outcomes, key_inquiry_questions, learning_experiences (suggested learning experiences), core_competencies, values_text (values), pcis (pertinent and contemporary issues), resources (suggested learning resources), assessment_methods, suggested_lessons (the number of lessons the design allocates, or null).",
          "Copy the official wording. Never invent, summarise into new content, or fill gaps from general knowledge: leave a field as an empty string when the document does not state it.",
          "List items on separate lines. confidence is 0-1 for how clearly the entry was read.",
        ].join(" "),
        content: [
          {
            type: "input_text",
            text: "Extract every strand and sub-strand from this curriculum design.",
          },
          {
            type: "input_file",
            filename: doc.file_name,
            file_data: `data:application/pdf;base64,${b64}`,
          },
        ],
      });
      if (!result.ok) return fail(result.error);
      const entries = (result.value.entries ?? []).filter(
        (e) => e.strand.trim() && e.sub_strand.trim(),
      );
      if (!entries.length) return fail("No strands or sub-strands could be read from this PDF.");
      await sb
        .from("cl_curriculum_entries")
        .delete()
        .eq("document_id", doc.id)
        .eq("status", "draft");
      const { count } = await sb
        .from("cl_curriculum_entries")
        .select("id", { count: "exact", head: true })
        .eq("document_id", doc.id);
      const offset = count ?? 0;
      const { error } = await sb.from("cl_curriculum_entries").insert(
        entries.map((e, i) => ({
          document_id: doc.id,
          position: offset + i,
          strand: e.strand,
          sub_strand: e.sub_strand,
          specific_outcomes: e.specific_outcomes,
          key_inquiry_questions: e.key_inquiry_questions,
          learning_experiences: e.learning_experiences,
          core_competencies: e.core_competencies,
          values_text: e.values_text,
          pcis: e.pcis,
          resources: e.resources,
          assessment_methods: e.assessment_methods,
          suggested_lessons: e.suggested_lessons,
          confidence: Math.max(0, Math.min(1, e.confidence)),
          status: "draft",
        })),
      );
      if (error) return fail("The extracted entries could not be saved.");
      await sb
        .from("cl_documents")
        .update({ extraction_status: "review", extraction_error: null })
        .eq("id", doc.id);
      return { ok: true, count: entries.length };
    },
  );

const schemeInput = z.object({
  designId: z.string().uuid(),
  schoolId: z.string().uuid().nullable(),
  academicYear: z.number().int().min(2000).max(2100),
  term: z.number().int().min(1).max(3),
  weeks: z.number().int().min(1).max(16),
  capacityMode: z.enum(["timetable", "manual"]).default("timetable"),
  classId: z.string().uuid().optional(),
  manualTeachingDays: z.number().int().min(1).max(7).optional(),
  manualLessonsPerDay: z.number().int().min(1).max(20).optional(),
  entryIds: z.array(z.string().uuid()).max(500).optional(),
  supportingDocumentIds: z.array(z.string().uuid()).max(3).default([]),
  termStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  lessonMinutes: z.number().int().min(10).max(180).optional(),
  teacherId: z.string().uuid().optional(),
  stream: z.string().max(60).optional(),
});

/** Builds a weekly scheme from APPROVED entries only. Strands and sub-strands come from the design, never the AI. */
export const generateScheme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => schemeInput.parse(d))
  .handler(
    async ({
      data,
      context,
    }): Promise<
      { ok: true; id: string; unscheduledCount: number } | { ok: false; error: string }
    > => {
      const admin = await isSystemAdmin(context);
      if (!admin && (!data.schoolId || !(await isActiveSchoolTeacher(context, data.schoolId)))) return DENIED;
      if (!admin && data.supportingDocumentIds.length) return { ok: false, error: "Teacher accounts can use approved curriculum designs; supporting library PDFs are managed by the System Administrator." };
      const sb = context.supabase;
      const { data: doc } = await sb
        .from("cl_documents")
        .select("*")
        .eq("id", data.designId)
        .maybeSingle();
      if (!doc || doc.doc_type !== "curriculum_design")
        return { ok: false, error: "Curriculum design not found." };
      let calendar: Awaited<ReturnType<typeof loadCurriculumCalendar>> | null = null;
      let dailyLessonSlots: { day: number; lessons: number }[];
      let lessonsPerWeek: number;
      if (data.schoolId) {
        try {
          calendar = await loadCurriculumCalendar(sb, {
            schoolId: data.schoolId,
            academicYear: data.academicYear,
            termNumber: data.term,
            grade: doc.grade,
            learningArea: doc.learning_area,
            mode: data.capacityMode,
            ...(data.classId ? { classId: data.classId } : {}),
            ...(data.manualTeachingDays ? { manualTeachingDays: data.manualTeachingDays } : {}),
            ...(data.manualLessonsPerDay ? { manualLessonsPerDay: data.manualLessonsPerDay } : {}),
          });
        } catch (error) {
          return {
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : "The school calendar and teaching timetable could not be loaded.",
          };
        }
        dailyLessonSlots = calendar.dailyLessonSlots;
        lessonsPerWeek = calendar.lessonsPerWeek;
      } else {
        if (
          data.capacityMode !== "manual" ||
          !data.manualTeachingDays ||
          !data.manualLessonsPerDay
        ) {
          return {
            ok: false,
            error:
              "Choose an explicit teaching capacity when the scheme is not linked to a school.",
          };
        }
        const manualLessonsPerDay = data.manualLessonsPerDay;
        dailyLessonSlots = Array.from({ length: data.manualTeachingDays }, (_, i) => ({
          day: i + 1,
          lessons: manualLessonsPerDay,
        }));
        lessonsPerWeek = dailyLessonSlots.reduce((sum, day) => sum + day.lessons, 0);
      }
      const totalSlots = data.weeks * lessonsPerWeek;
      if (totalSlots > 500)
        return {
          ok: false,
          error:
            "This timetable would create more than 500 curriculum lesson rows. Reduce the planning weeks or use a smaller weekly capacity.",
        };
      const { data: allEntries } = await sb
        .from("cl_curriculum_entries")
        .select("*")
        .eq("document_id", doc.id)
        .eq("status", "approved")
        .order("position");
      if (!allEntries?.length)
        return {
          ok: false,
          error: "This design has no approved strands yet. Review and approve them first.",
        };
      const entries = selectEntries(allEntries, data.entryIds);
      if (!entries.length)
        return { ok: false, error: "Select at least one approved sub-strand to include." };
      const generationSlots = Math.max(totalSlots, entries.length);
      if (generationSlots > 500)
        return {
          ok: false,
          error:
            "The selected curriculum contains more than 500 required lesson rows. Select fewer curriculum entries; none have been omitted.",
        };
      const slots = allocateSlots(
        entries.map((e) => e.suggested_lessons),
        generationSlots,
      );
      const plan = slots.map((ei, slot) => {
        const entry = entries[ei];
        if (!entry) throw new Error("Invalid curriculum allocation.");
        return {
          slot,
          week: Math.floor(slot / lessonsPerWeek) + 1,
          lesson: (slot % lessonsPerWeek) + 1,
          entry,
        };
      });
      const uniq = [...new Set(slots)];
      const source = uniq
        .map((ei) => {
          const e = entries[ei];
          if (!e) throw new Error("Invalid curriculum entry.");
          return `ENTRY ${ei}: Strand: ${e.strand} | Sub-strand: ${e.sub_strand}
Outcomes: ${e.specific_outcomes}
Inquiry questions: ${e.key_inquiry_questions}
Experiences: ${e.learning_experiences}
Resources: ${e.resources}
Assessment: ${e.assessment_methods}`;
        })
        .join("\n\n");
      const slotList = plan
        .map((p) => `slot ${p.slot}: week ${p.week} lesson ${p.lesson} -> ENTRY ${slots[p.slot]}`)
        .join("\n");
      const { generateDetailedScheme, readSupportingPdf } =
        await import("./detailed-scheme.server");
      const pages: SupportingPage[] = [];
      const ids = [...new Set(data.supportingDocumentIds)];
      if (ids.length) {
        const { data: materials, error } = await sb.from("cl_documents").select("*").in("id", ids);
        if (
          error ||
          materials?.length !== ids.length ||
          materials.some((m) => !isSupportingDocument(m, doc))
        ) {
          return {
            ok: false,
            error: "Choose supporting PDFs for this design's grade and learning area.",
          };
        }
        if (materials.reduce((sum, m) => sum + m.file_size, 0) > MAX_EXTRACT_BYTES) {
          return {
            ok: false,
            error: "Selected supporting PDFs exceed 15 MB combined. Choose smaller parts.",
          };
        }
        try {
          for (const material of materials) {
            const file = await sb.storage.from("curriculum-library").download(material.file_path);
            if (file.error || !file.data)
              return {
                ok: false,
                error: `Could not read “${material.title}”. Your selections are kept.`,
              };
            const text = await readSupportingPdf(new Uint8Array(await file.data.arrayBuffer()));
            if (!text.some((t) => t.trim().length >= 24))
              return {
                ok: false,
                error: `“${material.title}” has no readable text. Upload a searchable/OCR version to use verified page references.`,
              };
            text.forEach((t, i) => {
              if (t.trim())
                pages.push({
                  documentId: material.id,
                  title: material.title,
                  page: i + 1,
                  text: t,
                });
            });
          }
        } catch {
          return {
            ok: false,
            error: "A supporting PDF could not be read. Try an unlocked searchable PDF.",
          };
        }
      }
      const supportingText = pages
        .map((p) => `DOCUMENT ${p.documentId} | TITLE ${p.title} | PDF PAGE ${p.page}
${p.text}`)
        .join("\n\n");
      if (supportingText.length > 400000)
        return {
          ok: false,
          error:
            "Supporting materials contain too much text. Select smaller PDF sections and try again.",
        };
      const { chargeAi, refundAi } = await import("./ai-billing.server");
      const credit = data.schoolId
        ? await chargeAi(
            data.schoolId,
            "schemes",
            context.userId,
            `${doc.learning_area} ${doc.grade} Term ${data.term} ${data.academicYear}`,
          )
        : null;
      if (credit && !credit.ok) return credit;
      const giveBack = async () => {
        if (credit?.ok) await refundAi(credit.usageId);
      };
      const result = await generateDetailedScheme(
        `Prepare ${doc.learning_area}, ${doc.grade}, Term ${data.term} ${data.academicYear}.
${DETAILED_SCHEME_INSTRUCTIONS}`,
        `APPROVED KICD ENTRIES:
${source}

SLOTS:
${slotList}

SUPPORTING UPLOADED MATERIALS:
${supportingText || "None selected. Use the approved design only; do not invent textbook references."}`,
      ).catch(async (e: unknown) => {
        await giveBack();
        throw e;
      });
      if (!result.ok) {
        await giveBack();
        return result;
      }
      let rows: SchemeRow[];
      try {
        rows = assembleSchemeRows(plan, result.value, pages);
      } catch (error) {
        await giveBack();
        return {
          ok: false,
          error: error instanceof Error ? error.message : "The scheme is incomplete; please retry.",
        };
      }
      const baseContent: SchemeContent = {
        rows,
        weeks: data.weeks,
        lessons_per_week: lessonsPerWeek,
        daily_lesson_slots: dailyLessonSlots,
        ...(data.termStart ? { term_start: data.termStart } : {}),
        ...(data.lessonMinutes ? { lesson_minutes: data.lessonMinutes } : {}),
        ...(data.teacherId ? { teacher_id: data.teacherId } : {}),
        ...(calendar?.classId ? { class_id: calendar.classId } : {}),
        ...(calendar?.classId
          ? calendar.stream
            ? { stream: calendar.stream }
            : {}
          : data.stream?.trim()
            ? { stream: data.stream.trim() }
            : {}),
      };
      const content: SchemeContent = calendar
        ? applySavedTermDates(baseContent, calendar.term, calendar.events, {
            dailyLessonSlots,
            calendarSignature: calendar.signature,
          })
        : baseContent;
      const unscheduledCount = content.rows.filter(
        (row) => row.schedule_status === "unscheduled",
      ).length;
      const { data: saved, error } = await sb
        .from("cl_generated_docs")
        .insert({
          kind: "scheme",
          title: `${doc.learning_area} ${doc.grade} — Term ${data.term} ${data.academicYear} Scheme of Work`,
          school_id: data.schoolId,
          design_id: doc.id,
          grade: doc.grade,
          learning_area: doc.learning_area,
          academic_year: data.academicYear,
          term: data.term,
          content: content as never,
        })
        .select("id")
        .single();
      if (error || !saved) {
        await giveBack();
        return {
          ok: false,
          error: "The scheme was generated but could not be saved. Please try again.",
        };
      }
      return { ok: true, id: saved.id, unscheduledCount };
    },
  );

/** Generates a detailed lesson plan for one scheme row, grounded in the scheme and its official entry. */
export const generateLessonPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        schemeId: z.string().uuid(),
        week: z.number().int().min(1),
        lesson: z.number().int().min(1),
        date: z.string().max(20),
        duration: z.string().max(40),
      })
      .parse(d),
  )
  .handler(
    async ({ data, context }): Promise<{ ok: true; id: string } | { ok: false; error: string }> => {
      const admin = await isSystemAdmin(context);
      const sb = context.supabase;
      const { data: scheme } = await sb
        .from("cl_generated_docs")
        .select("*")
        .eq("id", data.schemeId)
        .eq("kind", "scheme")
        .maybeSingle();
      if (!scheme) return { ok: false, error: "Scheme of work not found." };
      if (!admin && (!scheme.school_id || !(await isActiveSchoolTeacher(context, scheme.school_id)))) return DENIED;
      const source = scheme.content as unknown as SchemeContent;
      const rowIndex = (source.rows ?? []).findIndex(
        (r) => r.week === data.week && r.lesson === data.lesson,
      );
      const row = source.rows?.[rowIndex];
      if (!row || row.schedule_status === "unscheduled")
        return { ok: false, error: "That lesson has no available teaching period in this term." };
      if (source.calendar_signature && data.date !== scheduledDates(source)[rowIndex]) {
        return {
          ok: false,
          error:
            "Use the teaching date assigned by the reviewed school calendar. Change the scheme schedule if this lesson needs to move.",
        };
      }
      let entry: {
        core_competencies: string;
        values_text: string;
        pcis: string;
        learning_experiences: string;
      } | null = null;
      if (scheme.design_id) {
        const { data: e } = await sb
          .from("cl_curriculum_entries")
          .select("core_competencies, values_text, pcis, learning_experiences")
          .eq("document_id", scheme.design_id)
          .eq("status", "approved")
          .eq("sub_strand", row.sub_strand)
          .limit(1)
          .maybeSingle();
        entry = e;
      }
      const { chargeAi, refundAi } = await import("./ai-billing.server");
      const credit = scheme.school_id
        ? await chargeAi(
            scheme.school_id,
            "lesson_plans",
            context.userId,
            `${scheme.learning_area} ${scheme.grade} Week ${data.week} Lesson ${data.lesson}`,
          )
        : null;
      if (credit && !credit.ok) return credit;
      const giveBack = async () => {
        if (credit?.ok) await refundAi(credit.usageId);
      };
      const result = await aiJson<
        Omit<LessonPlanContent, "date" | "duration" | "strand" | "sub_strand">
      >({
        schemaName: "lesson_plan",
        schema: LESSON_SCHEMA,
        effort: "medium",
        instructions: [
          `You are an experienced Kenyan CBC teacher writing a detailed lesson plan for ${scheme.learning_area}, ${scheme.grade}, lesson duration ${data.duration}.`,
          "Base everything on the scheme row and the official curriculum entry provided. Keep official outcomes, competencies, values and PCIs; do not invent new ones (leave a field empty if none is given).",
          "procedure must have exactly three stages named 'Introduction', 'Lesson development' and 'Conclusion'. Write practical, specific, step-by-step classroom activities with timings, questions the teacher asks, materials used and what learners do in groups/pairs. Never write generic lines like 'Teacher explains while learners listen'.",
          "Lesson development should contain numbered steps drawn from the suggested learning experiences. Give concrete assessment for each stage (observation, oral questions, checklist items).",
          "Write differentiated learning, remedial and enrichment activities specific to this content; homework only when appropriate (else empty). teacher_reflection and lesson_evaluation are short prompts the teacher completes after teaching.",
        ].join(" "),
        content: [
          {
            type: "input_text",
            text: `SCHEME ROW:
Strand: ${row.strand}
Sub-strand: ${row.sub_strand}
Outcomes: ${row.specific_outcomes}
Experiences: ${row.learning_experiences}
Inquiry questions: ${row.key_inquiry_questions}
Resources: ${row.resources}
Assessment: ${row.assessment_methods}

OFFICIAL ENTRY:
Core competencies: ${entry?.core_competencies ?? ""}
Values: ${entry?.values_text ?? ""}
PCIs: ${entry?.pcis ?? ""}
Suggested learning experiences: ${entry?.learning_experiences ?? ""}`,
          },
        ],
      });
      if (!result.ok) {
        await giveBack();
        return result;
      }
      const content: LessonPlanContent = {
        ...result.value,
        date: data.date || scheduledDates(source)[rowIndex] || "",
        duration: data.duration,
        strand: row.strand,
        sub_strand: row.sub_strand,
        ...(row.assessment_methods ? { assessment_methods: row.assessment_methods } : {}),
        ...(source.teacher_id ? { teacher_id: source.teacher_id } : {}),
        ...(source.stream ? { stream: source.stream } : {}),
      };
      const { data: saved, error } = await sb
        .from("cl_generated_docs")
        .insert({
          kind: "lesson_plan",
          title: `${scheme.learning_area} ${scheme.grade} — Week ${data.week} Lesson ${data.lesson}`,
          school_id: scheme.school_id,
          design_id: scheme.design_id,
          scheme_id: scheme.id,
          grade: scheme.grade,
          learning_area: scheme.learning_area,
          academic_year: scheme.academic_year,
          term: scheme.term,
          week: data.week,
          lesson: data.lesson,
          content: content as never,
        })
        .select("id")
        .single();
      if (error || !saved) {
        await giveBack();
        return {
          ok: false,
          error: "The lesson plan was generated but could not be saved. Please try again.",
        };
      }
      return { ok: true, id: saved.id };
    },
  );

/** Suggests planning remarks for a saved scheme; returns suggestions only, teacher remarks are never changed. */
export const suggestSchemeRemarks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        version: z.number().int(),
        from: z.number().int().min(0),
        count: z.number().int().min(1).max(25),
      })
      .parse(d),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<
      | { ok: true; items: { index: number; remark: string }[]; total: number }
      | { ok: false; error: string }
    > => {
      const admin = await isSystemAdmin(context);
      const { data: doc } = await context.supabase
        .from("cl_generated_docs")
        .select("kind, version, content, school_id, created_by")
        .eq("id", data.id)
        .maybeSingle();
      if (!doc || doc.kind !== "scheme") return { ok: false, error: "Scheme not found." };
      if (!admin && (!doc.school_id || doc.created_by !== context.userId || !(await isActiveSchoolTeacher(context, doc.school_id)))) return DENIED;
      if (doc.version !== data.version)
        return { ok: false, error: "Save or reload this scheme before suggesting remarks." };
      const rows = (doc.content as unknown as SchemeContent).rows ?? [];
      const batch = rows
        .slice(data.from, data.from + data.count)
        .map((row, k) => ({ index: data.from + k, row }));
      if (!batch.length) return { ok: true, items: [], total: rows.length };
      const { suggestSchemeRemarkBatch } = await import("./scheme-remarks.server");
      const r = await suggestSchemeRemarkBatch(batch);
      return r.ok ? { ...r, total: rows.length } : r;
    },
  );


const LAB_MANUAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "purpose", "curriculum_link", "background", "learning_outcomes", "apparatus", "materials", "hazards", "safety_precautions", "teacher_preparation", "procedure", "observation_table", "expected_observations", "analysis_questions", "conclusion_prompt", "assessment", "disposal", "teacher_notes", "observation_checklist", "risk_level", "supervision"],
  properties: {
    title: { type: "string" },
    purpose: { type: "string" },
    curriculum_link: { type: "string" },
    background: { type: "string" },
    learning_outcomes: { type: "array", items: { type: "string" } },
    apparatus: { type: "array", items: { type: "string" } },
    materials: { type: "array", items: { type: "string" } },
    hazards: { type: "array", items: { type: "string" } },
    safety_precautions: { type: "array", items: { type: "string" } },
    teacher_preparation: { type: "array", items: { type: "string" } },
    procedure: { type: "array", items: { type: "string" } },
    observation_table: { type: "array", items: { type: "object", additionalProperties: false, required: ["heading", "columns", "rows"], properties: { heading: { type: "string" }, columns: { type: "array", items: { type: "string" } }, rows: { type: "integer" } } } },
    expected_observations: { type: "array", items: { type: "string" } },
    analysis_questions: { type: "array", items: { type: "string" } },
    conclusion_prompt: { type: "string" },
    assessment: { type: "array", items: { type: "string" } },
    disposal: { type: "array", items: { type: "string" } },
    teacher_notes: { type: "array", items: { type: "string" } },
    observation_checklist: { type: "array", items: { type: "object", additionalProperties: false, required: ["action", "indicator", "ee", "me", "ae", "be"], properties: { action: { type: "string" }, indicator: { type: "string" }, ee: { type: "string" }, me: { type: "string" }, ae: { type: "string" }, be: { type: "string" } } } },
    risk_level: { type: "string", enum: ["low", "moderate", "high", "not_assessed"] },
    supervision: { type: "string" }
  }
} as const;

/** Creates a STEM practical manual from one approved KICD curriculum entry. */
export const generateLaboratoryManual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    entryId: z.string().uuid(),
    schoolId: z.string().uuid(),
    activityType: z.enum(["hands_on", "demonstration", "fieldwork", "simulation"]),
    availableResources: z.string().max(3000).default(""),
    activityBrief: z.string().max(4000).default(""),
    learnerGroupSize: z.number().int().min(1).max(100).default(5),
    durationMinutes: z.number().int().min(10).max(240).default(60),
    localContext: z.string().max(1000).default(""),
  }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true; id: string } | { ok: false; error: string }> => {
    const sb = context.supabase;
    const { data: staffRoles } = await sb.from("user_roles").select("role").eq("user_id", context.userId).eq("school_id", data.schoolId);
    const allowedRoles = ["school_admin", "headteacher", "deputy_headteacher", "teacher", "class_teacher", "career_teacher", "sports_coordinator"];
    if (!(await isSystemAdmin(context)) && !(staffRoles ?? []).some((r) => allowedRoles.includes(r.role))) return { ok: false, error: "A school staff account is required to generate a Science laboratory manual." };
    const { data: entry, error: entryError } = await sb
      .from("cl_curriculum_entries")
      .select("id, document_id, strand, sub_strand, specific_outcomes, key_inquiry_questions, learning_experiences, core_competencies, values_text, pcis, resources, assessment_methods, status")
      .eq("id", data.entryId)
      .eq("status", "approved")
      .maybeSingle();
    if (entryError || !entry) return { ok: false, error: "Choose an approved curriculum entry. Draft or unreviewed entries cannot be used." };
    const { data: design } = await sb.from("cl_documents")
      .select("id, title, grade, learning_area")
      .eq("id", entry.document_id)
      .maybeSingle();
    if (!design) return { ok: false, error: "The approved curriculum design could not be found." };
    if (!/science/i.test(design.learning_area ?? "")) return { ok: false, error: "Laboratory manuals are available only for approved Science learning areas." };
    const { data: school } = await sb.from("schools").select("id").eq("id", data.schoolId).maybeSingle();
    if (!school) return { ok: false, error: "Select a valid school before generating the manual." };

    const { chargeAi, refundAi } = await import("./ai-billing.server");
    const credit = await chargeAi(data.schoolId, "lesson_plans", context.userId, `Laboratory manual: ${design.learning_area} ${design.grade} — ${entry.sub_strand}`);
    if (!credit.ok) return credit;
    const refund = async () => { if (credit.ok) await refundAi(credit.usageId); };

    const source = [
      `Approved design: ${design.title}`,
      `Grade: ${design.grade}; Learning area: ${design.learning_area}`,
      `Strand: ${entry.strand}; Sub-strand: ${entry.sub_strand}`,
      `Specific outcomes: ${entry.specific_outcomes}`,
      `Inquiry questions: ${entry.key_inquiry_questions}`,
      `Suggested learning experiences: ${entry.learning_experiences}`,
      `Teacher-selected practical activity (use this as the activity brief): ${data.activityBrief || "Develop a suitable practical activity directly from the approved sub-strand and its learning experiences."}`,
      `Approved resources: ${entry.resources}`,
      `Assessment methods: ${entry.assessment_methods}`,
      `Core competencies: ${entry.core_competencies}`,
      `Values: ${entry.values_text}; PCIs: ${entry.pcis}`,
      `Activity type: ${data.activityType}`,
      `Available resources: ${data.availableResources || "Not specified; do not assume specialist equipment is available."}`,
      `Learner group size: ${data.learnerGroupSize}; duration: ${data.durationMinutes} minutes`,
      `Local context: ${data.localContext || "Use a familiar Kenyan school context where relevant."}`,
    ].join("\\n");

    const generated = await aiJson<Record<string, unknown>>({
      schemaName: "stem_laboratory_manual",
      schema: LAB_MANUAL_SCHEMA,
      effort: "medium",
      instructions: [
        "You are a careful Kenyan STEM practical-work educator. Create a classroom-usable practical manual strictly aligned to the supplied approved CBC curriculum entry.",
        "Do not change, extend or invent official curriculum outcomes. Clearly separate curriculum wording from suggested practical activity.",
        "Design the practical activity specifically for the selected sub-strand and its approved learning experiences. Treat the teacher-selected activity brief as the requested activity; preserve it where safe and feasible, and explain any necessary safety adaptation.",
        "Safety is paramount. Never recommend tasting, smelling directly, touching unknown substances, mixing household chemicals, open flames, mains electricity, unsafe biological samples, or hazardous procedures for learners.",
        "If the activity cannot be made safe with the listed resources and age group, convert it to a teacher-led demonstration, simulation or field observation and explain why. Never fabricate safety certainty.",
        "Do not invent chemical concentrations, equipment specifications or disposal rules. Flag unknown hazards and require teacher risk assessment, school policy and local regulations before use.",
        "Prefer affordable, locally obtainable materials only when appropriate. Do not assume a laboratory exists. State when an activity is not suitable without specialist facilities.",
        "Give precise, numbered procedures, practical observation tables, analysis questions and assessment evidence. Use age-appropriate language and inclusive group roles.",
        "Create an observation checklist of practical learner actions grounded in the approved assessment methods. For each criterion provide distinct EE, ME, AE and BE descriptions so the teacher can tick one level for each learner. Do not invent an official KICD rubric; label it as an editable classroom observation aid.",
        "risk_level must be high or not_assessed whenever hazards cannot be confidently evaluated; supervision must clearly state the required adult supervision.",
      ].join(" "),
      content: [{ type: "input_text", text: source }],
    }).catch(async (error: unknown) => { await refund(); throw error; });
    if (!generated.ok) { await refund(); return generated; }

    const content = {
      ...generated.value,
      teacher_id: null,
      strand: entry.strand,
      sub_strand: entry.sub_strand,
      source_entry_id: entry.id,
      source_design_title: design.title,
      activity_type: data.activityType,
      generated_at: new Date().toISOString(),
    };
    const { data: saved, error } = await sb.from("cl_generated_docs").insert({
      kind: "laboratory_manual",
      title: `${design.learning_area} — ${entry.sub_strand} Laboratory Manual`,
      school_id: data.schoolId,
      design_id: design.id,
      grade: design.grade,
      learning_area: design.learning_area,
      content: content as never,
    }).select("id").single();
    if (error || !saved) { await refund(); return { ok: false, error: "The manual was generated but could not be saved. Please try again." }; }
    return { ok: true, id: saved.id };
  });


const ACTIVITY_CHECKLIST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "activity", "purpose", "materials", "procedure", "criteria", "teacher_notes"],
  properties: {
    title: { type: "string" },
    activity: { type: "string" },
    purpose: { type: "string" },
    materials: { type: "array", items: { type: "string" } },
    procedure: { type: "array", items: { type: "string" } },
    criteria: { type: "array", minItems: 3, maxItems: 10, items: {
      type: "object", additionalProperties: false,
      required: ["action", "indicator", "ee", "me", "ae", "be"],
      properties: {
        action: { type: "string" },
        indicator: { type: "string" },
        ee: { type: "string" }, me: { type: "string" },
        ae: { type: "string" }, be: { type: "string" }
      }
    }},
    teacher_notes: { type: "array", items: { type: "string" } }
  }
} as const;

/** Generates a curriculum-aligned activity and observable CBC performance checklist for any learning area. */
export const generateCurriculumActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({
    entryId: z.string().uuid(),
    schoolId: z.string().uuid(),
    activityType: z.enum(["individual", "pair", "group", "demonstration", "fieldwork", "performance", "project"]),
    activityBrief: z.string().max(4000).default(""),
    availableResources: z.string().max(3000).default(""),
    durationMinutes: z.number().int().min(10).max(240).default(40),
  }).parse(d))
  .handler(async ({ data, context }): Promise<{ ok: true; id: string; content: Record<string, unknown> } | { ok: false; error: string }> => {
    const sb = context.supabase;
    const { data: staffRoles } = await sb.from("user_roles").select("role").eq("user_id", context.userId).eq("school_id", data.schoolId);
    const allowedRoles = ["school_admin", "headteacher", "deputy_headteacher", "teacher", "class_teacher", "career_teacher", "sports_coordinator"];
    if (!(await isSystemAdmin(context)) && !(staffRoles ?? []).some((r) => allowedRoles.includes(r.role))) return { ok: false, error: "A school staff account is required to generate this activity." };
    const { data: entry, error } = await sb.from("cl_curriculum_entries")
      .select("id, document_id, strand, sub_strand, specific_outcomes, key_inquiry_questions, learning_experiences, core_competencies, values_text, pcis, resources, assessment_methods, status")
      .eq("id", data.entryId).eq("status", "approved").maybeSingle();
    if (error || !entry) return { ok: false, error: "Choose an approved curriculum sub-strand." };
    const { data: design } = await sb.from("cl_documents").select("id,title,grade,learning_area").eq("id", entry.document_id).maybeSingle();
    if (!design) return { ok: false, error: "The approved curriculum design could not be found." };
    const { data: school } = await sb.from("schools").select("id").eq("id", data.schoolId).maybeSingle();
    if (!school) return { ok: false, error: "Select a valid school." };
    const { chargeAi, refundAi } = await import("./ai-billing.server");
    const credit = await chargeAi(data.schoolId, "lesson_plans", context.userId, `CBC activity checklist: ${design.learning_area} — ${entry.sub_strand}`);
    if (!credit.ok) return credit;
    const refund = async () => { if (credit.ok) await refundAi(credit.usageId); };
    const source = [
      `Approved design: ${design.title}; grade: ${design.grade}; learning area: ${design.learning_area}`,
      `Strand: ${entry.strand}; sub-strand: ${entry.sub_strand}`,
      `Official specific learning outcomes (preserve exact intent): ${entry.specific_outcomes}`,
      `Approved learning experiences: ${entry.learning_experiences}`,
      `Official assessment methods / assessment guidance from the curriculum design: ${entry.assessment_methods}`,
      `Inquiry questions: ${entry.key_inquiry_questions}`,
      `Competencies: ${entry.core_competencies}; values: ${entry.values_text}; PCIs: ${entry.pcis}`,
      `Approved resources: ${entry.resources}; resources available at this school: ${data.availableResources || "Not specified"}`,
      `Teacher's requested activity (editable): ${data.activityBrief || "Suggest one suitable activity from the approved learning experiences."}`,
      `Activity format: ${data.activityType}; duration: ${data.durationMinutes} minutes`,
    ].join("\
");
    const generated = await aiJson<Record<string, unknown>>({
      schemaName: "cbc_activity_observation_checklist",
      schema: ACTIVITY_CHECKLIST_SCHEMA,
      effort: "medium",
      instructions: [
        "You are a Kenyan CBC curriculum activity designer and classroom assessment specialist.",
        "Design an activity for the selected learning area, grade, strand and sub-strand. Ground it in the supplied approved specific learning outcomes and learning experiences. Do not invent, rewrite or add official curriculum outcomes.",
        "Treat the curriculum design assessment_methods field as authoritative assessment guidance. Build checklist criteria and observable evidence prompts that follow its stated assessment approaches (for example observation, oral questions, practical tasks, portfolios, projects or written work). Match the activity and checklist to those methods; do not replace them with a generic rubric. If assessment guidance is blank, say so in teacher_notes and propose a clearly labelled teacher-review suggestion based only on the stated outcomes and experiences.",
        "For each assessment method, translate what the teacher should look/listen/check for into observable learner actions. The teacher must record what they actually observe; never claim to automatically see, hear or judge a learner’s performance without teacher-entered evidence.",
        "Create 3–10 observable indicators that assess exactly what the learner is expected to do in this activity. Use concrete action language, not vague traits or generic participation.",
        "For each indicator, provide four distinct performance descriptions: EE (Exceeding Expectation), ME (Meeting Expectation), AE (Approaching Expectation), BE (Below Expectation). Describe what the learner actually did. Examples: 'Selected all suitable materials independently and justified the choice'; 'Selected the suitable materials correctly'; 'Selected some suitable materials with guidance'; 'Selected unsuitable materials or could not make a suitable choice despite support'. Never use 'able' as the performance description.",
        "Make descriptors activity-specific and aligned to the curriculum action verb (choose, identify, compare, measure, explain, construct, perform, classify, create, etc.). Avoid using an indicator that the activity does not give the learner a chance to demonstrate.",
        "Use age-appropriate, inclusive and locally feasible procedures. Do not assume resources that were not provided. Add safety notes where relevant. The teacher must review and may edit all suggestions before use.",
        "Do not claim this generated rubric is an official KICD rubric; it is an editable classroom observation aid aligned to the approved entry.",
      ].join(" "),
      content: [{ type: "input_text", text: source }],
    }).catch(async (e: unknown) => { await refund(); throw e; });
    if (!generated.ok) { await refund(); return generated; }
    const content = { ...generated.value, strand: entry.strand, sub_strand: entry.sub_strand, source_entry_id: entry.id, source_design_title: design.title, activity_type: data.activityType, generated_at: new Date().toISOString() };
    const saved = await sb.from("cl_generated_docs").insert({
      kind: "curriculum_activity", title: `${design.learning_area} — ${String(content.title || entry.sub_strand)} Activity`,
      school_id: data.schoolId, design_id: design.id, grade: design.grade, learning_area: design.learning_area, content: content as never,
    }).select("id").single();
    if (saved.error || !saved.data) { await refund(); return { ok: false, error: "The activity was generated but could not be saved. Please try again." }; }
    return { ok: true, id: saved.data.id, content };
  });
