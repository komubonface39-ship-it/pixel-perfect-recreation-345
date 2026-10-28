import { describe, it, expect } from "vitest";
import { sectionFor, periodTime, generateTimetable, allClashes, clashesFor, type Slot } from "@/lib/timetable";

describe("timetable", () => {
  it("maps grades to sections", () => {
    expect(sectionFor("Grade 4")).toBe("Primary");
    expect(sectionFor("Grade 8")).toBe("Junior");
    expect(sectionFor("Grade 11")).toBe("Senior");
    expect(sectionFor("PP1")).toBeNull();
  });
  it("uses 35 min for Primary and 40 min for Junior/Senior", () => {
    const p = periodTime("Primary", 3), j = periodTime("Junior", 3), s = periodTime("Senior", 1);
    expect(p.end_min - p.start_min).toBe(35);
    expect(j.end_min - j.start_min).toBe(40);
    expect(s.end_min - s.start_min).toBe(40);
  });
  it("detects a teacher overlap across 35 and 40 minute blocks even in different period numbers", () => {
    const a: Slot = { class_id: "c1", subject_id: "s", teacher_id: "t", room: "R1", section: "Junior", day: 1, period: 2, ...periodTime("Junior", 2) }; // 08:40-09:20
    const b: Slot = { class_id: "c2", subject_id: "s", teacher_id: "t", room: "R2", section: "Primary", day: 1, period: 2, ...periodTime("Primary", 2) }; // 08:35-09:10
    expect(clashesFor(a, [b]).map((c) => c.kind)).toEqual(["teacher"]);
  });
  it("generates a clash-free week and reports what does not fit", () => {
    const reqs = [
      { class_id: "A", section: "Primary" as const, subject_id: "math", teacher_id: "T1", room: "A", lessons: 5 },
      { class_id: "B", section: "Junior" as const, subject_id: "math", teacher_id: "T1", room: "B", lessons: 5 },
      { class_id: "B", section: "Junior" as const, subject_id: "eng", teacher_id: "T2", room: "B", lessons: 5 },
      { class_id: "C", section: "Junior" as const, subject_id: "x", teacher_id: "T3", room: "C", lessons: 50 },
    ];
    const { slots, unplaced } = generateTimetable(reqs);
    expect(allClashes(slots)).toEqual([]);
    expect(slots.filter((s) => s.class_id === "B").length).toBe(10);
    expect(unplaced).toEqual([{ request: reqs[3], missing: 40 }]);
  });
});
