type ResponsesUsage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { cached_tokens?: number };
  output_tokens_details?: { reasoning_tokens?: number };
};

/**
 * Persists provider-reported usage, not credit estimates. Null school_id means the
 * caller has not supplied a verified school context; it is intentionally not guessed.
 */
export async function recordOpenAiUsage(args: {
  usage: ResponsesUsage;
  model: string;
  requestId?: string | null;
  schoolId?: string | null;
  operation: string;
}): Promise<void> {
  const input = Math.max(0, Number(args.usage.input_tokens ?? 0));
  const output = Math.max(0, Number(args.usage.output_tokens ?? 0));
  const cached = Math.min(input, Math.max(0, Number(args.usage.input_tokens_details?.cached_tokens ?? 0)));
  const reasoning = Math.max(0, Number(args.usage.output_tokens_details?.reasoning_tokens ?? 0));

  // Snapshot the configured standard short-context rates for gpt-6.3-astra.
  // If the model changes, this mapping must be updated before deployment.
  const rates: Record<string, { input: number; output: number; cached: number }> = {
    "gpt-6.3-astra": { input: 8, output: 40, cached: 0.4 },
  };
  const rate = rates[args.model];
  if (!rate) {
    console.warn("AI usage was not costed: no configured rate for model", args.model);
    return;
  }
  const uncached = Math.max(0, input - cached);
  const cost = (uncached * rate.input + cached * rate.cached + output * rate.output) / 1_000_000;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any).from("ai_api_usage").insert({
      school_id: args.schoolId ?? null,
      operation: args.operation,
      model: args.model,
      provider_request_id: args.requestId ?? null,
      input_tokens: input,
      output_tokens: output,
      cached_input_tokens: cached,
      reasoning_tokens: reasoning,
      input_rate_usd_per_million: rate.input,
      output_rate_usd_per_million: rate.output,
      cached_input_rate_usd_per_million: rate.cached,
      estimated_cost_usd: cost,
      usage_status: "recorded",
    });
    if (error) console.error("Could not save OpenAI usage analytics:", error.message);
  } catch (error) {
    console.error("Could not save OpenAI usage analytics:", error);
  }
}
