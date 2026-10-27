import { describe, expect, it } from "vitest";
import { levelFor, percent } from "@/lib/cbc";

describe("CBC performance levels", () => {
  it("80% is Exceeding Expectations", () => expect(levelFor(80)).toBe("EE"));
  it("79.9% is Meeting Expectations", () => expect(levelFor(79.9)).toBe("ME"));
  it("50% is Meeting Expectations", () => expect(levelFor(50)).toBe("ME"));
  it("30% is Approaching Expectations", () => expect(levelFor(30)).toBe("AE"));
  it("29% is Below Expectations", () => expect(levelFor(29)).toBe("BE"));
  it("18 out of 25 is 72%", () => expect(percent(18, 25)).toBe(72));
});
