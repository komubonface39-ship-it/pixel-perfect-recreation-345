import { describe, it, expect } from "vitest";
import { assessmentType, suggestRemark, suggestSubjectRemark } from "@/lib/progress-records";

describe("progress remark suggestions", () => {
  it("detects assessment types from titles", () => {
    expect(assessmentType("Formative", "Oral reading")).toBe("oral");
    expect(assessmentType("Formative", "Group work on soils")).toBe("group");
    expect(assessmentType("Formative", "Science experiment")).toBe("practical");
    expect(assessmentType("Summative", "End Term Exam")).toBe("written");
  });
  it("gives no suggestion without a recorded result", () => {
    expect(suggestRemark({ kind: "Formative", title: "Oral", subject: "English", level: null })).toBe("");
  });
  it("matches wording to type and performance", () => {
    expect(suggestRemark({ kind: "Formative", title: "Oral presentation", subject: "English", level: "EE" })).toContain("clearly and confidently");
    expect(suggestRemark({ kind: "Summative", title: "Mid-term", subject: "Maths", level: "BE" })).toBe("Requires further practice in applying Maths.");
  });
  it("names weakest assessment in subject remark", () => {
    expect(suggestSubjectRemark("Maths", "ME", [{ title: "Opener", kind: "Summative", level: "EE" }, { title: "Quiz 2", kind: "Formative", level: "AE" }]))
      .toBe("Met expectations in Maths; strongest in Opener, needs more practice in Quiz 2.");
  });
});
