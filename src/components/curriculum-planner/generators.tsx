import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, RotateCcw, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { generateLessonPlan, generateScheme } from "@/lib/curriculum-planner.functions";
import { docTypeLabel, type SchemeContent } from "@/lib/curriculum-planner";
import { isSupportingDocument } from "@/lib/scheme-generation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/page-header";
import { scheduledDates } from "@/lib/scheme-calendar";
import { FieldBlock, SimpleSelect } from "./shared";
import { useClDocuments, useClSettings, useGeneratedDocs, useSchoolTeachers } from "./shared-data";

const TERMS = [
  { value: "1", label: "Term 1" },
  { value: "2", label: "Term 2" },
  { value: "3", label: "Term 3" },
];

function useElapsed(running: boolean) {
  const [s, setS] = useState(0);
  useEffect(() => {
    if (!running) {
      setS(0);
      return;
    }
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  return s;
}

function Status({
  busy,
  error,
  onRetry,
  label,
}: {
  busy: boolean;
  error: string | null;
  onRetry: () => void;
  label: string;
}) {
  const secs = useElapsed(busy);
  if (busy)
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {label}… {secs}s — please keep this page open.
      </p>
    );
  if (error)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/50 p-3 text-sm text-destructive"
      >
        {error}
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RotateCcw className="mr-1 h-4 w-4" />
          Retry
        </Button>
      </div>
    );
  return null;
}

