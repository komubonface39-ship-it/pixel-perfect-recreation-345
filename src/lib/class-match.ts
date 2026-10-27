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
