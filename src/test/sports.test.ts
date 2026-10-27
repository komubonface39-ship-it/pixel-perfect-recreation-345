import { describe, it, expect } from "vitest";
import { ageLimit, ageAt, eligibilityConflicts, resultLabel } from "@/lib/sports";

describe("age helpers", () => {
  it("parses age group limits", () => {
    expect(ageLimit("U14")).toBe(14);
    expect(ageLimit("u12")).toBe(12);
    expect(ageLimit("Open")).toBeNull();
  });
  it("computes age at a date, respecting birthdays", () => {
    expect(ageAt("2012-05-10", "2026-05-09")).toBe(13);
    expect(ageAt("2012-05-10", "2026-05-10")).toBe(14);
  });
});

describe("eligibilityConflicts", () => {
  const event = { age_group: "U14", gender_category: "boys", eligible_grades: ["Grade 7", "Grade 8"], start_date: "2026-06-01" };

  it("passes an eligible learner", () => {
    expect(eligibilityConflicts({ gender: "Male", grade: "Grade 7", date_of_birth: "2013-01-01" }, event)).toEqual([]);
  });
  it("flags over-age learners", () => {
    const c = eligibilityConflicts({ gender: "Male", grade: "Grade 7", date_of_birth: "2011-01-01" }, event);
    expect(c.some((x) => x.includes("over the U14 limit"))).toBe(true);
  });
  it("flags missing date of birth when an age limit applies", () => {
    const c = eligibilityConflicts({ gender: "Male", grade: "Grade 7", date_of_birth: null }, event);
    expect(c.some((x) => x.includes("Date of birth is missing"))).toBe(true);
  });
  it("flags wrong gender category", () => {
    const c = eligibilityConflicts({ gender: "Female", grade: "Grade 7", date_of_birth: "2013-01-01" }, event);
    expect(c).toContain("This is a boys' category event.");
  });
  it("flags ineligible grades", () => {
    const c = eligibilityConflicts({ gender: "Male", grade: "Grade 9", date_of_birth: "2013-01-01" }, event);
    expect(c.some((x) => x.includes("not among the eligible grades"))).toBe(true);
  });
  it("allows everyone in mixed open events with no grade restriction", () => {
    const open = { age_group: "Open", gender_category: "mixed", eligible_grades: [], start_date: "2026-06-01" };
    expect(eligibilityConflicts({ gender: "Female", grade: "PP1", date_of_birth: null }, open)).toEqual([]);
  });
});

describe("resultLabel", () => {
  it("prefers medal, then position, then participation", () => {
    expect(resultLabel({ position: 1, medal: "gold" })).toBe("Gold");
    expect(resultLabel({ position: 3, medal: null })).toBe("Position 3");
    expect(resultLabel({ position: null, medal: null })).toBe("Participated");
  });
});
