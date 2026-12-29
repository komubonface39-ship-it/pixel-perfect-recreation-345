import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const linkTeacherAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; schoolId: string; teacherId: string }) => {
    const email = input.email.trim().toLowerCase();
    const schoolId = input.schoolId.trim();
    const teacherId = input.teacherId.trim();
    if (!email.includes("@") || !schoolId || !teacherId) {
      throw new Error("A valid account email, school, and teacher are required.");
    }
    return { email, schoolId, teacherId };
  })
  .handler(async ({ data, context }) => {
    const { data: canManage, error: permissionError } = await context.supabase.rpc(
      "can_manage_school",
      { _uid: context.userId, _school: data.schoolId },
    );
    if (permissionError) throw new Error(permissionError.message);
    if (!canManage) throw new Error("Only an authorized school manager can link teacher accounts.");

    const { data: teacher, error: teacherError } = await context.supabase
      .from("teachers")
      .select("id, auth_user_id")
      .eq("id", data.teacherId)
      .eq("school_id", data.schoolId)
      .maybeSingle();
    if (teacherError) throw new Error(teacherError.message);
    if (!teacher) throw new Error("Teacher record not found in this school.");
    if (teacher.auth_user_id) throw new Error("This teacher record is already linked to an account.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let accountId: string | null = null;
    for (let page = 1; page <= 20 && !accountId; page++) {
      const { data: users, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error) throw new Error(error.message);
      accountId = users.users.find((user) => user.email?.toLowerCase() === data.email)?.id ?? null;
      if (users.users.length < 200) break;
    }
    if (!accountId) throw new Error("No existing account has that email. Ask the teacher to sign up first.");

    const { data: memberships, error: membershipError } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", accountId)
      .eq("school_id", data.schoolId);
    if (membershipError) throw new Error(membershipError.message);
    if (!memberships.some(({ role }) =>
      role === "teacher" || role === "class_teacher" || role === "headteacher" || role === "deputy_headteacher",
    )) {
      throw new Error("The account must have the teacher, class teacher, headteacher or deputy headteacher role at this school.");
    }

    const { data: existingLink, error: linkError } = await context.supabase
      .from("teachers")
      .select("id")
      .eq("school_id", data.schoolId)
      .eq("auth_user_id", accountId)
      .maybeSingle();
    if (linkError) throw new Error(linkError.message);
    if (existingLink) throw new Error("This account is already linked to a teacher at this school.");

    const { error: rpcError } = await context.supabase.rpc("link_teacher_account", {
      _school: data.schoolId,
      _teacher: data.teacherId,
      _user: accountId,
    });
    if (rpcError?.code === "23505") {
      throw new Error("This teacher or account has already been linked.");
    }
    if (rpcError) throw new Error(rpcError.message);

    return { ok: true };
  });
