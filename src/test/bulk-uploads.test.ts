import { describe, expect, it } from "vitest";
import { defaultSelection, learnersNotInDocument, marksFromSheet, marksToSave, matchLearner, parseMark, rowFlags, templateCsv, toReviewRows } from "@/lib/marks-upload";
import { normalizeGrades, planSubjects, termIssues, termPatch } from "@/lib/calendar-upload";
import { approveRemarks, carryApprovals, emptyEndTermComments } from "@/lib/end-term-report";
import { reportFileName } from "@/lib/final-report-pdf";
import { teacherPatch } from "@/components/teacher-edit-dialog";

const learners = [
  { id: "a", first_name: "Amina", last_name: "Odhiambo", assessment_number: "A001" },
  { id: "b", first_name: "Brian", last_name: "Kiptoo", assessment_number: "A002" },
  { id: "c", first_name: "Amina", last_name: "Wanjiru", assessment_number: "A003" },
];

describe("marks document upload", () => {
  it("matches by Assessment Number, ignoring case and spaces, never by the name on that row", () => {
    expect(matchLearner({ number: " a 002 ", name: "Amina Odhiambo", mark: "40" }, learners)).toEqual({ learnerId: "b", byName: false });
    expect(matchLearner({ number: "Z999", name: "Brian Kiptoo", mark: "40" }, learners)).toEqual({ learnerId: null, byName: false });
  });
  it("uses a name only when there is no number and the full name is unique in the class", () => {
    expect(matchLearner({ number: "", name: "kiptoo brian", mark: "1" }, learners)).toEqual({ learnerId: "b", byName: true });
    expect(matchLearner({ number: "", name: "Amina", mark: "1" }, learners).learnerId).toBeNull();
  });
  it("reads marks and rejects non-numbers", () => {
    expect(parseMark("45")).toBe(45); expect(parseMark("45/50")).toBe(45); expect(parseMark("12,5")).toBe(12.5);
    expect(parseMark("AB")).toBeNull(); expect(parseMark("")).toBeNull();
  });
  it("flags unmatched, duplicate, missing, invalid and overwriting rows and only ticks new valid marks", () => {
    const existing = new Map<string, number | null>([["a", 30], ["c", 20]]);
    const rows = defaultSelection(toReviewRows([
      { number: "A001", name: "", mark: "35" }, { number: "A002", name: "", mark: "51" }, { number: "A002", name: "", mark: "20" },
      { number: "X", name: "", mark: "10" }, { number: "A003", name: "", mark: "" },
    ], learners), existing, 50);
    const f = rows.map((r) => rowFlags(r, rows, existing, 50));
    expect(f[0]).toEqual(["overwrite"]); expect(f[1]).toEqual(["duplicate", "invalid"]); expect(f[2]).toEqual(["duplicate"]);
    expect(f[3]).toEqual(["unmatched"]); expect(f[4]).toEqual(["missing"]);
    expect(rows.every((r) => !r.selected)).toBe(true);
    expect(marksToSave(rows, existing, 50)).toEqual([]);
    rows[0]!.selected = true;
    expect(marksToSave(rows, existing, 50)).toEqual([{ learnerId: "a", score: 35 }]);
  });
  it("ticks new marks, leaves unchanged ones, and lists class learners missing from the document", () => {
    const existing = new Map<string, number | null>([["a", 35]]);
    const rows = defaultSelection(toReviewRows([{ number: "A001", name: "", mark: "35" }, { number: "A002", name: "", mark: "44" }], learners), existing, 50);
    expect(rows.map((r) => r.selected)).toEqual([false, true]);
    expect(learnersNotInDocument(rows, learners).map((l) => l.id)).toEqual(["c"]);
  });
  it("finds spreadsheet columns by heading and builds a template", () => {
    expect(marksFromSheet([["Class list"], ["Assessment Number", "Learner Name", "Mark"], ["A001", "Amina", "40"]])).toEqual([{ number: "A001", name: "Amina", mark: "40" }]);
    expect(marksFromSheet([["x", "y"], ["1", "2"]])).toBeNull();
    expect(templateCsv(learners).split("\r\n")).toHaveLength(4);
  });
});

