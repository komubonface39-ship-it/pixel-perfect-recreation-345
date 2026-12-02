import { describe, it, expect } from "vitest";
import { examSlot, summarizeSubject, attendanceSummary } from "@/lib/progress-records";
import { defaultBands } from "@/lib/performance-settings";

const bands = defaultBands("Junior");
const A = (id: string, title: string, kind: string, max = 100) => ({ id, title, kind, max_score: max, subject_id: "s" });

describe("progress records", () => {
  it("maps exams to opener, mid-term and end-term columns", () => {
    expect(examSlot("Summative", "Opener Exam")).toBe("opener");
    expect(examSlot("Summative", "Mid-Term Test")).toBe("mid");
    expect(examSlot("Summative", "End Term 2")).toBe("end");
    expect(examSlot("Formative", "Opener")).toBe("opener");
    expect(examSlot("Formative", "End of topic quiz")).toBe("formative");
  });
  it("normalizes different maximum marks into percentages", () => {
    const s = summarizeSubject([A("a", "Opener", "Summative", 50), A("b", "End Term", "Summative", 100)],
      [{ assessment_id: "a", learner_id: "L", score: 40, cbc_level: null }, { assessment_id: "b", learner_id: "L", score: 60, cbc_level: null }], "L", bands);
    expect(s.opener).toBe(80); expect(s.end).toBe(60); expect(s.termAvg).toBe(70);
  });
  it("does not treat a missing mark as zero", () => {
    const s = summarizeSubject([A("a", "Opener", "Summative"), A("b", "Mid-Term", "Summative")],
      [{ assessment_id: "a", learner_id: "L", score: 90, cbc_level: null }], "L", bands);
    expect(s.mid).toBeNull(); expect(s.termAvg).toBe(90); expect(s.overall).toMatch(/^EE/);
  });
  it("leaves everything blank when the learner has no marks", () => {
    expect(summarizeSubject([A("a", "Opener", "Summative")], [], "L", bands).overall).toBeNull();
  });
  it("counts only recorded attendance days", () => {
    expect(attendanceSummary([{ status: "present" }, { status: "absent" }, { status: "present" }])).toEqual({ present: 2, absent: 1, late: 0, authorized: 0, recorded: 3 });
  });
});
