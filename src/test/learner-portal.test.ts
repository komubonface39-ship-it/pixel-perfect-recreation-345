import { describe, expect, it } from "vitest";
import {
  canLearnerSeeReport,
  learnerAttendanceRate,
  nextLearnerLinkStatuses,
  parseCareerOptions,
  questionAppliesToGrade,
  validateLearnerLinkRequest,
} from "@/lib/learner-portal";

describe("learner report visibility", () => {
  it("only approved (published) reports are visible to learners", () => {
    expect(canLearnerSeeReport("approved")).toBe(true);
    expect(canLearnerSeeReport("draft")).toBe(false);
    expect(canLearnerSeeReport("submitted")).toBe(false);
  });
});

describe("learner link status flow", () => {
  it("pending links can be approved or revoked", () => {
    expect(nextLearnerLinkStatuses("pending")).toEqual(["approved", "revoked"]);
  });
  it("approved links can only be revoked", () => {
    expect(nextLearnerLinkStatuses("approved")).toEqual(["revoked"]);
  });
  it("revoked links are final history", () => {
    expect(nextLearnerLinkStatuses("revoked")).toEqual([]);
  });
});

describe("career questionnaire options", () => {
  it("parses string and object options", () => {
    expect(parseCareerOptions(["Yes", { value: "no", label: "No" }])).toEqual([
      { value: "Yes", label: "Yes" },
      { value: "no", label: "No" },
    ]);
  });
  it("drops malformed entries", () => {
    expect(parseCareerOptions([null, 42, {}, "Ok"])).toEqual([{ value: "Ok", label: "Ok" }]);
  });
  it("returns empty for non-arrays", () => {
    expect(parseCareerOptions(undefined)).toEqual([]);
  });
});

describe("grade applicability", () => {
  it("open questions apply to every grade", () => {
    expect(questionAppliesToGrade([], "Grade 7")).toBe(true);
    expect(questionAppliesToGrade(null, "Grade 7")).toBe(true);
  });
  it("grade-listed questions apply only to those grades", () => {
    expect(questionAppliesToGrade(["Grade 7", "Grade 8"], "Grade 8")).toBe(true);
    expect(questionAppliesToGrade(["Grade 7"], "Grade 9")).toBe(false);
  });
});

describe("attendance rate", () => {
  it("counts present and late as attended", () => {
    expect(
      learnerAttendanceRate([
        { status: "present", days: 40 },
        { status: "late", days: 5 },
        { status: "absent", days: 3 },
        { status: "authorized", days: 2 },
      ]),
    ).toBe(90);
  });
  it("returns null when nothing recorded", () => {
    expect(learnerAttendanceRate([])).toBeNull();
  });
});

describe("link request validation", () => {
  it("requires school code and assessment number", () => {
    expect(validateLearnerLinkRequest({ schoolCode: "", assessmentNumber: "" })).toHaveLength(2);
    expect(validateLearnerLinkRequest({ schoolCode: "ELM-001", assessmentNumber: "12345" })).toHaveLength(0);
  });
});