describe("calendar and subjects upload", () => {
  const t = (term: number, start: string, end: string, hs = "", he = "") => ({ term, start_date: start, end_date: end, half_term_start: hs, half_term_end: he });
  it("flags missing, reversed, overlapping and outside-half-term dates", () => {
    expect(termIssues(2027, t(1, "", ""), [], [])).toEqual(["Opening date is missing", "Closing date is missing"]);
    expect(termIssues(2027, t(1, "2027-04-01", "2027-01-05"), [], [])).toContain("Closing date is before the opening date");
    expect(termIssues(2027, t(1, "2027-01-05", "2027-04-02", "2027-04-10", "2027-04-12"), [], [])).toContain("Half-term falls outside the term");
    const both = [t(1, "2027-01-05", "2027-05-10"), t(2, "2027-05-01", "2027-08-01")];
    expect(termIssues(2027, both[0]!, both, [])).toContain("Overlaps Term 2");
    expect(termIssues(2027, t(1, "2027-01-05", "2027-04-02", "2027-02-17", "2027-02-19"), [], [])).toEqual([]);
  });
  it("warns before replacing saved dates and never writes blanks", () => {
    const saved = [{ year: 2027, term: 1, start_date: "2027-01-04", end_date: "2027-04-02", half_term_start: null, half_term_end: null }];
    expect(termIssues(2027, t(1, "2027-01-05", "2027-04-02"), [], saved)[0]).toMatch(/Already saved with different dates \(2027-01-04 → 2027-01-05\)/);
    expect(termPatch(t(1, "2027-01-05", ""))).toEqual({ start_date: "2027-01-05" });
  });
  it("normalises grades and only ever adds grades to existing subjects", () => {
    expect(normalizeGrades(["Grade 7-9", "pp 1", "std 4"])).toEqual(["PP1", "Grade 4", "Grade 7", "Grade 8", "Grade 9"]);
    const plan = planSubjects([{ name: "mathematics", code: "", grades: ["Grade 4", "Grade 5"] }, { name: "Arabic", code: "ARB", grades: ["Grade 7"] }, { name: "English", code: "", grades: ["Grade 4"] }],
      [{ id: "m", name: "Mathematics", grades: ["Grade 4", "Grade 6"] }, { id: "e", name: "English", grades: ["Grade 4"] }]);
    expect(plan.insert.map((s) => s.name)).toEqual(["Arabic"]);
    expect(plan.update).toEqual([{ id: "m", name: "Mathematics", grades: ["Grade 4", "Grade 5", "Grade 6"], added: ["Grade 5"] }]);
    expect(plan.unchanged).toEqual(["English"]);
  });
});

describe("end-term remark approvals", () => {
  const c = { ...emptyEndTermComments(), subjects: { s1: "Good work", s2: "  " }, teacher: "Keep it up", head: "" };
  it("approves only written remarks", () => {
    const all = approveRemarks(c, "all_remarks");
    expect(all.approvals).toEqual({ subjects: ["s1"], teacher: true, head: false });
    expect(all.added).toBe(2);
    expect(approveRemarks(c, "head_remark").added).toBe(0);
    expect(approveRemarks({ ...c, approvals: all.approvals }, "all_remarks").added).toBe(0);
  });
  it("an edited remark loses its approval; unchanged ones keep it", () => {
    const prior = { ...c, approvals: { subjects: ["s1"], teacher: true, head: false } };
    expect(carryApprovals(prior, { ...c, teacher: "Changed" })).toEqual({ subjects: ["s1"], teacher: false, head: false });
    expect(carryApprovals(prior, { ...c, subjects: { s1: "Edited" } })).toEqual({ subjects: [], teacher: true, head: false });
    expect(carryApprovals(null, c)).toEqual({ subjects: [], teacher: false, head: false });
  });
  it("gives each learner's PDF a unique safe file name", () => {
    const taken = new Set<string>(); const r = { learnerName: "Amina O'Dhiambo", number: "A/001", term: 2, year: 2026 };
    expect(reportFileName(r, taken)).toBe("Amina_O_Dhiambo_A_001_Term_2_2026.pdf");
    expect(reportFileName(r, taken)).toBe("Amina_O_Dhiambo_A_001_Term_2_2026_2.pdf");
  });
});

describe("teacher edits", () => {
  it("trims values and stores blanks as empty, never as a new record", () => {
    const p = teacherPatch({ teacher_code: " T1 ", first_name: "Jane ", last_name: "Doe", tsc_number: " ", email: " Jane@School.KE ", phone: "", status: "" });
    expect(p).toMatchObject({ teacher_code: "T1", first_name: "Jane", tsc_number: null, email: "jane@school.ke", phone: null, status: "active" });
    expect("id" in p || "school_id" in p).toBe(false);
  });
});
