import { describe, expect, it } from "vitest";
import { summarizeAttendance } from "@/lib/attendance-summary";

describe("summarizeAttendance", () => {
  it("counts late as attended and absences against the rate", () => {
    const s = summarizeAttendance([
      { learner_id: "a", status: "present" },
      { learner_id: "a", status: "late" },
      { learner_id: "a", status: "absent" },
      { learner_id: "a", status: "authorized" },
    ]).get("a")!;
    expect(s.total).toBe(4);
    expect(s.rate).toBe(50);
  });
});
