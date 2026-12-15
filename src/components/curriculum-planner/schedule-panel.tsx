import { useState } from "react";
import { CalendarPlus, Minus, Plus, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { SchemeContent } from "@/lib/curriculum-planner";
import {
  SPECIAL_ENTRY_TYPES,
  addGroupLesson,
  blocksTeaching,
  breakDayCounts,
  breakDetails,
  formatShort,
  scheduleChanges,
  expectedCompletion,
  formatDay,
  lessonGroups,
  removeGroupLesson,
  reschedule,
  specialBanner,
  specialEntries,
  type SchemeSpecialEntry,
  type SpecialEntryType,
} from "@/lib/scheme-calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { FieldBlock, SimpleSelect } from "./shared";
import { useSchoolTeachers, type ClGenerated } from "./shared-data";

export interface SchedulePanelProps {
  doc: Pick<ClGenerated, "school_id">;
  scheme: SchemeContent;
  onChange: (c: SchemeContent) => void;
}

/** Teacher, term dates, teaching time and breaks for a scheme. Any change to the calendar moves the remaining work forward in order. */
export function SchedulePanel({ doc, scheme, onChange }: SchedulePanelProps) {
  const { data: teachers = [] } = useSchoolTeachers(doc.school_id);
  const list = specialEntries(scheme);
  const teacher = teachers.find((t) => t.id === scheme.teacher_id);
  const setField = (
    key: "teacher_id" | "stream" | "term_start" | "teaching_days" | "lesson_minutes",
    value: string | number | undefined,
    reflow: boolean,
  ) => {
    const { [key]: _old, ...rest } = scheme;
    const next = (
      value === undefined || value === "" ? rest : { ...rest, [key]: value }
    ) as SchemeContent;
    onChange(reflow ? reschedule(next) : next);
  };
  const setEntries = (next: SchemeSpecialEntry[], reflow: boolean) => {
    const c = { ...scheme, special_entries: next };
    onChange(reflow ? reschedule(c) : c);
  };
  // Changes that move lessons wait here as a draft until the teacher has seen the preview and confirmed.
  const [drafts, setDrafts] = useState<Record<string, SchemeSpecialEntry>>({});
  const [pending, setPending] = useState<{
    title: string;
    next: SchemeContent;
    changes: ReturnType<typeof scheduleChanges>;
    counts: { days: number; teachingDays: number } | null;
    clear: string;
  } | null>(null);
  const dropDraft = (id: string) =>
    setDrafts((d) => {
      const { [id]: _gone, ...rest } = d;
      return rest;
    });
  const patch = (id: string, p: Partial<SchemeSpecialEntry>, reflow: boolean) => {
    if (reflow) {
      const base = drafts[id] ?? list.find((e) => e.id === id);
      if (base) setDrafts((d) => ({ ...d, [id]: { ...base, ...p } }));
      return;
    }
    if (drafts[id]) setDrafts((d) => ({ ...d, [id]: { ...d[id]!, ...p } }));
    setEntries(
      list.map((e) => (e.id === id ? { ...e, ...p } : e)),
      false,
    );
  };
  const propose = (
    entries: SchemeSpecialEntry[],
    title: string,
    clear: string,
    entry: SchemeSpecialEntry | null,
  ) => {
    const next = reschedule({ ...scheme, special_entries: entries });
    const changes = scheduleChanges(scheme, next);
    if (!changes.moves.length) {
      onChange(next);
      dropDraft(clear);
      toast.success("Calendar updated. No lessons needed to move.");
      return;
    }
    setPending({
      title,
      next,
      changes,
      counts: entry && blocksTeaching(entry) ? breakDayCounts(entry, scheme) : null,
      clear,
    });
  };
  const add = () =>
    setEntries(
      [
        ...list,
        {
          id: crypto.randomUUID(),
          week: Math.max(1, ...scheme.rows.map((r) => r.week)),
          after_lesson: 99,
          type: "half_term",
          title: "",
          description: "",
          counts_as_lesson: false,
        },
      ],
      false,
    );
  const int = (v: string, min: number, max: number) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  };

  const lastWeek = Math.max(0, ...scheme.rows.map((r) => r.week));
  const completion = expectedCompletion(scheme);
  const closing = list.find((e) => e.type === "closing" && e.start_date)?.start_date;
  const groups = lessonGroups(scheme.rows);
  const dated = !!scheme.term_start;
  const schoolCalendar = !!scheme.calendar_signature;
  const officialEntry = (entry: SchemeSpecialEntry) =>
    !!entry.school_event_id || entry.id.startsWith("school-term-");
  const timetableCapacity = scheme.daily_lesson_slots?.reduce(
    (total, item) => total + item.lessons,
    0,
  );

  return (
    <section className="space-y-4 rounded-xl border bg-card p-3">
      <div>
        <h3 className="font-semibold">Academic Calendar and Break Management</h3>
        <p className="text-xs text-muted-foreground">
          Set the teacher, term dates and breaks. When the calendar changes, lessons keep their
          order and wording; only their week numbers and dates are recalculated.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FieldBlock label="Teacher (from staff records)" htmlFor="sp-teacher">
          <SimpleSelect
            id="sp-teacher"
            value={scheme.teacher_id ?? "none"}
            onChange={(v) => setField("teacher_id", v === "none" ? undefined : v, false)}
            options={[
              { value: "none", label: "Not chosen" },
              ...teachers.map((t) => ({ value: t.id, label: `${t.first_name} ${t.last_name}` })),
            ]}
          />
        </FieldBlock>
        <FieldBlock label="TSC number" htmlFor="sp-tsc">
          <Input
            id="sp-tsc"
            readOnly
            value={teacher?.tsc_number ?? ""}
            placeholder={teacher ? "Not on the staff profile yet" : "Choose a teacher"}
          />
        </FieldBlock>
        <FieldBlock label="Stream (type No stream if none)" htmlFor="sp-stream">
          <Input
            id="sp-stream"
            maxLength={60}
            placeholder="e.g. East, or No stream"
            value={scheme.stream ?? ""}
            onChange={(e) => setField("stream", e.target.value, false)}
          />
        </FieldBlock>
        <FieldBlock label="Term opening date" htmlFor="sp-start">
          <Input
            id="sp-start"
            type="date"
            value={scheme.term_start ?? ""}
            readOnly={schoolCalendar}
            onChange={(e) => setField("term_start", e.target.value, true)}
          />
        </FieldBlock>
        <FieldBlock label="Weeks in the term" htmlFor="sp-weeks">
          <Input
            id="sp-weeks"
            type="number"
            min={1}
            max={20}
            value={scheme.weeks}
            readOnly={schoolCalendar}
            onChange={(e) => {
              const n = int(e.target.value, 1, 20);
              if (n) onChange({ ...scheme, weeks: n });
            }}
          />
        </FieldBlock>
        <FieldBlock label="Teaching days per week" htmlFor="sp-days">
          <Input
            id="sp-days"
            type="number"
            min={1}
            max={7}
            value={scheme.teaching_days ?? scheme.daily_lesson_slots?.length ?? 5}
            readOnly={schoolCalendar}
            onChange={(e) => {
              const n = int(e.target.value, 1, 7);
              if (n) setField("teaching_days", n, true);
            }}
          />
        </FieldBlock>
        <FieldBlock label="Lessons per week" htmlFor="sp-lpw">
          <Input
            id="sp-lpw"
            type="number"
            min={1}
            max={140}
            value={
              schoolCalendar
                ? (timetableCapacity ?? scheme.lessons_per_week)
                : scheme.lessons_per_week
            }
            readOnly={schoolCalendar}
            onChange={(e) => {
              const n = int(e.target.value, 1, 140);
              if (n) onChange(reschedule({ ...scheme, lessons_per_week: n }));
            }}
          />
        </FieldBlock>
        <FieldBlock label="Minutes per lesson" htmlFor="sp-min">
          <Input
            id="sp-min"
            type="number"
            min={10}
            max={180}
            value={scheme.lesson_minutes ?? ""}
            onChange={(e) =>
              setField("lesson_minutes", int(e.target.value, 10, 180) ?? undefined, false)
            }
          />
        </FieldBlock>
      </div>
      {!doc.school_id && (
        <p className="text-xs text-muted-foreground">
          This scheme is not linked to a school, so no registered teachers can be listed.
        </p>
      )}
      <p className="text-sm" aria-live="polite">
        <b>Expected completion:</b>{" "}
        {completion
          ? `${formatDay(completion)} (Week ${lastWeek})`
          : `Week ${lastWeek} — set the term opening date to see dates`}
        {scheme.rows.some((r) => r.schedule_status === "unscheduled") && (
          <span className="mt-1 block text-destructive">
            {scheme.rows.filter((r) => r.schedule_status === "unscheduled").length} lesson(s) do not
            fit the available teaching periods in this term. Their curriculum content is preserved;
            adjust the timetable/calendar or lesson allocation before approval.
          </span>
        )}
        {!schoolCalendar && lastWeek > scheme.weeks && (
          <span className="mt-1 block text-destructive">
            The work now runs to Week {lastWeek}, beyond the {scheme.weeks} weeks of the term. Add
            weeks or lessons per week, or reduce lessons below.
          </span>
        )}
        {closing && completion && completion > closing && (
          <span className="mt-1 block text-destructive">
            Some lessons fall after the closing date ({formatDay(closing)}).
          </span>
        )}
      </p>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">Breaks and calendar dates</h4>
          <Button variant="outline" size="sm" onClick={add}>
            <CalendarPlus className="mr-1 h-4 w-4" />
            Insert break
          </Button>
        </div>
        {!list.length && (
          <p className="text-xs text-muted-foreground">
            No breaks yet. Insert a half-term break, public holiday, examination period, opening or
            closing date.
          </p>
        )}
        {list.map((saved, n) => {
          const e = drafts[saved.id] ?? saved;
          const d = breakDetails(e, scheme.term_start);
          const counts = breakDayCounts(e, scheme);
          const label = specialBanner(e) || "Break";
          return (
            <div
              key={e.id}
              className="grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <FieldBlock label="Break type" htmlFor={`br${n}-type`}>
                <SimpleSelect
                  id={`br${n}-type`}
                  value={e.type}
                  disabled={officialEntry(e)}
                  options={SPECIAL_ENTRY_TYPES}
                  onChange={(v) =>
                    patch(
                      e.id,
                      {
                        type: v as SpecialEntryType,
                        counts_as_lesson: v === "assessment" ? e.counts_as_lesson : false,
                      },
                      true,
                    )
                  }
                />
              </FieldBlock>
              {dated ? (
                <>
                  <FieldBlock label="Starting date" htmlFor={`br${n}-start`}>
                    <Input
                      id={`br${n}-start`}
                      type="date"
                      min={scheme.term_start}
                      value={e.start_date ?? ""}
                      readOnly={officialEntry(e)}
                      onChange={(ev) =>
                        patch(
                          e.id,
                          {
                            start_date: ev.target.value || undefined,
                            ...(e.end_date && ev.target.value > e.end_date
                              ? { end_date: ev.target.value }
                              : {}),
                          },
                          true,
                        )
                      }
                    />
                  </FieldBlock>
                  <FieldBlock label="Ending date" htmlFor={`br${n}-end`}>
                    <Input
                      id={`br${n}-end`}
                      type="date"
                      min={e.start_date ?? scheme.term_start}
                      value={e.end_date ?? ""}
                      readOnly={officialEntry(e)}
                      onChange={(ev) =>
                        patch(e.id, { end_date: ev.target.value || undefined }, true)
                      }
                    />
                  </FieldBlock>
                </>
              ) : (
                <>
                  <FieldBlock label="Week" htmlFor={`br${n}-week`}>
                    <Input
                      id={`br${n}-week`}
                      type="number"
                      min={1}
                      value={e.week}
                      onChange={(ev) => {
                        const v = int(ev.target.value, 1, 60);
                        if (v) patch(e.id, { week: v, after_lesson: 0 }, true);
                      }}
                    />
                  </FieldBlock>
                  <FieldBlock label="Weeks without teaching" htmlFor={`br${n}-len`}>
                    <Input
                      id={`br${n}-len`}
                      type="number"
                      min={0}
                      max={12}
                      value={e.weeks_blocked ?? 0}
                      onChange={(ev) => {
                        const v = int(ev.target.value, 0, 12);
                        if (v !== null) patch(e.id, { weeks_blocked: v, after_lesson: 0 }, true);
                      }}
                    />
                  </FieldBlock>
                </>
              )}
              <div className="flex items-end justify-end">
                {!officialEntry(e) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      propose(
                        list.filter((x) => x.id !== e.id),
                        `Delete ${label}`,
                        e.id,
                        null,
                      )
                    }
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    Delete break
                  </Button>
                )}
              </div>
              <FieldBlock
                label={e.type === "other" ? "Name of the break" : "Name (optional)"}
                htmlFor={`br${n}-title`}
              >
                <Input
                  id={`br${n}-title`}
                  maxLength={200}
                  value={e.title}
                  readOnly={officialEntry(e)}
                  onChange={(ev) => patch(e.id, { title: ev.target.value }, false)}
                />
              </FieldBlock>
              <div className="sm:col-span-2 lg:col-span-3">
                <FieldBlock label="Description or remarks" htmlFor={`br${n}-desc`}>
                  <Textarea
                    id={`br${n}-desc`}
                    rows={1}
                    value={e.description}
                    readOnly={officialEntry(e)}
                    onChange={(ev) => patch(e.id, { description: ev.target.value }, false)}
                  />
                </FieldBlock>
              </div>
              {e.type === "assessment" && (
                <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
                  <Checkbox
                    id={`br${n}-count`}
                    checked={e.counts_as_lesson}
                    disabled={officialEntry(e)}
                    onCheckedChange={(v) => patch(e.id, { counts_as_lesson: v === true }, true)}
                  />
                  <Label htmlFor={`br${n}-count`}>Count this assessment as a teaching lesson</Label>
                </div>
              )}
              <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
                {label} · Week {d.weekLabel}
                {d.dates ? ` · ${d.dates}` : ""}
                {d.duration && !(blocksTeaching(e) && counts.days > 0) ? ` · ${d.duration}` : ""}
                {e.teaching_effect === "reduced_capacity"
                  ? ` · at most ${e.available_lessons_per_day ?? 0} lesson(s) per day`
                  : ""}
                {blocksTeaching(e) && e.teaching_effect !== "reduced_capacity" && counts.days > 0
                  ? ` · ${counts.days} day${counts.days === 1 ? "" : "s"}, ${counts.teachingDays} teaching day${counts.teachingDays === 1 ? "" : "s"} affected`
                  : ""}
                {!blocksTeaching(e)
                  ? " · marks a date; teaching continues"
                  : dated && !e.start_date
                    ? " · choose the dates to move lessons"
                    : e.teaching_effect !== "reduced_capacity"
                      ? " · no lessons are scheduled here"
                      : ""}
              </p>
              {drafts[saved.id] && (
                <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-4">
                  <span className="text-xs font-medium text-warning">Not applied yet.</span>
                  <Button
                    size="sm"
                    onClick={() =>
                      propose(
                        list.map((x) => (x.id === e.id ? e : x)),
                        label,
                        e.id,
                        e,
                      )
                    }
                  >
                    Preview changes
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => dropDraft(saved.id)}>
                    Discard
                  </Button>
                </div>
              )}
            </div>
          );
        })}
        {!dated && (
          <p className="text-xs text-muted-foreground">
            Set the term opening date to enter breaks by date, including single days inside a week.
          </p>
        )}
        {list.length > 0 && (
          <Button variant="ghost" size="sm" onClick={add}>
            <Plus className="mr-1 h-4 w-4" />
            Add another break
          </Button>
        )}
      </div>

      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-semibold">
          Lessons for each sub-strand ({scheme.rows.length} lessons)
        </summary>
        <p className="mt-2 text-xs text-muted-foreground">
          Give a sub-strand more or fewer lessons. A lesson can only be removed while it is empty,
          so written work is never lost.
        </p>
        <ul className="mt-2 divide-y">
          {groups.map((g) => (
            <li
              key={g.start}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm"
            >
              <span className="min-w-0 break-words">
                {g.sub_strand || "Untitled"}
                <span className="block text-xs text-muted-foreground">{g.strand}</span>
              </span>
              <span className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`Fewer lessons for ${g.sub_strand}`}
                  onClick={() => {
                    const rows = removeGroupLesson(scheme.rows, g);
                    if (!rows)
                      return void toast.error(
                        g.count < 2
                          ? "A sub-strand needs at least one lesson."
                          : "Its last lesson has content. Clear that lesson first if you want to remove it.",
                      );
                    onChange(reschedule({ ...scheme, rows }));
                  }}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-6 text-center font-semibold">{g.count}</span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`More lessons for ${g.sub_strand}`}
                  onClick={() =>
                    onChange(reschedule({ ...scheme, rows: addGroupLesson(scheme.rows, g) }))
                  }
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </details>

      <AlertDialog
        open={!!pending}
        onOpenChange={(o) => {
          if (!o) setPending(null);
        }}
      >
        <AlertDialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Preview: {pending?.title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                {pending?.counts && (
                  <p>
                    <b>Break length:</b> {pending.counts.days} day
                    {pending.counts.days === 1 ? "" : "s"} · <b>Teaching days affected:</b>{" "}
                    {pending.counts.teachingDays}
                  </p>
                )}
                <p>
                  <b>{pending?.changes.moves.length}</b> of {pending?.changes.lessons} lessons get a
                  new week or date. No lesson is removed or repeated, and the order of strands and
                  sub-strands stays the same.
                </p>
                <p>
                  <b>Expected completion:</b>{" "}
                  {pending?.changes.completionBefore
                    ? formatDay(pending.changes.completionBefore)
                    : `Week ${pending?.changes.lastWeekBefore}`}{" "}
                  →{" "}
                  {pending?.changes.completionAfter
                    ? formatDay(pending.changes.completionAfter)
                    : `Week ${pending?.changes.lastWeekAfter}`}{" "}
                  (Week {pending?.changes.lastWeekBefore} → Week {pending?.changes.lastWeekAfter})
                </p>
                <ul className="max-h-56 overflow-y-auto rounded-md border p-2 text-xs">
                  {pending?.changes.moves.map((m) => (
                    <li key={m.index} className="py-0.5">
                      Lesson {m.index + 1} · {scheme.rows[m.index]?.sub_strand || "Untitled"}: Week{" "}
                      {m.fromWeek}
                      {m.fromDate ? `, ${formatShort(m.fromDate)}` : ""} →{" "}
                      <b>
                        Week {m.toWeek}
                        {m.toDate ? `, ${formatShort(m.toDate)}` : ""}
                      </b>
                    </li>
                  ))}
                </ul>
                <p className="text-xs">
                  After you save the scheme, Records of Work move only lessons that are not yet
                  confirmed, and lesson plans not yet taught take the new dates. Completed work and
                  its dates are not changed.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!pending) return;
                onChange(pending.next);
                dropDraft(pending.clear);
                setPending(null);
                toast.success("Calendar updated. Save the scheme to keep the new dates.");
              }}
            >
              Confirm rescheduling
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
