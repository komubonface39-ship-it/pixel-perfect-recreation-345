import { describe, it, expect } from "vitest";
import { allocateSlots, selectEntries } from "@/lib/curriculum-planner";

describe("allocateSlots", () => {
  it("fills every slot exactly, in curriculum order", () => {
    const s = allocateSlots([null, null, null], 10);
    expect(s).toHaveLength(10);
    expect([...s].sort((a, b) => a - b)).toEqual(s);
  });
  it("gives every entry at least one slot when there are enough", () => {
    expect(new Set(allocateSlots([10, 1, 1, 1], 8)).size).toBe(4);
  });
  it("follows the design's suggested lesson counts", () => {
    const s = allocateSlots([6, 2], 8);
    expect(s.filter((x) => x === 0)).toHaveLength(6);
  });
  it("never uses an entry outside the design", () => {
    expect(allocateSlots([null, null, null, null, null], 3).every((i) => i >= 0 && i < 5)).toBe(true);
    expect(allocateSlots([], 5)).toEqual([]);
  });
});

describe("selectEntries", () => {
  const es = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("keeps only selected entries in document order", () => { expect(selectEntries(es, ["c", "a"]).map((e) => e.id)).toEqual(["a", "c"]); });
  it("excludes everything when nothing is selected", () => { expect(selectEntries(es, [])).toEqual([]); });
  it("uses all entries when no selection is sent", () => { expect(selectEntries(es, undefined)).toHaveLength(3); });
});
