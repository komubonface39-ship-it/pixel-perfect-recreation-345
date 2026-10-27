import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Moves a learner to another school by school code. The permanent assessment
// number and all history stay with the learner.
export const transferLearner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { learnerId: string; targetCode: string; grade: string; stream: string }) => {
    if (!input.learnerId || !input.targetCode.trim()) throw new Error("Missing fields");
    return { ...input, targetCode: input.targetCode.trim().toUpperCase() };
  })
  .handler(async ({ data, context }) => {
    const { data: learner, error } = await context.supabase.from("learners").select("id, school_id, grade, stream").eq("id", data.learnerId).single();
    if (error || !learner) throw new Error("Learner not found");
    const { data: allowed } = await context.supabase.rpc("can_manage_school", { _uid: context.userId, _school: learner.school_id });
    const { data: sys } = await context.supabase.rpc("is_system_admin", { _uid: context.userId });
    if (!allowed && !sys) throw new Error("Only school administrators can transfer learners.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [{ data: from }, { data: target }] = await Promise.all([
      supabaseAdmin.from("schools").select("id, name").eq("id", learner.school_id).single(),
      supabaseAdmin.from("schools").select("id, name, status").eq("school_code", data.targetCode).maybeSingle(),
    ]);
    if (!target) throw new Error("No school with that code.");
    if (target.status !== "active") throw new Error("That school is not active.");
    if (target.id === learner.school_id) throw new Error("Learner is already in that school.");

    const { error: upErr } = await supabaseAdmin
      .from("learners")
      .update({ school_id: target.id, previous_school: from?.name ?? null, grade: data.grade || learner.grade, stream: data.stream || learner.stream, status: "active" })
      .eq("id", learner.id);
    if (upErr) throw new Error(upErr.code === "23505" ? "Admission number clashes with a learner at the new school." : upErr.message);

    await supabaseAdmin.from("learner_history").insert({
      learner_id: learner.id,
      school_id: target.id,
      event: "transfer",
      from_value: from?.name ?? "",
      to_value: target.name,
      recorded_by: context.userId,
    });
    return { ok: true, school: target.name };
  });
