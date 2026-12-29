import type { AppRole } from "@/lib/school-context";

/**
 * Navigation is a convenience boundary, not an authorization boundary.
 * Server functions and Supabase RLS must independently enforce every operation.
 */
export type WorkspaceArea =
  | "overview"
  | "school"
  | "teaching"
  | "life"
  | "family"
  | "insights"
  | "platform";

const SCHOOL_MANAGEMENT_ROLES: readonly AppRole[] = [
  "school_admin",
  "headteacher",
  "deputy_headteacher",
];

const TEACHING_ROLES: readonly AppRole[] = [
  "teacher",
  "class_teacher",
  "career_teacher",
  "sports_coordinator",
  "librarian",
];

const LEARNER_LIFE_ROLES: readonly AppRole[] = [
  "learner",
  "parent",
];

export function canAccessWorkspaceArea(
  roles: readonly AppRole[],
  area: WorkspaceArea,
  isSystemAdmin = false,
): boolean {
  if (isSystemAdmin) return true;

  if (area === "overview") return true;
  if (area === "platform") return false;

  if (roles.some((role) => SCHOOL_MANAGEMENT_ROLES.includes(role))) {
    return true;
  }

  if (area === "teaching") {
    return roles.some((role) => TEACHING_ROLES.includes(role));
  }

  if (area === "life") {
    return roles.some((role) =>
      ["teacher", "class_teacher", "career_teacher", "sports_coordinator", "librarian", ...LEARNER_LIFE_ROLES].includes(role),
    );
  }

  if (area === "family") {
    return roles.some((role) => LEARNER_LIFE_ROLES.includes(role));
  }

  if (area === "insights") {
    return roles.some((role) =>
      ["teacher", "class_teacher"].includes(role),
    );
  }

  return false;
}

/** The school administrator owns account, configuration and billing controls. */
export function canAdministerSchool(
  roles: readonly AppRole[],
  isSystemAdmin = false,
): boolean {
  return isSystemAdmin || roles.includes("school_admin");
}

/** Headteacher and School Administrator manage learner records; deputies do not get blanket learner CRUD. */
export function canManageLearnerRecords(
  roles: readonly AppRole[],
  isSystemAdmin = false,
): boolean {
  return isSystemAdmin ||
    roles.includes("school_admin") ||
    roles.includes("headteacher");
}
