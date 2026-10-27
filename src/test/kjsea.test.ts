import { describe, expect, it } from "vitest";
import { abbrFor, bandFor, bandForAvpl, buildMerit } from "@/lib/kjsea";

describe("8-point performance levels", () => {
  it("matches the sample report: 42 is PL 5 Meeting Expectations 2", () => {
    expect(bandFor(42).pl).toBe(5);
    expect(bandFor(42).label).toBe("Meeting Expectations 2");
  });
  it("matches the merit list: 58 → 6, 80 → 7, 90 → 8", () => {
    expect(bandFor(58).pl).toBe(6);
    expect(bandFor(80).pl).toBe(7);
    expect(bandFor(90).pl).toBe(8);
  });
  it("labels average PL 6.3 as ME1", () => expect(bandForAvpl(6.3).code).toBe("ME1"));
  it("ranks by total with shared positions on ties", () => {
    const r = buildMerit([
      { learnerId: "a", scores: { x: 50 } },
      { learnerId: "b", scores: { x: 70 } },
      { learnerId: "c", scores: { x: 70 } },
    ]);
    expect(r.map((x) => [x.learnerId, x.position])).toEqual([["b", 1], ["c", 1], ["a", 3]]);
  });
});

describe("merit list subject abbreviations", () => {
  it("maps the eight CBC learning areas in the required order", () => {
    const names = ["Creative Arts & Sports", "Kiswahili", "English", "Religious Education", "Pre-Technical Studies", "Integrated Science", "Social Studies", "Mathematics"];
    expect(names.map((n) => abbrFor(n, null))).toEqual(["CAS", "KISW", "ENG", "CRE", "PRET", "INT/SC", "SST", "MATH"]);
  });
  it("keeps the slash in INT/SC and matches names case-insensitively", () => {
    expect(abbrFor("integrated science", null)).toBe("INT/SC");
    expect(abbrFor("INTEGRATED SCIENCE", null)).toBe("INT/SC");
  });
  it("prefers a stored code over initials for unmapped subjects", () => {
    expect(abbrFor("Social Studies", "907")).toBe("SST");
    expect(abbrFor("Agriculture & Nutrition", "AGR")).toBe("AGR");
  });
  it("falls back to initials for unknown subjects without a code", () => {
    expect(abbrFor("Environmental Activities", null)).toBe("EA");
  });
});
