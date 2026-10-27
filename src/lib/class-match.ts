/**
 * Normalize a stream name for comparison: trims whitespace, lowercases,
 * and treats blank / "none" as the same (a class with no real stream).
 */
export function normStream(stream: string | null | undefined): string {
  const s = (stream ?? "").trim().toLowerCase();
  return s === "none" ? "" : s;
}

/** True when a learner's stream belongs to the class stream, ignoring case, stray spaces and blank/"None" variants. */
export function streamMatches(learnerStream: string | null | undefined, classStream: string | null | undefined): boolean {
  return normStream(learnerStream) === normStream(classStream);
}

/** Human label for a configured stream; blank/"None" means the grade is a single unstreamed class. */
export function streamLabel(stream: string | null | undefined): string {
  return normStream(stream) === "" ? "No streams (single class)" : (stream ?? "").trim();
}

export type LearnerScope = { id: string; school_id: string; grade: string; stream: string | null; status: string };

/** Returns ids of learners that do NOT belong to exactly this school, grade and stream (or are not active). */
export function learnersOutsideScope(learners: LearnerScope[], scope: { schoolId: string; grade: string; stream: string }): string[] {
  return learners
    .filter((l) => l.school_id !== scope.schoolId || l.grade.trim() !== scope.grade.trim() || !streamMatches(l.stream, scope.stream) || l.status !== "active")
    .map((l) => l.id);
}
