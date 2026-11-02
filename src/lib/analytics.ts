import { bandsForGrade, resolvePerformance, type PerformanceSettings } from "./performance-settings";
// Advanced Reports & Analytics helpers — pure functions shared by the page and tests.
// All queries feeding these helpers are already school-scoped by database policies;
// these functions only shape and explain the numbers.

export type MarkRow = {
  grade?: string;
  learner_id: string;
  score: number | null; // null = mark not recorded (missing), 0 = a real zero
  max_score: number;
  kind: string;
  subject: string;
  term_label: string;
};

export type LearnerInfo = { id: string; first_name: string; last_name: string; grade: string; stream: string; status: string };

/** CBC performance level bands used across the app (percentage of max score). */
export function performanceLevel(pct: number): string {
  if (pct >= 80) return "Exceeding Expectation";
  if (pct >= 50) return "Meeting Expectation";
  if (pct >= 30) return "Approaching Expectation";
  return "Below Expectation";
}

export type LearnerSummary = {
  learnerId: string;
  name: string;
  assessed: number; // assessments with a recorded mark
  missing: number; // assessments with no mark recorded
  totalPct: number | null; // mean of per-assessment percentages over ASSESSED work only
  level: string | null;
  rank: number | null; // dense rank by totalPct, highest first; null when nothing assessed
};

/**
 * Class performance summary.
 * Averages use only recorded marks — a missing mark is NOT a zero and never
 * lowers an average. A recorded 0 is a real score and counts. Ranking is by
 * mean percentage of assessed work; learners with no marks are unranked.
 */
export function summarizeClassPerformance(marks: MarkRow[], learners: LearnerInfo[], settings?: PerformanceSettings): LearnerSummary[] {
  const byLearner = new Map<string, MarkRow[]>();
  for (const m of marks) {
    const list = byLearner.get(m.learner_id) ?? [];
    list.push(m);
    byLearner.set(m.learner_id, list);
  }
  const summaries: LearnerSummary[] = learners.map((l) => {
    const rows = byLearner.get(l.id) ?? [];
    const assessed = rows.filter((r) => r.score != null);
    const missing = rows.length - assessed.length;
    const totalPct = assessed.length
      ? Math.round((assessed.reduce((s, r) => s + (r.score! / r.max_score) * 100, 0) / assessed.length) * 10) / 10
      : null;
    return {
      learnerId: l.id,
      name: `${l.first_name} ${l.last_name}`,
      assessed: assessed.length,
      missing,
      totalPct,
      level: totalPct == null ? null : settings ? resolvePerformance(totalPct, bandsForGrade(settings, l.grade))?.label ?? "Unknown grade" : performanceLevel(totalPct),
      rank: null,
    };
  });
  // Dense ranking: 1, 2, 2, 3 — tied learners share a rank.
  const ranked = summaries.filter((s) => s.totalPct != null).sort((a, b) => b.totalPct! - a.totalPct!);
  let rank = 0;
  let prev: number | null = null;
  for (const s of ranked) {
    if (s.totalPct !== prev) { rank++; prev = s.totalPct; }
    s.rank = rank;
  }
  return summaries;
}

/** Class average over recorded marks only; null when nothing is recorded. */
export function classAverage(summaries: LearnerSummary[]): number | null {
  const scored = summaries.filter((s) => s.totalPct != null);
  if (!scored.length) return null;
  return Math.round((scored.reduce((s, x) => s + x.totalPct!, 0) / scored.length) * 10) / 10;
}

export type SubjectComparison = {
  subject: string;
  assessed: number;
  missing: number;
  avgPct: number | null;
  level: string | null;
};

/** Compare learning areas by mean percentage of recorded marks. */
export function compareSubjects(marks: MarkRow[], settings?: PerformanceSettings): SubjectComparison[] {
  const bySubject = new Map<string, MarkRow[]>();
  for (const m of marks) {
    const key = settings ? `${m.subject} · ${m.grade ?? "Unknown grade"}` : m.subject;
    const list = bySubject.get(key) ?? [];
    list.push(m);
    bySubject.set(key, list);
  }
  return [...bySubject.entries()]
    .map(([subject, rows]) => {
      const assessed = rows.filter((r) => r.score != null);
      const avgPct = assessed.length
        ? Math.round((assessed.reduce((s, r) => s + (r.score! / r.max_score) * 100, 0) / assessed.length) * 10) / 10
        : null;
      return { subject, assessed: assessed.length, missing: rows.length - assessed.length, avgPct, level: avgPct == null ? null : settings ? resolvePerformance(avgPct, bandsForGrade(settings, rows[0]?.grade ?? ""))?.label ?? "Unknown grade" : performanceLevel(avgPct) };
    })
    .sort((a, b) => (b.avgPct ?? -1) - (a.avgPct ?? -1));
}

