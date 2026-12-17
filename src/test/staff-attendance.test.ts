import { describe, expect, it } from "vitest";
import {
  daysBefore,
  formatTimestamp,
  nairobiDate,
  nairobiDateTimeToIso,
  toNairobiDateTimeInput,
} from "@/lib/staff-attendance";

describe("staff attendance Nairobi time helpers", () => {
  it("uses the Nairobi calendar date across UTC midnight", () => {
    expect(nairobiDate(new Date("2026-12-15T22:30:00.000Z"))).toBe("2026-12-16");
  });

  it("converts Nairobi wall time to an ISO instant and back", () => {
    const instant = nairobiDateTimeToIso("2026-12-16T08:30");
    expect(instant).toBe("2026-12-16T05:30:00.000Z");
    expect(toNairobiDateTimeInput(instant)).toBe("2026-12-16T08:30");
  });

  it("rejects impossible local dates", () => {
    expect(() => nairobiDateTimeToIso("2026-02-30T08:30")).toThrow("valid Nairobi date and time");
  });

  it("computes date windows and formats timestamps in Nairobi time", () => {
    expect(daysBefore("2026-03-01", 1)).toBe("2026-02-28");
    expect(formatTimestamp("2026-12-16T05:30:00.000Z")).toMatch(/0?8:30/);
  });
});
