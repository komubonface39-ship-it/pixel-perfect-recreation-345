import { describe, expect, it } from "vitest";
import { findDuplicates, missingFields, normalizeDate, normalizeGrade, rowFromRecord, rowsFromSheet } from "@/lib/learner-intake";

describe("learner intake", () => {
  it("maps register headers and splits full names", () => {
    const [r] = rowsFromSheet([{ "Learner Name": "Amina Wanjiru Kamau", "Adm No": "1021", "UPI/Assessment": "A123", Sex: "F", Class: "4", "D.O.B": "05/03/2016", "Parent Phone": "0712345678" }], "reg.xlsx");
    expect(r).toMatchObject({ first_name: "Amina", last_name: "Wanjiru Kamau", admission_number: "1021", assessment_number: "A123", gender: "Female", grade: "Grade 4", date_of_birth: "2016-03-05", guardian_phone: "0712345678" });
  });
  it("never guesses unreadable values; flags them instead", () => {
    const r = rowFromRecord({ gender: "x", grade: "Form Z", date_of_birth: "31/02/2016" }, "scan");
    expect([r.gender, r.grade, r.date_of_birth]).toEqual(["", "", ""]);
    expect(r.uncertain).toEqual(expect.arrayContaining(["gender", "grade", "date_of_birth"]));
  });
  it("requires assessment number but not admission number or stream", () => {
    const r = rowFromRecord({ first_name: "A", last_name: "B", gender: "M", grade: "PP1" }, "s");
    expect(missingFields(r)).toEqual(["assessment_number"]);
  });
  it("detects existing learners and repeats within the batch", () => {
    const a = rowFromRecord({ assessment_number: "a1", admission_number: "9" }, "s");
    const b = rowFromRecord({ assessment_number: "A2", admission_number: "77" }, "s");
    const c = rowFromRecord({ assessment_number: "A2", admission_number: "78" }, "s");
    const d = findDuplicates([a, b, c], [{ id: "x", assessment_number: "A1", admission_number: "1", first_name: "", last_name: "", grade: "" }]);
    expect(d.get(a.key)?.kind).toBe("existing");
    expect(d.has(b.key)).toBe(false);
    expect(d.get(c.key)?.kind).toBe("batch");
  });
  it("reads Excel serial dates and grade shorthand", () => {
    expect(normalizeDate(42430)).toBe("2016-03-01");
    expect(normalizeGrade("pp 2")).toBe("PP2");
  });
  it("does not flag blank admission numbers as duplicates", () => {
    const a = rowFromRecord({ assessment_number: "B1", admission_number: "" }, "s");
    const b = rowFromRecord({ assessment_number: "B2", admission_number: "" }, "s");
    expect(findDuplicates([a, b], [{ id: "x", assessment_number: "Z", admission_number: "", first_name: "", last_name: "", grade: "" }]).size).toBe(0);
  });
});
