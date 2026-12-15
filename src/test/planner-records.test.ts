import { describe, expect, it } from "vitest";
import {
  COVERAGE_STATUSES,
  coverageProgress,
  createRecordRows,
  preserveRecordSources,
  recordLessonContent,
  recordsCalendar,
  recordsContentSchema,
  safeRemark,
  type RecordsContent,
} from "../lib/planner-records";
import type { ClEntryFields, SchemeContent } from "../lib/curriculum-planner";
const entry: ClEntryFields & { id: string } = {
  id: "00000000-0000-4000-8000-000000000001",
  strand: "Safety",
  sub_strand: "Tools",
  specific_outcomes: "Identify safe handling methods.",
  learning_experiences: "Demonstrate safe tool handling in pairs.",
  assessment_methods: "Observation checklist",
  key_inquiry_questions: "",
  core_competencies: "",
  values_text: "",
  pcis: "",
  resources: "",
  suggested_lessons: 1,
};
const scheme: SchemeContent = {
  weeks: 1,
  lessons_per_week: 4,
  rows: Array.from({ length: 4 }, (_, i) => ({
    week: 1,
    lesson: i + 1,
    strand: entry.strand,
    sub_strand: entry.sub_strand,
    specific_outcomes: "Identify three safety rules.",
    learning_experiences: entry.learning_experiences,
    assessment_methods: entry.assessment_methods,
    key_inquiry_questions: "",
    resources: "",
    remarks: "",
  })),
  special_entries: [
    {
      id: "00000000-0000-4000-8000-000000000002",
      week: 1,
      after_lesson: 1,
      type: "assessment",
      title: "",
      description: "Assessment week",
      counts_as_lesson: true,
    },
  ],
};
const content = (): RecordsContent => ({
  scheme_version: 1,
  scheme_title: "Safety Scheme",
  design_title: "KICD design",
  teacher: "",
  class_name: "",
  rows: createRecordRows(scheme, [entry]),
  special_entries: recordsCalendar(scheme),
});
describe("Curriculum-linked Records of Work", () => {
  it("keeps individual lesson content in teaching sequence rather than repeating a sub-strand", () => {
    const first = scheme.rows[0];
    if (!first) throw new Error("Missing fixture");
    const rows = createRecordRows(
      {
        ...scheme,
        rows: [
          { ...first, lesson: 1, specific_outcomes: "Identify three safety rules." },
          { ...first, lesson: 2, specific_outcomes: "Demonstrate safe handling of tools." },
        ],
      },
      [entry],
    );
    expect(rows.map((r) => recordLessonContent(r).plannedWork)).toEqual([
      "Identify three safety rules.",
      "Demonstrate safe handling of tools.",
    ]);
    expect(rows.map((r) => r.lesson)).toEqual([1, 2]);
  });
  it("uses edited actual work and activities without replacing curriculum outcomes", () => {
    const row = content().rows[0];
    if (!row) throw new Error("Missing fixture");
    expect(
      recordLessonContent({
        ...row,
        actual_work: "Practised safe tool handling.",
        actual_activities: "Pair demonstration.",
      }),
    ).toMatchObject({
      work: "Practised safe tool handling.",
      activities: "Pair demonstration.",
      outcomes: "Identify three safety rules.",
      hasActualWork: true,
    });
  });
  it("preserves legacy planned content without claiming it was taught", () => {
    const row = content().rows[0];
    if (!row) throw new Error("Missing fixture");
    const { planned_outcomes, planned_activities, ...legacy } = row;
    expect(recordsContentSchema.safeParse({ ...content(), rows: [legacy] }).success).toBe(true);
    expect(recordLessonContent(legacy)).toMatchObject({
      work: "Identify three safety rules.",
      outcomes: "Identify three safety rules.",
      activities: entry.learning_experiences,
      hasActualWork: false,
    });
    expect(legacy.planned_content).toBe(row.planned_content);
  });
  it("supports the four requested coverage statuses", () => {
    expect(COVERAGE_STATUSES).toEqual(["Covered", "Partially Covered", "Not Covered", "Postponed"]);
  });
  it("creates exactly one record per planned lesson using approved curriculum", () => {
    const c = content();
    expect(c.rows).toHaveLength(4);
    expect(c.rows[0]?.specific_outcomes).toBe("Identify safe handling methods.");
    expect(c.rows[0]?.planned_content).toContain("Identify three safety rules.");
  });
  it("does not invent actual work, dates, evidence or remarks on creation", () => {
    expect(content().rows[0]).toMatchObject({
      status: "Not Covered",
      date: "",
      actual_work: "",
      actual_activities: "",
      assessment_evidence: "",
      remarks: "",
    });
  });
  it("rejects a strand not supported by approved curriculum", () => {
    expect(() => createRecordRows(scheme, [{ ...entry, strand: "Other" }])).toThrow(
      "no matching approved curriculum",
    );
  });
  it("rejects colliding lesson slots", () => {
    const first = scheme.rows[0];
    if (!first) throw new Error("Missing fixture");
    expect(() => createRecordRows({ ...scheme, rows: [first, first] }, [entry])).toThrow(
      "duplicate lesson",
    );
  });
  it("counts every status separately and only fully covered lessons in coverage percentage", () => {
    const c = content();
    c.rows.forEach((r, i) => {
      r.status = COVERAGE_STATUSES[i] ?? "Not Covered";
    });
    expect(coverageProgress(c.rows)).toEqual({
      total: 4,
      covered: 1,
      partial: 1,
      notCovered: 1,
      postponed: 1,
      remaining: 3,
      percentage: 25,
    });
  });
  it("updates progress immediately after a changed status", () => {
    const c = content();
    const row = c.rows[0];
    if (!row) throw new Error("Missing fixture");
    row.status = "Covered";
    expect(coverageProgress(c.rows).percentage).toBe(25);
    row.status = "Postponed";
    expect(coverageProgress(c.rows).remaining).toBe(4);
  });
  it("calendar assessments never add ordinary lessons to Records of Work", () => {
    const c = content();
    expect(c.special_entries[0]?.counts_as_lesson).toBe(false);
    expect(coverageProgress(c.rows).total).toBe(4);
  });
  it("saves edited date, status, work, remarks and evidence without replacing official content", () => {
    const c = content();
    const n = structuredClone(c);
    const r = n.rows[0];
    if (!r) throw new Error("Missing fixture");
    Object.assign(r, {
      date: "2026-12-01",
      status: "Covered",
      actual_work: "Demonstrated safe handling",
      remarks: "Needs follow-up",
      assessment_evidence: "3 learners need support",
      specific_outcomes: "Invented",
    });
    expect(preserveRecordSources(c, n).rows[0]).toMatchObject({
      date: "2026-12-01",
      status: "Covered",
      actual_work: "Demonstrated safe handling",
      remarks: "Needs follow-up",
      assessment_evidence: "3 learners need support",
      specific_outcomes: entry.specific_outcomes,
    });
  });
  it("keeps official term and school calendar entries when Records of Work is edited", () => {
    const c = content();
    c.special_entries.push({
      id: "school-term-half_term",
      week: 2,
      after_lesson: 0,
      type: "half_term",
      title: "",
      description: "",
      counts_as_lesson: false,
      start_date: "2026-02-02",
      end_date: "2026-02-06",
      teaching_effect: "full_closure",
    });
    c.special_entries.push({
      id: "school-event-00000000-0000-4000-8000-000000000003",
      school_event_id: "00000000-0000-4000-8000-000000000003",
      week: 3,
      after_lesson: 0,
      type: "assessment",
      title: "Exams",
      description: "",
      counts_as_lesson: false,
      start_date: "2026-02-09",
      end_date: "2026-02-10",
      teaching_effect: "full_closure",
    });
    expect(recordsContentSchema.safeParse(c).success).toBe(true);
    const edited = structuredClone(c);
    edited.special_entries = [];
    expect(preserveRecordSources(c, edited).special_entries.map((event) => event.id)).toEqual([
      "school-term-half_term",
      "school-event-00000000-0000-4000-8000-000000000003",
    ]);
  });
  it("cannot remove planned lessons when editing coverage", () => {
    const c = content();
    expect(() => preserveRecordSources(c, { ...c, rows: c.rows.slice(1) })).toThrow(
      "cannot add or remove",
    );
  });
  it("does not infer attainment without assessment evidence", () => {
    const r = content().rows[0];
    if (!r) throw new Error("Missing fixture");
    r.status = "Covered";
    r.actual_work = "Tool handling";
    expect(safeRemark(r)).toBe(
      "The lesson is recorded as covered. Achievement of the intended learning outcomes has not yet been verified by recorded assessment evidence.",
    );
  });
  it("postponed lessons cannot get an attainment claim even with supplied evidence", () => {
    expect(
      safeRemark({
        status: "Postponed",
        actual_work: "Tools",
        assessment_evidence: "All achieved",
      }),
    ).toBe("The lesson was postponed; the planned content remains to be taught.");
  });
  it("partially covered remarks describe follow-up, not completed outcomes", () => {
    expect(
      safeRemark({
        status: "Partially Covered",
        actual_work: "Tools",
        assessment_evidence: "Some answered",
      }),
    ).toBe(
      "The lesson was partially covered; outstanding activities and learning outcomes require follow-up.",
    );
  });
  it("requires recorded actual work as well as evidence before using AI", () => {
    expect(
      safeRemark({ status: "Covered", actual_work: "", assessment_evidence: "All passed" }),
    ).toContain("actual work covered has not been recorded");
    expect(
      safeRemark({
        status: "Covered",
        actual_work: "Demonstration",
        assessment_evidence: "3 observed safe handling",
      }),
    ).toBeNull();
  });
  it("rejects invalid saved coverage status", () => {
    const c = content();
    expect(
      recordsContentSchema.safeParse({
        ...c,
        rows: c.rows.map((r) => ({ ...r, status: "Taught" })),
      }).success,
    ).toBe(false);
  });
  it("has zero coverage when there are no planned lessons", () => {
    expect(coverageProgress([])).toMatchObject({ total: 0, remaining: 0, percentage: 0 });
  });
});
import { applyGeneratedContent } from "../lib/planner-records";
describe("Generated Work Covered content", () => {
  const g = {
    work_covered: "Safe handling of cutting tools.",
    outcomes: "Learner should be able to handle tools safely.",
    activities: "Demonstrate safe handling in pairs.",
    suggested_remark: "Learners demonstrated safe tool handling.",
  };
  it("never overwrites teacher remarks, status, dates or actual work", () => {
    const rows = content().rows.map((r) => ({
      ...r,
      remarks: "Teacher remark",
      status: "Covered" as const,
      date: "2026-12-01",
      actual_work: "Taught",
    }));
    const out = applyGeneratedContent(rows, 0, [g]);
    expect(out[0]).toMatchObject({
      remarks: "Teacher remark",
      status: "Covered",
      date: "2026-12-01",
      actual_work: "Taught",
      work_covered: g.work_covered,
      suggested_remark: g.suggested_remark,
    });
  });
  it("a suggested remark is not placed in Remarks until accepted", () => {
    expect(applyGeneratedContent(content().rows, 0, [g])[0]?.remarks).toBe("");
  });
  it("only fills the requested range", () => {
    const out = applyGeneratedContent(content().rows, 1, [g]);
    expect(out[0]?.work_covered).toBeUndefined();
    expect(out[1]?.work_covered).toBe(g.work_covered);
  });
  it("prints the short generated phrase as WORK COVERED when no actual work is entered", () => {
    const r = applyGeneratedContent(content().rows, 0, [g])[0];
    if (!r) throw new Error("fixture");
    expect(recordLessonContent(r).work).toBe(g.work_covered);
  });
  it("a client save cannot inject generated content", () => {
    const c = content();
    const n = structuredClone(c);
    const r = n.rows[0];
    if (!r) throw new Error("fixture");
    r.work_covered = "Invented";
    expect(preserveRecordSources(c, n).rows[0]?.work_covered).toBeUndefined();
  });
});
