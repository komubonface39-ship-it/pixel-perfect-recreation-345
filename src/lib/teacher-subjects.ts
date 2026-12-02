/** Backward-compatible grade eligibility stored only in the existing teachers.subjects array. */
export const SUBJECT_SCOPE_MARKER = "worshipper:teacher-subjects:v1";
const PREFIX = "worshipper:subject:";
export interface TeachingSubject { id?: string; name: string; code?: string | null; grades: string[] }
export interface CurriculumSubject { id: string; name: string; code?: string | null; grades: string[]; active?: boolean }
const norm = (s: string) => s.trim().toLowerCase();

export function decodeTeachingSubjects(values: string[] | null | undefined): TeachingSubject[] {
  return (values ?? []).flatMap((value): TeachingSubject[] => {
    if (value === SUBJECT_SCOPE_MARKER) return [];
    if (!value.startsWith(PREFIX)) return [{ name: value, grades: [] }];
    try {
      const data: unknown = JSON.parse(value.slice(PREFIX.length));
      if (!data || typeof data !== "object" || !("name" in data) || typeof data.name !== "string" || !("grades" in data) || !Array.isArray(data.grades) || !data.grades.every((g: unknown) => typeof g === "string")) return [];
      return [{ name: data.name, grades: data.grades, ...("id" in data && typeof data.id === "string" ? { id: data.id } : {}), ...("code" in data && typeof data.code === "string" ? { code: data.code } : {}) }];
    } catch { return []; }
  });
}
export function encodeTeachingSubjects(subjects: TeachingSubject[]): string[] {
  return [SUBJECT_SCOPE_MARKER, ...subjects.map((s) => PREFIX + JSON.stringify(s))];
}
export function isScopedRegistration(values: string[] | null | undefined): boolean {
  return (values ?? []).some((v) => v === SUBJECT_SCOPE_MARKER || v.startsWith(PREFIX));
}
export function registeredForSubject(values: string[] | null | undefined, subject: { id?: string; name: string; code?: string | null }, grade?: string): boolean {
  return decodeTeachingSubjects(values).some((s) => {
    const matches = s.id && subject.id ? s.id === subject.id : [subject.name, subject.code ?? ""].filter(Boolean).some((n) => norm(n) === norm(s.name) || (!!s.code && norm(n) === norm(s.code)));
    return matches && (!grade || !s.grades.length || s.grades.some((g) => norm(g) === norm(grade)));
  });
}
/** Preserve legacy explicitly approved class overrides; edited registrations enforce current grade eligibility. */
export function assignmentEligible(values: string[] | null | undefined, subject: { id?: string; name: string; code?: string | null }, grade: string): boolean {
  return !isScopedRegistration(values) || registeredForSubject(values, subject, grade);
}
export function subjectOnlyUpdate(subjects: TeachingSubject[]) { return { subjects: encodeTeachingSubjects(subjects) }; }

export interface TeachingReference { class_id: string; subject_id: string; teacher_id: string | null }
export function affectedTeachingReferences<T extends TeachingReference>(before: string[], after: string[], teacherId: string, refs: T[], subjects: CurriculumSubject[], classes: { id: string; grade: string }[]): T[] {
  return refs.filter((r) => {
    const subject = subjects.find((s) => s.id === r.subject_id); const cls = classes.find((c) => c.id === r.class_id);
    return r.teacher_id === teacherId && !!subject && !!cls && assignmentEligible(before, subject, cls.grade) && !assignmentEligible(after, subject, cls.grade);
  });
}