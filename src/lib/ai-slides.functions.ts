
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson } from "./curriculum-planner.server";
import { chargeAi, refundAi } from "./ai-billing.server";

const inputSchema = z.object({
  schoolId: z.string().uuid(),
  subject: z.string().min(2).max(100),
  grade: z.string().min(1).max(50),
  topic: z.string().min(2).max(200),
  objectives: z.string().max(2000).default(""),
  duration: z.number().int().min(10).max(240).default(40),
  slideCount: z.number().int().min(3).max(30).default(10),
  selectedEntryId: z.string().uuid().optional(),
});

const slideSchema = {
  type: "object",
  additionalProperties: false,
  required: ["title", "content", "teacher_notes", "activity"],
  properties: {
    title: { type: "string" },
    content: { type: "array", items: { type: "string" } },
    teacher_notes: { type: "string" },
    activity: { type: "string" },
  },
};

export const generateAiSlides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: roles, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("school_id", data.schoolId);

      const { data: isSystemAdmin } = await context.supabase.rpc(
      "is_system_admin",
      { _uid: context.userId }
    );

    if (!isSystemAdmin && (roleError || !roles?.some((r) =>
      ["school_admin", "headteacher", "deputy_headteacher", "teacher", "class_teacher"].includes(r.role)
    ))) {
      return { ok: false as const, error: "You are not authorised to create slides for this school." };
    }

    const { data: school, error: schoolError } = await context.supabase
      .from("schools")
      .select("id, status")
      .eq("id", data.schoolId)
      .maybeSingle();

    if (schoolError || !school || school.status !== "active") {
      return { ok: false as const, error: "The selected school is unavailable or inactive." };
    }
        let curriculumContext = "";

    if (data.selectedEntryId) {
      const { data: entry, error: entryError } = await context.supabase
        .from("cl_curriculum_entries")
        .select("*")
        .eq("id", data.selectedEntryId)
        .eq("status", "approved")
        .maybeSingle();

      if (entryError || !entry) {
        return { ok: false as const, error: "Approved curriculum entry not found." };
      }

      const { data: design, error: designError } = await context.supabase
        .from("cl_documents")
        .select("id, doc_type, title, grade, learning_area")
        .eq("id", entry.document_id)
        .maybeSingle();

      if (designError || !design || design.doc_type !== "curriculum_design") {
        return { ok: false as const, error: "Curriculum design not found." };
      }

      curriculumContext = JSON.stringify({
        design: design.title,
        grade: design.grade,
        learning_area: design.learning_area,
        strand: entry.strand,
        sub_strand: entry.sub_strand,
        specific_outcomes: entry.specific_outcomes,
        key_inquiry_questions: entry.key_inquiry_questions,
        learning_experiences: entry.learning_experiences,
        core_competencies: entry.core_competencies,
        values: entry.values_text,
        assessment_methods: entry.assessment_methods,
        resources: entry.resources,
      });
    }

    const charge = await chargeAi(
      data.schoolId,
      "lesson_plans",
      context.userId,
      `AI slide generator: ${data.subject} - ${data.topic}`
    );

    if (!charge.ok) {
      return { ok: false as const, error: charge.error };
    }

    try {
      const result = await aiJson<{ slides: {
        title: string;
        content: string[];
        teacher_notes: string;
        activity: string;
      }[] }>({
        schemaName: "classroom_slides",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["slides"],
          properties: {
            slides: {
              type: "array",
              minItems: data.slideCount,
              maxItems: data.slideCount,
              items: slideSchema,
            },
          },
        },
        instructions: [
          "You are an expert Kenyan CBC classroom lesson and presentation designer.",
          "Create accurate, age-appropriate educational presentation slides.",
          `Subject: ${data.subject}. Grade: ${data.grade}.`,
          `Topic: ${data.topic}.`,
          `Learning objectives: ${data.objectives || "Choose suitable learning objectives."}.`,
          `Lesson duration: ${data.duration} minutes.`,
          `Approved CBC curriculum reference: ${curriculumContext || "No curriculum entry selected. Use the supplied topic and objectives."}.`,
"Follow the approved curriculum outcomes, learning experiences, competencies and assessment methods when creating the slides.",
          `Create exactly ${data.slideCount} slides.`,
          "Use clear, simple learner-friendly language.",
          "Include an introduction, explanation, examples, learner activities and a recap.",
          "Keep slide content brief and useful for presentation.",
          "Teacher notes should guide classroom delivery.",
          "Every slide must include a relevant learner activity or an empty string if not suitable.",
        ].join(" "),
        content: [{
          type: "input_text",
          text: `Generate the presentation on: ${data.topic}.`,
        }],
      });

      if (!result.ok) {
        await refundAi(charge.usageId);
        return { ok: false as const, error: result.error };
      }

      if (!result.value.slides || result.value.slides.length !== data.slideCount) {
        await refundAi(charge.usageId);
        return { ok: false as const, error: "The AI did not return the requested number of slides. Please try again." };
      }

      return { ok: true as const, slides: result.value.slides };
    } catch (error) {
      await refundAi(charge.usageId);
      console.error("AI slide generation failed", error);
      return { ok: false as const, error: "Slide generation failed. Please try again." };
    }
  });
