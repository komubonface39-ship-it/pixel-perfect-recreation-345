import { describe, expect, it } from "vitest";
import { affectedTeachingReferences, assignmentEligible, decodeTeachingSubjects, encodeTeachingSubjects, registeredForSubject, subjectOnlyUpdate } from "@/lib/teacher-subjects";
import { teacherQualified } from "@/lib/timetable-engine";

const math = { id: "math", name: "Mathematics", code: "MAT", grades: ["Grade 7", "Grade 8", "Grade 9"] };
const geography = { id: "geo", name: "Geography", code: "GEO", grades: ["Grade 10", "Grade 11", "Grade 12"] };
const values = encodeTeachingSubjects([math, geography]);
describe("teacher subject editing", () => {
  it("supports Mathematics in Grades 7, 8 and 9 only", () => {
    for (const grade of ["Grade 7", "Grade 8", "Grade 9"]) expect(registeredForSubject(values, math, grade)).toBe(true);
    expect(registeredForSubject(values, math, "Grade 10")).toBe(false);
  });
  it("supports Geography in Grades 10, 11 and 12 independently", () => {
    for (const grade of ["Grade 10", "Grade 11", "Grade 12"]) expect(registeredForSubject(values, geography, grade)).toBe(true);
    expect(registeredForSubject(values, geography, "Grade 9")).toBe(false);
  });
  it("round trips multiple subjects and preserves legacy names", () => {
    expect(decodeTeachingSubjects(values)).toEqual([math, geography]);
    expect(decodeTeachingSubjects(["Mathematics", "English"])).toEqual([{ name: "Mathematics", grades: [] }, { name: "English", grades: [] }]);
    expect(teacherQualified(["MAT"], math, "Grade 7")).toBe(true);
  });
  it("only updates subjects, not identity, contacts, login or roles", () => {
    expect(Object.keys(subjectOnlyUpdate([math]))).toEqual(["subjects"]);
  });
  it("removing all subjects blocks old class assignments on new generation", () => {
    expect(assignmentEligible(encodeTeachingSubjects([]), math, "Grade 7")).toBe(false);
  });
  it("narrows a grade without affecting another subject or grade", () => {
    const after = encodeTeachingSubjects([{ ...math, grades: ["Grade 7"] }, geography]);
    expect(teacherQualified(after, math, "Grade 8")).toBe(false);
    expect(teacherQualified(after, math, "Grade 7")).toBe(true);
    expect(teacherQualified(after, geography, "Grade 12")).toBe(true);
  });
  it("reports affected timetable lessons without mutating them or other teachers", () => {
    const refs = [{ id: "one", teacher_id: "t", subject_id: "math", class_id: "c8" }, { id: "two", teacher_id: "other", subject_id: "math", class_id: "c8" }, { id: "three", teacher_id: "t", subject_id: "geo", class_id: "c10" }];
    const original = JSON.stringify(refs);
    const after = encodeTeachingSubjects([{ ...math, grades: ["Grade 7"] }, geography]);
    expect(affectedTeachingReferences(values, after, "t", refs, [math, geography], [{ id: "c8", grade: "Grade 8" }, { id: "c10", grade: "Grade 10" }]).map((r) => r.id)).toEqual(["one"]);
    expect(JSON.stringify(refs)).toBe(original);
  });
  it("keeps legacy class overrides until a scoped registration is saved", () => {
    expect(assignmentEligible(["English"], math, "Grade 7")).toBe(true);
    expect(assignmentEligible(values, math, "Grade 10")).toBe(false);
  });
  it("does not match another school's same-named subject when IDs are available", () => {
    expect(registeredForSubject(values, { ...math, id: "another-school-math" }, "Grade 7")).toBe(false);
  });
});