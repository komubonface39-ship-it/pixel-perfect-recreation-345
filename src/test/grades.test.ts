import { describe, expect, it } from "vitest";
import { nextGrade } from "@/lib/grades";

describe("grade progression", () => {
  it("PP2 moves to Grade 1", () => expect(nextGrade("PP2")).toBe("Grade 1"));
  it("Grade 6 moves to Grade 7 (Junior School)", () => expect(nextGrade("Grade 6")).toBe("Grade 7"));
  it("Grade 12 graduates", () => expect(nextGrade("Grade 12")).toBeNull());
});
