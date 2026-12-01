import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { extractText, getDocumentProxy } from "unpdf";
import { detailedSchemeSchema, DETAILED_SCHEME_JSON_SCHEMA, type DetailedSchemeResponse } from "./scheme-generation";

export async function readSupportingPdf(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocumentProxy(bytes);
  try { return (await extractText(pdf, { mergePages: false })).text; }
  finally { await pdf.loadingTask.destroy(); }
}

export async function generateDetailedScheme(instructions: string, source: string): Promise<
  { ok: true; value: DetailedSchemeResponse } | { ok: false; error: string }
> {
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra", reasoning: { effort: "low" },
      instructions, input: [{ role: "user", content: [{ type: "input_text", text: source }] }],
      text: { format: { type: "json_schema", name: "detailed_cbc_scheme", strict: true, schema: DETAILED_SCHEME_JSON_SCHEMA } },
    });
    let text = "";
    let completed = false;
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.completed") completed = true;
      if (event.type === "response.incomplete") {
        return { ok: false, error: "The AI could not finish every lesson. No scheme was saved; please retry." };
      }
    }
    if (!completed) return { ok: false, error: "Generation was interrupted. No scheme was saved; check before retrying." };
    const parsed = detailedSchemeSchema.safeParse(JSON.parse(text));
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: "The AI returned an incomplete scheme. No scheme was saved; please retry." };
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("Detailed scheme AI failure", { code: error.code, status: error.httpStatus, outcome: error.outcome, ids: error.ids });
      if (error.code === "payment_required") return { ok: false, error: "AI credits are used up. Add credits before retrying." };
      if (error.code === "rate_limited") return { ok: false, error: "The AI is busy. Wait before retrying." };
      if (error.code === "permission_denied") return { ok: false, error: "Workspace AI access is restricted. Check AI permissions before retrying." };
      if (error.outcome === "unknown") return { ok: false, error: "The AI connection was interrupted and may have used credits. No scheme was saved; check before choosing Retry." };
    }
    return { ok: false, error: "The detailed scheme could not be generated. Your selections are kept; please retry." };
  }
}