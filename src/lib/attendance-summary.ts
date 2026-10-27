export type AttendanceStatus = "present" | "absent" | "late" | "authorized";

/** Per-learner term totals. Present and late both count as attended. */
export function summarizeAttendance(rows: { learner_id: string; status: AttendanceStatus }[]) {
  const out = new Map<string, { present: number; late: number; absent: number; authorized: number; total: number; rate: number }>();
  for (const r of rows) {
    const t = out.get(r.learner_id) ?? { present: 0, late: 0, absent: 0, authorized: 0, total: 0, rate: 0 };
    t[r.status]++;
    t.total++;
    t.rate = Math.round(((t.present + t.late) / t.total) * 1000) / 10;
    out.set(r.learner_id, t);
  }
  return out;
}
