
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson } from "./curriculum-planner.server";
import { chargeAi, refundAi } from "./ai-billing.server";
import {
  isSupportingDocument,
  verifiedCitations,
  type SupportingPage,
} from "./scheme-generation";
import { readSupportingPdf } from "./detailed-scheme.server";
const inputSchema = z.object({
  schoolId: z.string().uuid(),
  selectedDesignId: z.string().uuid(),
  subject: z.string().min(2).max(100),
  grade: z.string().min(1).max(50),
  topic: z.string().min(2).max(200),
  objectives: z.string().max(2000).default(""),
  duration: z.number().int().min(10).max(240).default(40),
  slideCount: z.number().int().min(3).max(30).default(10),
  selectedEntryId: z.string().uuid(),
  supportingDocumentIds: z.array(z.string().uuid()).max(3).default([]),
});


const slideSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "title",
    "content",
    "teacher_notes",
    "activity",
    "visual_type",
    "visual_prompt",
    "visual_caption",
    "visual_labels",
    "guiding_question",
    "engagement_type",
    "engagement_instruction",
    "engagement_question",
    "expected_response",
    "citations",
  ],
  properties: {
    title: { type: "string" },
    content: {
      type: "array",
      items: { type: "string" },
    },
    teacher_notes: { type: "string" },
    activity: { type: "string" },
    visual_type: {
      type: "string",
      enum: [
        "labelled_diagram",
        "real_life_object",
        "step_by_step",
        "chart",
        "comparison",
        "illustration",
        "none",
      ],
    },
    visual_prompt: { type: "string" },
    visual_caption: { type: "string" },
    visual_labels: {
      type: "array",
      items: { type: "string" },
    },
    guiding_question: { type: "string" },
    engagement_type: {
      type: "string",
      enum: [
        "brainstorm",
        "think_pair_share",
        "prediction",
        "spot_the_mistake",
        "practical_task",
        "quick_quiz",
        "recap",
      ],
    },
    engagement_instruction: { type: "string" },
    engagement_question: { type: "string" },
    expected_response: { type: "string" },
    citations: {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["document_id", "pdf_page", "quote"],
    properties: {
      document_id: { type: "string" },
      pdf_page: { type: "integer" },
      quote: { type: "string" },
    },
  },
},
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
      { _uid: context.userId },
    );

    const allowedRoles = [
      "school_admin",
      "headteacher",
      "deputy_headteacher",
      "teacher",
      "class_teacher",
    ];

    if (
      !isSystemAdmin &&
      (roleError || !roles?.some((r) => allowedRoles.includes(r.role)))
    ) {
      return {
        ok: false as const,
        error: "You are not authorised to create slides for this school.",
      };
    }

    const { data: school, error: schoolError } = await context.supabase
      .from("schools")
      .select("id, status")
      .eq("id", data.schoolId)
      .maybeSingle();

    if (schoolError || !school || school.status !== "active") {
      return {
        ok: false as const,
        error: "The selected school is unavailable or inactive.",
      };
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
        return {
          ok: false as const,
          error: "Approved curriculum entry not found.",
        };
      }

      const { data: design, error: designError } = await context.supabase
        .from("cl_documents")
        .select("id, doc_type, title, grade, learning_area")
        .eq("id", entry.document_id)
        .maybeSingle();

      if (
        designError ||
        !design ||
        design.doc_type !== "curriculum_design" ||
        design.id !== data.selectedDesignId ||
        design.grade.trim().toLowerCase() !== data.grade.trim().toLowerCase() ||
        design.learning_area.trim().toLowerCase() !== data.subject.trim().toLowerCase()
      ) {
        return {
          ok: false as const,
          error: "Curriculum design not found.",
        };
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
        pcis: entry.pcis,
        assessment_methods: entry.assessment_methods,
        resources: entry.resources,
      });
    }
    let supportingPages: SupportingPage[] = [];

    if (data.supportingDocumentIds.length > 0) {
      if (!data.selectedEntryId) {
        return {
          ok: false as const,
          error: "Select an approved curriculum entry before adding supporting materials.",
        };
      }

      const { data: selectedEntry } = await context.supabase
        .from("cl_curriculum_entries")
        .select("document_id")
        .eq("id", data.selectedEntryId)
        .eq("status", "approved")
        .maybeSingle();

      if (!selectedEntry || selectedEntry.document_id !== data.selectedDesignId) {
        return {
          ok: false as const,
          error: "The selected curriculum entry could not be found.",
        };
      }

      const { data: selectedDesign } = await context.supabase
        .from("cl_documents")
        .select("grade, learning_area")
        .eq("id", selectedEntry.document_id)
        .maybeSingle();

      if (!selectedDesign || selectedDesign.grade.trim().toLowerCase() !== data.grade.trim().toLowerCase() || selectedDesign.learning_area.trim().toLowerCase() !== data.subject.trim().toLowerCase()) {
        return {
          ok: false as const,
          error: "The curriculum design could not be found.",
        };
      }

      const ids = [...new Set(data.supportingDocumentIds)];

      const { data: materials, error: materialsError } =
        await context.supabase
          .from("cl_documents")
          .select("*")
          .in("id", ids);

      if (
        materialsError ||
        !materials ||
        materials.length !== ids.length ||
        materials.some(
          (material) => !isSupportingDocument(material, selectedDesign),
        )
      ) {
        return {
          ok: false as const,
          error: "Choose supporting materials for the same grade and learning area.",
        };
      }

      if (
        materials.reduce((total, material) => total + material.file_size, 0) >
        15 * 1024 * 1024
      ) {
        return {
          ok: false as const,
          error: "Selected supporting PDFs exceed 15 MB combined.",
        };
      }

      try {
        for (const material of materials) {
          const file = await context.supabase.storage
            .from("curriculum-library")
            .download(material.file_path);

          if (file.error || !file.data) {
            return {
              ok: false as const,
              error: `Could not read ${material.title}.`,
            };
          }

          const pages = await readSupportingPdf(
            new Uint8Array(await file.data.arrayBuffer()),
          );

          if (!pages.some((page) => page.trim().length >= 24)) {
            return {
              ok: false as const,
              error: `${material.title} has no readable text. Upload a searchable PDF.`,
            };
          }

          pages.forEach((page, index) => {
            if (page.trim()) {
              supportingPages.push({
                documentId: material.id,
                title: material.title,
                page: index + 1,
                text: page,
              });
            }
          });
        }
      } catch {
        return {
          ok: false as const,
          error: "A supporting PDF could not be read.",
        };
      }
    }

    const supportingContext = supportingPages
      .map(
        (page) =>
          `DOCUMENT ID: ${page.documentId}\nTITLE: ${page.title}\nPDF PAGE: ${page.page}\n${page.text}`,
      )
      .join("\n\n");

    if (supportingContext.length > 400000) {
      return {
        ok: false as const,
        error: "Supporting materials contain too much text. Select smaller PDFs.",
      };
    }
    const charge = await chargeAi(
      data.schoolId,
      "lesson_plans",
      context.userId,
      `AI slide generator: ${data.subject} - ${data.topic}`,
    );

    if (!charge.ok) {
      return { ok: false as const, error: charge.error };
    }

    try {
      const result = await aiJson<{
        slides: {
          title: string;
          content: string[];
          teacher_notes: string;
          activity: string;
          visual_type:
            | "labelled_diagram"
            | "real_life_object"
            | "step_by_step"
            | "chart"
            | "comparison"
            | "illustration"
            | "none";
          visual_prompt: string;
          visual_caption: string;
          visual_labels: string[];
          guiding_question: string;
          engagement_type:
  | "brainstorm"
  | "think_pair_share"
  | "prediction"
  | "spot_the_mistake"
  | "practical_task"
  | "quick_quiz"
  | "recap";
engagement_instruction: string;
engagement_question: string;
expected_response: string;
          citations: {
  document_id: string;
  pdf_page: number;
  quote: string;
}[];
        }[];
      }>({
        schemaName: "classroom_visual_slides",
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
          "You are an expert Kenyan CBC classroom teacher and educational visual-learning designer.",
          `Create exactly ${data.slideCount} slides for ${data.subject}, ${data.grade}.`,
          `Lesson topic: ${data.topic}.`,
          `Learning objectives: ${data.objectives || "Select suitable objectives from the approved curriculum."}.`,
          `Lesson duration: ${data.duration} minutes.`,
          `Approved curriculum reference: ${curriculumContext || "No approved entry was selected. Use the supplied topic and objectives."}.`,
          "Follow the curriculum outcomes, learning experiences, competencies and assessment methods.",
          "Use short, clear language suitable for the learners' grade.",
          "Do not overload slides with paragraphs.",
          "Every slide must teach one clear idea.",
          "Choose a visual type that genuinely explains the content.",
          "Use labelled diagrams for parts of plants, objects, tools, equipment and systems.",
          "Use real-life object visuals when learners need to recognise tools, materials or familiar objects.",
          "Use step-by-step illustrations for processes and practical tasks.",
          "Use charts or comparison visuals when learners need to compare, classify or organise information.",
          "Use an illustration when a concept is best explained through a meaningful educational scene.",
          "Do not request random decorations, generic stars, books or unrelated classroom pictures.",
          "The visual_prompt must describe the exact educational subject, objects, layout and important details that an image generator should create.",
          "For labelled diagrams, specify the exact parts that must be visible and labelled.",
          "For real-life objects, specify the correct object and its recognisable features.",
          "For step-by-step visuals, describe the steps in their correct order.",
          "Visuals must be accurate, age-appropriate and relevant to the slide explanation.",
          "Keep visual_labels short and easy for learners to read.",
          "Include a simple guiding question that encourages learners to observe, identify, explain or compare.",
          "Teacher notes must be separate from learner-facing slide content.",
          "Include introduction, explanation, examples, learner participation and a recap across the presentation.",
          "Include a meaningful learner engagement activity on every slide.",
"Use a variety of activities: brainstorming, think-pair-share, prediction, spotting mistakes, practical tasks, quick quizzes and recap.",
"Make engagement instructions clear, age-appropriate and easy for learners to follow.",
"Ensure engagement questions relate directly to the slide content and curriculum outcomes.",
"Provide a short expected response to guide the teacher.",
"Do not repeat the same engagement activity on every slide.",
"Keep teacher guidance separate from learner-facing instructions.",
          "Use uploaded supporting materials to enrich explanations, examples and activities.",
"For every supporting source used, provide its exact document_id, PDF page and a verbatim quotation of at least 24 characters.",
"Never invent document IDs, page numbers or quotations. Return an empty citations array when no source is used.",
          "Do not invent curriculum outcomes or claim an activity is in the curriculum when it is not.",
        ].join(" "),
        content: [
          {
            type: "input_text",
            text: `Prepare a classroom presentation about ${data.topic}. Each slide needs a relevant visual-aid specification.

APPROVED CURRICULUM:
${curriculumContext}

UPLOADED SUPPORTING MATERIALS:
${supportingContext || "No supporting materials selected."}

Use the uploaded materials to enrich the slides. Cite every supporting source used with its exact document_id, PDF page number and a verbatim quotation of at least 24 characters from that page. Do not invent references. Use an empty citations array when no supporting source is used.`,
          },
        ],
      });

      if (!result.ok) {
        await refundAi(charge.usageId);
        return { ok: false as const, error: result.error };
      }

      if (
        !result.value.slides ||
        result.value.slides.length !== data.slideCount
      ) {
        await refundAi(charge.usageId);
        return {
          ok: false as const,
          error: "The AI did not return the requested number of slides. Please try again.",
        };
      }

      return {
        ok: true as const,
        slides: result.value.slides.map((slide) => ({
  ...slide,
  references: verifiedCitations(slide.citations, supportingPages),
})),
      };
    } catch (error) {
      await refundAi(charge.usageId);
      console.error("AI slide generation failed", error);

      return {
        ok: false as const,
        error: "Slide generation failed. Please try again.",
      };
    }
  });

