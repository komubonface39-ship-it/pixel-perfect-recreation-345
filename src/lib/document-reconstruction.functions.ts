import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

/** Reconstructs an image of a document into editable paragraph text. System-admin only. */
export const reconstructDocumentImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { dataUrl: string }) => {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(input.dataUrl)) {
      throw new Error("Upload a JPG, PNG or WebP document image.");
    }
    if (input.dataUrl.length * 0.75 > MAX_IMAGE_BYTES) {
      throw new Error("The image must be 6 MB or smaller for document reconstruction.");
    }
    return input;
  })
  .handler(async ({ data, context }): Promise<
    { ok: true; title: string; paragraphs: string[] } | { ok: false; error: string }
  > => {
    const { data: allowed, error: roleError } = await context.supabase.rpc(
      "is_system_admin",
      { _uid: context.userId },
    );

    if (roleError || !allowed) {
      return { ok: false, error: "Only the platform System Administrator can use Document Studio." };
    }

    const key = process.env["OPENAI_API_KEY"];
    if (!key) {
      return { ok: false, error: "Document reconstruction is not configured. Check the platform AI API key." };
    }

    let response: Response;
    try {
      response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: "gpt-6.3-astra",
          store: false,
          reasoning: { effort: "low" },
          instructions:
            "You are a document reconstruction and OCR system. Read the supplied document image carefully. Transcribe every legible word exactly; do not summarize, rewrite, correct spelling, invent missing content, or omit repeated text. Preserve reading order and paragraph boundaries. Return the document title if visible, otherwise an empty title. Split content into separate editable paragraphs. Represent headings as their own paragraphs. For tables, transcribe rows in reading order as clearly separated text lines. If a word is unreadable, use [unclear] rather than guessing. Return only the requested structured data.",
          input: [{
            role: "user",
            content: [
              { type: "input_text", text: "Recreate this document image as editable paragraphs." },
              { type: "input_image", image_url: data.dataUrl },
            ],
          }],
          text: {
            format: {
              type: "json_schema",
              name: "reconstructed_document",
              strict: true,
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["title", "paragraphs"],
                properties: {
                  title: { type: "string" },
                  paragraphs: {
                    type: "array",
                    items: { type: "string" },
                  },
                },
              },
            },
          },
        }),
      });
    } catch (error) {
      console.error("Document reconstruction network error:", error);
      return { ok: false, error: "Could not reach the document AI service. Please try again." };
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Document reconstruction failed:", response.status, detail);
      if (response.status === 401) return { ok: false, error: "The platform AI API key is invalid." };
      if (response.status === 429) return { ok: false, error: "The platform AI usage limit or credit balance has been reached." };
      return { ok: false, error: `Document reconstruction failed (${response.status}). Please try again.` };
    }

    const payload = await response.json() as { output_text?: string };
    if (!payload.output_text) {
      return { ok: false, error: "The AI did not return readable document text. Try a clearer image." };
    }

    try {
      const parsed = JSON.parse(payload.output_text) as { title?: unknown; paragraphs?: unknown };
      if (
        typeof parsed.title !== "string" ||
        !Array.isArray(parsed.paragraphs) ||
        !parsed.paragraphs.every((paragraph) => typeof paragraph === "string")
      ) {
        throw new Error("Invalid reconstruction response.");
      }
      return {
        ok: true,
        title: parsed.title,
        paragraphs: parsed.paragraphs,
      };
    } catch {
      return { ok: false, error: "The document could not be reconstructed. Please upload a clearer image." };
    }
  });
