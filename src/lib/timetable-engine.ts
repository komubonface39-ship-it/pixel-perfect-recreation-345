/** Level-independent timetable engine: column times, constraint-based placement and clash checks. Pure; no database access. */
export type LevelKey = "ecde" | "lower" | "upper" | "junior" | "senior";
export type ColumnKind = "lesson" | "break" | "lunch";
export type ActivityKind = "games" | "clubs" | "ppi" | "assembly" | "guidance" | "study" | "creative" | "health" | "other";
export interface TtColumn { id: string; kind: ColumnKind; minutes: number; label?: string }
export interface TtActivity { id: string; label: string; kind: ActivityKind; days: number[]; columns: string[] }
export interface TtAllocation { subject_id: string; lessons: number; doubles: number; block?: string | undefined; preferred?: "any" | "morning" | "afternoon"; demanding?: boolean; room?: string | undefined }
export interface TtUnavailable { teacher_id: string; day: number; column: string }
export interface TtSettings {
  start: number; columns: TtColumn[]; allocations: TtAllocation[]; activities: TtActivity[];
  /** Optional per-class weekly lessons by subject; overrides the level default for that class only. */
  classLessons?: Record<string, Record<string, number>>;
  unavailable: TtUnavailable[]; logo: { size: number; align: "left" | "center" | "right" }; classIds: string[];
}
export interface TtSlot {
  id?: string | undefined; class_id: string; subject_id: string; teacher_id: string | null; room: string | null;
  day: number; period: number; start_min: number; end_min: number; locked: boolean; block: string | null; double_group: string | null;
}
/** A slot from another timetable in the same school, term and year — used only for school-wide teacher/room clash checks. */
export type BusySlot = Pick<TtSlot, "teacher_id" | "room" | "day" | "start_min" | "end_min" | "class_id"> & { label?: string | undefined };
export interface Assignment { class_id: string; subject_id: string; teacher_id: string | null }

export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
export const DAY_SHORT = ["MON", "TUE", "WED", "THU", "FRI"] as const;

export const LEVELS: { key: LevelKey; label: string; title: string; grades: string[] }[] = [
  { key: "ecde", label: "ECDE", title: "ECDE CLASS TIMETABLE", grades: ["PP1", "PP2"] },
  { key: "lower", label: "Lower Primary", title: "CBC LOWER PRIMARY TIMETABLE", grades: ["Grade 1", "Grade 2", "Grade 3"] },
  { key: "upper", label: "Upper Primary", title: "CBC UPPER PRIMARY TIMETABLE", grades: ["Grade 4", "Grade 5", "Grade 6"] },
  { key: "junior", label: "Junior School", title: "CBC JUNIOR SCHOOL TIMETABLE", grades: ["Grade 7", "Grade 8", "Grade 9"] },
  { key: "senior", label: "Senior School", title: "CBE SENIOR SCHOOL TIMETABLE", grades: ["Grade 10", "Grade 11", "Grade 12"] },
];
export const levelOf = (grade: string): LevelKey | null => LEVELS.find((l) => l.grades.includes(grade.trim()))?.key ?? null;

