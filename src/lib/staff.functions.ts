import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];

// Grants a school role to an existing account, looked up by email.
export const grantSchoolRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; role: Role; schoolId: string }) => {
    if (!input.email || !input.schoolId || !input.role) throw new Error("Missing fields");
    if (input.role === "system_admin") throw new Error("Not allowed");
    return { ...input, email: input.email.trim().toLowerCase() };
  })
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("can_manage_school", { _uid: context.userId, _school: data.schoolId });
    const { data: sys } = await context.supabase.rpc("is_system_admin", { _uid: context.userId });
    if (!allowed && !sys) throw new Error("Only school administrators can grant access.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let found: string | null = null;
    for (let page = 1; page <= 20 && !found; page++) {
      const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(error.message);
      found = list.users.find((u) => u.email?.toLowerCase() === data.email)?.id ?? null;
      if (list.users.length < 200) break;
    }
    if (!found) throw new Error("No account with that email. Ask them to sign up first.");

    const { error } = await context.supabase.from("user_roles").insert({ user_id: found, role: data.role, school_id: data.schoolId });
    if (error && error.code !== "23505") throw new Error(error.message);
    return { ok: true };
  });

export const listSchoolStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { schoolId: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("user_roles").select("id, user_id, role").eq("school_id", data.schoolId);
    if (error) throw new Error(error.message);
    if (!rows.length) return [];
    const { data: allowed } = await context.supabase.rpc("can_manage_school", { _uid: context.userId, _school: data.schoolId });
    const { data: sys } = await context.supabase.rpc("is_system_admin", { _uid: context.userId });
    const emails: Record<string, string> = {};
    if (allowed || sys) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await Promise.all(
        [...new Set(rows.map((r) => r.user_id))].map(async (id) => {
          const { data: u } = await supabaseAdmin.auth.admin.getUserById(id);
          if (u.user?.email) emails[id] = u.user.email;
        }),
      );
    }
    return rows.map((r) => ({ ...r, email: emails[r.user_id] ?? r.user_id }));
  });
