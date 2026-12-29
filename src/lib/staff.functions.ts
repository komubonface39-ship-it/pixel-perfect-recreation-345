
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];

// Grant a school role to an existing account using their email.
export const grantSchoolRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: { email: string; role: Role; schoolId: string; customRoleTitle?: string }) => {
      if (!input.email || !input.schoolId || !input.role) {
        throw new Error("Missing fields.");
      }

      if (input.role === "system_admin") {
        throw new Error("Not allowed.");
      }

      const customRoleTitle = input.customRoleTitle?.trim() ?? "";
      if (input.role === "other_staff" && !customRoleTitle) {
        throw new Error("Enter the custom staff title.");
      }
      if (customRoleTitle.length > 80) throw new Error("Staff title must be 80 characters or fewer.");
      return {
        ...input,
        customRoleTitle: input.role === "other_staff" ? customRoleTitle : null,
        email: input.email.trim().toLowerCase(),
      };
    }
  )
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc(
      "is_school_admin",
      {
        _uid: context.userId,
        _school: data.schoolId,
      }
    );

    const { data: sys } = await context.supabase.rpc(
      "is_system_admin",
      {
        _uid: context.userId,
      }
    );

    if (!allowed && !sys) {
      throw new Error(
        "Only the School Administrator or System Administrator can grant school roles."
      );
    }

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

    let found: string | null = null;

    for (let page = 1; page <= 20 && !found; page++) {
      const { data: list, error } =
        await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage: 200,
        });

      if (error) throw new Error(error.message);

      found =
        list.users.find(
          (u) => u.email?.toLowerCase() === data.email
        )?.id ?? null;

      if (list.users.length < 200) break;
    }

    if (!found) {
      throw new Error(
        "No account with that email. Ask them to sign up first."
      );
    }

    const { error } = await context.supabase
      .from("user_roles")
      .insert({
        user_id: found,
        role: data.role,
        custom_role_title: data.customRoleTitle,
        school_id: data.schoolId,
      });

    if (error && error.code !== "23505") {
      throw new Error(error.message);
    }

    return { ok: true };
  });

// Move one existing school-role assignment to another school.
// Only a System Administrator can perform this action.
export const moveSchoolRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      roleId: string;
      destinationSchoolId: string;
    }) => {
      if (!input.roleId || !input.destinationSchoolId) {
        throw new Error("Select a role and destination school.");
      }

      return input;
    }
  )
  .handler(async ({ data, context }) => {
    const { data: sys, error: permissionError } =
      await context.supabase.rpc("is_system_admin", {
        _uid: context.userId,
      });

    if (permissionError) {
      throw new Error(permissionError.message);
    }

    if (!sys) {
      throw new Error(
        "Only a System Administrator can change a staff member's school."
      );
    }

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

    // Find the exact role assignment being moved.
    const { data: existing, error: existingError } =
      await supabaseAdmin
        .from("user_roles")
        .select("id, user_id, role, school_id")
        .eq("id", data.roleId)
        .maybeSingle();

    if (existingError) {
      throw new Error(existingError.message);
    }

    if (!existing) {
      throw new Error("The selected staff assignment was not found.");
    }

    if (existing.school_id === data.destinationSchoolId) {
      throw new Error(
        "This staff member is already assigned to that school."
      );
    }

    // Confirm that the destination school exists.
    const { data: destination, error: schoolError } =
      await supabaseAdmin
        .from("schools")
        .select("id")
        .eq("id", data.destinationSchoolId)
        .maybeSingle();

    if (schoolError) {
      throw new Error(schoolError.message);
    }

    if (!destination) {
      throw new Error("The destination school does not exist.");
    }

    // Prevent duplicate assignments at the destination school.
    const { data: duplicate, error: duplicateError } =
      await supabaseAdmin
        .from("user_roles")
        .select("id")
        .eq("user_id", existing.user_id)
        .eq("role", existing.role)
        .eq("school_id", data.destinationSchoolId)
        .maybeSingle();

    if (duplicateError) {
      throw new Error(duplicateError.message);
    }

    if (duplicate) {
      throw new Error(
        "This person already has this role at the destination school. No changes were made."
      );
    }

    // Update only the selected role assignment.
    const { error: updateError } = await supabaseAdmin
      .from("user_roles")
      .update({
        school_id: data.destinationSchoolId,
      })
      .eq("id", data.roleId)
      .eq("school_id", existing.school_id);

    if (updateError) {
      throw new Error(updateError.message);
    }

    return { ok: true };
  });

