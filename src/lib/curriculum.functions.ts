import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CurriculumEntry } from "@/lib/curriculum";

const MAX_BYTES = 10 * 1024 * 1024;

const ENTRY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["strand", "sub_strand", "specific_outcomes", "key_inquiry_questions", "learning_experiences", "resources", "assessment_methods", "confidence"],
  properties: {
    strand: { type: "string" },
    sub_strand: { type: "string" },
    specific_outcomes: { type: "string" },
    key_inquiry_questions: { type: "string" },
    learning_experiences: { type: "string" },
    resources: { type: "string" },
    assessment_methods: { type: "string" },
    confidence: { type: "number" },
  },
} as const;

/**
 * Reads an uploaded KICD curriculum design PDF with AI and returns editable
 * strand/sub-strand entries with confidence. Nothing is saved here — the
 * caller reviews and saves through the normal table policies.
 */
export const extractCurriculumDesign = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string; learningArea: string; grade: string; fileName: string; dataUrl: string }) => {
    if (!input.learningArea.trim() || !input.grade.trim()) throw new Error("Learning area and grade are required.");
    if (!/^data:application\/pdf;base64,/.test(input.dataUrl)) throw new Error("Only PDF files can be uploaded.");
    if (input.dataUrl.length * 0.75 > MAX_BYTES) throw new Error("PDF is larger than 10 MB.");
    return input;
  })
  .handler(async ({ data, context }): Promise<{ ok: true; entries: CurriculumEntry[] } | { ok: false; error: string }> => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("school_id", data.schoolId);
    const staff = (roles ?? []).some((r) => !["parent", "learner"].includes(r.role));
    if (!staff) return { ok: false, error: "Only staff of this school can upload curriculum designs." };
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) return { ok: false, error: "AI reading is not configured." };
    const { meteredAi } = await import("./ai-billing.server");
    return meteredAi({ schoolId: data.schoolId, kind: "uploads", userId: context.userId, detail: `Curriculum design: ${data.fileName}` }, async (): Promise<{ ok: true; entries: CurriculumEntry[] } | { ok: false; error: string }> => {

    const schema = {
      type: "object", additionalProperties: false, required: ["entries"],
      properties: { entries: { type: "array", items: ENTRY_SCHEMA } },
    };
    const instructions = [
      "You extract the strand and sub-strand structure from Kenyan KICD CBC curriculum design documents.",
      `This document is the curriculum design for ${data.learningArea}, ${data.grade}.`,
      "For EVERY strand and sub-strand in the document, produce one entry with: strand, sub_strand, specific_outcomes (the specific learning outcomes listed for that sub-strand), key_inquiry_questions, learning_experiences (suggested learning experiences), resources (learning resources), assessment_methods (suggested assessment methods).",
      "Copy text exactly as written; never guess or invent content — leave a field empty when the document does not provide it.",
      "confidence is 0-1: how sure you are the entry was read correctly from the document.",
    ].join(" ");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", stream: true, store: false, instructions,
        reasoning: { effort: "low" },
        input: [{ role: "user", content: [
          { type: "input_text", text: "Extract every strand and sub-strand from this curriculum design PDF." },
          { type: "input_file", filename: data.fileName, file_data: data.dataUrl },
        ] }],
        text: { format: { type: "json_schema", name: "curriculum", strict: true, schema } },
      }),
    });
    if (!res.ok || !res.body) {
      const msg = res.status === 402 ? "AI credits are used up — top up in workspace settings." : res.status === 429 ? "Too many uploads right now, try again shortly." : `Reading failed (${res.status}).`;
      console.error("curriculum-extract", res.status, await res.text().catch(() => ""));
      return { ok: false, error: msg };
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        try {
          const ev = JSON.parse(line.slice(5));
          if (ev.type === "response.output_text.delta") text += ev.delta;
        } catch { /* keep-alive */ }
      }
    }
    if (!text.trim()) return { ok: false, error: "No readable strands were found in the PDF." };
    try {
      const parsed = JSON.parse(text) as { entries: CurriculumEntry[] };
      const entries = (parsed.entries ?? []).filter((e) => e.strand?.trim());
      if (!entries.length) return { ok: false, error: "No strands were found in the PDF." };
      return { ok: true, entries };
    } catch {
      return { ok: false, error: "The document could not be read. Try a clearer PDF." };
    }
    });
  });
