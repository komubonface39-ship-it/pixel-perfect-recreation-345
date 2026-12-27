import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listPlatformAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { page?: number; pageSize?: number; search?: string }) => ({
    page: Math.max(1, Math.floor(input.page ?? 1)),
    pageSize: Math.min(50, Math.max(10, Math.floor(input.pageSize ?? 20))),
    search: input.search?.trim().slice(0, 120) ?? "",
  }))
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc(
      "is_system_admin",
      { _uid: context.userId }
    );
    if (roleError) throw new Error(roleError.message);
    if (!isAdmin) throw new Error("Only System Administrators can view platform accounts.");

    // Profiles are the indexed application directory. Email and auth state are
    // fetched only for this page, through the server-only Auth Admin API.
    let profilesQuery = context.supabase
      .from("profiles")
      .select("id, full_name, phone, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: true });

    if (data.search) profilesQuery = profilesQuery.ilike("full_name", `%${data.search.replace(/[,%_]/g, " ").trim()}%`);

    const from = (data.page - 1) * data.pageSize;
    const { data: profiles, error, count } = await profilesQuery.range(from, from + data.pageSize - 1);
    if (error) throw new Error(error.message);

    const ids = (profiles ?? []).map((profile) => profile.id);
    if (!ids.length) {
      return { rows: [], total: count ?? 0, page: data.page, pageSize: data.pageSize, totalPages: Math.max(1, Math.ceil((count ?? 0) / data.pageSize)) };
    }

    const [{ data: roles, error: rolesError }, { supabaseAdmin }] = await Promise.all([
      context.supabase.from("user_roles").select("id, user_id, role, school_id").in("user_id", ids),
      import("@/integrations/supabase/client.server"),
    ]);
    if (rolesError) throw new Error(rolesError.message);

    const schoolIds = [...new Set((roles ?? []).map((role) => role.school_id).filter((id): id is string => !!id))];
    const { data: schools, error: schoolsError } = schoolIds.length
      ? await context.supabase.from("schools").select("id, name, status").in("id", schoolIds)
      : { data: [], error: null };
    if (schoolsError) throw new Error(schoolsError.message);

    const authUsers = await Promise.all(ids.map(async (id) => {
      const { data: result, error: authError } = await supabaseAdmin.auth.admin.getUserById(id);
      if (authError) return { id, email: null, emailConfirmedAt: null, lastSignInAt: null, bannedUntil: null };
      return {
        id,
        email: result.user?.email ?? null,
        emailConfirmedAt: result.user?.email_confirmed_at ?? null,
        lastSignInAt: result.user?.last_sign_in_at ?? null,
        bannedUntil: result.user?.banned_until ?? null,
      };
    }));

    const authById = new Map(authUsers.map((user) => [user.id, user]));
    const schoolById = new Map((schools ?? []).map((school) => [school.id, school]));
    const rolesById = new Map<string, Array<{ id: string; role: string; school_id: string | null; school_name: string; school_status: string }>>();
    for (const role of roles ?? []) {
      const list = rolesById.get(role.user_id) ?? [];
      const school = role.school_id ? schoolById.get(role.school_id) : null;
      list.push({
        id: role.id,
        role: role.role,
        school_id: role.school_id,
        school_name: school?.name ?? (role.school_id ? "School unavailable" : "Platform"),
        school_status: school?.status ?? "platform",
      });
      rolesById.set(role.user_id, list);
    }

    return {
      rows: (profiles ?? []).map((profile) => ({
        ...profile,
        ...(authById.get(profile.id) ?? { email: null, emailConfirmedAt: null, lastSignInAt: null, bannedUntil: null }),
        roles: rolesById.get(profile.id) ?? [],
      })),
      total: count ?? 0,
      page: data.page,
      pageSize: data.pageSize,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / data.pageSize)),
    };
  });
