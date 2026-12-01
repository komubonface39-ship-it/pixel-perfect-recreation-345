// Server-only AI helper for the curriculum planner. Streams a structured JSON response.

export type AiResult<T> = { ok: true; value: T } | { ok: false; error: string };

export async function aiJson<T>(opts: {
  instructions: string;
  content: ({ type: "input_text"; text: string } | { type: "input_file"; filename: string; file_data: string })[];
  schemaName: string;
  schema: Record<string, unknown>;
  effort?: "low" | "medium";
}): Promise<AiResult<T>> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) return { ok: false, error: "AI is not configured for this app." };
  let res: Response;
  try {
    res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", stream: true, store: false,
        instructions: opts.instructions,
        reasoning: { effort: opts.effort ?? "low" },
        input: [{ role: "user", content: opts.content }],
        text: { format: { type: "json_schema", name: opts.schemaName, strict: true, schema: opts.schema } },
      }),
    });
  } catch (e) {
    console.error("cl-ai network", e);
    return { ok: false, error: "Could not reach the AI service. Please try again." };
  }
  if (!res.ok || !res.body) {
    console.error("cl-ai", res.status, await res.text().catch(() => ""));
    const error = res.status === 402 ? "AI credits are used up — top up in workspace settings." : res.status === 429 ? "The AI is busy right now. Wait a moment and try again." : `The AI request failed (${res.status}). Please try again.`;
    return { ok: false, error };
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", text = "", failed = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      try {
        const ev = JSON.parse(line.slice(5)) as { type?: string; delta?: string };
        if (ev.type === "response.output_text.delta" && ev.delta) text += ev.delta;
        if (ev.type === "response.failed" || ev.type === "error") failed = "The AI could not finish this request. Please try again.";
      } catch { /* keep-alive */ }
    }
  }
  if (failed) return { ok: false, error: failed };
  try {
    return { ok: true, value: JSON.parse(text) as T };
  } catch {
    return { ok: false, error: "The AI returned an incomplete answer. Please try again." };
  }
}

const str = { type: "string" } as const;
export const ENTRY_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["strand", "sub_strand", "specific_outcomes", "key_inquiry_questions", "learning_experiences", "core_competencies", "values_text", "pcis", "resources", "assessment_methods", "suggested_lessons", "confidence"],
  properties: {
    strand: str, sub_strand: str, specific_outcomes: str, key_inquiry_questions: str, learning_experiences: str,
    core_competencies: str, values_text: str, pcis: str, resources: str, assessment_methods: str,
    suggested_lessons: { type: ["integer", "null"] }, confidence: { type: "number" },
  },
} as const;

export const SLOT_SCHEMA = {
  type: "object", additionalProperties: false, required: ["rows"],
  properties: { rows: { type: "array", items: {
    type: "object", additionalProperties: false,
    required: ["slot", "specific_outcomes", "learning_experiences", "key_inquiry_questions", "resources", "assessment_methods", "remarks"],
    properties: { slot: { type: "integer" }, specific_outcomes: str, learning_experiences: str, key_inquiry_questions: str, resources: str, assessment_methods: str, remarks: str },
  } } },
} as const;

const stage = { type: "object", additionalProperties: false, required: ["stage", "teacher_activities", "learner_activities", "assessment"], properties: { stage: str, teacher_activities: str, learner_activities: str, assessment: str } } as const;
export const LESSON_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["specific_outcomes", "key_inquiry_questions", "core_competencies", "values", "pcis", "resources", "procedure", "differentiated_learning", "remedial_activities", "enrichment_activities", "homework", "teacher_reflection", "lesson_evaluation"],
  properties: {
    specific_outcomes: str, key_inquiry_questions: str, core_competencies: str, values: str, pcis: str, resources: str,
    procedure: { type: "array", items: stage },
    differentiated_learning: str, remedial_activities: str, enrichment_activities: str, homework: str, teacher_reflection: str, lesson_evaluation: str,
  },
} as const;
