
// Optional school-calendar entries for Schemes of Work.
// Pure helpers shared by the editor, print view and tests.

import type { SchemeContent, SchemeRow } from "./curriculum-planner";

export const SPECIAL_ENTRY_TYPES = [
  { value: "half_term", label: "Half-term break", banner: "HALF-TERM BREAK" },
  { value: "mid_term", label: "Mid-term break", banner: "MID-TERM BREAK" },
  { value: "closing", label: "Closing date", banner: "SCHOOL CLOSING" },
  { value: "opening", label: "Opening date", banner: "SCHOOL OPENING" },
  { value: "school_holiday", label: "School holidays", banner: "SCHOOL HOLIDAY" },
  { value: "public_holiday", label: "Public holiday", banner: "PUBLIC HOLIDAY" },
  {
    value: "assessment",
    label: "Assessment or examination period",
    banner: "ASSESSMENT / EXAMINATION PERIOD",
  },
  { value: "sports_day", label: "Sports day", banner: "SPORTS DAY" },
  { value: "school_event", label: "Custom school event", banner: "SCHOOL EVENT" },
  { value: "other", label: "Other (specify)", banner: "" },
] as const;

export type SpecialEntryType = (typeof SPECIAL_ENTRY_TYPES)[number]["value"];

export interface SchemeSpecialEntry {
  id: string;
  week: number;
  after_lesson: number;
  type: SpecialEntryType;
  title: string;
  description: string;
  counts_as_lesson: boolean;
  start_date?: string | undefined;
  end_date?: string | undefined;
  school_event_id?: string | undefined;
  teaching_effect?: "full_closure" | "reduced_capacity" | "no_block" | undefined;
  available_lessons_per_day?: number | undefined;
  duration_value?: number | undefined;
  duration_unit?: "days" | "weeks" | undefined;
  weeks_blocked?: number | undefined;
}

export type SchemeTimelineItem =
  | { kind: "lesson"; row: SchemeRow; index: number }
  | { kind: "special"; entry: SchemeSpecialEntry };

export function specialEntries(c: {
  special_entries?: SchemeSpecialEntry[];
}): SchemeSpecialEntry[] {
  return Array.isArray(c.special_entries) ? c.special_entries : [];
}

export function specialBanner(e: SchemeSpecialEntry): string {
  const t = e.title.trim();
  if (e.type === "other") return (t || "School calendar entry").toUpperCase();
  return t
    ? t.toUpperCase()
    : (SPECIAL_ENTRY_TYPES.find((x) => x.value === e.type)?.banner ?? "");
}

export function countsAsLesson(e: SchemeSpecialEntry): boolean {
  return e.type === "assessment" && e.counts_as_lesson === true;
}

export function buildSchemeTimeline(
  c: Pick<SchemeContent, "rows"> & { special_entries?: SchemeSpecialEntry[] },
): SchemeTimelineItem[] {
  const specials = specialEntries(c);
  const weeks = [
    ...new Set([
      ...c.rows.map((r) => r.week),
      ...specials.map((s) => s.week),
    ]),
  ].sort((a, b) => a - b);

  const out: SchemeTimelineItem[] = [];

  for (const w of weeks) {
    const lessons = c.rows
      .map((row, index) => ({ row, index }))
      .filter((x) => x.row.week === w);

    const ws = specials.filter((s) => s.week === w);

    const place = (pos: number) =>
      ws
        .filter(
          (s) => Math.min(Math.max(0, s.after_lesson), lessons.length) === pos,
        )
        .forEach((entry) => out.push({ kind: "special", entry }));

    place(0);

    lessons.forEach((l, i) => {
      out.push({ kind: "lesson", ...l });
      place(i + 1);
    });
  }

  return out;
}

export interface SchemeSummary {
  lessonsPlanned: number;
  teachingWeeks: number;
  calendarEntries: number;
  nonTeachingWeeks: number;
  unscheduledLessons: number;
}

