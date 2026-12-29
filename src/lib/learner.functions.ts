
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function canManage(
  supabase: any,
  userId: string,
  schoolId: string,
): Promise<boolean> {
  const { data: role, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("school_id", schoolId)
    .in("role", ["school_admin", "headteacher"])
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(error.message);

  const { data: sys, error: systemError } = await supabase.rpc("is_system_admin", {
    _uid: userId,
  });

  if (systemError) throw new Error(systemError.message);
  return !!(role || sys);
}

// Transfer a learner to another active school by school code.
export const transferLearner = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      learnerId: string;
      targetCode: string;
      grade: string;
      stream: string;
    }) => {
      if (!input.learnerId || !input.targetCode || !input.grade) {
        throw new Error("Missing fields");
      }

      return {
        ...input,
        targetCode: input.targetCode.trim().toUpperCase(),
        grade: input.grade.trim(),
        stream: input.stream.trim() || null,
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { data: learner, error: le } = await context.supabase
      .from("learners")
      .select("id, school_id, first_name, last_name")
      .eq("id", data.learnerId)
      .single();

    if (le || !learner) throw new Error("Learner not found.");

    if (
      !(await canManage(
        context.supabase,
        context.userId,
        learner.school_id,
      ))
    ) {
      throw new Error("Only school management can transfer learners.");
    }

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

    const { data: target } = await supabaseAdmin
      .from("schools")
      .select("id, name")
      .eq("school_code", data.targetCode)
      .eq("status", "active")
      .maybeSingle();

    if (!target) throw new Error("No active school with that code.");

    if (target.id === learner.school_id) {
      throw new Error("Learner is already at that school.");
    }

    const { error: ue } = await supabaseAdmin
      .from("learners")
      .update({
        school_id: target.id,
        grade: data.grade,
        stream: data.stream,
      })
      .eq("id", learner.id);

    if (ue) throw new Error(ue.message);

    const { error: he } = await supabaseAdmin
      .from("learner_history")
      .insert({
        learner_id: learner.id,
        school_id: target.id,
        event: "transfer",
        from_value: learner.school_id,
        to_value: target.id,
        recorded_by: context.userId,
      });

    if (he) throw new Error(he.message);

    return { ok: true, school: target.name };
  });

// Staff link a learner's sign-in account after verifying identity.
export const linkLearnerAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      email: string;
      learnerId: string;
      supervisionNote?: string;
    }) => {
      if (!input.email || !input.learnerId) {
        throw new Error("Missing fields");
      }

      return {
        ...input,
        email: input.email.trim().toLowerCase(),
        supervisionNote: input.supervisionNote?.trim() || "",
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { data: learner, error: le } = await context.supabase
      .from("learners")
      .select("id, school_id")
      .eq("id", data.learnerId)
      .single();

    if (le || !learner) throw new Error("Learner not found.");

    if (
      !(await canManage(
        context.supabase,
        context.userId,
        learner.school_id,
      ))
    ) {
      throw new Error("Only school management can link learner accounts.");
    }

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

    let accountId: string | null = null;

    for (let page = 1; page <= 20 && !accountId; page++) {
      const { data: list, error } =
        await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage: 200,
        });

      if (error) throw new Error(error.message);

      accountId =
        list.users.find(
          (u) => u.email?.toLowerCase() === data.email,
        )?.id ?? null;

      if (list.users.length < 200) break;
    }

    if (!accountId) {
      throw new Error(
        "No account with that email. The learner must sign up first.",
      );
    }

    // Use the server-side admin client because this is a staff-approved
    // link, not a learner's own pending request.
    const { error } = await supabaseAdmin
      .from("learner_links")
      .insert({
        school_id: learner.school_id,
        learner_id: learner.id,
        learner_user_id: accountId,
        status: "approved",
        requested_by: context.userId,
        approved_by: context.userId,
        approved_at: new Date().toISOString(),
        supervision_note: data.supervisionNote || null,
      });

    if (error) {
      throw new Error(
        error.code === "23505"
          ? "This account is already linked to that learner."
          : error.message,
      );
    }

    const { error: re } = await supabaseAdmin
      .from("user_roles")
      .insert({
        user_id: accountId,
        role: "learner",
        school_id: learner.school_id,
      });

    if (re && re.code !== "23505") {
      throw new Error(re.message);
    }

    return { ok: true };
  });

// A learner requests a link using the school code and Assessment Number.
export const requestLearnerLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      schoolCode: string;
      assessmentNumber: string;
    }) => {
      if (!input.schoolCode || !input.assessmentNumber) {
        throw new Error("Missing fields");
      }

      return {
        schoolCode: input.schoolCode.trim(),
        assessmentNumber: input.assessmentNumber.trim(),
      };
    },
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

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

    if (!school || !learner) {
      throw new Error(
        "No matching learner found. Check the school code and Assessment Number with your school.",
      );
    }

    const { error } = await context.supabase
      .from("learner_links")
      .insert({
        school_id: learner.school_id,
        learner_id: learner.id,
        learner_user_id: context.userId,
        status: "pending",
        requested_by: context.userId,
      });

    if (error) {
      throw new Error(
        error.code === "23505"
          ? "A link request for this learner already exists."
          : error.message,
      );
    }

    return { ok: true };
  });

// Management approves or revokes a learner link.
export const setLearnerLinkStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      linkId: string;
      status: "approved" | "revoked";
      supervisionNote?: string;
    }) => {
      if (
        !input.linkId ||
        !["approved", "revoked"].includes(input.status)
      ) {
        throw new Error("Invalid status");
      }

      return input;
    },
  )
  .handler(async ({ data, context }) => {
    const { data: link, error } = await context.supabase
      .from("learner_links")
      .select("id, school_id, learner_user_id, status")
      .eq("id", data.linkId)
      .single();

    if (error || !link) throw new Error("Link not found.");

    if (
      !(await canManage(
        context.supabase,
        context.userId,
        link.school_id,
      ))
    ) {
      throw new Error(
        "Only school management can approve or revoke learner links.",
      );
    }

    const payload: {
      status: string;
      approved_by?: string;
      approved_at?: string;
      supervision_note?: string;
    } = {
      status: data.status,
    };

    if (data.status === "approved") {
      payload.approved_by = context.userId;
      payload.approved_at = new Date().toISOString();

      if (data.supervisionNote?.trim()) {
        payload.supervision_note = data.supervisionNote.trim();
      }
    }

    const { error: ue } = await context.supabase
      .from("learner_links")
      .update(payload)
      .eq("id", link.id);

    if (ue) throw new Error(ue.message);

    if (data.status === "approved") {
      const { error: re } = await context.supabase
        .from("user_roles")
        .insert({
          user_id: link.learner_user_id,
          role: "learner",
          school_id: link.school_id,
        });

      if (re && re.code !== "23505") {
        throw new Error(re.message);
      }
    }

    return { ok: true };
  });
