
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function canManage(
  supabase: any,
  userId: string,
  schoolId: string,
): Promise<boolean> {
  const { data: allowed } = await supabase.rpc("can_manage_school", {
    _uid: userId,
    _school: schoolId,
  });

  const { data: sys } = await supabase.rpc("is_system_admin", {
    _uid: userId,
  });

  return !!(allowed || sys);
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


export type SaveLearnerPassportPhotoInput = {
  schoolId: string;
  learnerId: string;
  photoBase64: string;
};
export type RemoveLearnerPassportPhotoInput = {
  schoolId: string;
  learnerId: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

function validatePassportPhotoInput(input: SaveLearnerPassportPhotoInput) {
  if (!UUID.test(input.schoolId) || !UUID.test(input.learnerId)) throw new Error("Invalid school or learner.");
  if (!input.photoBase64 || input.photoBase64.length > Math.ceil(PHOTO_MAX_BYTES / 3) * 4 + 8 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.photoBase64)) {
    throw new Error("The photograph upload is invalid or exceeds 2 MB.");
  }
  return input;
}

async function requirePhotoStaff(context: { supabase: any; userId: string }, schoolId: string) {
  const [{ data: staff, error: staffError }, { data: systemAdmin, error: adminError }] = await Promise.all([
    context.supabase.rpc("is_school_staff", { _uid: context.userId, _school: schoolId }),
    context.supabase.rpc("is_system_admin", { _uid: context.userId }),
  ]);
  if ((staffError || !staff) && (adminError || !systemAdmin)) throw new Error("Only authorised staff of this school can manage learner photographs.");
}

function safeLearnerPhotoPath(path: string | null, schoolId: string, learnerId: string) {
  if (!path) return false;
  const prefix = `${schoolId}/${learnerId}/`;
  return path.startsWith(prefix) && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/i.test(path.slice(prefix.length));
}

export const saveLearnerPassportPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validatePassportPhotoInput)
  .handler(async ({ data, context }) => {
    await requirePhotoStaff(context, data.schoolId);
    const { data: learner, error: learnerError } = await context.supabase
      .from("learners")
      .select("id, school_id, passport_photo_path")
      .eq("id", data.learnerId)
      .eq("school_id", data.schoolId)
      .single();
    if (learnerError || !learner) throw new Error("Learner not found in this school.");

    const binary = atob(data.photoBase64);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    if (bytes.byteLength === 0 || bytes.byteLength > PHOTO_MAX_BYTES ||
        bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff ||
        bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) {
      throw new Error("The uploaded file is not a valid JPEG photograph under 2 MB.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${data.schoolId}/${data.learnerId}/${crypto.randomUUID()}.jpg`;
    const uploaded = await supabaseAdmin.storage.from("learner-passports").upload(path, new Blob([bytes], { type: "image/jpeg" }), {
      contentType: "image/jpeg",
      cacheControl: "3600",
      upsert: false,
    });
    if (uploaded.error) throw new Error(uploaded.error.message);

    const oldPath = learner.passport_photo_path;
    let update = supabaseAdmin.from("learners")
      .update({ passport_photo_path: path })
      .eq("id", data.learnerId)
      .eq("school_id", data.schoolId);
    update = oldPath === null
      ? update.is("passport_photo_path", null)
      : update.eq("passport_photo_path", oldPath);
    const updated = await update.select("id").maybeSingle();
    if (updated.error || !updated.data) {
      const cleanup = await supabaseAdmin.storage.from("learner-passports").remove([path]);
      if (cleanup.error) {
        throw new Error("The photo could not be attached to the learner, and its temporary upload could not be cleaned up. Contact support.");
      }
      throw new Error(updated.error?.message ?? "The learner photo changed during this upload. Please retry.");
    }

    if (safeLearnerPhotoPath(oldPath, data.schoolId, data.learnerId)) {
      const removed = await supabaseAdmin.storage.from("learner-passports").remove([oldPath]);
      if (removed.error) {
        // Keep the new path active. Never roll it back: another request may already
        // have replaced it. Report the stale-object cleanup failure explicitly.
        return { path, cleanupWarning: true };
      }
    }
    return { path, cleanupWarning: false };
  });

export const removeLearnerPassportPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: RemoveLearnerPassportPhotoInput) => {
    if (!UUID.test(input.schoolId) || !UUID.test(input.learnerId)) throw new Error("Invalid school or learner.");
    return input;
  })
  .handler(async ({ data, context }) => {
    await requirePhotoStaff(context, data.schoolId);
    const { data: learner, error } = await context.supabase
      .from("learners")
      .select("id, school_id, passport_photo_path")
      .eq("id", data.learnerId)
      .eq("school_id", data.schoolId)
      .single();
    if (error || !learner) throw new Error("Learner not found in this school.");
    const oldPath = learner.passport_photo_path;
    if (!oldPath || !safeLearnerPhotoPath(oldPath, data.schoolId, data.learnerId)) return { removed: false, cleanupWarning: false };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const updated = await supabaseAdmin.from("learners")
      .update({ passport_photo_path: null })
      .eq("id", data.learnerId)
      .eq("school_id", data.schoolId)
      .eq("passport_photo_path", oldPath)
      .select("id")
      .maybeSingle();
    if (updated.error || !updated.data) {
      throw new Error(updated.error?.message ?? "The learner photo changed during removal. Please retry.");
    }

    const removed = await supabaseAdmin.storage.from("learner-passports").remove([oldPath]);
    if (removed.error) {
      // The learner record is already safely cleared. Keep it cleared rather than
      // restoring a potentially stale path after a concurrent replacement.
      return { removed: true, cleanupWarning: true };
    }
    return { removed: true, cleanupWarning: false };
  });
