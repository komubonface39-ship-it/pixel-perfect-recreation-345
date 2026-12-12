import { describe, expect, it } from "vitest";
import { normStream, streamMatches } from "@/lib/class-match";

describe("streamMatches", () => {
  it("matches identical streams", () => {
    expect(streamMatches("A", "A")).toBe(true);
  });

  it("ignores stray spaces from phone keyboards", () => {
    expect(streamMatches("None ", "None")).toBe(true);
    expect(streamMatches(" East", "East ")).toBe(true);
  });

  it("ignores letter case", () => {
    expect(streamMatches("east", "East")).toBe(true);
  });

  it("treats blank and NONE as the same stream", () => {
    expect(streamMatches("", "None")).toBe(true);
    expect(streamMatches("NONE", "")).toBe(true);
    expect(streamMatches(" none ", "None")).toBe(true);
  });

  it("does not match different streams", () => {
    expect(streamMatches("East", "West")).toBe(false);
    expect(streamMatches("A", "")).toBe(false);
  });
});

describe("normStream", () => {
  it("handles null and undefined", () => {
    expect(normStream(null)).toBe("");
    expect(normStream(undefined)).toBe("");
  });
});

import { classLabel as label, streamLabel as sLabel, streamTaken as taken, streamValue as sValue, streamsForGrade as forGrade } from "@/lib/class-match";

describe("optional streams", () => {
  const classes = [
    { id: "1", grade: "Grade 7", stream: "A" },
    { id: "2", grade: "Grade 7", stream: "B" },
    { id: "3", grade: "Grade 8", stream: null },
  ];
  it("stores a missing stream as null, never an artificial name", () => {
    expect(sValue("")).toBeNull();
    expect(sValue("  ")).toBeNull();
    expect(sValue("None")).toBeNull();
    expect(sValue(" East ")).toBe("East");
  });
  it("shows a grade without a stream as the grade alone", () => {
    expect(label("Grade 8", null)).toBe("Grade 8");
    expect(label("Grade 7", "A")).toBe("Grade 7 · A");
    expect(sLabel(null)).toBe("No stream");
  });
  it("prevents duplicate stream names within the same grade only", () => {
    expect(taken(classes, "Grade 7", " a ")).toBe(true);
    expect(taken(classes, "Grade 8", "A")).toBe(false);
    expect(taken(classes, "Grade 8", "")).toBe(true);
    expect(taken(classes, "Grade 7", "A", "1")).toBe(false);
  });
  it("lists only the named streams of the chosen grade", () => {
    expect(forGrade(classes, "Grade 7")).toEqual(["A", "B"]);
    expect(forGrade(classes, "Grade 8")).toEqual([]);
  });
});
