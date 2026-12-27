import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * System-admin-only, server-paginated audit feed.
 * The browser never receives the service-role client; this query runs with the
 * authenticated request client and the database's existing audit RLS policy.
 */
export const listSystemAuditEvents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    page?: number;
    pageSize?: number;
    schoolId?: string;
    entity?: string;
    action?: string;
    userId?: string;
  }) => {
    const page = Math.max(1, Math.floor(input.page ?? 1));
    const pageSize = Math.min(100, Math.max(10, Math.floor(input.pageSize ?? 25)));
    return {
      page,
      pageSize,
      schoolId: input.schoolId || undefined,
      entity: input.entity || undefined,
      action: input.action || undefined,
      userId: input.userId?.trim() || undefined,
    };
  })
  .handler(async ({ data, context }) => {
    const { data: isAdmin, error: roleError } = await context.supabase.rpc(
      "is_system_admin",
      { _uid: context.userId }
    );

    if (roleError) throw new Error(roleError.message);
    if (!isAdmin) throw new Error("Only System Administrators can view platform audit events.");

    let query = context.supabase
      .from("audit_log")
      .select("id, action, entity, entity_id, user_id, created_at, school_id", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (data.schoolId) query = query.eq("school_id", data.schoolId);
    if (data.entity) query = query.eq("entity", data.entity);
    if (data.action) query = query.eq("action", data.action);
    if (data.userId) query = query.eq("user_id", data.userId);

    const from = (data.page - 1) * data.pageSize;
    const { data: rows, error, count } = await query.range(from, from + data.pageSize - 1);
    if (error) throw new Error(error.message);

    const userIds = [...new Set((rows ?? []).map((row) => row.user_id).filter((id): id is string => !!id))];
    const schoolIds = [...new Set((rows ?? []).map((row) => row.school_id).filter((id): id is string => !!id))];

    const [{ data: profiles, error: profileError }, { data: schools, error: schoolError }] = await Promise.all([
      userIds.length
        ? context.supabase.from("profiles").select("id, full_name").in("id", userIds)
        : Promise.resolve({ data: [], error: null }),
      schoolIds.length
        ? context.supabase.from("schools").select("id, name").in("id", schoolIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (profileError) throw new Error(profileError.message);
    if (schoolError) throw new Error(schoolError.message);

    const names = new Map((profiles ?? []).map((profile) => [profile.id, profile.full_name]));
    const schoolNames = new Map((schools ?? []).map((school) => [school.id, school.name]));

    return {
      rows: (rows ?? []).map((row) => ({
        ...row,
        user_name: row.user_id ? names.get(row.user_id) || "Account name unavailable" : "System / not recorded",
        school_name: row.school_id ? schoolNames.get(row.school_id) || "School unavailable" : "Platform-level event",
      })),
      total: count ?? 0,
      page: data.page,
      pageSize: data.pageSize,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / data.pageSize)),
    };
  });
