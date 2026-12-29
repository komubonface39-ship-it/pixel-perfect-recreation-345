
// Server-only AI helper for the curriculum planner.
// Uses OpenAI Responses API and streams structured JSON responses.

export type AiResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export async function aiJson<T>(opts: {
  instructions: string;
  content: (
    | { type: "input_text"; text: string }
    | { type: "input_file"; filename: string; file_data: string }
  )[];
  schemaName: string;
  schema: Record<string, unknown>;
  effort?: "low" | "medium";
}): Promise<AiResult<T>> {
  const key = process.env["OPENAI_API_KEY"];

  if (!key) {
    return {
      ok: false,
      error: "OpenAI is not configured for this app.",
    };
  }

  let res: Response;

  try {
    res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        stream: true,
        store: false,
        instructions: opts.instructions,
        reasoning: {
          effort: opts.effort ?? "low",
        },
        input: [
          {
            role: "user",
            content: opts.content,
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: opts.schemaName,
            strict: true,
            schema: opts.schema,
          },
        },
      }),
    });
  } catch (error) {
    console.error("OpenAI network error:", error);

    return {
      ok: false,
      error: "Could not reach OpenAI. Please try again.",
    };
  }

  if (!res.ok || !res.body) {
    const errorText = await res.text().catch(() => "");
    console.error("OpenAI API error:", res.status, errorText);

    if (res.status === 401) {
      return {
        ok: false,
        error: "OpenAI authentication failed. Please check the API key.",
      };
    }

    if (res.status === 429) {
      return {
        ok: false,
        error: "OpenAI usage limit reached. Please check your API billing and limits.",
      };
    }

    return {
      ok: false,
      error: `OpenAI request failed (${res.status}). Please try again.`,
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";
  let outputText = "";
  let failed = "";
  let providerUsage: { input_tokens?: number; output_tokens?: number; input_tokens_details?: { cached_tokens?: number }; output_tokens_details?: { reasoning_tokens?: number } } | undefined;
  let providerResponseId: string | null = res.headers.get("x-request-id");

  for (;;) {
    const { done, value } = await reader.read();

    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;

      const data = line.slice(5).trim();

      if (!data || data === "[DONE]") continue;

      try {
        const event = JSON.parse(data) as {
          type?: string;
          delta?: string;
          message?: string;
        };

        if (
          event.type === "response.output_text.delta" &&
          event.delta
        ) {
          outputText += event.delta;
        }

        if (
          event.type === "response.failed" ||
          event.type === "error"
        ) {
          failed =
            event.message ??
            "OpenAI could not finish this request. Please try again.";
        }
      } catch {
        // Ignore non-JSON stream messages.
      }
    }
  }

  if (providerUsage) {\n    const { recordOpenAiUsage } = await import("./ai-api-usage.server");\n    await recordOpenAiUsage({ usage: providerUsage, model: "gpt-6.3-astra", requestId: providerResponseId, operation: opts.schemaName });\n  }\n\n  if (failed) {
    return {
      ok: false,
      error: failed,
    };
  }

  try {
    return {
      ok: true,
      value: JSON.parse(outputText) as T,
    };
  } catch {
    return {
      ok: false,
      error: "OpenAI returned an incomplete or invalid JSON response.",
    };
  }
}

// Shared schema definitions

const str = { type: "string" } as const;

export const ENTRY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "strand",
    "sub_strand",
    "specific_outcomes",
    "key_inquiry_questions",
    "learning_experiences",
    "core_competencies",
    "values_text",
    "pcis",
    "resources",
    "assessment_methods",
    "suggested_lessons",
    "confidence",
  ],
  properties: {
    strand: str,
    sub_strand: str,
    specific_outcomes: str,
    key_inquiry_questions: str,
    learning_experiences: str,
    core_competencies: str,
    values_text: str,
    pcis: str,
    resources: str,
    assessment_methods: str,
    suggested_lessons: { type: ["integer", "null"] },
    confidence: { type: "number" },
  },
} as const;

export const SLOT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["rows"],
  properties: {
    rows: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "slot",
          "specific_outcomes",
          "learning_experiences",
          "key_inquiry_questions",
          "resources",
          "assessment_methods",
          "remarks",
        ],
        properties: {
          slot: { type: "integer" },
          specific_outcomes: str,
          learning_experiences: str,
          key_inquiry_questions: str,
          resources: str,
          assessment_methods: str,
          remarks: str,
        },
      },
    },
  },
} as const;

const stage = {
  type: "object",
  additionalProperties: false,
  required: [
    "stage",
    "teacher_activities",
    "learner_activities",
    "assessment",
  ],
  properties: {
    stage: str,
    teacher_activities: str,
    learner_activities: str,
    assessment: str,
  },
} as const;

export const LESSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "specific_outcomes",
    "key_inquiry_questions",
    "core_competencies",
    "values",
    "pcis",
    "resources",
    "procedure",
    "differentiated_learning",
    "remedial_activities",
    "enrichment_activities",
    "homework",
    "teacher_reflection",
    "lesson_evaluation",
  ],
  properties: {
    specific_outcomes: str,
    key_inquiry_questions: str,
    core_competencies: str,
    values: str,
    pcis: str,
    resources: str,
    procedure: {
      type: "array",
      items: stage,
    },
    differentiated_learning: str,
    remedial_activities: str,
    enrichment_activities: str,
    homework: str,
    teacher_reflection: str,
    lesson_evaluation: str,
  },
} as const;