export function SchemeGeneratorTab({ onOpen }: { onOpen: (id: string) => void }) {
  const qc = useQueryClient();
  const run = useServerFn(generateScheme);
  const { school } = useSchool();
  const { data: docs = [] } = useClDocuments();
  const { data: settings } = useClSettings();
  const approvedIds = useQuery({
    queryKey: ["cl-approved-designs"],
    queryFn: async () => {
      const { data } = await supabase
        .from("cl_curriculum_entries")
        .select("document_id")
        .eq("status", "approved");
      return new Set((data ?? []).map((r) => r.document_id));
    },
  });
  const designs = docs.filter(
    (d) => d.doc_type === "curriculum_design" && approvedIds.data?.has(d.id),
  );
  const [f, setF] = useState({
    grade: "",
    area: "",
    design: "",
    year: String(new Date().getFullYear()),
    term: "1",
    weeks: "",
    classId: "",
    capacityMode: "timetable" as "timetable" | "manual",
    lessonsPerDay: "",
    days: "",
    start: "",
    minutes: "",
    teacher: "none",
    stream: "",
  });
  const classesQ = useQuery({
    queryKey: ["cl-school-classes", school?.id],
    enabled: !!school?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, grade, stream")
        .eq("school_id", school!.id)
        .order("grade")
        .order("stream");
      if (error) throw error;
      return data ?? [];
    },
  });
  const termQ = useQuery({
    queryKey: ["cl-school-term", school?.id, f.year, f.term],
    enabled: !!school?.id && f.year.length === 4,
    queryFn: async () => {
      if (!school) return null;
      const { data, error } = await supabase
        .from("academic_terms")
        .select("start_date, end_date, half_term_start, half_term_end")
        .eq("school_id", school.id)
        .eq("year", Number(f.year))
        .eq("term", Number(f.term))
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const termStart = termQ.data?.start_date || f.start;
  const { data: teachers = [] } = useSchoolTeachers(school?.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const weeks = f.weeks || String(settings?.default_weeks ?? 12);
  const matchingClasses = (classesQ.data ?? []).filter((c) => !f.grade || c.grade === f.grade);
  const selectedClass = matchingClasses.find((c) => c.id === f.classId);
  const grades = [...new Set(designs.map((d) => d.grade))];
  const areas = [
    ...new Set(designs.filter((d) => !f.grade || d.grade === f.grade).map((d) => d.learning_area)),
  ];
  const matching = designs.filter(
    (d) => (!f.grade || d.grade === f.grade) && (!f.area || d.learning_area === f.area),
  );

  const entriesQ = useQuery({
    queryKey: ["cl-approved-entries", f.design],
    enabled: !!f.design,
    queryFn: async () =>
      (
        await supabase
          .from("cl_curriculum_entries")
          .select("id, strand, sub_strand, position")
          .eq("document_id", f.design)
          .eq("status", "approved")
          .order("position")
      ).data ?? [],
  });
  const entries = entriesQ.data ?? [];
  const strands = [...new Set(entries.map((e) => e.strand))];
  const [pickedStrands, setPickedStrands] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [supportingIds, setSupportingIds] = useState<Set<string>>(new Set());
  const design = designs.find((d) => d.id === f.design);
  const supporting = design ? docs.filter((d) => isSupportingDocument(d, design)) : [];
  useEffect(() => {
    setPickedStrands(new Set());
    setPicked(new Set());
    setSupportingIds(new Set());
  }, [f.design]);
  function toggleStrand(st: string) {
    const ns = new Set(pickedStrands);
    const np = new Set(picked);
    const ids = entries.filter((e) => e.strand === st).map((e) => e.id);
    if (ns.has(st)) {
      ns.delete(st);
      ids.forEach((i) => np.delete(i));
    } else {
      ns.add(st);
      ids.forEach((i) => np.add(i));
    }
    setPickedStrands(ns);
    setPicked(np);
  }
  function toggleEntry(id: string) {
    const np = new Set(picked);
    if (np.has(id)) np.delete(id);
    else np.add(id);
    setPicked(np);
  }
  function selectAll() {
    setPickedStrands(new Set(strands));
    setPicked(new Set(entries.map((e) => e.id)));
  }
  function clearAll() {
    setPickedStrands(new Set());
    setPicked(new Set());
  }

  async function go() {
    setError(null);
    if (termQ.isFetching) return setError("Please wait for the school term dates to load.");
    if (termQ.isError)
      return setError("The school term dates could not be loaded. Please try again.");
    const w = Number(weeks),
      y = Number(f.year);
    if (!f.design) return setError("Choose an approved curriculum design.");
    if (!(w >= 1 && w <= 16)) return setError("Teaching weeks must be between 1 and 16.");
    const entryIds = entries
      .filter((e) => picked.has(e.id) && pickedStrands.has(e.strand))
      .map((e) => e.id);
    if (!entryIds.length) return setError("Select at least one strand and sub-strand to include.");
    if (!(y >= 2000 && y <= 2100)) return setError("Enter a valid academic year.");
    const days = Number(f.days),
      lessonsPerDay = Number(f.lessonsPerDay),
      minutes = Number(f.minutes || settings?.default_duration_minutes || 40);
    if (f.capacityMode === "timetable" && !f.classId)
      return setError("Choose the class whose published timetable should schedule this scheme.");
    if (
      f.capacityMode === "manual" &&
      (!(days >= 1 && days <= 7) || !(lessonsPerDay >= 1 && lessonsPerDay <= 20))
    )
      return setError("Enter the actual teaching days and lessons per day.");
    if (!(minutes >= 10 && minutes <= 180))
      return setError("Minutes per lesson must be between 10 and 180.");
    setBusy(true);
    try {
      const r = await run({
        data: {
          designId: f.design,
          schoolId: school?.id ?? null,
          academicYear: y,
          term: Number(f.term),
          weeks: w,
          entryIds,
          supportingDocumentIds: [...supportingIds],
          capacityMode: f.capacityMode,
          ...(f.capacityMode === "timetable" && f.classId ? { classId: f.classId } : {}),
          ...(f.capacityMode === "manual"
            ? { manualTeachingDays: days, manualLessonsPerDay: lessonsPerDay }
            : {}),
          lessonMinutes: minutes,
          ...(termStart ? { termStart } : {}),
          ...(f.teacher !== "none" ? { teacherId: f.teacher } : {}),
          ...(f.stream.trim() ? { stream: f.stream.trim() } : {}),
        },
      });
      if (!r.ok) return setError(r.error);
      toast.success(
        r.unscheduledCount
          ? `Scheme generated with ${r.unscheduledCount} unscheduled lesson(s). All curriculum content is preserved for review.`
          : "Scheme of work generated. Review and edit it below.",
      );
      qc.invalidateQueries({ queryKey: ["cl-generated"] });
      onOpen(r.id);
    } catch {
      setError("Generation failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (approvedIds.isSuccess && !designs.length)
    return (
      <EmptyState>
        No approved curriculum designs yet. Read and approve a design under Curriculum Designs
        first.
      </EmptyState>
    );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">
        {termQ.isFetching
          ? "Loading school term dates…"
          : termQ.isError
            ? "School term dates could not be loaded."
            : termQ.data
              ? `Saved school calendar · Term ${f.term}, ${f.year}${termQ.data.half_term_start ? ` · Half-term: ${termQ.data.half_term_start} to ${termQ.data.half_term_end || termQ.data.half_term_start}` : ""}`
              : "No saved dates for this school, year and term."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FieldBlock label="Grade" htmlFor="sg-grade">
          <SimpleSelect
            id="sg-grade"
            value={f.grade}
            onChange={(v) => setF({ ...f, grade: v, area: "", design: "", classId: "" })}
            options={grades.map((g) => ({ value: g, label: g }))}
          />
        </FieldBlock>
        <FieldBlock label="Learning area" htmlFor="sg-area">
          <SimpleSelect
            id="sg-area"
            value={f.area}
            onChange={(v) => setF({ ...f, area: v, design: "" })}
            options={areas.map((a) => ({ value: a, label: a }))}
          />
        </FieldBlock>
        <FieldBlock label="Curriculum design" htmlFor="sg-design">
          <SimpleSelect
            id="sg-design"
            value={f.design}
            onChange={(v) => setF({ ...f, design: v })}
            options={matching.map((d) => ({ value: d.id, label: d.title }))}
          />
        </FieldBlock>
        <FieldBlock label="Academic year" htmlFor="sg-year">
          <Input
            id="sg-year"
            inputMode="numeric"
            value={f.year}
            onChange={(e) => setF({ ...f, year: e.target.value.replace(/\D/g, "").slice(0, 4) })}
          />
        </FieldBlock>
        <FieldBlock label="Term" htmlFor="sg-term">
          <SimpleSelect
            id="sg-term"
            value={f.term}
            onChange={(v) => setF({ ...f, term: v })}
            options={TERMS}
          />
        </FieldBlock>
        <FieldBlock label="Curriculum weeks to plan" htmlFor="sg-weeks">
          <Input
            id="sg-weeks"
            inputMode="numeric"
            value={weeks}
            onChange={(e) => setF({ ...f, weeks: e.target.value.replace(/\D/g, "") })}
          />
        </FieldBlock>
        <FieldBlock label="Teaching capacity source" htmlFor="sg-capacity">
          <SimpleSelect
            id="sg-capacity"
            value={f.capacityMode}
            onChange={(v) => setF({ ...f, capacityMode: v as "timetable" | "manual" })}
            options={[
              { value: "timetable", label: "Published class timetable" },
              { value: "manual", label: "Enter teaching days and lessons per day" },
            ]}
          />
        </FieldBlock>
        {f.capacityMode === "timetable" ? (
          <FieldBlock label="Class timetable" htmlFor="sg-class">
            <SimpleSelect
              id="sg-class"
              value={f.classId}
              onChange={(v) => setF({ ...f, classId: v })}
              options={matchingClasses.map((c) => ({
                value: c.id,
                label: `${c.grade} ${c.stream ?? ""}`.trim(),
              }))}
            />
          </FieldBlock>
        ) : (
          <>
            <FieldBlock label="Lessons per teaching day" htmlFor="sg-daily-lessons">
              <Input
                id="sg-daily-lessons"
                type="number"
                min={1}
                max={20}
                value={f.lessonsPerDay}
                onChange={(e) => setF({ ...f, lessonsPerDay: e.target.value.replace(/\D/g, "") })}
              />
            </FieldBlock>
            <FieldBlock label="Teaching days per week" htmlFor="sg-days">
              <Input
                id="sg-days"
                type="number"
                min={1}
                max={7}
                value={f.days}
                onChange={(e) => setF({ ...f, days: e.target.value.replace(/\D/g, "") })}
              />
            </FieldBlock>
          </>
        )}
        <FieldBlock label="Term opening date" htmlFor="sg-start">
          <Input
            id="sg-start"
            type="date"
            value={termStart}
            readOnly={!!termQ.data?.start_date}
            onChange={(e) => setF({ ...f, start: e.target.value })}
          />
        </FieldBlock>
        <FieldBlock label="Term closing date" htmlFor="sg-end">
          <Input id="sg-end" type="date" value={termQ.data?.end_date ?? ""} readOnly />
        </FieldBlock>
        <FieldBlock label="Minutes per lesson" htmlFor="sg-min">
          <Input
            id="sg-min"
            inputMode="numeric"
            value={f.minutes || String(settings?.default_duration_minutes ?? 40)}
            onChange={(e) => setF({ ...f, minutes: e.target.value.replace(/\D/g, "").slice(0, 3) })}
          />
        </FieldBlock>
        <FieldBlock label="Teacher (from staff records)" htmlFor="sg-teacher">
          <SimpleSelect
            id="sg-teacher"
            value={f.teacher}
            onChange={(v) => setF({ ...f, teacher: v })}
            options={[
              { value: "none", label: "Not chosen" },
              ...teachers.map((t) => ({
                value: t.id,
                label: `${t.first_name} ${t.last_name}${t.tsc_number ? ` · TSC ${t.tsc_number}` : ""}`,
              })),
            ]}
          />
        </FieldBlock>
        <FieldBlock label="Stream" htmlFor="sg-stream">
          <Input
            id="sg-stream"
            maxLength={60}
            value={f.capacityMode === "timetable" ? (selectedClass?.stream ?? "") : f.stream}
            readOnly={f.capacityMode === "timetable"}
            onChange={(e) => setF({ ...f, stream: e.target.value })}
          />
        </FieldBlock>
      </div>
      {f.design && (
        <fieldset className="space-y-3 rounded-lg border p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <legend className="min-w-0 text-sm font-medium">
              Strands and sub-strands to include
            </legend>
            <div className="flex shrink-0 gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={selectAll}
                disabled={!entries.length}
              >
                Select all
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={clearAll}>
                Clear selection
              </Button>
            </div>
          </div>
          {entriesQ.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading approved strands…</p>
          ) : !strands.length ? (
            <p className="text-sm text-muted-foreground">No approved strands in this design.</p>
          ) : (
            <ul className="space-y-2">
              {strands.map((st) => (
                <li key={st} className="rounded-md bg-muted/40 p-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-primary"
                      checked={pickedStrands.has(st)}
                      onChange={() => toggleStrand(st)}
                    />
                    {st}
                  </label>
                  {pickedStrands.has(st) && (
                    <ul className="mt-2 space-y-1 pl-6">
                      {entries
                        .filter((e) => e.strand === st)
                        .map((e) => (
                          <li key={e.id}>
                            <label className="flex items-center gap-2 text-sm">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                checked={picked.has(e.id)}
                                onChange={() => toggleEntry(e.id)}
                              />
                              {e.sub_strand}
                            </label>
                          </li>
                        ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            {entries.filter((e) => picked.has(e.id) && pickedStrands.has(e.strand)).length}{" "}
            sub-strand(s) selected. Only these will appear in the scheme, spread across the weeks
            and lessons.
          </p>
        </fieldset>
      )}
      {f.design && supporting.length > 0 && (
        <fieldset disabled={busy} className="space-y-2 rounded-lg border p-3">
          <legend className="text-sm font-medium">
            Supporting textbooks, lesson notes and references
          </legend>
          <ul className="space-y-2">
            {supporting.map((d) => (
              <li key={d.id}>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-primary"
                    checked={supportingIds.has(d.id)}
                    disabled={!supportingIds.has(d.id) && supportingIds.size >= 3}
                    onChange={() =>
                      setSupportingIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(d.id)) next.delete(d.id);
                        else next.add(d.id);
                        return next;
                      })
                    }
                  />
                  <span className="min-w-0 break-words">
                    {d.title}
                    <span className="block text-xs text-muted-foreground">
                      {docTypeLabel(d.doc_type)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            {supportingIds.size}/3 selected · 15 MB combined maximum
          </p>
        </fieldset>
      )}
      <Button onClick={go} disabled={busy || termQ.isFetching || termQ.isError}>
        <Sparkles className="mr-2 h-4 w-4" />
        Generate scheme of work
      </Button>
      <Status
        busy={busy}
        error={error}
        onRetry={go}
        label="Preparing detailed individual lessons"
      />
    </section>
  );
}

export function LessonGeneratorTab({
  onOpen,
  presetScheme,
}: {
  onOpen: (id: string) => void;
  presetScheme?: string;
}) {
  const qc = useQueryClient();
  const run = useServerFn(generateLessonPlan);
  const { data: all = [] } = useGeneratedDocs();
  const { data: settings } = useClSettings();
  const schemes = all.filter((d) => d.kind === "scheme");
  const [schemeId, setSchemeId] = useState(presetScheme ?? "");
  const [slot, setSlot] = useState("");
  const [date, setDate] = useState("");
  const [duration, setDuration] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (presetScheme) setSchemeId(presetScheme);
  }, [presetScheme]);
  const content = useQuery({
    queryKey: ["cl-doc", schemeId],
    enabled: !!schemeId,
    queryFn: async () =>
      (await supabase.from("cl_generated_docs").select("*").eq("id", schemeId).single()).data,
  });
  const source = content.data?.content as unknown as SchemeContent | undefined;
  const rows = source?.rows ?? [];
  const planned = source ? scheduledDates({ ...source, rows }) : [];
  const dur =
    duration || `${source?.lesson_minutes ?? settings?.default_duration_minutes ?? 40} minutes`;

  async function go() {
    setError(null);
    const [w, l] = slot.split("-").map(Number);
    if (!schemeId) return setError("Choose a scheme of work.");
    if (!w || !l) return setError("Choose the week and lesson.");
    setBusy(true);
    try {
      const r = await run({
        data: { schemeId, week: w, lesson: l, date, duration: dur.slice(0, 40) },
      });
      if (!r.ok) return setError(r.error);
      toast.success("Lesson plan generated.");
      qc.invalidateQueries({ queryKey: ["cl-generated"] });
      onOpen(r.id);
    } catch {
      setError("Generation failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!schemes.length)
    return (
      <EmptyState>Generate a scheme of work first, then create lesson plans from it.</EmptyState>
    );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <FieldBlock label="Scheme of work" htmlFor="lg-scheme">
            <SimpleSelect
              id="lg-scheme"
              value={schemeId}
              onChange={(v) => {
                setSchemeId(v);
                setSlot("");
              }}
              options={schemes.map((s) => ({ value: s.id, label: s.title }))}
            />
          </FieldBlock>
        </div>
        <div className="sm:col-span-2">
          <FieldBlock label="Week and lesson" htmlFor="lg-slot">
            <SimpleSelect
              id="lg-slot"
              value={slot}
              onChange={(v) => {
                setSlot(v);
                setDate(planned[rows.findIndex((r) => `${r.week}-${r.lesson}` === v)] ?? "");
              }}
              options={rows
                .filter((r) => r.schedule_status !== "unscheduled")
                .map((r) => ({
                  value: `${r.week}-${r.lesson}`,
                  label: `Week ${r.week}, Lesson ${r.lesson} — ${r.sub_strand}`,
                }))}
            />
          </FieldBlock>
        </div>
        <FieldBlock label="Date" htmlFor="lg-date">
          <Input
            id="lg-date"
            type="date"
            value={date}
            readOnly={!!source?.calendar_signature}
            onChange={(e) => setDate(e.target.value)}
          />
        </FieldBlock>
        <FieldBlock label="Duration" htmlFor="lg-dur">
          <Input id="lg-dur" value={dur} onChange={(e) => setDuration(e.target.value)} />
        </FieldBlock>
      </div>
      <Button onClick={go} disabled={busy}>
        <Sparkles className="mr-2 h-4 w-4" />
        Generate lesson plan
      </Button>
      <Status busy={busy} error={error} onRetry={go} label="Writing the lesson plan" />
    </section>
  );
}
