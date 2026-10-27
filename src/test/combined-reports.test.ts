import { describe, it, expect } from "vitest";
import { orderLearners, combinedFilename } from "@/lib/combined-reports";
const L = (id: string, f: string, adm: string) => ({ id, first_name: f, last_name: "X", admission_number: adm });
describe("combined report cards", () => {
  it("removes duplicate learners", () => expect(orderLearners([L("1","Ann","2"), L("1","Ann","2")], "name")).toHaveLength(1));
  it("sorts by name", () => expect(orderLearners([L("1","Zed","1"), L("2","Ann","2")], "name").map((l) => l.id)).toEqual(["2","1"]));
  it("sorts by admission number numerically", () => expect(orderLearners([L("1","A","10"), L("2","B","9")], "admission").map((l) => l.id)).toEqual(["2","1"]));
  it("builds filename", () => expect(combinedFilename("Grade 8", "None", 3, 2026)).toBe("Class_Grade8_Term3_2026_Report_Cards.pdf"));
  it("includes stream", () => expect(combinedFilename("Grade 8", "East", 3, 2026)).toBe("Class_Grade8_East_Term3_2026_Report_Cards.pdf"));
});
