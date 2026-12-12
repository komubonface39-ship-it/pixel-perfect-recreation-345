import { describe, expect, it } from "vitest";
import { leftAfterMorning, periodRange, summarizeRegister, totalAbsent, totalPresent, type RegRow } from "@/lib/attendance-register";

const learners = [{ id: "b1", gender: "Male" }, { id: "b2", gender: "Male" }, { id: "g1", gender: "Female" }];
const row = (learner_id: string, date: string, session: string, status: RegRow["status"]): RegRow => ({ learner_id, date, session, status });

describe("morning and afternoon register", () => {
  const rows = [
    row("b1", "2026-01-05", "morning", "present"), row("b2", "2026-01-05", "morning", "absent"), row("g1", "2026-01-05", "morning", "late"),
    row("b1", "2026-01-05", "afternoon", "absent"), row("b2", "2026-01-05", "afternoon", "absent"), row("g1", "2026-01-05", "afternoon", "present"),
    row("b1", "2026-01-06", "morning", "present"), row("b2", "2026-01-06", "morning", "present"), row("g1", "2026-01-06", "morning", "authorized"),
    row("b1", "2026-01-12", "morning", "present"), row("b2", "2026-01-12", "morning", "present"), row("g1", "2026-01-12", "morning", "present"),
  ];
  const s = summarizeRegister(learners, rows);

  it("counts boys and girls separately for each session of a day", () => {
    expect(s.days[0]!.morning).toMatchObject({ boysPresent: 1, boysAbsent: 1, girlsPresent: 1, girlsAbsent: 0 });
    expect(s.days[0]!.afternoon).toMatchObject({ boysPresent: 0, boysAbsent: 2, girlsPresent: 1, girlsAbsent: 0 });
  });
  it("keeps the two sessions independent: an unmarked afternoon is not absence", () => {
    expect(s.days[1]!.afternoon).toBeNull();
    expect(totalAbsent(s.afternoon)).toBe(2);
  });
  it("adds each week from Monday and the whole period", () => {
    expect(s.weeks.map((w) => w.weekStart)).toEqual(["2026-01-05", "2026-01-12"]);
    expect(totalPresent(s.weeks[0]!.morning)).toBe(4);
    expect(totalAbsent(s.weeks[0]!.morning)).toBe(2);
    expect(totalPresent(s.morning)).toBe(7);
    expect(s.schoolDays).toBe(3);
  });
  it("only days with a marked register are school days, so weekends and breaks are excluded", () => {
    expect(s.days.map((d) => d.date)).toEqual(["2026-01-05", "2026-01-06", "2026-01-12"]);
  });
  it("gives boys, girls and overall percentages over marked sessions", () => {
    expect(s.boys).toBe(2); expect(s.girls).toBe(1); expect(s.enrolment).toBe(3);
    expect(s.boysPct).toBe(62.5); // 5 of 8
    expect(s.girlsPct).toBe(75); // 3 of 4
    expect(s.overallPct).toBe(66.7); // 8 of 12
  });
  it("lists learners present in the morning but absent in the afternoon", () => {
    expect(leftAfterMorning(rows)).toEqual([{ learner_id: "b1", date: "2026-01-05", status: "absent" }]);
  });
  it("ignores records of learners outside the class", () => {
    expect(summarizeRegister(learners, [row("zz", "2026-01-05", "morning", "present")]).schoolDays).toBe(0);
  });
  it("finds week and month ranges", () => {
    expect(periodRange("week", "2026-01-07")).toEqual({ from: "2026-01-05", to: "2026-01-11" });
    expect(periodRange("month", "2026-02-10")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});
