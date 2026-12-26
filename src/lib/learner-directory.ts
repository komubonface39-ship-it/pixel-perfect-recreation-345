
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const LEARNERS_PAGE_SIZE = 50;

export interface LearnerDirectoryScope {
  schoolId: string;
  grade: string;
  search: string;
  status?: string;
}

export function learnerSearchFilters(search: string): string[] {
  return search.trim().split(/\s+/).filter(Boolean).map((word) => {
    const literal = word.replace(/[\\%_]/g, "\\$&");
    const pattern = `"%${literal.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}%"`;
    return ["first_name", "last_name", "admission_number", "assessment_number"]
      .map((column) => `${column}.ilike.${pattern}`).join(",");
  });
}

function directoryQuery(
  client: SupabaseClient<Database>,
  scope: LearnerDirectoryScope,
  idsOnly = false,
) {
  if (!scope.schoolId) throw new Error("Choose a school first.");

  let query = client.from("learners").select(
    idsOnly
      ? "id"
      : "id,first_name,last_name,assessment_number,admission_number,grade,stream,guardian_name,guardian_phone,status,gender,passport_photo_path",
    { count: "exact" },
  ).eq("school_id", scope.schoolId);

  if (scope.grade !== "all") query = query.eq("grade", scope.grade);
  if (scope.status && scope.status !== "all") query = query.eq("status", scope.status);

  for (const filter of learnerSearchFilters(scope.search)) {
    query = query.or(filter);
  }

  return query.order("last_name").order("first_name").order("id");
}

export async function fetchLearnerPage(
  client: SupabaseClient<Database>,
  scope: LearnerDirectoryScope,
  page: number,
  signal?: AbortSignal,
) {
  const start = Math.max(0, Math.floor(page)) * LEARNERS_PAGE_SIZE;
  let query = directoryQuery(client, scope).range(start, start + LEARNERS_PAGE_SIZE - 1);

  if (signal) query = query.abortSignal(signal);

  const { data, count, error } = await query;
  if (error) throw error;

  const rows = (data ?? []) as unknown as LearnerDirectoryRow[];
  const paths = rows.map((row) => row.passport_photo_path).filter((path): path is string => Boolean(path));
  const signed = paths.length ? await client.storage.from("learner-passports").createSignedUrls(paths, 3600) : { data: [], error: null };
  if (signed.error) throw signed.error;
  const urls = new Map((signed.data ?? []).filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl!]));
  return { learners: rows.map((row) => ({ ...row, passport_photo_url: row.passport_photo_path ? urls.get(row.passport_photo_path) ?? null : null })), count: count ?? 0 };
}

export type LearnerDirectoryRow = Pick<
  Database["public"]["Tables"]["learners"]["Row"],
  | "id"
  | "first_name"
  | "last_name"
  | "assessment_number"
  | "admission_number"
  | "grade"
  | "stream"
  | "guardian_name"
  | "guardian_phone"
  | "status"
  | "gender"
  | "passport_photo_path"
> & { passport_photo_url?: string | null };

export async function fetchPromotionIds(
  client: SupabaseClient<Database>,
  scope: LearnerDirectoryScope,
) {
  const ids = new Set<string>();

  for (let start = 0; ; start += LEARNERS_PAGE_SIZE) {
    const { data, error } = await directoryQuery(client, scope, true)
      .eq("status", "active")
      .range(start, start + LEARNERS_PAGE_SIZE - 1);

    if (error) throw error;

    const rows = (data ?? []) as unknown as { id: string }[];
    for (const row of rows) ids.add(row.id);

    if (rows.length < LEARNERS_PAGE_SIZE) return [...ids];
  }
}
