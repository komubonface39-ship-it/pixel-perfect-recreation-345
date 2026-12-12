import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { OCR_FIELDS, type OcrKind, type OcrResult } from "@/lib/ocr";

const MAX_BYTES = 6 * 1024 * 1024;

/** Reads a photographed school document with AI vision and returns editable fields with confidence. Nothing is saved here. */
export const scanDocumentImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string; kind: OcrKind; dataUrl: string }) => {
    if (!["learner", "marks", "book"].includes(input.kind)) throw new Error("Unknown scan type.");
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(input.dataUrl)) throw new Error("Only JPG, PNG or WebP photos can be scanned.");
    if (input.dataUrl.length * 0.75 > MAX_BYTES) throw new Error("Photo is larger than 6 MB.");
    return input;
  })
  .handler(async ({ data, context }): Promise<{ ok: true; result: OcrResult } | { ok: false; error: string }> => {
    const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("school_id", data.schoolId);
    const staff = (roles ?? []).some((r) => !["parent", "learner"].includes(r.role));
    if (!staff) return { ok: false, error: "Only staff of this school can scan documents." };
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) return { ok: false, error: "AI scanning is not configured." };
    const { meteredAi } = await import("./ai-billing.server");
    return meteredAi({ schoolId: data.schoolId, kind: "uploads", userId: context.userId, detail: `Photo scan: ${data.kind}` }, async (): Promise<{ ok: true; result: OcrResult } | { ok: false; error: string }> => {

    const spec = OCR_FIELDS[data.kind];
    const cell = { type: "object", additionalProperties: false, required: ["key", "value", "confidence"], properties: { key: { type: "string", enum: spec.fields }, value: { type: "string" }, confidence: { type: "number" } } };
    const schema = {
      type: "object", additionalProperties: false, required: ["fields", "rows"],
      properties: {
        fields: { type: "array", items: cell },
        rows: { type: "array", items: { type: "object", additionalProperties: false, required: ["cells"], properties: { cells: { type: "array", items: { ...cell, properties: { ...cell.properties, key: { type: "string", enum: spec.rowFields } } } } } } },
      },
    };
    const instructions = `You transcribe photographed Kenyan school documents. ${spec.prompt} Copy text exactly as written; never guess or invent values — leave value empty when unreadable. confidence is 0-1: how sure you are the handwriting/print was read correctly.`;

    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", stream: true, store: false, instructions,
        reasoning: { effort: "low" },
        input: [{ role: "user", content: [{ type: "input_text", text: "Extract the fields from this photo." }, { type: "input_image", image_url: data.dataUrl }] }],
        text: { format: { type: "json_schema", name: "scan", strict: true, schema } },
      }),
    });
    if (!res.ok || !res.body) {
      const msg = res.status === 402 ? "AI credits are used up — top up in workspace settings." : res.status === 429 ? "Too many scans right now, try again shortly." : `Scan failed (${res.status}).`;
      console.error("ocr", res.status, await res.text().catch(() => ""));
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
    if (!text.trim()) return { ok: false, error: "No readable text was found in the photo." };
    try { return { ok: true, result: JSON.parse(text) as OcrResult }; }
    catch { return { ok: false, error: "The scan could not be read. Try a clearer photo." }; }
    });
  });
