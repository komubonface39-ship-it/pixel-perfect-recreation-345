
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { OCR_FIELDS, type OcrKind, type OcrResult } from "@/lib/ocr";

const MAX_BYTES = 6 * 1024 * 1024;

/** Reads a photographed school document with AI vision and returns editable fields with confidence. Nothing is saved here. */
export const scanDocumentImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string; kind: OcrKind; dataUrl: string }) => {
    if (!["learner", "marks", "book"].includes(input.kind)) {
      throw new Error("Unknown scan type.");
    }

    if (!/^data:image\/(jpeg|png|webp);base64,/.test(input.dataUrl)) {
      throw new Error("Only JPG, PNG or WebP photos can be scanned.");
    }

    if (input.dataUrl.length * 0.75 > MAX_BYTES) {
      throw new Error("Photo is larger than 6 MB.");
    }

    return input;
  })
  .handler(async ({ data, context }): Promise<
    { ok: true; result: OcrResult } | { ok: false; error: string }
  > => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("school_id", data.schoolId);

    const staff = (roles ?? []).some(
      (r) => !["parent", "learner"].includes(r.role)
    );

    if (!staff) {
      return {
        ok: false,
        error: "Only staff of this school can scan documents.",
      };
    }

    const key = process.env["OPENAI_API_KEY"];

    if (!key) {
      return {
        ok: false,
        error: "OpenAI scanning is not configured.",
      };
    }

    const { meteredAi } = await import("./ai-billing.server");

    return meteredAi(
      {
        schoolId: data.schoolId,
        kind: "uploads",
        userId: context.userId,
        detail: `Photo scan: ${data.kind}`,
      },
      async (): Promise<
        { ok: true; result: OcrResult } | { ok: false; error: string }
      > => {
        const spec = OCR_FIELDS[data.kind];

        const cell = {
          type: "object",
          additionalProperties: false,
          required: ["key", "value", "confidence"],
          properties: {
            key: { type: "string", enum: spec.fields },
            value: { type: "string" },
            confidence: { type: "number" },
          },
        };

        const schema = {
          type: "object",
          additionalProperties: false,
          required: ["fields", "rows"],
          properties: {
            fields: {
              type: "array",
              items: cell,
            },
            rows: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: false,
                required: ["cells"],
                properties: {
                  cells: {
                    type: "array",
                    items: {
                      ...cell,
                      properties: {
                        ...cell.properties,
                        key: {
                          type: "string",
                          enum: spec.rowFields,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        };

        const instructions =
          `You transcribe photographed Kenyan school documents. ${spec.prompt} ` +
          "Copy text exactly as written; never guess or invent values — " +
          "leave value empty when unreadable. confidence is 0-1: " +
          "how sure you are the handwriting/print was read correctly.";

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
              instructions,
              reasoning: { effort: "low" },
              input: [
                {
                  role: "user",
                  content: [
                    {
                      type: "input_text",
                      text: "Extract the fields from this photo.",
                    },
                    {
                      type: "input_image",
                      image_url: data.dataUrl,
                    },
                  ],
                },
              ],
              text: {
                format: {
                  type: "json_schema",
                  name: "scan",
                  strict: true,
                  schema,
                },
              },
            }),
          });
        } catch (error) {
          console.error("OpenAI OCR network error:", error);

          return {
            ok: false,
            error: "Could not reach OpenAI. Please try again.",
          };
        }

        if (!res.ok || !res.body) {
          const errorText = await res.text().catch(() => "");
          console.error("OpenAI OCR error:", res.status, errorText);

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
            error: `Scan failed (${res.status}). Please try again.`,
          };
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        let buffer = "";
        let outputText = "";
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

              if (
                event.type === "response.failed" ||
                event.type === "error"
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
            error: "OpenAI could not complete the scan. Please try again.",
          };
        }

        if (!outputText.trim()) {
          return {
            ok: false,
            error: "No readable text was found in the photo.",
          };
        }

        try {
          return {
            ok: true,
            result: JSON.parse(outputText) as OcrResult,
          };
        } catch {
          return {
            ok: false,
            error: "The scan could not be read. Try a clearer photo.",
          };
        }
      }
    );
  });