const visualInputSchema = z.object({
  schoolId: z.string().uuid(),
  prompt: z.string().min(10).max(3000),
});

export const generateSlideVisual = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => visualInputSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: isSystemAdmin } = await context.supabase.rpc(
      "is_system_admin",
      { _uid: context.userId },
    );

    const { data: roles, error: roleError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("school_id", data.schoolId);

    const allowedRoles = [
      "school_admin",
      "headteacher",
      "deputy_headteacher",
      "teacher",
      "class_teacher",
    ];

    if (
      !isSystemAdmin &&
      (roleError || !roles?.some((r) => allowedRoles.includes(r.role)))
    ) {
      throw new Error("You are not authorised to generate lesson visuals.");
    }

    const { data: school, error: schoolError } = await context.supabase
      .from("schools")
      .select("id, status")
      .eq("id", data.schoolId)
      .maybeSingle();

    if (schoolError || !school || school.status !== "active") {
      throw new Error("The selected school is unavailable or inactive.");
    }

    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
      throw new Error("Image generation is not configured. Contact the system administrator.");
    }

    const response = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-image-2",
        size: "1536x1024",
        quality: "medium",
        n: 1,
        prompt: [
          "Create a clear, accurate educational visual aid for a Kenyan CBC classroom.",
          "Use a colourful, friendly, professional school illustration style.",
          "Make the main educational subject large and easy for learners to observe.",
          "Show only objects and details relevant to the lesson.",
          "Avoid decorative backgrounds and unrelated objects.",
          "Use a clean layout with good spacing.",
          "Do not add a title, watermark or random text.",
          data.prompt,
        ].join(" "),
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error("Image generation error:", response.status, errorText);
      throw new Error(
        response.status === 429
          ? "Image generation limit reached. Please try again later."
          : "The educational image could not be generated. Please try again.",
      );
    }

    const result = await response.json() as {
      data?: Array<{ b64_json?: string }>;
    };

    const imageData = result.data?.[0]?.b64_json;

    if (!imageData) {
      throw new Error("The image service returned no image.");
    }

    return {
      imageDataUrl: `data:image/png;base64,${imageData}`,
    };
  });