export function schemeSummary(
  c: Pick<SchemeContent, "rows"> & { special_entries?: SchemeSpecialEntry[] },
): SchemeSummary {
  const specials = specialEntries(c);

  const lessonWeeks = new Set(
    c.rows
      .filter((r) => r.schedule_status !== "unscheduled")
      .map((r) => r.week),
  );

  const assessed = specials.filter(countsAsLesson);
  assessed.forEach((s) => lessonWeeks.add(s.week));

  const specialOnly = new Set<number>();

  specials.forEach((s) => {
    for (let w = s.week; w < s.week + Math.max(1, blockedWeeks(s)); w++) {
      if (!lessonWeeks.has(w)) specialOnly.add(w);
    }
  });

  return {
    lessonsPlanned: c.rows.length + assessed.length,
    teachingWeeks: lessonWeeks.size,
    calendarEntries: specials.length,
    nonTeachingWeeks: specialOnly.size,
    unscheduledLessons: c.rows.filter(
      (r) => r.schedule_status === "unscheduled",
    ).length,
  };
}

// ---- Breaks that push teaching work forward ----

export function blockedWeeks(
  e: Pick<SchemeSpecialEntry, "weeks_blocked">,
): number {
  const n = Math.floor(e.weeks_blocked ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const DAY = 86_400_000;

const parseDay = (iso?: string) =>
  iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? Date.parse(`${iso}T00:00:00Z`)
    : NaN;

export function addDays(iso: string, days: number): string {
  const t = parseDay(iso);
  return Number.isNaN(t)
    ? ""
    : new Date(t + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(start?: string, end?: string): number {
  const a = parseDay(start);
  const b = parseDay(end);

  return Number.isNaN(a) || Number.isNaN(b) || b < a
    ? 0
    : Math.round((b - a) / DAY) + 1;
}

export function weeksForDuration(
  value: number,
  unit: "days" | "weeks",
): number {
  if (!(value > 0)) return 0;
  if (unit === "weeks") return Math.max(1, Math.round(value));
  return value >= 5 ? Math.max(1, Math.round(value / 7)) : 0;
}

export function weekDates(
  termStart: string | undefined,
  week: number,
): { start: string; end: string } | null {
  if (!termStart || Number.isNaN(parseDay(termStart))) return null;

  const start = addDays(termStart, (week - 1) * 7);

  return {
    start,
    end: addDays(start, 4),
  };
}

export function weekOfDate(
  termStart: string | undefined,
  date: string | undefined,
): number | null {
  const a = parseDay(termStart);
  const b = parseDay(date);

  return Number.isNaN(a) || Number.isNaN(b) || b < a
    ? null
    : Math.floor((b - a) / DAY / 7) + 1;
}

export function formatDay(iso?: string): string {
  const t = parseDay(iso);

  return Number.isNaN(t)
    ? ""
    : new Date(t).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
}

export function formatRange(start?: string, end?: string): string {
  const a = formatDay(start);
  const b = formatDay(end);

  return a && b && a !== b ? `${a} – ${b}` : a || b;
}

export function breakDetails(
  e: SchemeSpecialEntry,
  termStart?: string,
): { weekLabel: string; dates: string; duration: string } {
  const n = blockedWeeks(e);
  const first =
    termStart && e.start_date
      ? weekOfDate(termStart, e.start_date)
      : null;

  const last = first
    ? weekOfDate(termStart, breakEnd(e)) ?? first
    : null;

  const weekLabel =
    first && last
      ? last > first
        ? `${first}–${last}`
        : String(first)
      : n > 1
        ? `${e.week}–${e.week + n - 1}`
        : String(e.week);

  const derived = n ? weekDates(termStart, e.week) : null;
  const start = e.start_date || derived?.start;

  const end =
    e.end_date ||
    (e.start_date
      ? undefined
      : derived
        ? addDays(derived.start, (n - 1) * 7 + 4)
        : undefined);

  const v =
    e.duration_value && e.duration_value > 0
      ? e.duration_value
      : n || daysBetween(e.start_date, e.end_date || e.start_date);

  const unit =
    e.duration_value && e.duration_unit
      ? e.duration_unit
      : n
        ? "weeks"
        : "days";

  const duration = v
    ? `${v} ${
        unit === "weeks"
          ? v === 1
            ? "week"
            : "weeks"
          : v === 1
            ? "day"
            : "days"
      }`
    : "";

  return {
    weekLabel,
    dates: formatRange(start, end),
    duration,
  };
}

type Schedule<R extends { week: number }> = {
  rows: R[];
  special_entries?: SchemeSpecialEntry[];
};

function shiftFrom<T extends Schedule<{ week: number }>>(
  c: T,
  fromWeek: number,
  by: number,
): T {
  return {
    ...c,
    rows: c.rows.map((r) =>
      r.week >= fromWeek ? { ...r, week: r.week + by } : r,
    ),
    special_entries: specialEntries(c).map((e) =>
      e.week >= fromWeek ? { ...e, week: e.week + by } : e,
    ),
  };
}

export function removeBreak<T extends Schedule<{ week: number }>>(
  c: T,
  id: string,
): T {
  const entry = specialEntries(c).find((e) => e.id === id);
  if (!entry) return c;

  const n = blockedWeeks(entry);

  const without = {
    ...c,
    special_entries: specialEntries(c).filter((e) => e.id !== id),
  };

  return n ? shiftFrom(without, entry.week + n, -n) : without;
}

export function insertBreak<T extends Schedule<{ week: number }>>(
  c: T,
  entry: SchemeSpecialEntry,
): T {
  const clash = specialEntries(c).find(
    (x) =>
      blockedWeeks(x) > 0 &&
      entry.week > x.week &&
      entry.week < x.week + blockedWeeks(x),
  );

  if (clash) {
    throw new Error(
      `Week ${entry.week} is already inside “${
        specialBanner(clash) || "another break"
      }”. Choose a different week or edit that break.`,
    );
  }

  const n = blockedWeeks(entry);
  const shifted = n ? shiftFrom(c, entry.week, n) : c;

  return {
    ...shifted,
    special_entries: [
      ...specialEntries(shifted),
      n
        ? { ...entry, after_lesson: 0, counts_as_lesson: false }
        : entry,
    ],
  };
}

export function upsertBreak<T extends Schedule<{ week: number }>>(
  c: T,
  entry: SchemeSpecialEntry,
): T {
  return insertBreak(removeBreak(c, entry.id), entry);
}

export function weekMoves(
  before: { week: number; lesson: number }[],
  after: { week: number; lesson: number }[],
): Map<string, { week: number; lesson: number }> {
  const moves = new Map<string, { week: number; lesson: number }>();

  if (before.length !== after.length) return moves;

  before.forEach((b, i) => {
    const a = after[i]!;

    if (a.week !== b.week || a.lesson !== b.lesson) {
      moves.set(`${b.week}:${b.lesson}`, {
        week: a.week,
        lesson: a.lesson,
      });
    }
  });

  return moves;
}

// ---- Date-aware rescheduling ----

export interface ScheduleInput {
  rows: {
    week: number;
    lesson?: number;
    schedule_status?: "scheduled" | "unscheduled";
  }[];
  special_entries?: SchemeSpecialEntry[];
  term_start?: string | undefined;
  term_end?: string | undefined;
  teaching_days?: number | undefined;
  lessons_per_week?: number | undefined;
  daily_lesson_slots?: { day: number; lessons: number }[] | undefined;
}

export function blocksTeaching(e: SchemeSpecialEntry): boolean {
  if (e.teaching_effect) {
    return (
      e.teaching_effect === "full_closure" ||
      e.teaching_effect === "reduced_capacity"
    );
  }

  return (
    e.type !== "opening" &&
    e.type !== "closing" &&
    !countsAsLesson(e)
  );
}

export function teachingDayCount(
  c: Pick<ScheduleInput, "teaching_days">,
): number {
  const n = Math.floor(c.teaching_days ?? 5);
  return n >= 1 && n <= 7 ? n : 5;
}

const breakEnd = (e: SchemeSpecialEntry) =>
  e.end_date && e.start_date && e.end_date >= e.start_date
    ? e.end_date
    : e.start_date;

export interface TeachingSlot {
  date: string;
  week: number;
  lesson: number;
}

const isoWeekday = (iso: string) => {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
};

function configuredDailySlots(c: ScheduleInput): Map<number, number> {
  if (c.daily_lesson_slots?.length) {
    const daily = new Map<number, number>();

    for (const { day, lessons } of c.daily_lesson_slots) {
      const capacity = Math.max(0, Math.floor(lessons));

      daily.set(
        day,
        daily.has(day)
          ? Math.min(daily.get(day)!, capacity)
          : capacity,
      );
    }

    return daily;
  }

  const days = teachingDayCount(c);
  const lpw = Math.max(1, Math.floor(c.lessons_per_week ?? 1));

  return new Map(
    Array.from({ length: days }, (_, i) => [
      i + 1,
      Math.ceil(lpw / days),
    ]),
  );
}

function eventCapacity(
  entry: SchemeSpecialEntry,
  capacity: number,
): number {
  if (entry.teaching_effect === "full_closure") return 0;

  if (entry.teaching_effect === "reduced_capacity") {
    const limit = entry.available_lessons_per_day;

    return typeof limit === "number" &&
      Number.isInteger(limit) &&
      limit >= 0
      ? Math.min(capacity, limit)
      : 0;
  }

  if (entry.teaching_effect === "no_block") return capacity;

  return blocksTeaching(entry) ? 0 : capacity;
}

export function availableTeachingSlots(
  c: ScheduleInput,
): TeachingSlot[] {
  if (
    !c.term_start ||
    !c.term_end ||
    c.term_end < c.term_start ||
    Number.isNaN(parseDay(c.term_start)) ||
    Number.isNaN(parseDay(c.term_end))
  ) {
    return [];
  }

  const daily = configuredDailySlots(c);
  const events = specialEntries(c).filter((e) => e.start_date);
  const perWeek = new Map<number, number>();
  const out: TeachingSlot[] = [];

  const totalDays = daysBetween(c.term_start, c.term_end);

  for (let offset = 0; offset < totalDays; offset++) {
    const date = addDays(c.term_start, offset);
    const day = isoWeekday(date);

    let capacity = daily.get(day) ?? 0;

    if (!capacity) continue;

    for (const event of events) {
      if (
        date >= event.start_date! &&
        date <= (breakEnd(event) ?? event.start_date!)
      ) {
        capacity = Math.min(
          capacity,
          eventCapacity(event, capacity),
        );

        if (!capacity) break;
      }
    }

    const week = Math.floor(offset / 7) + 1;

    for (let i = 0; i < capacity; i++) {
      const lesson = (perWeek.get(week) ?? 0) + 1;

      perWeek.set(week, lesson);
      out.push({ date, week, lesson });
    }
  }

  return out;
}

export function teachingDates(
  c: ScheduleInput,
  week: number,
): string[] {
  if (c.term_end && c.daily_lesson_slots?.length) {
    return [
      ...new Set(
        availableTeachingSlots(c)
          .filter((s) => s.week === week)
          .map((s) => s.date),
      ),
    ];
  }

  if (!c.term_start || Number.isNaN(parseDay(c.term_start))) {
    return [];
  }

  const breaks = specialEntries(c).filter(
    (e) => blocksTeaching(e) && e.start_date,
  );

  const out: string[] = [];

  for (let d = 0; d < teachingDayCount(c); d++) {
    const date = addDays(
      c.term_start,
      (week - 1) * 7 + d,
    );

    if (
      !breaks.some(
        (e) =>
          date >= e.start_date! &&
          date <= breakEnd(e)!,
      )
    ) {
      out.push(date);
    }
  }

  return out;
}

export function weekCapacity(
  c: ScheduleInput,
  week: number,
): number {
  if (c.term_end && c.daily_lesson_slots?.length) {
    return availableTeachingSlots(c).filter(
      (s) => s.week === week,
    ).length;
  }

  const lpw = Math.max(
    1,
    Math.floor(c.lessons_per_week ?? 1),
  );

  const dated = !!c.term_start;

  if (
    specialEntries(c).some(
      (e) =>
        blocksTeaching(e) &&
        !(dated && e.start_date) &&
        week >= e.week &&
        week < e.week + blockedWeeks(e),
    )
  ) {
    return 0;
  }

  if (!dated) return lpw;

  const days = teachingDayCount(c);
  const free = teachingDates(c, week).length;

  return free === days
    ? lpw
    : free === 0
      ? 0
      : Math.max(1, Math.round((lpw * free) / days));
}

export function scheduledDates(c: ScheduleInput): string[] {
  if (c.term_end && c.daily_lesson_slots?.length) {
    const dates = new Map(
      availableTeachingSlots(c).map((slot) => [
        `${slot.week}:${slot.lesson}`,
        slot.date,
      ]),
    );

    return c.rows.map((r) =>
      r.schedule_status === "unscheduled"
        ? ""
        : dates.get(`${r.week}:${r.lesson}`) ?? "",
    );
  }

  const perWeek = new Map<number, number>();

  c.rows.forEach((r) => {
    if (r.schedule_status !== "unscheduled") {
      perWeek.set(
        r.week,
        (perWeek.get(r.week) ?? 0) + 1,
      );
    }
  });

  const seen = new Map<number, number>();

  return c.rows.map((r) => {
    if (r.schedule_status === "unscheduled") return "";

    const pos = seen.get(r.week) ?? 0;
    seen.set(r.week, pos + 1);

    const dates = teachingDates(c, r.week);

    return dates.length
      ? dates[
          Math.min(
            dates.length - 1,
            Math.floor(
              (pos * dates.length) /
                (perWeek.get(r.week) ?? 1),
            ),
          )
        ]!
      : "";
  });
}

export function expectedCompletion(c: ScheduleInput): string {
  return scheduledDates(c).filter(Boolean).pop() ?? "";
}

/**
 * Lessons are assigned in their original order.
 * Date-based schedules stop at the official closing date.
 * Week-based schedules stop at the configured number of term weeks.
 * Lessons that cannot fit are retained and marked unscheduled.
 */
export type LessonSchedule = Omit<ScheduleInput, "rows"> & {
  rows: {
    week: number;
    lesson: number;
    schedule_status?: "scheduled" | "unscheduled";
  }[];
};

export function reschedule<
  T extends LessonSchedule & { weeks?: number },
>(c: T): T {
  // Date-aware scheduling: use only actual teaching slots inside the term.
  if (
    c.term_start &&
    c.term_end &&
    c.daily_lesson_slots?.length
  ) {
    const slots = availableTeachingSlots(c);

    const finalWeek = Math.max(
      1,
      Math.ceil(daysBetween(c.term_start, c.term_end) / 7),
    );

    const finalWeekUsed = slots.filter(
      (s) => s.week === finalWeek,
    ).length;

    const rows = c.rows.map((r, i) => {
      const slot = slots[i];

      if (slot) {
        return {
          ...r,
          week: slot.week,
          lesson: slot.lesson,
          schedule_status: "scheduled" as const,
        };
      }

      return {
        ...r,
        week: finalWeek,
        lesson: finalWeekUsed + i - slots.length + 1,
        schedule_status: "unscheduled" as const,
      };
    });

    const next = { ...c, rows };
    const dates = scheduledDates(next);

    const special_entries = specialEntries(c).map((e) => {
      const first =
        c.term_start && e.start_date
          ? weekOfDate(c.term_start, e.start_date)
          : null;

      if (!first) return e;

      const before = rows.filter(
        (r, i) =>
          r.schedule_status !== "unscheduled" &&
          r.week === first &&
          dates[i]! < e.start_date!,
      ).length;

      return {
        ...e,
        week: first,
        after_lesson: before,
      };
    });

    return {
      ...next,
      ...(c.special_entries || special_entries.length
        ? { special_entries }
        : {}),
    } as T;
  }

  // Week-based scheduling: never exceed the term's configured weeks.
  const maxWeeks = Math.max(
    1,
    Math.floor(c.weeks ?? 13),
  );

  const rows: T["rows"] = [];

  let week = 1;
  let used = 0;

  for (const row of c.rows) {
    let assigned = false;

    while (week <= maxWeeks) {
      const capacity = weekCapacity(c, week);

      if (used < capacity) {
        rows.push({
          ...row,
          week,
          lesson: used + 1,
          schedule_status: "scheduled",
        });

        used++;
        assigned = true;
        break;
      }

      week++;
      used = 0;
    }

    if (!assigned) {
      rows.push({
        ...row,
        week: maxWeeks,
        lesson: 0,
        schedule_status: "unscheduled",
      });
    }
  }

  const next = { ...c, rows };
  const dates = scheduledDates(next);

  const special_entries = specialEntries(c).map((e) => {
    const first =
      c.term_start && e.start_date
        ? weekOfDate(c.term_start, e.start_date)
        : null;

    if (!first) return e;

    const last =
      weekOfDate(c.term_start, breakEnd(e)) ?? first;

    let full = 0;

    if (blocksTeaching(e)) {
      for (let w = first; w <= last; w++) {
        const all = Array.from(
          { length: teachingDayCount(c) },
          (_, d) =>
            addDays(
              c.term_start!,
              (w - 1) * 7 + d,
            ),
        );

        if (
          all.every(
            (d) =>
              d >= e.start_date! &&
              d <= breakEnd(e)!,
          )
        ) {
          full++;
        }
      }
    }

    const before = rows.filter(
      (r, i) =>
        r.schedule_status !== "unscheduled" &&
        r.week === first &&
        dates[i]! < e.start_date!,
    ).length;

    return {
      ...e,
      week: first,
      after_lesson: before,
      weeks_blocked: full,
    };
  });

  return {
    ...next,
    ...(c.special_entries || special_entries.length
      ? { special_entries }
      : {}),
  } as T;
}

export function movedLessonPlan(
  plan: {
    week: number | null;
    lesson: number | null;
    date: string;
  },
  before: LessonSchedule,
  after: LessonSchedule,
  today: string,
): { week: number; lesson: number; date: string } | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(plan.date);

  if (iso && plan.date < today) return null;
  if (before.rows.length !== after.rows.length) return null;

  const i = before.rows.findIndex(
    (r) =>
      r.week === plan.week &&
      r.lesson === plan.lesson,
  );

  const row = after.rows[i];

  if (!row || row.schedule_status === "unscheduled") {
    return null;
  }

  const was = scheduledDates(before)[i] ?? "";
  const now = scheduledDates(after)[i] ?? "";

  const date =
    now && (!plan.date || (iso && was !== now))
      ? now
      : plan.date;

  return row.week === plan.week &&
    row.lesson === plan.lesson &&
    date === plan.date
    ? null
    : {
        week: row.week,
        lesson: row.lesson,
        date,
      };
}

// ---- Lessons allocated to each sub-strand ----

export interface LessonGroup {
  start: number;
  count: number;
  strand: string;
  sub_strand: string;
}

export function lessonGroups(
  rows: { strand: string; sub_strand: string }[],
): LessonGroup[] {
  const out: LessonGroup[] = [];

  rows.forEach((r, i) => {
    const last = out[out.length - 1];

    if (
      last &&
      last.strand === r.strand &&
      last.sub_strand === r.sub_strand
    ) {
      last.count++;
    } else {
      out.push({
        start: i,
        count: 1,
        strand: r.strand,
        sub_strand: r.sub_strand,
      });
    }
  });

  return out;
}

const TEXT_FIELDS = [
  "specific_outcomes",
  "learning_experiences",
  "key_inquiry_questions",
  "resources",
  "assessment_methods",
  "remarks",
] as const;

export function addGroupLesson(
  rows: SchemeRow[],
  g: LessonGroup,
): SchemeRow[] {
  const at = g.start + g.count;

  const blank: SchemeRow = {
    week: rows[at - 1]?.week ?? 1,
    lesson: 0,
    strand: g.strand,
    sub_strand: g.sub_strand,
    specific_outcomes: "",
    learning_experiences: "",
    key_inquiry_questions: "",
    resources: "",
    assessment_methods: "",
    remarks: "",
  };

  return [
    ...rows.slice(0, at),
    blank,
    ...rows.slice(at),
  ];
}

export function removeGroupLesson(
  rows: SchemeRow[],
  g: LessonGroup,
): SchemeRow[] | null {
  const at = g.start + g.count - 1;
  const row = rows[at];

  if (
    !row ||
    g.count < 2 ||
    TEXT_FIELDS.some((k) => row[k]?.trim())
  ) {
    return null;
  }

  return rows.filter((_, i) => i !== at);
}

export function formatShort(iso?: string): string {
  const t = parseDay(iso);

  return Number.isNaN(t)
    ? ""
    : new Date(t).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      });
}

export function breakDayCounts(
  e: SchemeSpecialEntry,
  c: Pick<ScheduleInput, "term_start" | "teaching_days">,
): { days: number; teachingDays: number } {
  const perWeek = teachingDayCount(c);

  if (!(c.term_start && e.start_date)) {
    const w = blockedWeeks(e);

    return {
      days: w * 7,
      teachingDays: w * perWeek,
    };
  }

  const days = daysBetween(e.start_date, breakEnd(e));
  let teachingDays = 0;

  for (let i = 0; i < days; i++) {
    const offset =
      daysBetween(
        c.term_start,
        addDays(e.start_date, i),
      ) - 1;

    if (offset >= 0 && offset % 7 < perWeek) {
      teachingDays++;
    }
  }

  return { days, teachingDays };
}

export interface LessonMove {
  index: number;
  fromWeek: number;
  fromLesson: number;
  fromDate: string;
  toWeek: number;
  toLesson: number;
  toDate: string;
}

export function scheduleChanges(
  before: LessonSchedule,
  after: LessonSchedule,
) {
  const a = scheduledDates(before);
  const b = scheduledDates(after);

  const moves: LessonMove[] = [];

  after.rows.forEach((r, index) => {
    const old = before.rows[index];

    if (!old) return;

    if (
      old.week !== r.week ||
      old.lesson !== r.lesson ||
      (a[index] ?? "") !== (b[index] ?? "")
    ) {
      moves.push({
        index,
        fromWeek: old.week,
        fromLesson: old.lesson,
        fromDate: a[index] ?? "",
        toWeek: r.week,
        toLesson: r.lesson,
        toDate: b[index] ?? "",
      });
    }
  });

  return {
    moves,
    lessons: after.rows.length,
    lastWeekBefore: Math.max(
      0,
      ...before.rows
        .filter((r) => r.schedule_status !== "unscheduled")
        .map((r) => r.week),
    ),
    lastWeekAfter: Math.max(
      0,
      ...after.rows
        .filter((r) => r.schedule_status !== "unscheduled")
        .map((r) => r.week),
    ),
    completionBefore: a.filter(Boolean).pop() ?? "",
    completionAfter: b.filter(Boolean).pop() ?? "",
  };
}
