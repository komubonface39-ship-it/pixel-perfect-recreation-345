import { describe, it, expect } from "vitest";
import { autoEvaluate, nextComment, LEVEL_COMMENTS } from "@/lib/cbc";

describe("auto CBC comments", () => {
  it("maps scores to levels", () => {
    expect(autoEvaluate("85", 100)?.level).toBe("EE");
    expect(autoEvaluate("60", 100)?.level).toBe("ME");
    expect(autoEvaluate("35", 100)?.level).toBe("AE");
    expect(autoEvaluate("10", 100)?.level).toBe("BE");
    expect(autoEvaluate("", 100)).toBeNull();
    expect(autoEvaluate("120", 100)).toBeNull();
  });
  it("updates auto comment but keeps teacher edits", () => {
    expect(nextComment("", "90", 100)).toBe(LEVEL_COMMENTS.EE);
    expect(nextComment(LEVEL_COMMENTS.EE, "40", 100)).toBe(LEVEL_COMMENTS.AE);
    expect(nextComment("Great effort, Amina", "40", 100)).toBe("Great effort, Amina");
    expect(nextComment(LEVEL_COMMENTS.ME, "", 100)).toBe("");
  });
});
