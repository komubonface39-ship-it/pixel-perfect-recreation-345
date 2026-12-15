import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useBlocker } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  Eye,
  Wand2,
  X,
  History,
  Plus,
  Printer,
  Save,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import {
  COVERAGE_STATUSES,
  coverageProgress,
  recordLessonContent,
  recordTimeline,
  recordsContentSchema,
  type RecordLesson,
  type RecordsContent,
} from "@/lib/planner-records";
import {
  createPlannerRecords,
  loadPlannerRecords,
  savePlannerRecords,
  suggestPlannerRemark,
  generatePlannerRecordContent,
  syncPlannerRecordsSchedule,
} from "@/lib/planner-records.functions";
import { RecordsOfWorkPage } from "@/components/planning-workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/page-header";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDay, scheduledDates, specialEntries } from "@/lib/scheme-calendar";
import { FieldBlock, SimpleSelect } from "./shared";
import { useClSettings, useGeneratedDocs, useSchoolTeachers } from "./shared-data";
import { RecordsPrint } from "./records-print";

export interface PlannerRecordsProps {
  presetId?: string;
  onBack?: () => void;
}
export function PlannerRecords({ presetId, onBack }: PlannerRecordsProps) {
  const { school, isSystemAdmin } = useSchool();
  const { data: documents = [], isLoading, isError } = useGeneratedDocs();
  const { data: settings } = useClSettings();
  const create = useServerFn(createPlannerRecords);
  const qc = useQueryClient();
  const [selected, setSelected] = useState("");
  const [scheme, setScheme] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const id = presetId || selected;
  const schoolId = school?.id;
  useEffect(() => {
    setSelected("");
    setScheme("");
    setLegacy(false);
  }, [schoolId]);
  if (!isSystemAdmin)
    return <EmptyState>Records of Work is available to the System Administrator only.</EmptyState>;
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  if (id)
    return (
      <PlannerRecordEditor
        key={`${school.id}:${id}`}
        id={id}
        schoolId={school.id}
        onBack={onBack ?? (() => setSelected(""))}
      />
    );
  const schemes = documents.filter(
    (d) =>
      d.kind === "scheme" && d.status === "approved" && d.design_id && d.school_id === school.id,
  );
  const records = documents.filter(
    (d) =>
      d.kind === "records_of_work" &&
      d.school_id === school.id &&
      `${d.title} ${d.grade} ${d.learning_area} ${d.term} ${d.academic_year}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  async function add() {
    if (!schoolId || !scheme) return;
    setBusy(true);
    try {
      const result = await create({
        data: { schemeId: scheme, schoolId, teacher: settings?.teacher_name ?? "" },
      });
      await qc.invalidateQueries({ queryKey: ["cl-generated"] });
      setSelected(result.id);
      toast.success("Records created from the approved scheme and curriculum.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Records could not be created.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Records of Work</h2>
        <Button variant="outline" onClick={() => setLegacy(!legacy)}>
          {legacy ? "Curriculum-linked records" : "Existing school records"}
        </Button>
      </div>
      {legacy ? (
        <RecordsOfWorkPage />
      ) : (
        <>
          <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <FieldBlock label="Approved Scheme of Work" htmlFor="record-scheme">
              <SimpleSelect
                id="record-scheme"
                value={scheme}
                onChange={setScheme}
                options={schemes.map((d) => ({ value: d.id, label: d.title }))}
                placeholder="Choose an approved scheme"
              />
            </FieldBlock>
            <Button onClick={add} disabled={busy || !scheme}>
              <Plus className="mr-2 h-4 w-4" />
              {busy ? "Creating…" : "Create Records of Work"}
            </Button>
          </div>
          {!isLoading && !schemes.length && (
            <p className="text-sm text-muted-foreground">
              No approved schemes linked to this school. Review and approve a scheme in My Documents
              first.
            </p>
          )}
          <Input
            aria-label="Search Records of Work"
            placeholder="Search grade, learning area, year, term…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {isError ? (
            <EmptyState>Records could not be loaded. Refresh to try again.</EmptyState>
          ) : isLoading ? (
            <p role="status">Loading records…</p>
          ) : !records.length ? (
            <EmptyState>No curriculum-linked records for this school yet.</EmptyState>
          ) : (
            <ul className="divide-y border-y">
              {records.map((d) => (
                <li key={d.id}>
                  <Button
                    variant="ghost"
                    className="h-auto w-full justify-start whitespace-normal py-3 text-left"
                    onClick={() => setSelected(d.id)}
                  >
                    <span>
                      <span className="block font-semibold">{d.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        Version {d.version} · Updated {new Date(d.updated_at).toLocaleString()}
                      </span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

export interface PlannerRecordEditorProps {
  id: string;
  schoolId: string;
  onBack: () => void;
}
export function PlannerRecordEditor({ id, schoolId, onBack }: PlannerRecordEditorProps) {
  const load = useServerFn(loadPlannerRecords);
  const save = useServerFn(savePlannerRecords);
  const suggest = useServerFn(suggestPlannerRemark);
  const generateContent = useServerFn(generatePlannerRecordContent);
  const [filling, setFilling] = useState<string | null>(null);
  const autoStarted = useRef(false);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["cl-record", id, schoolId],
    queryFn: () => load({ data: { id, schoolId } }),
  });
  const [content, setContent] = useState<RecordsContent | null>(null);
  const [version, setVersion] = useState(0);
  const [baseline, setBaseline] = useState("");
  const [busy, setBusy] = useState(false);
  const [generating, setGenerating] = useState<number | null>(null);
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState(false);
  const [week, setWeek] = useState("all");
  const [status, setStatus] = useState("all");
  const parsed = q.data ? recordsContentSchema.safeParse(q.data.content) : null;
  useEffect(() => {
    if (!q.data) return;
    const c = recordsContentSchema.safeParse(q.data.content);
    // Never overwrite unsaved edits on a background refetch.
    if (c.success && !content) {
      setContent(c.data);
      setVersion(q.data.version);
      setBaseline(JSON.stringify(c.data));
    }
  }, [q.data, content]);
  // An approved scheme that was rescheduled moves the lessons not yet taught; recorded work and unsaved edits are kept.
  const followScheme = useServerFn(syncPlannerRecordsSchedule);
  const followed = useRef(false);
  const [scheduleChecked, setScheduleChecked] = useState(false);
  useEffect(() => {
    if (!q.data || followed.current) return;
    followed.current = true;
    const loaded = q.data.version;
    followScheme({ data: { id, schoolId, version: loaded } })
      .then((saved) => {
        if (saved.version === loaded) return;
        const c = recordsContentSchema.safeParse(saved.content);
        if (!c.success) return;
        setContent((prev) =>
          prev
            ? {
                ...c.data,
                teacher: prev.teacher,
                class_name: prev.class_name || c.data.class_name,
                rows: c.data.rows.map((r, i) => {
                  const mine = prev.rows[i];
                  return mine
                    ? {
                        ...mine,
                        week: r.week,
                        lesson: r.lesson,
                        schedule_status: r.schedule_status,
                      }
                    : r;
                }),
              }
            : c.data,
        );
        setVersion(saved.version);
        setBaseline(JSON.stringify(c.data));
        qc.setQueryData(["cl-record", id, schoolId], saved);
        toast.info(
          "The school calendar or scheme schedule changed. Lessons not yet taught follow the updated dates; your recorded work is unchanged.",
        );
      })
      .catch((e) =>
        toast.warning(
          e instanceof Error ? e.message : "This record could not follow the updated scheme.",
        ),
      )
      .finally(() => setScheduleChecked(true));
  }, [q.data, followScheme, id, schoolId, qc]);
  const { data: teachers = [] } = useSchoolTeachers(schoolId);
  const dirty = !!content && JSON.stringify(content) !== baseline;
  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm("Leave without saving your Records of Work edits?"),
    enableBeforeUnload: dirty,
  });
  const versions = useQuery({
    queryKey: ["cl-versions", id],
    enabled: history,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cl_doc_versions")
        .select("*")
        .eq("doc_id", id)
        .order("version", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  if (q.isError)
    return (
      <EmptyState>
        Records could not be opened for this school.
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button variant="outline" onClick={() => q.refetch()}>
          Retry
        </Button>
      </EmptyState>
    );
  if (parsed && !parsed.success)
    return <EmptyState>This record has an unsupported format. It has not been changed.</EmptyState>;
  if (!content || !q.data) return <p role="status">Loading Records of Work…</p>;
  const doc = q.data;
  const current = content;
  const progress = coverageProgress(current.rows);
  const planned = scheduledDates(recordTimeline(current));
  const staff = teachers.find((t) => t.id === current.teacher_id);
  const breaks = specialEntries(current).length;
  const patch = (index: number, edit: Partial<RecordLesson>) =>
    setContent((c) =>
      c ? { ...c, rows: c.rows.map((r, i) => (i === index ? { ...r, ...edit } : r)) } : c,
    );
  const leave = () => {
    if (!dirty || window.confirm("Leave without saving your edits?")) onBack();
  };
  async function persist() {
    setBusy(true);
    try {
      const saved = await save({ data: { id, schoolId, version, content: current } });
      const c = recordsContentSchema.parse(saved.content);
      setContent(c);
      setVersion(saved.version);
      setBaseline(JSON.stringify(c));
      qc.setQueryData(["cl-record", id, schoolId], saved);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["cl-generated"] }),
        qc.invalidateQueries({ queryKey: ["cl-doc", id] }),
        qc.invalidateQueries({ queryKey: ["cl-versions", id] }),
      ]);
      toast.success("Records saved. The previous version is kept in history.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save. Your edits are kept.");
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    if (dirty && !window.confirm("Discard unsaved edits and reload the saved record?")) return;
    const result = await q.refetch();
    if (!result.data)
      return void toast.error("The saved record could not be reloaded. Your edits are kept.");
    const c = recordsContentSchema.safeParse(result.data.content);
    if (c.success) {
      setContent(c.data);
      setVersion(result.data.version);
      setBaseline(JSON.stringify(c.data));
    }
  }
  async function remark(index: number) {
    const row = current.rows[index];
    if (!row) return;
    setGenerating(index);
    try {
      const result = await suggest({
        data: {
          id,
          schoolId,
          version,
          index,
          actualWork: row.actual_work,
          activities: row.actual_activities,
          evidence: row.assessment_evidence,
          status: row.status,
        },
      });
      if (!result.ok) return void toast.error(result.error);
      setContent((c) => {
        if (!c) return c;
        if (JSON.stringify(c.rows[index]) !== JSON.stringify(row)) {
          toast.error(
            "The lesson changed during generation. Your edits are kept; request a new remark.",
          );
          return c;
        }
        return {
          ...c,
          rows: c.rows.map((r, i) => (i === index ? { ...r, remarks: result.remark } : r)),
        };
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The remark could not be generated.");
    } finally {
      setGenerating(null);
    }
  }
  async function fillContent(onlyMissing: boolean) {
    if (dirty) return void toast.error("Save your edits before generating lesson content.");
    let v = version;
    let c = current;
    const BATCH = 12;
    const starts: number[] = [];
    for (let s = 0; s < c.rows.length; s += BATCH)
      if (!onlyMissing || c.rows.slice(s, s + BATCH).some((r) => !r.work_covered)) starts.push(s);
    if (!starts.length) return;
    try {
      for (const [n, start] of starts.entries()) {
        setFilling(
          `Generating lessons ${start + 1}–${Math.min(start + BATCH, c.rows.length)} (${n + 1}/${starts.length})…`,
        );
        const result = await generateContent({
          data: { id, schoolId, version: v, start, count: BATCH },
        });
        if (!result.ok) {
          toast.error(result.error);
          break;
        }
        c = recordsContentSchema.parse(result.doc.content);
        v = result.doc.version;
        setContent(c);
        setVersion(v);
        setBaseline(JSON.stringify(c));
        qc.setQueryData(["cl-record", id, schoolId], result.doc);
      }
      await qc.invalidateQueries({ queryKey: ["cl-versions", id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Lesson content could not be generated.");
    } finally {
      setFilling(null);
    }
  }
  if (
    scheduleChecked &&
    !autoStarted.current &&
    !dirty &&
    current.rows.every((r) => !r.work_covered)
  ) {
    autoStarted.current = true;
    queueMicrotask(() => void fillContent(true));
  }
  if (preview)
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button variant="outline" onClick={() => setPreview(false)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to editing
          </Button>
          <Button onClick={() => window.print()}>
            <Printer className="mr-2 h-4 w-4" />
            Print / Save as PDF
          </Button>
          {dirty && <span className="text-sm text-warning">Preview includes unsaved edits.</span>}
        </div>
        <div className="overflow-x-auto">
          <RecordsPrint doc={doc} content={current} />
        </div>
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={leave}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Records of Work
        </Button>
        <span className="text-sm text-muted-foreground">
          Version {version} · {dirty ? "Unsaved changes" : "Saved"}
        </span>
      </div>
      <h2 className="text-xl font-bold">{doc.title}</h2>
      <p className="text-sm text-muted-foreground">
        {current.scheme_title} · Scheme v{current.scheme_version}
        <br />
        Curriculum: {current.design_title}
      </p>
      <div
        className="grid grid-cols-2 gap-3 border-y py-3 sm:grid-cols-4 lg:grid-cols-7"
        aria-live="polite"
      >
        {[
          ["Planned lessons", progress.total],
          ["Covered", progress.covered],
          ["Partially covered", progress.partial],
          ["Not covered", progress.notCovered],
          ["Postponed", progress.postponed],
          ["Coverage", `${progress.percentage}%`],
          ["Remaining", progress.remaining],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="text-xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={persist} disabled={busy || generating !== null || !dirty}>
          <Save className="mr-2 h-4 w-4" />
          {busy ? "Saving…" : "Save records"}
        </Button>
        <Button variant="outline" onClick={() => setPreview(true)} disabled={busy}>
          <Eye className="mr-2 h-4 w-4" />
          Print preview
        </Button>
        <Button variant="outline" onClick={() => setHistory(true)}>
          <History className="mr-2 h-4 w-4" />
          History
        </Button>
        <Button
          variant="outline"
          disabled={busy || filling !== null}
          onClick={() => fillContent(current.rows.some((r) => !r.work_covered))}
        >
          <Wand2 className="mr-2 h-4 w-4" />
          {current.rows.some((r) => !r.work_covered)
            ? "Generate lesson content"
            : "Regenerate lesson content"}
        </Button>
        <Button variant="ghost" disabled={busy || generating !== null} onClick={reload}>
          Reload saved record
        </Button>
      </div>
      {filling && (
        <p role="status" className="text-sm text-muted-foreground">
          {filling} Remarks you wrote are never changed.
        </p>
      )}
      <fieldset disabled={busy || filling !== null} className="min-w-0 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FieldBlock label="Teacher (from staff records)" htmlFor="record-staff">
            <SimpleSelect
              id="record-staff"
              value={current.teacher_id ?? "none"}
              onChange={(v) => {
                const { teacher_id: _t, ...rest } = current;
                setContent(v === "none" ? rest : { ...rest, teacher_id: v });
              }}
              options={[
                { value: "none", label: "Not chosen" },
                ...teachers.map((t) => ({ value: t.id, label: `${t.first_name} ${t.last_name}` })),
              ]}
            />
          </FieldBlock>
          <FieldBlock label="TSC number" htmlFor="record-tsc">
            <Input
              id="record-tsc"
              readOnly
              value={staff?.tsc_number ?? ""}
              placeholder={staff ? "Not on the staff profile yet" : "Choose a teacher"}
            />
          </FieldBlock>
          {!staff && (
            <FieldBlock label="Teacher name (if not registered)" htmlFor="record-teacher">
              <Input
                id="record-teacher"
                value={current.teacher}
                onChange={(e) => setContent({ ...current, teacher: e.target.value })}
              />
            </FieldBlock>
          )}
          <FieldBlock label="Class / Stream" htmlFor="record-class">
            <Input
              id="record-class"
              value={current.class_name}
              onChange={(e) => setContent({ ...current, class_name: e.target.value })}
            />
          </FieldBlock>
        </div>
        <p className="text-xs text-muted-foreground">
          Weeks, planned dates and{" "}
          {breaks ? `the ${breaks} break${breaks === 1 ? "" : "s"}` : "breaks"} come from the
          approved Scheme of Work. Lessons you have recorded as taught keep their place when the
          scheme is rescheduled.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <FieldBlock label="Week filter">
            <SimpleSelect
              value={week}
              onChange={setWeek}
              options={[
                { value: "all", label: "All weeks" },
                ...[...new Set(current.rows.map((r) => r.week))]
                  .sort((a, b) => a - b)
                  .map((w) => ({ value: String(w), label: `Week ${w}` })),
              ]}
            />
          </FieldBlock>
          <FieldBlock label="Coverage filter">
            <SimpleSelect
              value={status}
              onChange={setStatus}
              options={[
                { value: "all", label: "All statuses" },
                ...COVERAGE_STATUSES.map((s) => ({ value: s, label: s })),
              ]}
            />
          </FieldBlock>
        </div>
        <div className="overflow-x-auto">
          <table className="records-work-table w-full text-sm">
            <thead>
              <tr>
                {[
                  "WK",
                  "LESSON",
                  "STRAND",
                  "SUB-STRAND",
                  "WORK COVERED",
                  "LEARNING OUTCOMES",
                  "ACTIVITIES",
                  "REMARKS",
                ].map((h) => (
                  <th scope="col" key={h}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {current.rows.map((r, i) => {
                if (
                  (week !== "all" && String(r.week) !== week) ||
                  (status !== "all" && r.status !== status)
                )
                  return null;
                const lessonContent = recordLessonContent(r);
                return (
                  <tr key={`${r.week}-${r.lesson}`} className="align-top">
                    <td>{r.week}</td>
                    <td>
                      {r.lesson}
                      {planned[i] && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Planned
                          <br />
                          {formatDay(planned[i])}
                        </p>
                      )}
                      <Label htmlFor={`date-${i}`} className="mt-2 block">
                        Date taught
                      </Label>
                      <Input
                        id={`date-${i}`}
                        type="date"
                        aria-label={`Date week ${r.week} lesson ${r.lesson}`}
                        value={r.date}
                        onChange={(e) => patch(i, { date: e.target.value })}
                      />
                    </td>
                    <td>{r.strand}</td>
                    <td>{r.sub_strand}</td>
                    <td className="min-w-56">
                      <p className="mb-2 font-semibold">
                        {lessonContent.hasGeneratedWork ? (
                          r.work_covered
                        ) : (
                          <span className="text-muted-foreground">
                            Not generated yet — use “Generate lesson content”.
                          </span>
                        )}
                      </p>
                      <div className="my-2 flex items-center gap-2">
                        <Checkbox
                          id={`covered-${i}`}
                          checked={r.status === "Covered"}
                          onCheckedChange={(v) =>
                            patch(i, { status: v === true ? "Covered" : "Not Covered" })
                          }
                        />
                        <Label htmlFor={`covered-${i}`}>Covered</Label>
                      </div>
                      <Label htmlFor={`status-${i}`}>Coverage status</Label>
                      <SimpleSelect
                        id={`status-${i}`}
                        value={r.status}
                        onChange={(v) => patch(i, { status: v as RecordLesson["status"] })}
                        options={COVERAGE_STATUSES.map((s) => ({ value: s, label: s }))}
                      />
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs">
                          Change work actually covered (optional)
                        </summary>
                        <Textarea
                          id={`work-${i}`}
                          aria-label={`Actual work week ${r.week} lesson ${r.lesson}`}
                          rows={3}
                          value={r.actual_work}
                          onChange={(e) => patch(i, { actual_work: e.target.value })}
                        />
                      </details>
                    </td>
                    <td className="min-w-56">
                      {lessonContent.briefOutcomes}
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs">
                          Approved curriculum outcomes
                        </summary>
                        <p>{r.specific_outcomes}</p>
                      </details>
                    </td>
                    <td className="min-w-56">
                      <p className="mb-2">
                        {r.brief_activities || lessonContent.plannedActivities}
                      </p>
                      <details>
                        <summary className="cursor-pointer text-xs">
                          Actual activities / assessment (optional)
                        </summary>
                        <Textarea
                          id={`activities-${i}`}
                          aria-label={`Actual activities week ${r.week} lesson ${r.lesson}`}
                          value={r.actual_activities}
                          onChange={(e) => patch(i, { actual_activities: e.target.value })}
                        />
                        <Label htmlFor={`evidence-${i}`}>Recorded assessment evidence</Label>
                        <Textarea
                          id={`evidence-${i}`}
                          value={r.assessment_evidence}
                          onChange={(e) => patch(i, { assessment_evidence: e.target.value })}
                        />
                      </details>
                    </td>
                    <td className="min-w-56">
                      {r.suggested_remark && r.suggested_remark !== r.remarks && (
                        <div className="mb-2 rounded border border-dashed p-2 text-xs">
                          <p>
                            <b>Suggested:</b> {r.suggested_remark}
                          </p>
                          <div className="mt-1 flex gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => patch(i, { remarks: r.suggested_remark ?? "" })}
                            >
                              <Check className="mr-1 h-3 w-3" />
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => patch(i, { suggested_remark: "" })}
                            >
                              <X className="mr-1 h-3 w-3" />
                              Dismiss
                            </Button>
                          </div>
                        </div>
                      )}
                      <Textarea
                        aria-label={`Remarks week ${r.week} lesson ${r.lesson}`}
                        rows={3}
                        placeholder="Your remark (optional)"
                        value={r.remarks}
                        onChange={(e) => patch(i, { remarks: e.target.value })}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mt-1"
                        disabled={generating !== null}
                        onClick={() => remark(i)}
                      >
                        <Sparkles className="mr-2 h-4 w-4" />
                        {generating === i ? "Suggesting…" : "Evidence-based remark"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </fieldset>
      <Dialog open={history} onOpenChange={setHistory}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Records of Work history</DialogTitle>
          </DialogHeader>
          {versions.isLoading ? (
            <p>Loading history…</p>
          ) : versions.isError ? (
            <p>History could not be loaded.</p>
          ) : !versions.data?.length ? (
            <p>No earlier saved versions.</p>
          ) : (
            versions.data.map((v) => (
              <details key={v.id} className="border-b py-2">
                <summary className="cursor-pointer">
                  Version {v.version} · {new Date(v.saved_at).toLocaleString()}
                </summary>
                {(() => {
                  const c = recordsContentSchema.safeParse(v.content);
                  return c.success ? (
                    <RecordsPrint doc={doc} content={c.data} />
                  ) : (
                    <p>Earlier document format retained.</p>
                  );
                })()}
              </details>
            ))
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
