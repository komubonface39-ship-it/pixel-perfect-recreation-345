export type Section = "Primary" | "Junior" | "Senior";
export const PERIOD_MINUTES: Record<Section, number> = { Primary: 35, Junior: 40, Senior: 40 };
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
export const PERIODS_PER_DAY = 8;
const DAY_START = 8 * 60;
/** Breaks inserted after a given period number (minutes). */
const BREAKS: Record<number, number> = { 2: 20, 4: 30, 6: 60 };

/** Grades 1-6 Primary, 7-9 Junior, 10-12 Senior. Pre-primary is not scheduled here. */
export function sectionFor(grade: string): Section | null {
  const n = Number(grade.replace(/\D/g, ""));
  if (!/grade/i.test(grade) || !n) return null;
  if (n <= 6) return "Primary";
  if (n <= 9) return "Junior";
  if (n <= 12) return "Senior";
  return null;
}

export function periodTime(section: Section, period: number) {
  const dur = PERIOD_MINUTES[section];
  let start = DAY_START;
  for (let p = 1; p < period; p++) start += dur + (BREAKS[p] ?? 0);
  return { start_min: start, end_min: start + dur };
}

export const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export type Slot = {
  id?: string; class_id: string; subject_id: string; teacher_id: string | null; room: string | null;
  section: Section; day: number; period: number; start_min: number; end_min: number;
};
export type Request = { class_id: string; section: Section; subject_id: string; teacher_id: string | null; room: string | null; lessons: number };
export type Clash = { kind: "class" | "teacher" | "room"; a: Slot; b: Slot };

const overlaps = (a: Slot, b: Slot) => a.day === b.day && a.start_min < b.end_min && b.start_min < a.end_min;

/** Why `s` cannot sit alongside `others`: same class period, or overlapping minutes for a teacher or room (works across 35/40-minute blocks). */
export function clashesFor(s: Slot, others: Slot[]): Clash[] {
  const out: Clash[] = [];
  for (const o of others) {
    if (o === s || (s.id && o.id === s.id)) continue;
    if (o.class_id === s.class_id && o.day === s.day && o.period === s.period) out.push({ kind: "class", a: s, b: o });
    else if (!overlaps(s, o)) continue;
    else if (s.teacher_id && o.teacher_id === s.teacher_id) out.push({ kind: "teacher", a: s, b: o });
    else if (s.room && o.room === s.room) out.push({ kind: "room", a: s, b: o });
  }
  return out;
}

export function allClashes(slots: Slot[]): Clash[] {
  const out: Clash[] = [];
  slots.forEach((s, i) => out.push(...clashesFor(s, slots.slice(i + 1))));
  return out;
}

/** Greedy scheduler: spreads each subject across the week (max 1 per day first, then 2) and never creates clashes. */
export function generateTimetable(requests: Request[], fixed: Slot[] = []) {
  const placed: Slot[] = [...fixed];
  const unplaced: { request: Request; missing: number }[] = [];
  const sorted = [...requests].sort((a, b) => b.lessons - a.lessons);
  let rotate = 0;
  for (const r of sorted) {
    let left = r.lessons;
    for (let perDay = 1; perDay <= 2 && left > 0; perDay++) {
      for (let k = 0; k < 5 && left > 0; k++) {
        const day = ((k + rotate) % 5) + 1;
        const today = placed.filter((s) => s.class_id === r.class_id && s.subject_id === r.subject_id && s.day === day).length;
        if (today >= perDay) continue;
        for (let p = 1; p <= PERIODS_PER_DAY; p++) {
          const cand: Slot = { class_id: r.class_id, subject_id: r.subject_id, teacher_id: r.teacher_id, room: r.room, section: r.section, day, period: p, ...periodTime(r.section, p) };
          if (!clashesFor(cand, placed).length) { placed.push(cand); left--; break; }
        }
      }
    }
    rotate++;
    if (left > 0) unplaced.push({ request: r, missing: left });
  }
  return { slots: placed.slice(fixed.length), unplaced };
}