// List staff assigned to one school.
export const listSchoolStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string }) => {
    if (!input.schoolId) {
      throw new Error("School is required.");
    }

    return input;
  })
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc(
      "is_school_admin",
      {
        _uid: context.userId,
        _school: data.schoolId,
      }
    );

    const { data: sys } = await context.supabase.rpc(
      "is_system_admin",
      {
        _uid: context.userId,
      }
    );

    if (!allowed && !sys) {
      // Headteachers may view staff assigned to their own school, but cannot
      // grant, move, or revoke school roles.
      const { data: ownRoles, error: roleError } = await context.supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId)
        .eq("school_id", data.schoolId);

      if (roleError) {
        throw new Error(roleError.message);
      }

      const isHeadteacher = ownRoles?.some((row) => row.role === "headteacher");
      if (!isHeadteacher) {
        throw new Error(
          "Only the School Administrator, Headteacher, or System Administrator can view school staff."
        );
      }
    }

    // Use the service client only after the caller's school-scoped role has
    // been verified above. This avoids depending on user_roles read policies
    // to expose other staff assignments.
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );

    const { data: rows, error } = await supabaseAdmin
      .from("user_roles")
      .select("id, user_id, role, custom_role_title")
      .eq("school_id", data.schoolId);

    if (error) {
      throw new Error(error.message);
    }

    if (!rows.length) return [];

    const emails: Record<string, string> = {};

    await Promise.all(
      [...new Set(rows.map((r) => r.user_id))].map(
        async (id) => {
          const { data: u } =
            await supabaseAdmin.auth.admin.getUserById(id);

          if (u.user?.email) {
            emails[id] = u.user.email;
          }
        }
      )
    );

    return rows.map((r) => ({
      ...r,
      email: emails[r.user_id] ?? r.user_id,
    }));
  });


// Replace the module permissions for one Other Staff role assignment.
// Only a System Administrator may manage these individual permissions.
export const setOtherStaffPermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roleId: string; permissionKeys: string[] }) => {
    if (!input.roleId || !Array.isArray(input.permissionKeys)) {
      throw new Error("Select a staff member and valid permissions.");
    }
    const allowed = new Set([
      "dashboard","learners","teachers","classes","academics","attendance",
      "assessments","reports","end_term_reports","progress","timetable",
      "exam_timetable","career","sports","talents","clubs","trips",
      "community_service","library","parent_portal","parents","learner_portal",
      "learner_access","notifications","analytics","settings","billing","finance",
    ]);
    const permissionKeys = [...new Set(input.permissionKeys)];
    if (permissionKeys.some((key) => !allowed.has(key))) {
      throw new Error("One or more selected permissions are invalid.");
    }
    return { roleId: input.roleId, permissionKeys };
  })
  .handler(async ({ data, context }) => {
    const { data: sys, error: permissionError } = await context.supabase.rpc(
      "is_system_admin", { _uid: context.userId }
    );
    if (permissionError) throw new Error(permissionError.message);
    if (!sys) throw new Error("Only a System Administrator can manage Other Staff permissions.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: assignment, error: assignmentError } = await supabaseAdmin
      .from("user_roles").select("id, role").eq("id", data.roleId).maybeSingle();
    if (assignmentError) throw new Error(assignmentError.message);
    if (!assignment || assignment.role !== "other_staff") {
      throw new Error("Permissions can only be assigned to an Other Staff account.");
    }

    const { error: deleteError } = await supabaseAdmin
      .from("other_staff_permissions").delete().eq("user_role_id", data.roleId);
    if (deleteError) throw new Error(deleteError.message);

    if (data.permissionKeys.length) {
      const { error: insertError } = await supabaseAdmin
        .from("other_staff_permissions")
        .insert(data.permissionKeys.map((permission_key) => ({
          user_role_id: data.roleId, permission_key,
        })));
      if (insertError) throw new Error(insertError.message);
    }
    return { ok: true };
  });
