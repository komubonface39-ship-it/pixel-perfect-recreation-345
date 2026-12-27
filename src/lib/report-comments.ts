import { resolvePerformance, type PerformanceBand } from "./performance-settings";
// Automatic CBC report comments — pure helpers shared by the report form and tests.
// Comments are derived from the school's own recorded marks and the existing
// 8-level performance bands in kjsea.ts. This is a school-configured wording
// aid, NOT an official Kenya CBC grading rule.

import { bandFor } from "./kjsea";

export const COMMENT_STRONG =
  "Demonstrates a strong understanding of the concepts and applies the skills confidently. Continue exploring challenging learning activities.";
export const COMMENT_DEVELOPING =
  "Is developing the expected knowledge and skills. Regular practice and participation in learning activities will support further progress.";
export const COMMENT_SUPPORT =
  "Needs additional guidance and practice in the identified learning areas. Provide targeted support and monitor progress regularly.";

/**
 * Constructive comment for one learning area, based on its recorded percentage.
 * Returns null when there are no recorded marks — never invent a comment.
 * Bands: ME2 and above → strong; AE1/AE2 → developing; BE1/BE2 → needs support.
 */
export function subjectComment(percentage: number | null): string | null {
  if (percentage == null || !Number.isFinite(percentage)) return null;
  const pl = bandFor(percentage).pl;
  if (pl >= 5) return COMMENT_STRONG;
  if (pl >= 3) return COMMENT_DEVELOPING;
  return COMMENT_SUPPORT;
}

/**
 * Overall facilitator comment summarising strengths and areas for improvement.
 * Uses only learning areas with recorded marks; returns null when there are none.
 */
export function overallComment(
  summaries: { subjectId: string; percentage: number }[],
  subjectNames: Map<string, string>,
  bands?: PerformanceBand[],
): string | null {
  if (!summaries.length) return null;
  const name = (id: string) => subjectNames.get(id) ?? "a learning area";
  const sorted = [...summaries].sort((a, b) => b.percentage - a.percentage);
  const strong = sorted.filter((s) => (bands ? ["EE", "ME"].some((prefix) => resolvePerformance(s.percentage, bands)?.code.startsWith(prefix)) : bandFor(s.percentage).pl >= 5));
  const support = sorted.filter((s) => (bands ? resolvePerformance(s.percentage, bands)?.code.startsWith("BE") : bandFor(s.percentage).pl <= 2));

  const parts: string[] = [];
  if (strong.length) {
    parts.push(`Shows strength in ${strong.slice(0, 3).map((s) => name(s.subjectId)).join(", ")}.`);
  }
  if (support.length) {
    parts.push(
      `Needs additional support in ${support.slice(0, 3).map((s) => name(s.subjectId)).join(", ")}; provide targeted practice and monitor progress regularly.`,
    );
  } else {
    const lowest = sorted[sorted.length - 1]!;
    parts.push(`Keep encouraging steady progress in ${name(lowest.subjectId)}.`);
  }
  parts.push("Continue providing opportunities to apply skills in practical, collaborative and independent learning activities.");
  parts.push("The learner will benefit from regular practice, timely feedback and follow-up on the identified learning needs.");
  return parts.join(" ");
}
