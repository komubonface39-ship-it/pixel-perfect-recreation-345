import { describe, expect, it } from "vitest";
import {
  attendanceTrend,
  classAverage,
  compareSubjects,
  enrolmentByGrade,
  learnerProgress,
  learnersForContext,
  participationSummary,
  performanceLevel,
  summarizeClassPerformance,
  toCsv,
  type LearnerInfo,
  type MarkRow,
} from "@/lib/analytics";

const learners: LearnerInfo[] = [
  { id: "l1", first_name: "Amina", last_name: "One", grade: "Grade 7", stream: "A", status: "active" },
  { id: "l2", first_name: "Brian", last_name: "Two", grade: "Grade 7", stream: "A", status: "active" },
  { id: "l3", first_name: "Cora", last_name: "Three", grade: "Grade 7", stream: "A", status: "active" },
];

describe("class performance summary", () => {
  const marks: MarkRow[] = [
    { learner_id: "l1", score: 80, max_score: 100, kind: "exam", subject: "Maths", term_label: "2026 T1" },
    { learner_id: "l1", score: 60, max_score: 100, kind: "quiz", subject: "Maths", term_label: "2026 T1" },
    { learner_id: "l2", score: 0, max_score: 100, kind: "exam", subject: "Maths", term_label: "2026 T1" }, // real zero
    { learner_id: "l2", score: null, max_score: 100, kind: "quiz", subject: "Maths", term_label: "2026 T1" }, // missing
  ];

  it("distinguishes missing marks from zero marks", () => {
    const s = summarizeClassPerformance(marks, learners);
    const brian = s.find((x) => x.learnerId === "l2")!;
    expect(brian.assessed).toBe(1);
    expect(brian.missing).toBe(1);
    expect(brian.totalPct).toBe(0); // the real zero counts
  });

  it("averages only recorded marks — missing never lowers an average", () => {
    const s = summarizeClassPerformance(marks, learners);
    const amina = s.find((x) => x.learnerId === "l1")!;
    expect(amina.totalPct).toBe(70);
  });

  it("ranks by mean percentage with dense ranking; unassessed learners unranked", () => {
    const s = summarizeClassPerformance(marks, learners);
    expect(s.find((x) => x.learnerId === "l1")!.rank).toBe(1);
    expect(s.find((x) => x.learnerId === "l2")!.rank).toBe(2);
    expect(s.find((x) => x.learnerId === "l3")!.rank).toBeNull();
  });

  it("class average ignores learners with no recorded marks", () => {
    const s = summarizeClassPerformance(marks, learners);
    expect(classAverage(s)).toBe(35); // (70 + 0) / 2, l3 excluded
  });
});

describe("performance levels", () => {
  it("bands percentages into CBC levels", () => {
    expect(performanceLevel(85)).toBe("Exceeding Expectation");
    expect(performanceLevel(50)).toBe("Meeting Expectation");
    expect(performanceLevel(30)).toBe("Approaching Expectation");
    expect(performanceLevel(10)).toBe("Below Expectation");
  });
});

describe("subject comparison", () => {
  it("compares learning areas by recorded-mark average", () => {
    const marks: MarkRow[] = [
      { learner_id: "l1", score: 90, max_score: 100, kind: "exam", subject: "Maths", term_label: "T1" },
      { learner_id: "l1", score: 40, max_score: 100, kind: "exam", subject: "English", term_label: "T1" },
      { learner_id: "l2", score: null, max_score: 100, kind: "exam", subject: "English", term_label: "T1" },
    ];
    const cmp = compareSubjects(marks);
    expect(cmp[0]!.subject).toBe("Maths");
    expect(cmp[0]!.avgPct).toBe(90);
    expect(cmp[1]!.avgPct).toBe(40);
    expect(cmp[1]!.missing).toBe(1);
  });
});

describe("learner progress", () => {
  it("tracks mean percentage per term in data order", () => {
    const marks: MarkRow[] = [
      { learner_id: "l1", score: 50, max_score: 100, kind: "exam", subject: "Maths", term_label: "2025 T3" },
      { learner_id: "l1", score: 70, max_score: 100, kind: "exam", subject: "Maths", term_label: "2026 T1" },
      { learner_id: "l2", score: 99, max_score: 100, kind: "exam", subject: "Maths", term_label: "2026 T1" },
    ];
    const p = learnerProgress(marks, "l1");
    expect(p.map((x) => x.term_label)).toEqual(["2025 T3", "2026 T1"]);
    expect(p.map((x) => x.avgPct)).toEqual([50, 70]);
  });
});

describe("attendance trend", () => {
  it("counts present and late as attended per day", () => {
    const t = attendanceTrend([
      { date: "2026-01-05", status: "present" },
      { date: "2026-01-05", status: "late" },
      { date: "2026-01-05", status: "absent" },
      { date: "2026-01-06", status: "authorized" },
    ]);
    expect(t[0]).toMatchObject({ date: "2026-01-05", present: 1, late: 1, absent: 1, rate: 67 });
    expect(t[1]).toMatchObject({ date: "2026-01-06", rate: 0 });
  });
});

describe("enrolment summary", () => {
  it("splits statuses per grade", () => {
    const e = enrolmentByGrade([
      ...learners,
      { id: "l4", first_name: "Dan", last_name: "Four", grade: "Grade 7", stream: "B", status: "left" },
      { id: "l5", first_name: "Eli", last_name: "Five", grade: "Grade 12", stream: "A", status: "graduated" },
    ]);
    const g7 = e.find((x) => x.grade === "Grade 7")!;
    expect(g7).toMatchObject({ active: 3, transferred: 1 });
    expect(e.find((x) => x.grade === "Grade 12")!.graduated).toBe(1);
  });
});

describe("reporting context", () => {
  it("current context keeps only active learners; historical keeps all but archived", () => {
    const all: LearnerInfo[] = [
      ...learners,
      { id: "l4", first_name: "Dan", last_name: "Four", grade: "Grade 7", stream: "B", status: "left" },
      { id: "l5", first_name: "Eli", last_name: "Five", grade: "Grade 7", stream: "B", status: "archived" },
    ];
    expect(learnersForContext(all, "current")).toHaveLength(3);
    expect(learnersForContext(all, "historical")).toHaveLength(4);
  });
});

describe("participation summary", () => {
  it("counts club members and event registrations", () => {
    const rows = participationSummary(
      [{ club_id: "c1", status: "active" }, { club_id: "c1", status: "ended" }],
      [{ id: "c1", name: "Debate" }],
      [{ event_id: "e1", status: "confirmed" }],
      [{ id: "e1", name: "Zonal Athletics" }],
    );
    expect(rows[0]).toMatchObject({ kind: "club", name: "Debate", members: 2, active: 1 });
    expect(rows[1]).toMatchObject({ kind: "sport", name: "Zonal Athletics", members: 1 });
  });
});

describe("CSV export", () => {
  it("quotes commas, quotes and newlines", () => {
    const csv = toCsv(["Name", "Score"], [["Ochieng, J", 80], ['Say "hi"', null]]);
    expect(csv).toBe('Name,Score\r\n"Ochieng, J",80\r\n"Say ""hi""",');
  });
});
