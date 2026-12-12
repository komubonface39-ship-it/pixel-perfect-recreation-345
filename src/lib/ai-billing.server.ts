import type { AiCreditKind } from "./billing";

export type AiCharge = { ok: true; usageId: string } | { ok: false; error: string };

/**
 * Takes one AI Planner credit from the school's AI subscription. Call only after the caller's
 * right to act for this school has been verified. Never touches school management billing.
 */
export async function chargeAi(schoolId: string, kind: AiCreditKind, userId: string, detail: string): Promise<AiCharge> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("ai_consume", { _school: schoolId, _kind: kind, _user: userId, _detail: detail });
  const r = data as { ok?: boolean; error?: string; usage_id?: string } | null;
  if (error || !r) return { ok: false, error: "AI Planner credits could not be checked. Please try again." };
  if (!r.ok || !r.usage_id) return { ok: false, error: r.error ?? "AI Planner credits are not available for this school." };
  return { ok: true, usageId: r.usage_id };
}

/** Returns a credit when the AI work it paid for did not succeed. */
export async function refundAi(usageId: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.rpc("ai_refund", { _usage: usageId });
}

/** Runs AI work for a school against its AI credits: one credit on success, none when the work fails. */
export async function meteredAi<T extends { ok: boolean }>(
  charge: { schoolId: string; kind: AiCreditKind; userId: string; detail: string },
  run: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  const taken = await chargeAi(charge.schoolId, charge.kind, charge.userId, charge.detail);
  if (!taken.ok) return taken;
  try {
    const result = await run();
    if (!result.ok) await refundAi(taken.usageId);
    return result;
  } catch (error) {
    await refundAi(taken.usageId);
    throw error;
  }
}
