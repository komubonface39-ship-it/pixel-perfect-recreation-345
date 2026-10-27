// Sports & competitions helpers — pure functions shared by the page and tests.

export const COMPETITION_LEVELS = ["school", "zone", "sub_county", "county", "national"] as const;
export type CompetitionLevel = (typeof COMPETITION_LEVELS)[number];

export const LEVEL_LABELS: Record<CompetitionLevel, string> = {
  school: "School",
  zone: "Zone",
  sub_county: "Sub-County",
  county: "County",
  national: "National",
};

export const AGE_GROUPS = ["U12", "U14", "U16", "U19", "Open"] as const;
export const GENDER_CATEGORIES = ["boys", "girls", "mixed"] as const;
export type GenderCategory = (typeof GENDER_CATEGORIES)[number];

export const GENDER_LABELS: Record<GenderCategory, string> = { boys: "Boys", girls: "Girls", mixed: "Mixed" };

/** Upper age limit for an age group label like "U14"; null means no limit. */
export function ageLimit(ageGroup: string): number | null {
  const m = /^U(\d+)$/i.exec(ageGroup.trim());
  return m ? Number(m[1]) : null;
}

/** Age in whole years at a given date. */
export function ageAt(dateOfBirth: string, onDate: string): number {
  const dob = new Date(dateOfBirth);
  const d = new Date(onDate);
  let age = d.getFullYear() - dob.getFullYear();
  const before = d.getMonth() < dob.getMonth() || (d.getMonth() === dob.getMonth() && d.getDate() < dob.getDate());
  if (before) age--;
  return age;
}

export type EligibilityEvent = {
  age_group: string;
  gender_category: string;
  eligible_grades: string[];
  start_date: string | null;
};

export type EligibilityLearner = {
  gender: string;
  grade: string;
  date_of_birth: string | null;
};

/**
 * Eligibility conflicts for registering a learner in an event.
 * Returns a list of human-readable problems; empty means eligible.
 */
export function eligibilityConflicts(learner: EligibilityLearner, event: EligibilityEvent): string[] {
  const conflicts: string[] = [];

  const limit = ageLimit(event.age_group);
  if (limit != null) {
    if (!learner.date_of_birth) {
      conflicts.push(`Date of birth is missing, so the ${event.age_group} age limit cannot be verified.`);
    } else if (event.start_date) {
      const age = ageAt(learner.date_of_birth, event.start_date);
      if (age >= limit) conflicts.push(`Learner is ${age} on the event date — over the ${event.age_group} limit.`);
    }
  }

  const g = learner.gender.trim().toLowerCase();
  if (event.gender_category === "boys" && g !== "male" && g !== "boy" && g !== "m")
    conflicts.push("This is a boys' category event.");
  if (event.gender_category === "girls" && g !== "female" && g !== "girl" && g !== "f")
    conflicts.push("This is a girls' category event.");

  if (event.eligible_grades.length && !event.eligible_grades.includes(learner.grade))
    conflicts.push(`${learner.grade} is not among the eligible grades (${event.eligible_grades.join(", ")}).`);

  return conflicts;
}

/** Medal/position label for result tables. */
export function resultLabel(r: { position: number | null; medal: string | null }): string {
  if (r.medal) return r.medal.charAt(0).toUpperCase() + r.medal.slice(1);
  if (r.position != null) return `Position ${r.position}`;
  return "Participated";
}
