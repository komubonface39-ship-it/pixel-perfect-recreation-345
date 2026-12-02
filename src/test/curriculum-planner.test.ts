import { describe, it, expect } from "vitest";
import { allocateSlots, selectEntries } from "@/lib/curriculum-planner";
import { assembleSchemeRows, isSupportingDocument, verifiedCitations, type SchemeSlot, type DetailedSchemeResponse } from "@/lib/scheme-generation";

describe("allocateSlots", () => {
  it("fills every slot exactly, in curriculum order", () => {
    const s = allocateSlots([null, null, null], 10);
    expect(s).toHaveLength(10);
    expect([...s].sort((a, b) => a - b)).toEqual(s);
  });
  it("gives every entry at least one slot when there are enough", () => {
    expect(new Set(allocateSlots([10, 1, 1, 1], 8)).size).toBe(4);
  });
  it("follows the design's suggested lesson counts", () => {
    const s = allocateSlots([6, 2], 8);
    expect(s.filter((x) => x === 0)).toHaveLength(6);
  });
  it("never uses an entry outside the design", () => {
    expect(allocateSlots([null, null, null, null, null], 3).every((i) => i >= 0 && i < 5)).toBe(true);
    expect(allocateSlots([], 5)).toEqual([]);
  });
});

describe("selectEntries", () => {
  const es = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("keeps only selected entries in document order", () => { expect(selectEntries(es, ["c", "a"]).map((e) => e.id)).toEqual(["a", "c"]); });
  it("excludes everything when nothing is selected", () => { expect(selectEntries(es, [])).toEqual([]); });
  it("uses all entries when no selection is sent", () => { expect(selectEntries(es, undefined)).toHaveLength(3); });
});

describe("detailed individual lessons", () => {
  const entry = { strand: "Christian Living Today", sub_strand: "Human Sexuality", specific_outcomes: "Identify adolescent changes", learning_experiences: "Discuss changes in groups", key_inquiry_questions: "What changes occur?", resources: "Charts\nKLB Top Scholar CRE Grade 7 pg. 116", assessment_methods: "Oral questions", core_competencies: "", values_text: "", pcis: "", suggested_lessons: 2 };
  const plan: SchemeSlot[] = [0, 1, 2, 3].map((slot) => ({ slot, week: Math.floor(slot / 2) + 1, lesson: slot % 2 + 1, entry }));
  const response: DetailedSchemeResponse = { rows: plan.map((p) => ({ slot: p.slot, specific_outcomes: "Identify the changes described", learning_experiences: "Discuss changes in pairs and record findings on charts", key_inquiry_questions: "How do these changes affect learners?", resources: "Charts", assessment_methods: "Observe learners categorising the changes", citations: [] })) };
  it("creates one separate row for every lesson across weeks", () => {
    const rows = assembleSchemeRows(plan, response, []);
    expect(rows.map((r) => [r.week, r.lesson])).toEqual([[1, 1], [1, 2], [2, 1], [2, 2]]);
  });
  it("never replaces the selected official strand or sub-strand", () => {
    expect(assembleSchemeRows(plan, response, []).map((r) => [r.strand, r.sub_strand])).toEqual(Array(4).fill(["Christian Living Today", "Human Sexuality"]));
  });
  it("leaves teacher Remarks blank for every generated lesson", () => {
    expect(assembleSchemeRows(plan, response, []).map((r) => r.remarks)).toEqual(["", "", "", ""]);
  });
  it("rejects missing individual lessons rather than saving a weekly summary", () => {
    expect(() => assembleSchemeRows(plan, { rows: response.rows.slice(0, 2) }, [])).toThrow("every individual lesson");
  });
  it("rejects duplicate lesson slots", () => {
    const first = response.rows[0];
    if (!first) throw new Error("Missing test row");
    expect(() => assembleSchemeRows(plan, { rows: [first, first, first, first] }, [])).toThrow();
  });
  it("rejects empty lesson content when approved content exists", () => {
    expect(() => assembleSchemeRows(plan, { rows: response.rows.map((r) => ({ ...r, learning_experiences: "" })) }, [])).toThrow("incomplete");
  });
  it("removes invented textbook page references but retains exact approved ones", () => {
    const rows = assembleSchemeRows(plan, { rows: response.rows.map((r) => ({ ...r, resources: "Charts\nInvented textbook p. 999\nKLB Top Scholar CRE Grade 7 pg. 116" })) }, []);
    expect(rows[0]?.resources).toBe("Charts\nKLB Top Scholar CRE Grade 7 pg. 116");
  });
  it("uses supporting page numbers only when evidence occurs on that exact PDF page", () => {
    const quote = "Physical and emotional changes occur during adolescence.";
    const pages = [{ documentId: "notes", title: "CRE lesson notes", page: 2, text: quote }];
    expect(verifiedCitations([{ document_id: "notes", pdf_page: 2, quote }, { document_id: "notes", pdf_page: 99, quote }, { document_id: "notes", pdf_page: 2, quote: "An unsupported quote that does not appear on this page" }], pages)).toEqual(["CRE lesson notes — PDF p. 2"]);
  });
  it("restricts supporting PDFs to the chosen grade and learning area", () => {
    const design = { grade: "Grade 7", learning_area: "CRE" };
    expect(isSupportingDocument({ ...design, doc_type: "textbook" }, design)).toBe(true);
    expect(isSupportingDocument({ ...design, doc_type: "curriculum_design" }, design)).toBe(false);
    expect(isSupportingDocument({ ...design, doc_type: "other", grade: "Grade 8" }, design)).toBe(false);
    expect(isSupportingDocument({ ...design, doc_type: "textbook", learning_area: "Science" }, design)).toBe(false);
  });
});

import { applySchemeRemarkSuggestions as applyRemarks, cleanRemarkSuggestion as cleanRemark } from "@/lib/curriculum-planner";
describe("scheme remark suggestions", () => {
  const base = { week: 1, lesson: 1, strand: "S", sub_strand: "SS", specific_outcomes: "", learning_experiences: "", key_inquiry_questions: "", resources: "", assessment_methods: "" };
  it("never overwrites a teacher remark", () => {
    const out = applyRemarks([{ ...base, remarks: "My own remark." }], [{ index: 0, remark: "Learners identified maps." }]);
    expect(out[0]?.remarks).toBe("My own remark.");
    expect(out[0]?.remark_suggestion).toBe("Learners identified maps.");
  });
  it("keeps suggestions to one short sentence", () => {
    expect(cleanRemark("Learners identified maps. They also drew them.")).toBe("Learners identified maps.");
  });
});
