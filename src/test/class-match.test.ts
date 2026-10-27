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
