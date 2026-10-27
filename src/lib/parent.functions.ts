import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function canManage(supabase: any, userId: string, schoolId: string): Promise<boolean> {
  const { data: allowed } = await supabase.rpc("can_manage_school", { _uid: userId, _school: schoolId });
  const { data: sys } = await supabase.rpc("is_system_admin", { _uid: userId });
  return !!(allowed || sys);
}

// Staff link a parent account (by email) to a learner after verifying identity in person.
export const linkParentToLearner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; learnerId: string; relationship: string; identityNote?: string }) => {
    if (!input.email || !input.learnerId) throw new Error("Missing fields");
    return { ...input, email: input.email.trim().toLowerCase() };
  })
  .handler(async ({ data, context }) => {
    const { data: learner, error: le } = await context.supabase
      .from("learners")
      .select("id, school_id")
      .eq("id", data.learnerId)
      .single();
    if (le || !learner) throw new Error("Learner not found.");
    if (!(await canManage(context.supabase, context.userId, learner.school_id)))
      throw new Error("Only school management can link parents.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let parentId: string | null = null;
    for (let page = 1; page <= 20 && !parentId; page++) {
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(error.message);
      parentId = list.users.find((u) => u.email?.toLowerCase() === data.email)?.id ?? null;
      if (list.users.length < 200) break;
    }
    if (!parentId) throw new Error("No account with that email. Ask the parent to sign up first.");

    const { error } = await context.supabase.from("parent_learner_links").insert({
      school_id: learner.school_id,
      learner_id: learner.id,
      parent_user_id: parentId,
      relationship: data.relationship || "guardian",
      status: "approved",
      requested_by: context.userId,
      approved_by: context.userId,
      approved_at: new Date().toISOString(),
      identity_note: data.identityNote?.trim() || null,
    });
    if (error) throw new Error(error.code === "23505" ? "This parent is already linked to that learner." : error.message);

    // Grant the parent role for this school so the portal recognises them.
    const { error: re } = await context.supabase
      .from("user_roles")
      .insert({ user_id: parentId, role: "parent", school_id: learner.school_id });
    if (re && re.code !== "23505") throw new Error(re.message);
    return { ok: true };
  });

// A parent requests a link themselves using the school code and the learner's Assessment Number.
export const requestParentLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolCode: string; assessmentNumber: string; relationship: string }) => {
    if (!input.schoolCode || !input.assessmentNumber) throw new Error("Missing fields");
    return {
      schoolCode: input.schoolCode.trim(),
      assessmentNumber: input.assessmentNumber.trim(),
      relationship: input.relationship || "guardian",
    };
  })
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: school } = await supabaseAdmin
      .from("schools")
      .select("id")
      .eq("school_code", data.schoolCode)
      .eq("status", "active")
      .maybeSingle();
    const { data: learner } = school
      ? await supabaseAdmin
          .from("learners")
          .select("id, school_id")
          .eq("school_id", school.id)
          .eq("assessment_number", data.assessmentNumber)
          .maybeSingle()
      : { data: null };
    // Generic response so the lookup cannot be used to probe assessment numbers.
    if (!school || !learner) throw new Error("No matching learner found. Check the school code and Assessment Number with the school.");

    const { error } = await context.supabase.from("parent_learner_links").insert({
      school_id: learner.school_id,
      learner_id: learner.id,
      parent_user_id: context.userId,
      relationship: data.relationship,
      status: "pending",
      requested_by: context.userId,
    });
    if (error) throw new Error(error.code === "23505" ? "A link request for this learner already exists." : error.message);
    return { ok: true };
  });

// Management approves or revokes a link.
export const setParentLinkStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { linkId: string; status: "approved" | "revoked"; identityNote?: string }) => {
    if (!input.linkId || !["approved", "revoked"].includes(input.status)) throw new Error("Invalid status");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: link, error } = await context.supabase
      .from("parent_learner_links")
      .select("id, school_id, parent_user_id, status")
      .eq("id", data.linkId)
      .single();
    if (error || !link) throw new Error("Link not found.");
    if (!(await canManage(context.supabase, context.userId, link.school_id)))
      throw new Error("Only school management can approve or revoke links.");

    const payload: { status: string; approved_by?: string; approved_at?: string; identity_note?: string } = { status: data.status };
    if (data.status === "approved") {
      payload.approved_by = context.userId;
      payload.approved_at = new Date().toISOString();
      if (data.identityNote?.trim()) payload["identity_note"] = data.identityNote.trim();
    }
    const { error: ue } = await context.supabase.from("parent_learner_links").update(payload).eq("id", link.id);
    if (ue) throw new Error(ue.message);

    if (data.status === "approved") {
      const { error: re } = await context.supabase
        .from("user_roles")
        .insert({ user_id: link.parent_user_id, role: "parent", school_id: link.school_id });
      if (re && re.code !== "23505") throw new Error(re.message);
    }
    return { ok: true };
  });

// Management reviews a parent's contact update; approving applies it to the learner record.
export const reviewContactUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { updateId: string; decision: "approved" | "rejected" }) => {
    if (!input.updateId || !["approved", "rejected"].includes(input.decision)) throw new Error("Invalid decision");
    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: upd, error } = await context.supabase
      .from("parent_contact_updates")
      .select("id, school_id, learner_id, phone, email, status")
      .eq("id", data.updateId)
      .single();
    if (error || !upd) throw new Error("Request not found.");
    if (upd.status !== "pending") throw new Error("Already reviewed.");
    if (!(await canManage(context.supabase, context.userId, upd.school_id)))
      throw new Error("Only school management can review contact updates.");

    if (data.decision === "approved") {
      const patch: { guardian_phone?: string; guardian_email?: string } = {};
      if (upd.phone?.trim()) patch["guardian_phone"] = upd.phone.trim();
      if (upd.email?.trim()) patch["guardian_email"] = upd.email.trim();
      const { error: le } = await context.supabase.from("learners").update(patch).eq("id", upd.learner_id);
      if (le) throw new Error(le.message);
    }
    const { error: ue } = await context.supabase
      .from("parent_contact_updates")
      .update({ status: data.decision, reviewed_by: context.userId, reviewed_at: new Date().toISOString() })
      .eq("id", upd.id);
    if (ue) throw new Error(ue.message);
    return { ok: true };
  });
