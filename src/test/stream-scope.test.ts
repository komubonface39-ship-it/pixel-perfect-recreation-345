import { describe, it, expect } from "vitest";
import { learnersOutsideScope, streamLabel } from "@/lib/class-match";

const base = { school_id: "s1", grade: "Grade 7", stream: "East", status: "active" };
describe("bulk marks stream scope", () => {
  it("accepts only learners in the same school, grade and stream", () => {
    const out = learnersOutsideScope([
      { ...base, id: "ok" },
      { ...base, id: "west", stream: "West" },
      { ...base, id: "other-school", school_id: "s2" },
      { ...base, id: "other-grade", grade: "Grade 8" },
      { ...base, id: "left", status: "transferred" },
    ], { schoolId: "s1", grade: "Grade 7", stream: "East" });
    expect(out).toEqual(["west", "other-school", "other-grade", "left"]);
  });
  it("unstreamed grade does not accept streamed learners", () => {
    expect(learnersOutsideScope([{ ...base, id: "a", stream: "None " }, { ...base, id: "b" }], { schoolId: "s1", grade: "Grade 7", stream: "" })).toEqual(["b"]);
    expect(streamLabel("None")).toBe("No streams (single class)");
  });
});
