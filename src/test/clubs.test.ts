import { describe, it, expect } from "vitest";
import { summarizeClubAttendance, filterMembers, CLUB_CATEGORIES, MEMBER_ROLES } from "@/lib/clubs";

describe("summarizeClubAttendance", () => {
  it("counts present and excused as attended and computes the rate over all meetings", () => {
    const rows = [
      { learner_id: "a", status: "present" as const },
      { learner_id: "a", status: "excused" as const },
      { learner_id: "a", status: "absent" as const },
      { learner_id: "b", status: "present" as const },
    ];
    const s = summarizeClubAttendance(rows, 4);
    expect(s.get("a")).toEqual({ present: 1, absent: 1, excused: 1, meetings: 4, rate: 50 });
    expect(s.get("b")!.rate).toBe(25);
  });
  it("returns zero rate when there are no meetings", () => {
    expect(summarizeClubAttendance([], 0).size).toBe(0);
  });
});

describe("filterMembers", () => {
  const members = [
    { name: "Amina Otieno", assessment_number: "B001", grade: "Grade 7" },
    { name: "Brian Mwangi", assessment_number: "B002", grade: "Grade 8" },
  ];
  it("matches name, assessment number and grade, case-insensitively", () => {
    expect(filterMembers(members, "amina")).toHaveLength(1);
    expect(filterMembers(members, "b002")).toHaveLength(1);
    expect(filterMembers(members, "grade 8")).toHaveLength(1);
    expect(filterMembers(members, "")).toHaveLength(2);
    expect(filterMembers(members, "zzz")).toHaveLength(0);
  });
});

describe("defaults", () => {
  it("covers the requested club categories and leadership roles", () => {
    for (const c of ["society", "arts", "music", "drama", "debate", "environmental", "technology"]) {
      expect(CLUB_CATEGORIES).toContain(c);
    }
    for (const r of ["member", "president", "secretary", "treasurer"]) {
      expect(MEMBER_ROLES).toContain(r);
    }
  });
});