let seq = 0;
export const uid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now()}-${++seq}`);
const L = (minutes: number): TtColumn => ({ id: uid(), kind: "lesson", minutes });
const B = (minutes: number, kind: ColumnKind = "break"): TtColumn => ({ id: uid(), kind, minutes });

/** Sensible starting layouts per level; every value is editable and stored only in that level's timetable. */
export function defaultSettings(level: LevelKey): TtSettings {
  const base = { allocations: [], unavailable: [], logo: { size: 64, align: "center" as const }, classIds: [] };
  if (level === "ecde") {
    const cols = [L(20), L(30), B(30), L(30), L(30), B(20), L(30), L(30), B(120, "lunch")];
    return { ...base, start: 8 * 60 + 20, columns: cols, activities: [{ id: uid(), label: "Health Check", kind: "health", days: [1, 2, 3, 4, 5], columns: [cols[0]!.id] }] };
  }
  const m = level === "lower" ? 30 : level === "upper" ? 35 : 40;
  const cols = [L(m), L(m), B(level === "senior" ? 10 : 20), L(m), L(m), B(30), L(m), L(m), B(level === "senior" ? 40 : 60, "lunch"), L(m), L(m), L(m)];
  const last = cols[cols.length - 1]!.id;
  return { ...base, start: level === "senior" || level === "junior" ? 8 * 60 + 20 : 8 * 60, columns: cols,
    activities: [{ id: uid(), label: "Games & Sports", kind: "games", days: [2, 4], columns: [last] }, { id: uid(), label: "Clubs & Societies", kind: "clubs", days: [3], columns: [last] }, { id: uid(), label: "PPI", kind: "ppi", days: [5], columns: [last] }] };
}

export function columnTimes(s: Pick<TtSettings, "start" | "columns">) {
  let t = s.start;
  return s.columns.map((c) => { const start = t; t += c.minutes; return { ...c, start, end: t }; });
}
export const fmt = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
export const activityAt = (s: TtSettings, day: number, colId: string) => s.activities.find((a) => a.days.includes(day) && a.columns.includes(colId));
/** Teachable = lesson column without an activity that day. Period numbers are 1-based column indices. */
export function teachable(s: TtSettings, day: number, period: number) {
  const c = s.columns[period - 1];
  return !!c && c.kind === "lesson" && !activityAt(s, day, c.id);
}

const overlap = (a: { day: number; start_min: number; end_min: number }, b: { day: number; start_min: number; end_min: number }) => a.day === b.day && a.start_min < b.end_min && b.start_min < a.end_min;

export type ClashKind = "class" | "teacher" | "room" | "unavailable" | "not-teachable";
export interface Clash { kind: ClashKind; message: string }
/** Every reason `slot` is invalid against this timetable's slots and other levels' busy slots. */
export function slotClashes(slot: TtSlot, own: TtSlot[], busy: BusySlot[], s: TtSettings): Clash[] {
  const out: Clash[] = [];
  if (!teachable(s, slot.day, slot.period)) out.push({ kind: "not-teachable", message: "This period is a break or a scheduled activity." });
  const col = s.columns[slot.period - 1];
  if (slot.teacher_id && col && s.unavailable.some((u) => u.teacher_id === slot.teacher_id && u.day === slot.day && u.column === col.id)) out.push({ kind: "unavailable", message: "The teacher is marked unavailable in this period." });
  for (const o of own) {
    if (o === slot || (slot.id && o.id === slot.id)) continue;
    if (o.class_id === slot.class_id && o.day === slot.day && o.period === slot.period && !(slot.block && o.block === slot.block)) out.push({ kind: "class", message: "The class already has another lesson in this period." });
    if (!overlap(slot, o)) continue;
    if (slot.teacher_id && o.teacher_id === slot.teacher_id) out.push({ kind: "teacher", message: "The teacher is already teaching another class at this time." });
    else if (slot.room && o.room === slot.room) out.push({ kind: "room", message: `Room ${slot.room} is already in use.` });
  }
  for (const o of busy) {
    if (!overlap(slot, o)) continue;
    if (slot.teacher_id && o.teacher_id === slot.teacher_id) out.push({ kind: "teacher", message: `The teacher is already teaching ${o.label ?? "another level"} at this time.` });
    else if (slot.room && o.room === slot.room) out.push({ kind: "room", message: `Room ${slot.room} is in use by another level.` });
  }
  return out;
}
export function allClashes(own: TtSlot[], busy: BusySlot[], s: TtSettings) {
  return own.flatMap((slot, i) => slotClashes(slot, own.slice(i + 1), busy, s).map((c) => ({ slot, ...c })));
}

export interface Unplaced { class_id: string; subject_ids: string[]; teacher_ids: string[]; missing: number; double: boolean; reason: string; suggestion: string }
interface Unit { class_id: string; items: { subject_id: string; teacher_id: string | null }[]; length: 1 | 2; alloc: TtAllocation; block: string | null }

/** Builds placement units for the chosen classes: elective blocks share one period, doubles reserve two consecutive periods. */
export function buildUnits(s: TtSettings, classIds: string[], assignments: Assignment[], fixed: TtSlot[] = []): { units: Unit[]; problems: Unplaced[] } {
  const units: Unit[] = []; const problems: Unplaced[] = [];
  for (const class_id of classIds) {
    const done = new Set<string>();
    for (const base of s.allocations) {
      const own = base.block ? undefined : s.classLessons?.[class_id]?.[base.subject_id];
      const a = own === undefined ? base : { ...base, lessons: own };
      if (a.lessons <= 0) continue;
      const key = a.block ? `b:${a.block}` : a.subject_id;
      if (done.has(key)) continue; done.add(key);
      const group = a.block ? s.allocations.filter((x) => x.block === a.block) : [a];
      const items = group.flatMap((g) => assignments.filter((x) => x.class_id === class_id && x.subject_id === g.subject_id).slice(0, 1).map((x) => ({ subject_id: x.subject_id, teacher_id: x.teacher_id })));
      if (!items.length) continue;
      const missingTeacher = items.filter((i) => !i.teacher_id);
      if (missingTeacher.length) { problems.push({ class_id, subject_ids: missingTeacher.map((i) => i.subject_id), teacher_ids: [], missing: a.lessons, double: false, reason: "No teacher is assigned to this learning area for the class.", suggestion: "Assign a teacher under Classes & Subjects, then regenerate." }); continue; }
      // Locked/kept lessons already count toward the weekly requirement.
      const kept = fixed.filter((f) => f.class_id === class_id && (a.block ? f.block === a.block : f.subject_id === a.subject_id && !f.block));
      const keptPeriods = new Set(kept.map((f) => `${f.day}:${f.period}`)).size;
      const keptDoubles = new Set(kept.map((f) => f.double_group).filter(Boolean)).size;
      const lessons = Math.max(0, a.lessons - keptPeriods);
      const doubles = Math.min(Math.max(0, a.doubles - keptDoubles), Math.floor(lessons / 2));
      for (let i = 0; i < doubles; i++) units.push({ class_id, items, length: 2, alloc: a, block: a.block || null });
      for (let i = 0; i < lessons - doubles * 2; i++) units.push({ class_id, items, length: 1, alloc: a, block: a.block || null });
    }
  }
  return { units, problems };
}

/**
 * Constraint-based placement. Units are ordered most-constrained first (doubles, then teachers with heaviest school-wide load),
 * and each takes the lowest-cost feasible position. Hard constraints are never relaxed: if no clash-free position exists the
 * lesson is reported as unplaced with a reason and suggestion instead of producing an invalid timetable.
 */
export function generate(s: TtSettings, classIds: string[], assignments: Assignment[], fixed: TtSlot[], busy: BusySlot[]) {
  const times = columnTimes(s);
  const { units, problems } = buildUnits(s, classIds, assignments, fixed);
  const placed: TtSlot[] = [...fixed];
  const load = new Map<string, number>();
  for (const u of units) for (const i of u.items) if (i.teacher_id) load.set(i.teacher_id, (load.get(i.teacher_id) ?? 0) + u.length);
  const unitLoad = (u: Unit) => Math.max(...u.items.map((i) => (i.teacher_id ? load.get(i.teacher_id) ?? 0 : 0)));
  const ordered = [...units].sort((a, b) => b.length - a.length || Number(!!b.block) - Number(!!a.block) || unitLoad(b) - unitLoad(a) || a.class_id.localeCompare(b.class_id) || a.alloc.subject_id.localeCompare(b.alloc.subject_id));
  const lessonCols = s.columns.map((c, i) => (c.kind === "lesson" ? i + 1 : 0)).filter(Boolean);
  const lunchIdx = s.columns.findIndex((c) => c.kind === "lunch");
  const unplaced = new Map<string, Unplaced>();
  const make = (u: Unit, day: number, period: number, group: string | null) => u.items.map((i) => {
    const t = times[period - 1]!;
    return { class_id: u.class_id, subject_id: i.subject_id, teacher_id: i.teacher_id, room: u.alloc.room?.trim() || null, day, period, start_min: t.start, end_min: t.end, locked: false, block: u.block, double_group: group } satisfies TtSlot;
  });
  for (const u of ordered) {
    let best: { day: number; period: number; cost: number } | null = null;
    let teacherBlocked = 0, classFull = 0;
    for (let day = 1; day <= 5; day++) for (const period of lessonCols) {
      const periods = u.length === 2 ? [period, period + 1] : [period];
      if (u.length === 2 && (s.columns[period]?.kind !== "lesson")) continue; // consecutive columns, no break between
      const cands = periods.flatMap((p) => make(u, day, p, null));
      const clashes = cands.flatMap((c) => slotClashes(c, placed, busy, s));
      if (clashes.length) { if (clashes.some((c) => c.kind === "class" || c.kind === "not-teachable")) classFull++; else teacherBlocked++; continue; }
      const mine = placed.filter((x) => x.class_id === u.class_id && x.day === day);
      const sameToday = mine.filter((x) => x.subject_id === u.alloc.subject_id && (!u.block || x.block === u.block)).length;
      const adjacent = mine.some((x) => x.subject_id === u.alloc.subject_id && (x.period === period - 1 || x.period === periods[periods.length - 1]! + 1));
      const afternoon = lunchIdx >= 0 && period > lunchIdx;
      let cost = sameToday * 100 + (adjacent ? 60 : 0) + mine.length * 4 + lessonCols.indexOf(period);
      if (u.alloc.demanding && afternoon) cost += 25;
      if (u.alloc.preferred === "morning" && afternoon) cost += 30;
      if (u.alloc.preferred === "afternoon" && !afternoon) cost += 30;
      for (const i of u.items) if (i.teacher_id) cost += placed.filter((x) => x.teacher_id === i.teacher_id && x.day === day).length * 3;
      if (!best || cost < best.cost) best = { day, period, cost };
    }
    if (best) { const group = u.length === 2 ? uid() : null; placed.push(...(u.length === 2 ? [best.period, best.period + 1] : [best.period]).flatMap((p) => make(u, best!.day, p, group))); continue; }
    const key = `${u.class_id}:${u.block ?? u.alloc.subject_id}:${u.length}`;
    const prev = unplaced.get(key);
    const teacherIssue = teacherBlocked >= classFull;
    unplaced.set(key, prev ? { ...prev, missing: prev.missing + u.length } : {
      class_id: u.class_id, subject_ids: u.items.map((i) => i.subject_id), teacher_ids: u.items.map((i) => i.teacher_id!).filter(Boolean), missing: u.length, double: u.length === 2,
      reason: teacherIssue ? "The teacher is already booked (in this or another level) or unavailable in every free period of this class." : u.length === 2 ? "No two consecutive free periods remain for this double lesson." : "The class has no free teaching period left this week.",
      suggestion: teacherIssue ? "Assign another qualified teacher, reduce this teacher's load, or change their availability." : "Reduce weekly lessons, convert the double into singles, or add lesson periods.",
    });
  }
  return { slots: placed.slice(fixed.length), unplaced: [...problems, ...unplaced.values()] };
}

/** Lesson capacity per class per week versus allocated lessons, used to warn before generation. */
export function capacity(s: TtSettings) {
  let free = 0;
  for (let day = 1; day <= 5; day++) s.columns.forEach((_, i) => { if (teachable(s, day, i + 1)) free++; });
  const done = new Set<string>(); let needed = 0;
  for (const a of s.allocations) { const k = a.block ? `b:${a.block}` : a.subject_id; if (done.has(k)) continue; done.add(k); needed += a.lessons; }
  return { free, needed };
}

/** True when a teacher's registered subjects include this subject (by name or code, case-insensitive). */
export function teacherQualified(registered: string[] | null | undefined, subject: { name: string; code?: string | null }) {
  const want = [subject.name, subject.code ?? ""].map((x) => x.trim().toLowerCase()).filter(Boolean);
  return (registered ?? []).some((r) => want.includes(r.trim().toLowerCase()));
}

/** Subjects relevant to a grade: those listing the grade, or school-wide subjects with no grade list. */
export function subjectsForGrade<T extends { grades?: string[] | null }>(subjects: T[], grade: string) {
  const g = grade.trim().toLowerCase();
  return subjects.filter((x) => !x.grades?.length || x.grades.some((y) => y.trim().toLowerCase() === g));
}
