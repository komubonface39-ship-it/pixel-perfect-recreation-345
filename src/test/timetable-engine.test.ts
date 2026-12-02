import { describe, expect, it } from "vitest";
import { allClashes, columnTimes, defaultSettings, generate, slotClashes, teachable, type Assignment, type TtSettings, type BusySlot } from "@/lib/timetable-engine";

const C1 = "c1", C2 = "c2", T1 = "t1", T2 = "t2";
function settings(over: Partial<TtSettings> = {}): TtSettings {
  return { ...defaultSettings("junior"), activities: [], ...over };
}
describe("timetable engine", () => {
  it("calculates period times from opening time, lesson lengths and breaks", () => {
    const s = settings();
    const t = columnTimes(s);
    expect(t[0]).toMatchObject({ start: 8 * 60 + 20, end: 9 * 60 });
    expect(t[2]).toMatchObject({ kind: "break", start: 9 * 60 + 40, end: 10 * 60 });
    expect(t[3]).toMatchObject({ start: 10 * 60, end: 10 * 60 + 40 });
  });
  it("levels keep their own lesson lengths", () => {
    expect(defaultSettings("lower").columns[0]!.minutes).toBe(30);
    expect(defaultSettings("upper").columns[0]!.minutes).toBe(35);
    expect(defaultSettings("senior").columns[0]!.minutes).toBe(40);
  });
  it("places the requested weekly lessons with no teacher or class clashes", () => {
    const s = settings({ allocations: [{ subject_id: "math", lessons: 5, doubles: 0 }, { subject_id: "eng", lessons: 5, doubles: 0 }] });
    const a: Assignment[] = [{ class_id: C1, subject_id: "math", teacher_id: T1 }, { class_id: C2, subject_id: "math", teacher_id: T1 }, { class_id: C1, subject_id: "eng", teacher_id: T2 }, { class_id: C2, subject_id: "eng", teacher_id: T2 }];
    const r = generate(s, [C1, C2], a, [], []);
    expect(r.unplaced).toEqual([]);
    expect(r.slots.filter((x) => x.class_id === C1 && x.subject_id === "math")).toHaveLength(5);
    expect(allClashes(r.slots, [], s)).toEqual([]);
    // spread: at most one maths lesson a day
    const days = r.slots.filter((x) => x.class_id === C1 && x.subject_id === "math").map((x) => x.day);
    expect(new Set(days).size).toBe(5);
  });
  it("never books a teacher busy in another level at the same time", () => {
    const s = settings({ allocations: [{ subject_id: "math", lessons: 5, doubles: 0 }] });
    const t = columnTimes(s);
    const busy: BusySlot[] = [1, 2, 3, 4, 5].map((day) => ({ teacher_id: T1, room: null, day, start_min: t[0]!.start, end_min: t[0]!.end, class_id: "upper-class", label: "Grade 6" }));
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "math", teacher_id: T1 }], [], busy);
    expect(r.slots.every((x) => x.period !== 1)).toBe(true);
    expect(allClashes(r.slots, busy, s)).toEqual([]);
  });
  it("reports, rather than forces, lessons a fully booked teacher cannot take", () => {
    const s = settings({ allocations: [{ subject_id: "math", lessons: 3, doubles: 0 }] });
    const busy: BusySlot[] = [1, 2, 3, 4, 5].map((day) => ({ teacher_id: T1, room: null, day, start_min: 0, end_min: 24 * 60, class_id: "x" }));
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "math", teacher_id: T1 }], [], busy);
    expect(r.slots).toEqual([]);
    expect(r.unplaced[0]).toMatchObject({ class_id: C1, missing: 3, teacher_ids: [T1] });
    expect(r.unplaced[0]!.suggestion).toMatch(/teacher/);
  });
  it("double lessons take two consecutive periods with no break between, same teacher", () => {
    const s = settings({ allocations: [{ subject_id: "sci", lessons: 4, doubles: 1 }] });
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "sci", teacher_id: T1 }], [], []);
    const pair = r.slots.filter((x) => x.double_group);
    expect(pair).toHaveLength(2);
    expect(pair[0]!.day).toBe(pair[1]!.day);
    expect(Math.abs(pair[0]!.period - pair[1]!.period)).toBe(1);
    expect(pair[0]!.end_min === pair[1]!.start_min || pair[1]!.end_min === pair[0]!.start_min).toBe(true);
    expect(r.slots).toHaveLength(4);
  });
  it("keeps locked periods and builds around them", () => {
    const s = settings({ allocations: [{ subject_id: "math", lessons: 5, doubles: 0 }] });
    const t = columnTimes(s);
    const locked = { class_id: C1, subject_id: "eng", teacher_id: T2, room: null, day: 1, period: 1, start_min: t[0]!.start, end_min: t[0]!.end, locked: true, block: null, double_group: null };
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "math", teacher_id: T1 }], [locked], []);
    expect(r.slots.some((x) => x.day === 1 && x.period === 1)).toBe(false);
    expect(r.slots).toHaveLength(5);
  });
  it("never schedules lessons into breaks or activity periods", () => {
    const base = settings();
    const last = base.columns[base.columns.length - 1]!.id;
    const s = settings({ columns: base.columns, activities: [{ id: "g", label: "Games", kind: "games", days: [1, 2, 3, 4, 5], columns: [last] }], allocations: [{ subject_id: "math", lessons: 10, doubles: 0 }] });
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "math", teacher_id: T1 }], [], []);
    expect(r.slots.every((x) => teachable(s, x.day, x.period))).toBe(true);
  });
  it("elective block subjects share one period for the class, each with its own teacher", () => {
    const s = settings({ allocations: [{ subject_id: "bio", lessons: 2, doubles: 0, block: "OPT 1" }, { subject_id: "geo", lessons: 2, doubles: 0, block: "OPT 1" }] });
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "bio", teacher_id: T1 }, { class_id: C1, subject_id: "geo", teacher_id: T2 }], [], []);
    expect(r.slots).toHaveLength(4);
    const cells = new Set(r.slots.map((x) => `${x.day}:${x.period}`));
    expect(cells.size).toBe(2);
    expect(allClashes(r.slots, [], s)).toEqual([]);
  });
  it("flags a manual move that double-books a teacher", () => {
    const s = settings();
    const t = columnTimes(s);
    const a = { class_id: C1, subject_id: "m", teacher_id: T1, room: null, day: 2, period: 1, start_min: t[0]!.start, end_min: t[0]!.end, locked: false, block: null, double_group: null };
    expect(slotClashes({ ...a, class_id: C2 }, [a], [], s).map((c) => c.kind)).toContain("teacher");
    expect(slotClashes({ ...a, period: 3, start_min: t[2]!.start, end_min: t[2]!.end }, [], [], s).map((c) => c.kind)).toContain("not-teachable");
  });
});
describe("locked lessons count toward the weekly requirement", () => {
  it("does not add extra lessons on top of a locked one", () => {
    const s = settings({ allocations: [{ subject_id: "math", lessons: 5, doubles: 0 }] });
    const t = columnTimes(s);
    const locked = { class_id: C1, subject_id: "math", teacher_id: T1, room: null, day: 1, period: 2, start_min: t[1]!.start, end_min: t[1]!.end, locked: true, block: null, double_group: null };
    const r = generate(s, [C1], [{ class_id: C1, subject_id: "math", teacher_id: T1 }], [locked], []);
    expect(r.slots).toHaveLength(4);
    expect(r.slots.some((x) => x.day === 1)).toBe(false);
  });
});
