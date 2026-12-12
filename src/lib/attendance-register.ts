import type { AttendanceStatus } from "./attendance-summary";

export type Session = "morning" | "afternoon";
export const SESSIONS: Session[] = ["morning", "afternoon"];
export const SESSION_LABEL: Record<Session, string> = { morning: "Morning", afternoon: "Afternoon" };

/** Register choices per session. The afternoon reuses the stored "authorized" status for an authorised early departure. */
export const SESSION_OPTIONS: Record<Session, { value: AttendanceStatus; short: string; label: string }[]> = {
  morning: [
    { value: "present", short: "P", label: "Present" }, { value: "late", short: "L", label: "Late" },
    { value: "absent", short: "A", label: "Absent" }, { value: "authorized", short: "AA", label: "Approved absence" },
  ],
  afternoon: [
    { value: "present", short: "P", label: "Present" }, { value: "late", short: "L", label: "Late" },
    { value: "absent", short: "A", label: "Absent" }, { value: "authorized", short: "LE", label: "Left early / authorised departure" },
  ],
};
export const statusLabel = (session: Session, status: AttendanceStatus) => SESSION_OPTIONS[session].find((o) => o.value === status)?.label ?? status;

export interface RegLearner { id: string; gender: string | null }
export interface RegRow { learner_id: string; date: string; session: string; status: AttendanceStatus }
export type Sex = "boys" | "girls";
export const sexOf = (gender: string | null | undefined): Sex | null => {
  const g = (gender ?? "").trim().toLowerCase();
  return g.startsWith("m") || g === "boy" ? "boys" : g.startsWith("f") || g === "girl" ? "girls" : null;
};
/** Present and late both count as attended; absent, approved absence and early departure count as absent. */
export const attended = (s: AttendanceStatus) => s === "present" || s === "late";

export interface Tally { boysPresent: number; boysAbsent: number; girlsPresent: number; girlsAbsent: number; otherPresent: number; otherAbsent: number }
export const emptyTally = (): Tally => ({ boysPresent: 0, boysAbsent: 0, girlsPresent: 0, girlsAbsent: 0, otherPresent: 0, otherAbsent: 0 });
export const addTally = (a: Tally, b: Tally): Tally => ({
  boysPresent: a.boysPresent + b.boysPresent, boysAbsent: a.boysAbsent + b.boysAbsent, girlsPresent: a.girlsPresent + b.girlsPresent,
  girlsAbsent: a.girlsAbsent + b.girlsAbsent, otherPresent: a.otherPresent + b.otherPresent, otherAbsent: a.otherAbsent + b.otherAbsent,
});
export const totalPresent = (t: Tally) => t.boysPresent + t.girlsPresent + t.otherPresent;
export const totalAbsent = (t: Tally) => t.boysAbsent + t.girlsAbsent + t.otherAbsent;
/** Percentage to one decimal, or null when nothing was marked. */
export const pct = (present: number, absent: number) => (present + absent ? Math.round((present / (present + absent)) * 1000) / 10 : null);

export interface DaySummary { date: string; morning: Tally | null; afternoon: Tally | null }
export interface WeekSummary { weekStart: string; days: DaySummary[]; morning: Tally; afternoon: Tally }

const monday = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/**
 * Daily, weekly and whole-period totals for one class. Only dates on which the register was actually
 * marked count as school days, so weekends, holidays and breaks never dilute the percentages.
 * A session nobody marked on a day stays null rather than counting as absence.
 */
export function summarizeRegister(learners: RegLearner[], rows: RegRow[]) {
  const sex = new Map(learners.map((l) => [l.id, sexOf(l.gender)]));
  const days = new Map<string, DaySummary>();
  for (const r of rows) {
    if (!sex.has(r.learner_id) || (r.session !== "morning" && r.session !== "afternoon")) continue;
    const day = days.get(r.date) ?? { date: r.date, morning: null, afternoon: null };
    const t = (day[r.session] ??= emptyTally());
    const key = `${sex.get(r.learner_id) ?? "other"}${attended(r.status) ? "Present" : "Absent"}` as keyof Tally;
    t[key]++;
    days.set(r.date, day);
  }
  const list = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const weeks: WeekSummary[] = [];
  for (const d of list) {
    const ws = monday(d.date);
    let w = weeks.at(-1);
    if (!w || w.weekStart !== ws) { w = { weekStart: ws, days: [], morning: emptyTally(), afternoon: emptyTally() }; weeks.push(w); }
    w.days.push(d);
    if (d.morning) w.morning = addTally(w.morning, d.morning);
    if (d.afternoon) w.afternoon = addTally(w.afternoon, d.afternoon);
  }
  const morning = weeks.reduce((t, w) => addTally(t, w.morning), emptyTally());
  const afternoon = weeks.reduce((t, w) => addTally(t, w.afternoon), emptyTally());
  const all = addTally(morning, afternoon);
  return {
    days: list, weeks, morning, afternoon, all,
    schoolDays: list.length,
    boys: learners.filter((l) => sexOf(l.gender) === "boys").length,
    girls: learners.filter((l) => sexOf(l.gender) === "girls").length,
    enrolment: learners.length,
    boysPct: pct(all.boysPresent, all.boysAbsent), girlsPct: pct(all.girlsPresent, all.girlsAbsent),
    overallPct: pct(totalPresent(all), totalAbsent(all)),
  };
}

/** Learners who attended the morning session but were absent or left early in the afternoon of the same day. */
export function leftAfterMorning(rows: RegRow[]) {
  const am = new Map<string, AttendanceStatus>();
  for (const r of rows) if (r.session === "morning") am.set(`${r.learner_id}|${r.date}`, r.status);
  return rows.filter((r) => r.session === "afternoon" && !attended(r.status) && attended(am.get(`${r.learner_id}|${r.date}`) ?? "absent"))
    .map((r) => ({ learner_id: r.learner_id, date: r.date, status: r.status }));
}

/** First and last date (inclusive) of the day, week (Mon–Sun) or month containing `date`. */
export function periodRange(kind: "day" | "week" | "month", date: string): { from: string; to: string } {
  if (kind === "day") return { from: date, to: date };
  if (kind === "week") { const from = monday(date); const d = new Date(`${from}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 6); return { from, to: d.toISOString().slice(0, 10) }; }
  const d = new Date(`${date.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1); d.setUTCDate(0);
  return { from: `${date.slice(0, 7)}-01`, to: d.toISOString().slice(0, 10) };
}