export type ProgressPoint = { term_label: string; avgPct: number | null; assessed: number };

/** A learner's mean percentage per term, in the order terms appear in the data. */
export function learnerProgress(marks: MarkRow[], learnerId: string): ProgressPoint[] {
  const rows = marks.filter((m) => m.learner_id === learnerId);
  const order: string[] = [];
  const byTerm = new Map<string, MarkRow[]>();
  for (const m of rows) {
    if (!byTerm.has(m.term_label)) order.push(m.term_label);
    const list = byTerm.get(m.term_label) ?? [];
    list.push(m);
    byTerm.set(m.term_label, list);
  }
  return order.map((term_label) => {
    const termRows = byTerm.get(term_label)!;
    const assessed = termRows.filter((r) => r.score != null);
    return {
      term_label,
      assessed: assessed.length,
      avgPct: assessed.length
        ? Math.round((assessed.reduce((s, r) => s + (r.score! / r.max_score) * 100, 0) / assessed.length) * 10) / 10
        : null,
    };
  });
}

export type AttendanceTrendPoint = { date: string; present: number; late: number; absent: number; authorized: number; rate: number | null };

/** Daily attendance trend; present and late count as attended. */
export function attendanceTrend(rows: { date: string; status: string }[]): AttendanceTrendPoint[] {
  const byDate = new Map<string, { present: number; late: number; absent: number; authorized: number }>();
  for (const r of rows) {
    const d = byDate.get(r.date) ?? { present: 0, late: 0, absent: 0, authorized: 0 };
    if (r.status in d) d[r.status as keyof typeof d]++;
    byDate.set(r.date, d);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, c]) => {
      const total = c.present + c.late + c.absent + c.authorized;
      return { date, ...c, rate: total ? Math.round(((c.present + c.late) / total) * 100) : null };
    });
}

export type EnrolmentSummary = { grade: string; active: number; transferred: number; graduated: number; other: number };

/** Enrolment totals per grade, split by status so transfers/graduations are explicit. */
export function enrolmentByGrade(learners: LearnerInfo[]): EnrolmentSummary[] {
  const byGrade = new Map<string, EnrolmentSummary>();
  for (const l of learners) {
    const e = byGrade.get(l.grade) ?? { grade: l.grade, active: 0, transferred: 0, graduated: 0, other: 0 };
    if (l.status === "active") e.active++;
    else if (l.status === "left") e.transferred++;
    else if (l.status === "graduated") e.graduated++;
    else e.other++;
    byGrade.set(l.grade, e);
  }
  return [...byGrade.values()].sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true }));
}

export type ParticipationRow = { kind: "club" | "sport"; name: string; members: number; active: number };

/** Co-curricular participation counts per club/sport. */
export function participationSummary(
  memberships: { club_id: string; status: string }[],
  clubs: { id: string; name: string }[],
  registrations: { event_id: string; status: string }[],
  events: { id: string; name: string }[],
): ParticipationRow[] {
  const clubName = new Map(clubs.map((c) => [c.id, c.name]));
  const eventName = new Map(events.map((e) => [e.id, e.name]));
  const clubCounts = new Map<string, { total: number; active: number }>();
  for (const m of memberships) {
    const c = clubCounts.get(m.club_id) ?? { total: 0, active: 0 };
    c.total++;
    if (m.status === "active") c.active++;
    clubCounts.set(m.club_id, c);
  }
  const eventCounts = new Map<string, number>();
  for (const r of registrations) eventCounts.set(r.event_id, (eventCounts.get(r.event_id) ?? 0) + 1);
  return [
    ...[...clubCounts.entries()].map(([id, c]) => ({ kind: "club" as const, name: clubName.get(id) ?? "Club", members: c.total, active: c.active })),
    ...[...eventCounts.entries()].map(([id, n]) => ({ kind: "sport" as const, name: eventName.get(id) ?? "Event", members: n, active: n })),
  ].sort((a, b) => b.members - a.members);
}

/** Build a CSV string (RFC-4180 quoting) for spreadsheet export. */
export function toCsv(headers: string[], rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v == null) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

/** Which learner statuses belong in a given reporting context. */
export function learnersForContext(learners: LearnerInfo[], context: "current" | "historical"): LearnerInfo[] {
  if (context === "historical") return learners.filter((l) => l.status !== "archived");
  return learners.filter((l) => l.status === "active");
}
