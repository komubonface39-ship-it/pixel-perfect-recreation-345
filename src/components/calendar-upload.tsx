import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { readSchoolDocument } from "@/lib/doc-extract.functions";
import { UPLOAD_ACCEPT, readUpload } from "@/lib/doc-read";
import { GRADES } from "@/lib/grades";
import {
  calendarEventIssues,
  calendarEventPatch,
  cleanDate,
  normalizeGrades,
  planSubjects,
  termIssues,
  termPatch,
  type CalendarEventDraft,
  type SavedCalendarEvent,
  type SavedSubject,
  type SavedTerm,
  type SubjectDraft,
  type TermDraft,
} from "@/lib/calendar-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type TermRow = TermDraft & { include: boolean };
type SubjectRow = SubjectDraft & { include: boolean };
const DATE_FIELDS = [
  ["start_date", "Opens"],
  ["end_date", "Closes"],
  ["half_term_start", "Half-term starts"],
  ["half_term_end", "Half-term ends"],
] as const;

export interface CalendarUploadProps {
  schoolId: string;
  terms: (SavedTerm & { id: string })[];
  events: SavedCalendarEvent[];
  subjects: SavedSubject[];
}
type EventRow = CalendarEventDraft & { key: string; include: boolean };

/** Upload the year's calendar and subject list, correct it on screen, then publish it to the school's existing terms and learning areas. */
export function CalendarUpload({
  schoolId,
  terms: saved,
  events: savedEvents,
  subjects: savedSubjects,
}: CalendarUploadProps) {
  const qc = useQueryClient();
  const read = useServerFn(readSchoolDocument);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [year, setYear] = useState("");
  const [terms, setTerms] = useState<TermRow[] | null>(null);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [notes, setNotes] = useState<string[]>([]);

  async function handle(file: File | undefined) {
    if (!file) return;
    setBusy("Reading the document…");
    try {
      const content = await readUpload(file);
      const r = await read({
        data: {
          schoolId,
          kind: "calendar",
          ...(content.kind === "file"
            ? { file: { base64: content.base64, mime: content.mime, name: content.name } }
            : { text: content.text.slice(0, 200_000) }),
        },
      });
      if (!r.ok) throw new Error(r.error);
      if (r.kind !== "calendar") throw new Error("The document could not be read.");
      const found = r.data.terms.filter((t) => t.term >= 1 && t.term <= 3);
      const firstDate = found.map((t) => cleanDate(t.opens)).find(Boolean);
      const importedYear = /^\d{4}$/.test(r.data.year.trim())
        ? r.data.year.trim()
        : (firstDate?.slice(0, 4) ?? String(new Date().getFullYear()));
      const yearNumber = Number(importedYear);
      setYear(importedYear);
      setTerms(
        [1, 2, 3].map((n) => {
          const t = found.find((x) => x.term === n);
          return {
            term: n,
            include: !!t,
            start_date: cleanDate(t?.opens),
            end_date: cleanDate(t?.closes),
            half_term_start: cleanDate(t?.half_term_start),
            half_term_end: cleanDate(t?.half_term_end),
          };
        }),
      );
      setSubjects(
        r.data.subjects
          .filter((s) => s.name.trim())
          .map((s) => ({
            name: s.name.trim(),
            code: s.code.trim(),
            grades: normalizeGrades(s.grades),
            include: true,
          })),
      );
      const existing = savedEvents
        .filter((e) => e.academic_year === yearNumber)
        .map((e) => ({
          ...e,
          event_type: e.event_type as CalendarEventDraft["event_type"],
          teaching_effect: ["full_closure", "reduced_capacity", "no_block"].includes(
            e.teaching_effect,
          )
            ? (e.teaching_effect as CalendarEventDraft["teaching_effect"])
            : "unspecified",
          key: e.id ?? crypto.randomUUID(),
          include: true,
        }));
      const imported = r.data.events.map((e, i) => ({
        id: crypto.randomUUID(),
        academic_year: yearNumber,
        event_type: e.event_type,
        title: e.title.trim(),
        description: e.description.trim(),
        shared_with_planner: false,
        start_date: cleanDate(e.start_date),
        end_date: cleanDate(e.end_date),
        teaching_effect: e.suggested_teaching_effect,
        available_lessons_per_day: e.available_lessons_per_day,
        key: `import-${i}-${crypto.randomUUID()}`,
        include: true,
      }));
      const fingerprints = new Set(
        existing.map(
          (e) => `${e.event_type}|${e.title.toLowerCase()}|${e.start_date}|${e.end_date}`,
        ),
      );
      setEvents([
        ...existing,
        ...imported.filter(
          (e) =>
            !fingerprints.has(
              `${e.event_type}|${e.title.toLowerCase()}|${e.start_date}|${e.end_date}`,
            ),
        ),
      ]);
      setNotes(r.data.notes);
      if (!found.length && !r.data.subjects.length)
        toast.warning("No terms or subjects were recognised. You can still type them in below.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The document could not be read.");
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }
  const y = Number(year);
  const included = terms?.filter((t) => t.include) ?? [];
  const issues = (t: TermRow) =>
    Number.isInteger(y) && y > 2000
      ? termIssues(y, t, included, saved)
      : ["Enter the academic year"];
  const plan = planSubjects(
    subjects.filter((s) => s.include),
    savedSubjects,
  );
  const includedEvents = events.filter((e) => e.include);
  const blocking =
    included.some((t) =>
      issues(t).some((i) => !i.startsWith("Already saved") && !i.startsWith("A date is not in")),
    ) || includedEvents.some((e) => calendarEventIssues(e).length > 0);
  const setTerm = (n: number, patch: Partial<TermRow>) =>
    setTerms((ts) => ts?.map((t) => (t.term === n ? { ...t, ...patch } : t)) ?? null);
  const setSubject = (i: number, patch: Partial<SubjectRow>) =>
    setSubjects((ss) => ss.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const patchEvent = (key: string, patch: Partial<EventRow>) =>
    setEvents((rows) => rows.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  const addEvent = () =>
    setEvents((rows) => [
      ...rows,
      {
        id: crypto.randomUUID(),
        academic_year: y,
        event_type: "other",
        title: "",
        description: "",
        shared_with_planner: false,
        start_date: "",
        end_date: "",
        teaching_effect: "unspecified",
        available_lessons_per_day: null,
        key: crypto.randomUUID(),
        include: true,
      },
    ]);

  async function publish() {
    if (!terms || blocking || !(y > 2000)) return;
    const replaced = included.filter((t) =>
      issues(t).some((i) => i.startsWith("Already saved")),
    ).length;
    if (
      !window.confirm(
        `Publish ${included.length} term(s) for ${y}${replaced ? ` (${replaced} with changed dates)` : ""}, ${includedEvents.length} calendar event(s), ${plan.insert.length} new learning area(s) and ${plan.update.length} with added grades? Existing records that use these terms and subjects are kept.`,
      )
    )
      return;
    setBusy("Publishing…");
    let publishingStep = "academic terms";
    try {
      for (const t of included) {
        publishingStep = `Term ${t.term}`;
        const r = await supabase
          .from("academic_terms")
          .upsert(
            { school_id: schoolId, year: y, term: t.term, ...termPatch(t) },
            { onConflict: "school_id,year,term" },
          )
          .select("id")
          .single();
        if (r.error) throw new Error(`Term ${t.term}: ${r.error.message}`);
        if (!r.data) throw new Error(`Term ${t.term} was not saved for this school.`);
      }
      publishingStep = "calendar events";
      for (const event of includedEvents) {
        if (!event.id)
          throw new Error(
            `Calendar event “${event.title}” is missing its stable ID. Reopen the calendar review and retry.`,
          );
        const patch = {
          id: event.id,
          ...calendarEventPatch({ ...event, academic_year: y }),
          school_id: schoolId,
          updated_at: new Date().toISOString(),
        };
        const isExisting = savedEvents.some((savedEvent) => savedEvent.id === event.id);
        const result = isExisting
          ? await supabase
              .from("school_calendar_events")
              .update(patch)
              .eq("id", event.id)
              .eq("school_id", schoolId)
              .select("id")
              .maybeSingle()
          : await supabase
              .from("school_calendar_events")
              .upsert(patch, { onConflict: "id" })
              .select("id")
              .single();
        if (result.error)
          throw new Error(`Calendar event “${event.title}”: ${result.error.message}`);
        if (!result.data)
          throw new Error(`Calendar event “${event.title}” was not saved for this school.`);
      }
      const retained = new Set(includedEvents.flatMap((event) => (event.id ? [event.id] : [])));
      publishingStep = "calendar event removals";
      for (const event of savedEvents.filter(
        (item) => item.academic_year === y && !retained.has(item.id ?? ""),
      )) {
        if (!event.id) continue;
        const result = await supabase
          .from("school_calendar_events")
          .delete()
          .eq("id", event.id)
          .eq("school_id", schoolId)
          .select("id")
          .maybeSingle();
        if (result.error)
          throw new Error(
            `Could not remove calendar event “${event.title}”: ${result.error.message}`,
          );
        if (!result.data) {
          const { data: stillExists, error: verifyError } = await supabase
            .from("school_calendar_events")
            .select("id")
            .eq("id", event.id)
            .eq("school_id", schoolId)
            .maybeSingle();
          if (verifyError)
            throw new Error(
              `Could not verify removal of calendar event “${event.title}”: ${verifyError.message}`,
            );
          if (stillExists)
            throw new Error(`Calendar event “${event.title}” was not removed from this school.`);
        }
      }
      if (plan.insert.length) {
        publishingStep = "learning areas";
        const r = await supabase.from("subjects").upsert(
          plan.insert.map((s) => ({
            school_id: schoolId,
            name: s.name,
            code: s.code || null,
            grades: s.grades,
          })),
          { onConflict: "school_id,name", ignoreDuplicates: true },
        );
        if (r.error) throw new Error(`Learning areas: ${r.error.message}`);
      }
      for (const u of plan.update) {
        publishingStep = `Learning area “${u.name}”`;
        const r = await supabase
          .from("subjects")
          .update({ grades: u.grades })
          .eq("id", u.id)
          .eq("school_id", schoolId);
        if (r.error) throw new Error(`${u.name}: ${r.error.message}`);
      }
      toast.success("Academic calendar, events and learning areas published.");
      await qc.invalidateQueries();
      setTerms(null);
      setEvents([]);
      setOpen(false);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Publishing failed.";
      toast.error(
        `${message} Publishing stopped during ${publishingStep}. You can safely retry; completed operations are idempotent.`,
      );
      await qc.invalidateQueries();
    } finally {
      setBusy("");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!busy) {
          setOpen(o);
          if (!o) setTerms(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">Upload calendar and subjects document</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Upload academic calendar and subjects</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Upload an Excel, CSV, Word, PDF or photographed calendar for the year. Review and correct
          term dates and events before publishing. Nothing is saved before you publish.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => fileRef.current?.click()} disabled={!!busy}>
            {terms ? "Choose another document" : "Choose document"}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept={UPLOAD_ACCEPT}
            hidden
            onChange={(e) => handle(e.target.files?.[0])}
          />
          {busy && (
            <span role="status" className="self-center text-sm">
              {busy}
            </span>
          )}
        </div>
        {terms && (
          <>
            <div className="max-w-40 space-y-1.5">
              <Label htmlFor="cal-year">Academic year</Label>
              <Input
                id="cal-year"
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => setYear(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <div className="space-y-3">
              {terms.map((t) => (
                <div key={t.term} className="rounded-md border p-3">
                  <label className="flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={t.include}
                      onChange={(e) => setTerm(t.term, { include: e.target.checked })}
                    />
                    Term {t.term}
                    {!t.include && (
                      <span className="text-xs font-normal text-muted-foreground">
                        not in the document – tick to add it
                      </span>
                    )}
                  </label>
                  {t.include && (
                    <>
                      <div className="mt-2 grid gap-2 sm:grid-cols-4">
                        {DATE_FIELDS.map(([k, label]) => (
                          <div key={k} className="space-y-1">
                            <Label htmlFor={`cal-${t.term}-${k}`} className="text-xs">
                              {label}
                            </Label>
                            <Input
                              id={`cal-${t.term}-${k}`}
                              type="date"
                              value={t[k]}
                              onChange={(e) => setTerm(t.term, { [k]: e.target.value })}
                            />
                          </div>
                        ))}
                      </div>
                      {issues(t).map((i) => (
                        <p
                          key={i}
                          className={`mt-1 text-xs ${i.startsWith("Already saved") || i.startsWith("A date is not in") ? "text-warning" : "text-destructive"}`}
                        >
                          {i}
                        </p>
                      ))}
                    </>
                  )}
                </div>
              ))}
            </div>
            <h3 className="font-semibold">
              Learning areas / subjects ({subjects.filter((s) => s.include).length})
            </h3>
            {!subjects.length ? (
              <p className="text-sm text-muted-foreground">
                No subjects were found in the document.
              </p>
            ) : (
              <div className="space-y-2">
                {subjects.map((s, i) => {
                  const old = savedSubjects.find(
                    (x) => x.name.trim().toLowerCase() === s.name.trim().toLowerCase(),
                  );
                  const added = old ? s.grades.filter((g) => !old.grades.includes(g)) : [];
                  return (
                    <div key={i} className="rounded-md border p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="checkbox"
                          className="size-4"
                          aria-label={`Include ${s.name}`}
                          checked={s.include}
                          onChange={(e) => setSubject(i, { include: e.target.checked })}
                        />
                        <Input
                          className="w-56"
                          aria-label="Learning area name"
                          value={s.name}
                          maxLength={120}
                          onChange={(e) => setSubject(i, { name: e.target.value })}
                        />
                        <Input
                          className="w-24"
                          aria-label="Code"
                          placeholder="Code"
                          value={s.code}
                          maxLength={20}
                          onChange={(e) => setSubject(i, { code: e.target.value })}
                        />
                        <span className="text-xs text-muted-foreground">
                          {old
                            ? added.length
                              ? `Already exists – adds ${added.join(", ")}`
                              : "Already exists – no change"
                            : "New"}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {GRADES.map((g) => (
                          <button
                            key={g}
                            type="button"
                            aria-pressed={s.grades.includes(g)}
                            onClick={() =>
                              setSubject(i, {
                                grades: s.grades.includes(g)
                                  ? s.grades.filter((x) => x !== g)
                                  : GRADES.filter((x) => x === g || s.grades.includes(x)),
                              })
                            }
                            className={`rounded-full border px-2.5 py-0.5 text-xs ${s.grades.includes(g) ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                      {!s.grades.length && s.include && (
                        <p className="mt-1 text-xs text-warning">
                          No grades chosen – it will not appear for any class until grades are
                          ticked.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">
                  School events and closures ({includedEvents.length})
                </h3>
                <Button type="button" variant="outline" size="sm" onClick={addEvent}>
                  Add date
                </Button>
              </div>
              {events.map((event) => (
                <div
                  key={event.key}
                  className="grid gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <label className="flex items-center gap-2 text-sm sm:col-span-2 lg:col-span-4">
                    <input
                      type="checkbox"
                      checked={event.include}
                      onChange={(e) => patchEvent(event.key, { include: e.target.checked })}
                    />
                    Include this calendar event
                  </label>
                  <label className="flex items-start gap-2 text-sm sm:col-span-2 lg:col-span-4">
                    <input
                      type="checkbox"
                      checked={event.shared_with_planner}
                      onChange={(e) =>
                        patchEvent(event.key, { shared_with_planner: e.target.checked })
                      }
                    />
                    <span>
                      Share with Curriculum AI Planner. The System Administrator can use this
                      event’s details when generating schemes.
                    </span>
                  </label>
                  <label className="space-y-1 text-xs">
                    Event type
                    <select
                      className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                      value={event.event_type}
                      onChange={(e) =>
                        patchEvent(event.key, {
                          event_type: e.target.value as CalendarEventDraft["event_type"],
                        })
                      }
                    >
                      {[
                        "holiday",
                        "examination",
                        "staff_training",
                        "school_event",
                        "public_holiday",
                        "other",
                      ].map((v) => (
                        <option key={v} value={v}>
                          {v.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs">
                    Name
                    <Input
                      value={event.title}
                      maxLength={200}
                      onChange={(e) => patchEvent(event.key, { title: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    Starts
                    <Input
                      type="date"
                      value={event.start_date}
                      onChange={(e) => patchEvent(event.key, { start_date: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    Ends
                    <Input
                      type="date"
                      min={event.start_date}
                      value={event.end_date}
                      onChange={(e) => patchEvent(event.key, { end_date: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    Teaching impact
                    <select
                      className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                      value={event.teaching_effect}
                      onChange={(e) =>
                        patchEvent(event.key, {
                          teaching_effect: e.target.value as CalendarEventDraft["teaching_effect"],
                          available_lessons_per_day: null,
                        })
                      }
                    >
                      {[
                        ["unspecified", "Choose impact"],
                        ["full_closure", "No teaching"],
                        ["reduced_capacity", "Limited teaching"],
                        ["no_block", "Teaching continues"],
                      ].map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {event.teaching_effect === "reduced_capacity" && (
                    <label className="space-y-1 text-xs">
                      Available lessons per day
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={event.available_lessons_per_day ?? ""}
                        onChange={(e) =>
                          patchEvent(event.key, {
                            available_lessons_per_day: e.target.value
                              ? Number(e.target.value)
                              : null,
                          })
                        }
                      />
                    </label>
                  )}
                  <label className="space-y-1 text-xs sm:col-span-2">
                    Description
                    <Textarea
                      rows={2}
                      maxLength={1000}
                      value={event.description}
                      onChange={(e) => patchEvent(event.key, { description: e.target.value })}
                    />
                  </label>
                  <div className="flex items-end justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setEvents((rows) => rows.filter((e) => e.key !== event.key))}
                    >
                      Remove
                    </Button>
                  </div>
                  {event.include &&
                    calendarEventIssues(event).map((issue) => (
                      <p
                        key={issue}
                        className="text-xs text-destructive sm:col-span-2 lg:col-span-4"
                      >
                        {issue}
                      </p>
                    ))}
                </div>
              ))}
            </section>
            {!!notes.length && (
              <div>
                <h3 className="font-semibold">Other calendar information</h3>
                <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
                  {notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
                <p className="mt-1 text-xs text-muted-foreground">
                  These notes are not scheduled until entered as a reviewed event.
                </p>
              </div>
            )}
            {blocking && (
              <p className="text-sm text-destructive">
                Correct the dates marked in red before publishing.
              </p>
            )}
            <Button
              onClick={publish}
              disabled={
                !!busy ||
                blocking ||
                (!included.length &&
                  !includedEvents.length &&
                  !plan.insert.length &&
                  !plan.update.length)
              }
            >
              Confirm and publish
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
