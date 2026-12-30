import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { aiJson } from "@/lib/curriculum-planner.server";
import { chargeAi, refundAi } from "@/lib/ai-billing.server";

const inputSchema = z.object({
  schoolId: z.string().uuid(),
  examId: z.string().uuid(),
  entryId: z.string().uuid(),
  questionCount: z.number().int().min(1).max(40),
  difficulty: z.enum(["mixed", "foundational", "standard", "challenging"]).default("mixed"),
  includeShortAnswer: z.boolean().default(true),
});

const questionSchema = {
  type: "object", additionalProperties: false,
  required: ["question_text", "question_type", "options", "correct_answer", "marking_guide", "points"],
  properties: {
    question_text: { type: "string" },
    question_type: { type: "string", enum: ["single_choice", "short_answer"] },
    options: { type: "array", items: { type: "string" } },
    correct_answer: { type: "string" },
    marking_guide: { type: "string" },
    points: { type: "number" },
  },
};

export const generateOnlineExamQuestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => inputSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: roleRows, error: roleError } = await context.supabase
      .from("user_roles").select("role").eq("user_id", context.userId).eq("school_id", data.schoolId);
    const allowed = ["teacher", "class_teacher", "school_admin", "headteacher", "deputy_headteacher"];
    if (roleError || !roleRows?.some((r) => allowed.includes(r.role))) {
      return { ok: false as const, error: "You are not authorised to create examinations for this school." };
    }
    const { data: school } = await context.supabase.from("schools").select("id,status").eq("id", data.schoolId).maybeSingle();
    if (!school || school.status !== "active") return { ok: false as const, error: "The selected school is not active." };

    const { data: exam } = await context.supabase.from("online_exams")
      .select("id,school_id,status,assessment_id,assessments(title,class_id,max_score,subjects(name),classes(grade,stream))")
      .eq("id", data.examId).eq("school_id", data.schoolId).maybeSingle();
    if (!exam || exam.status !== "draft") return { ok: false as const, error: "Choose a draft examination in this school." };

    const { data: entry } = await context.supabase.from("cl_curriculum_entries")
      .select("id,document_id,strand,sub_strand,specific_outcomes,key_inquiry_questions,learning_experiences,core_competencies,values_text,pcis,assessment_methods,status")
      .eq("id", data.entryId).eq("status", "approved").maybeSingle();
    if (!entry) return { ok: false as const, error: "The selected curriculum entry is not approved." };

    const { data: design } = await context.supabase.from("cl_documents")
      .select("id,doc_type,title,grade,learning_area").eq("id", entry.document_id).maybeSingle();
    const assessment = exam.assessments as any;
    const cls = assessment?.classes;
    if (!design || design.doc_type !== "curriculum_design" ||
      design.grade.trim().toLowerCase() !== String(cls?.grade ?? "").trim().toLowerCase() ||
      design.learning_area.trim().toLowerCase() !== String(assessment?.subjects?.name ?? "").trim().toLowerCase()) {
      return { ok: false as const, error: "Choose an approved curriculum entry matching this examination's grade and learning area." };
    }

    const credit = await chargeAi(data.schoolId, "lesson_plans", context.userId,
      `AI exam questions: ${design.learning_area} ${design.grade} · ${entry.sub_strand}`);
    if (!credit.ok) return credit;

    try {
      const result = await aiJson<{ questions: { question_text: string; question_type: "single_choice" | "short_answer"; options: string[]; correct_answer: string; marking_guide: string; points: number }[] }>({
        schemaName: "curriculum_exam_questions",
        schema: { type: "object", additionalProperties: false, required: ["questions"],
          properties: { questions: { type: "array", minItems: data.questionCount, maxItems: data.questionCount, items: questionSchema } } },
        instructions: [
          "You are an experienced Kenyan CBC assessment setter.",
          "Create exactly the requested number of clear, age-appropriate examination questions using ONLY the supplied approved curriculum entry.",
          "Assess the specific learning outcomes, not unrelated general knowledge. Use the inquiry questions and assessment methods as guidance.",
          `Difficulty: ${data.difficulty}. Include both single-choice and short-answer questions: ${data.includeShortAnswer ? "at least one short-answer question where count permits" : "single-choice only"}.`,
          "Single-choice questions must have exactly four plausible options, one unambiguous correct_answer matching one option exactly, and a concise explanation in marking_guide.",
          "Short-answer questions must have an empty options array, a concise model answer in correct_answer, and a marking_guide describing key points and how to award partial marks.",
          "Use positive points greater than zero. Avoid trick questions, ambiguous wording, duplicate questions and facts not supported by the curriculum entry.",
          "Return learner-facing question wording only; do not reveal the correct answer in question_text.",
        ].join(" "),
        content: [{ type: "input_text", text: JSON.stringify({
          grade: design.grade, learning_area: design.learning_area, design: design.title,
          strand: entry.strand, sub_strand: entry.sub_strand,
          specific_learning_outcomes: entry.specific_outcomes,
          key_inquiry_questions: entry.key_inquiry_questions,
          learning_experiences: entry.learning_experiences,
          core_competencies: entry.core_competencies, values: entry.values_text,
          pcis: entry.pcis, assessment_methods: entry.assessment_methods,
          requested_question_count: data.questionCount,
        }) }],
      });
      if (!result.ok) { await refundAi(credit.usageId); return result; }
      if (result.value.questions.length !== data.questionCount) {
        await refundAi(credit.usageId);
        return { ok: false as const, error: "AI did not return the requested number of questions. Please try again." };
      }
      const questions = result.value.questions;
      if (questions.some(q => !q.question_text.trim() || !Number.isFinite(q.points) || q.points <= 0 ||
        (q.question_type === "single_choice" && (q.options.length !== 4 || !q.options.includes(q.correct_answer))) ||
        (q.question_type === "short_answer" && q.options.length !== 0))) {
        await refundAi(credit.usageId);
        return { ok: false as const, error: "AI returned an invalid question or answer key. Please regenerate." };
      }
      const { data: existing } = await context.supabase.from("online_exam_questions").select("sort_order").eq("exam_id", data.examId);
      const startOrder = Math.max(0, ...(existing ?? []).map(q => q.sort_order)) + 1;
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const { data: saved, error } = await context.supabase.from("online_exam_questions").insert({
          exam_id: data.examId, question_text: q.question_text, question_type: q.question_type,
          options: q.options.map((label, index) => ({ value: String(index), label })),
          points: q.points, sort_order: startOrder + i,
        }).select("id").single();
        if (error || !saved) throw new Error(error?.message ?? "Question could not be saved.");
        const key = await context.supabase.from("online_exam_answer_keys").insert({
          question_id: saved.id,
          correct_answer: q.question_type === "single_choice" ? q.options.indexOf(q.correct_answer) : q.correct_answer,
          explanation: q.marking_guide,
        });
        if (key.error) throw new Error(key.error.message);
      }
      return { ok: true as const, count: questions.length };
    } catch (error) {
      await refundAi(credit.usageId);
      console.error("AI exam question generation failed", error);
      return { ok: false as const, error: error instanceof Error ? error.message : "AI question generation failed." };
    }
  });
