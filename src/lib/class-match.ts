/** Typed ways of saying a class has no stream; the database rule norm_stream() keeps the same list. */
const NO_STREAM_WORDS = new Set(["none", "no stream", "no streams", "nostream", "n/a", "-"]);

/**
 * Normalize a stream name for comparison: trims whitespace, lowercases,
 * and treats blank / null / "none" / a typed "No stream" as the same (a class with no stream).
 */
export function normStream(stream: string | null | undefined): string {
  const s = (stream ?? "").trim().toLowerCase();
  return NO_STREAM_WORDS.has(s.replace(/\s+/g, " ")) ? "" : s;
}

/** True when a learner's stream belongs to the class stream, ignoring case, stray spaces and blank/"None" variants. */
export function streamMatches(learnerStream: string | null | undefined, classStream: string | null | undefined): boolean {
  return normStream(learnerStream) === normStream(classStream);
}

/** Value to store: a tidy stream name, or null when the class or learner has no stream. */
export function streamValue(stream: string | null | undefined): string | null {
  return normStream(stream) === "" ? null : (stream ?? "").trim().replace(/\s+/g, " ");
}

/** Human label for a configured stream; no stream means the grade is a single class. */
export function streamLabel(stream: string | null | undefined): string {
  return streamValue(stream) ?? "No stream";
}

/** "Grade 7 · East", or just "Grade 7" when there is no stream. */
export function classLabel(grade: string | null | undefined, stream: string | null | undefined, separator = " · "): string {
  const s = streamValue(stream);
  return s ? `${grade ?? ""}${separator}${s}` : (grade ?? "");
}

/** Named streams a school has set up for one grade, sorted. */
export function streamsForGrade(classes: { grade: string; stream: string | null }[], grade: string): string[] {
  return classes.filter((c) => c.grade === grade).flatMap((c) => streamValue(c.stream) ?? []).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Another class in the same grade already uses this stream name (or already is the "no stream" class). */
export function streamTaken(classes: { id: string; grade: string; stream: string | null }[], grade: string, stream: string | null | undefined, exceptId?: string): boolean {
  return classes.some((c) => c.id !== exceptId && c.grade === grade && streamMatches(c.stream, stream));
}

export type LearnerScope = { id: string; school_id: string; grade: string; stream: string | null; status: string };

/** Returns ids of learners that do NOT belong to exactly this school, grade and stream (or are not active). */
export function learnersOutsideScope(learners: LearnerScope[], scope: { schoolId: string; grade: string; stream: string | null }): string[] {
  return learners
    .filter((l) => l.school_id !== scope.schoolId || l.grade.trim() !== scope.grade.trim() || !streamMatches(l.stream, scope.stream) || l.status !== "active")
    .map((l) => l.id);
}
