
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const LEARNERS_PAGE_SIZE = 50;

export interface LearnerDirectoryScope {
  schoolId: string;
  grade: string;
  search: string;
}

// Search names and learner numbers safely.
export function learnerSearchFilters(search: string): string[] {
  return search
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const literal = word.replace(/[\\%_]/g, "\\$&");
      const pattern = `"%${literal
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')}%"`;

      return [
        "first_name",
        "last_name",
        "admission_number",
        "assessment_number",
      ]
        .map((column) => `${column}.ilike.${pattern}`)
        .join(",");
    });
}

function directoryQuery(
  client: SupabaseClient<Database>,
  scope: LearnerDirectoryScope,
  idsOnly = false,
) {
  if (!scope.schoolId) {
    throw new Error("Choose a school first.");
  }

  let query = client
    .from("learners")
    .select(
      idsOnly
        ? "id"
        : "id,first_name,last_name,assessment_number,admission_number,grade,stream,guardian_name,guardian_phone,status,gender",
      { count: "exact" },
    )
    .eq("school_id", scope.schoolId);

  if (scope.grade !== "all") {
    query = query.eq("grade", scope.grade);
  }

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
  const start =
    Math.max(0, Math.floor(page)) * LEARNERS_PAGE_SIZE;

  let query = directoryQuery(client, scope).range(
    start,
    start + LEARNERS_PAGE_SIZE - 1,
  );

  if (signal) {
    query = query.abortSignal(signal);
  }

  const { data, count, error } = await query;

  if (error) {
    throw error;
  }

  return {
    learners: (data ?? []) as unknown as LearnerDirectoryRow[],
    count: count ?? 0,
  };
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
>;

export async function fetchPromotionIds(
  client: SupabaseClient<Database>,
  scope: LearnerDirectoryScope,
) {
  const ids = new Set<string>();

  // Collect all matching IDs before changing any learner grades.
  for (
    let start = 0;
    ;
    start += LEARNERS_PAGE_SIZE
  ) {
    const { data, error } = await directoryQuery(
      client,
      scope,
      true,
    )
      .eq("status", "active")
      .range(start, start + LEARNERS_PAGE_SIZE - 1);

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as unknown as { id: string }[];

    for (const row of rows) {
      ids.add(row.id);
    }

    if (rows.length < LEARNERS_PAGE_SIZE) {
      return [...ids];
    }
  }
}
