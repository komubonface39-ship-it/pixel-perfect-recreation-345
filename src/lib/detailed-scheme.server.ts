
import { extractText, getDocumentProxy } from "unpdf";
import {
  detailedSchemeSchema,
  DETAILED_SCHEME_JSON_SCHEMA,
  type DetailedSchemeResponse,
} from "./scheme-generation";

export async function readSupportingPdf(
  bytes: Uint8Array
): Promise<string[]> {
  const pdf = await getDocumentProxy(bytes);

  try {
    return (await extractText(pdf, { mergePages: false })).text;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

export async function generateDetailedScheme(
  instructions: string,
  source: string
): Promise<
  { ok: true; value: DetailedSchemeResponse } |
  { ok: false; error: string }
> {
  try {
    const key = process.env["OPENAI_API_KEY"];

    if (!key) {
      return {
        ok: false,
        error: "OpenAI is not configured. Please check the API key.",
      };
    }

    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: "gpt-6.3-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        instructions,
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: source,
              },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "detailed_cbc_scheme",
            strict: true,
            schema: DETAILED_SCHEME_JSON_SCHEMA,
          },
        },
      }),
    });

    if (!res.ok || !res.body) {
      const errorText = await res.text().catch(() => "");
      console.error("OpenAI detailed scheme error:", res.status, errorText);

      if (res.status === 401) {
        return {
          ok: false,
          error: "OpenAI authentication failed. Please check the API key.",
        };
      }

      if (res.status === 429) {
        return {
          ok: false,
          error: "OpenAI usage limit reached. Check API billing and limits.",
        };
      }

      return {
        ok: false,
        error: `Detailed scheme generation failed (${res.status}). No scheme was saved.`,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();

    let buffer = "";
    let outputText = "";
    let completed = false;
    let failed = false;

    for (;;) {
      const { done, value } = await reader.read();

      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data:")) continue;

        const eventData = line.slice(5).trim();

        if (!eventData || eventData === "[DONE]") continue;

        try {
          const event = JSON.parse(eventData);

          if (
            event.type === "response.output_text.delta" &&
            event.delta
          ) {
            outputText += event.delta;
          }

          if (event.type === "response.completed") {
            completed = true;
          }

          if (
            event.type === "response.failed" ||
            event.type === "error" ||
            event.type === "response.incomplete"
          ) {
            failed = true;
          }
        } catch {
          // Ignore non-JSON stream messages.
        }
      }
    }

    if (failed) {
      return {
        ok: false,
        error: "The AI could not finish every lesson. No scheme was saved; please retry.",
      };
    }

    if (!completed) {
      return {
        ok: false,
        error: "Generation was interrupted. No scheme was saved; check before retrying.",
      };
    }

    const parsed = detailedSchemeSchema.safeParse(
      JSON.parse(outputText)
    );

    return parsed.success
      ? { ok: true, value: parsed.data }
      : {
          ok: false,
          error: "The AI returned an incomplete scheme. No scheme was saved; please retry.",
        };
  } catch (error) {
    console.error("OpenAI detailed scheme failure:", error);

    return {
      ok: false,
      error: "The detailed scheme could not be generated. Your selections are kept; please retry.",
    };
  }
}
