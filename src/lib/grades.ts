export const GRADES = ["PP1", "PP2", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12"];

/** Next grade for progression; null means the learner completes school (graduates). */
export function nextGrade(grade: string): string | null {
  const i = GRADES.indexOf(grade);
  if (i < 0 || i === GRADES.length - 1) return null;
  return GRADES[i + 1] ?? null;
}
