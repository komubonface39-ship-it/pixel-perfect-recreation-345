import { CalendarUpload } from "@/components/calendar-upload";
import { termIssues } from "@/lib/calendar-upload";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/academics")({
  head: () => ({
    meta: [
      { title: brandTitle("Subjects & Terms") },
      {
        name: "description",
        content: "Manage CBC learning areas, academic terms and teaching assignments.",
      },
      { property: "og:title", content: brandTitle("Subjects & Terms") },
      {
        property: "og:description",
        content: "Manage CBC learning areas, academic terms and teaching assignments.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Academics,
});

const CBC_DEFAULTS: { name: string; grades: string[] }[] = [
  { name: "English", grades: GRADES.slice(2) },
  { name: "Kiswahili", grades: GRADES.slice(2) },
  { name: "Mathematics", grades: GRADES.slice(2) },
  { name: "Integrated Science", grades: ["Grade 7", "Grade 8", "Grade 9"] },
  {
    name: "Social Studies",
    grades: ["Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"],
  },
  {
    name: "Agriculture & Nutrition",
    grades: ["Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"],
  },
  {
    name: "Creative Arts & Sports",
    grades: ["Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8", "Grade 9"],
  },
  { name: "Religious Education", grades: GRADES.slice(2, 11) },
  { name: "Pre-Technical Studies", grades: ["Grade 7", "Grade 8", "Grade 9"] },
  { name: "Environmental Activities", grades: ["Grade 1", "Grade 2", "Grade 3"] },
  { name: "Language Activities", grades: ["PP1", "PP2"] },
];

function Academics() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const { data } = useQuery({
    queryKey: ["academics", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [t, events, s, c, te, a] = await Promise.all([
        supabase
          .from("academic_terms")
          .select("*")
          .eq("school_id", sid!)
          .order("year", { ascending: false })
          .order("term"),
        supabase
          .from("school_calendar_events")
          .select("*")
          .eq("school_id", sid!)
          .order("academic_year")
          .order("start_date"),
        supabase.from("subjects").select("*").eq("school_id", sid!).order("name"),
        supabase.from("classes").select("*").eq("school_id", sid!),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
        supabase.from("subject_assignments").select("*").eq("school_id", sid!),
      ]);
      return {
        terms: t.data ?? [],
        calendarEvents: events.data ?? [],
        subjects: s.data ?? [],
        classes: c.data ?? [],
        teachers: te.data ?? [],
        assigns: a.data ?? [],
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["academics", sid] });
  const fail = (e: { message: string; code?: string } | null) => {
    if (e) toast.error(e.code === "23505" ? "That already exists." : e.message);
    else refresh();
  };

  const [term, setTerm] = useState({
    year: String(new Date().getFullYear()),
    term: "1",
    start_date: "",
    end_date: "",
    half_term_start: "",
    half_term_end: "",
  });
  const [subj, setSubj] = useState({ name: "", code: "" });
  const [cls, setCls] = useState("");

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const d = data;

  async function addTerm(e: React.FormEvent) {
    e.preventDefault();
    if (term.start_date && term.end_date && term.end_date < term.start_date) {
      toast.error("The end date cannot be before the start date.");
      return;
    }
    const half = termIssues(+term.year, { ...term, term: +term.term }, [], []).find((i) =>
      i.startsWith("Half-term"),
    );
    if (half) {
      toast.error(half);
      return;
    }
    const { error } = await supabase.from("academic_terms").insert({
      school_id: sid!,
      year: +term.year,
      term: +term.term,
      start_date: term.start_date || null,
      end_date: term.end_date || null,
      half_term_start: term.half_term_start || null,
      half_term_end: term.half_term_end || null,
    });
    fail(error);
  }
  async function makeCurrent(id: string) {
    await supabase.from("academic_terms").update({ is_current: false }).eq("school_id", sid!);
    const { error } = await supabase
      .from("academic_terms")
      .update({ is_current: true })
      .eq("id", id);
    fail(error);
  }
  async function addSubject(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase
      .from("subjects")
      .insert({ school_id: sid!, name: subj.name.trim(), code: subj.code || null, grades: [] });
    setSubj({ name: "", code: "" });
    fail(error);
  }
  async function addDefaults() {
    const have = new Set(d?.subjects.map((s) => s.name));
    const rows = CBC_DEFAULTS.filter((s) => !have.has(s.name)).map((s) => ({
      ...s,
      school_id: sid!,
    }));
    if (!rows.length) return;
    fail((await supabase.from("subjects").insert(rows)).error);
  }
  async function toggleGrade(id: string, grades: string[], g: string) {
    fail(
      (
        await supabase
          .from("subjects")
          .update({ grades: grades.includes(g) ? grades.filter((x) => x !== g) : [...grades, g] })
          .eq("id", id)
      ).error,
    );
  }

  const selectedClass = d?.classes.find((c) => c.id === cls);
  const classSubjects =
    d?.subjects.filter(
      (s) => s.active && selectedClass && s.grades.includes(selectedClass.grade),
    ) ?? [];
  async function assign(subjectId: string, teacherId: string) {
    const { error } = await supabase.from("subject_assignments").upsert(
      {
        school_id: sid!,
        subject_id: subjectId,
        class_id: cls,
        teacher_id: teacherId === "none" ? null : teacherId,
      },
      { onConflict: "subject_id,class_id" },
    );
    fail(error);
  }

  return (
    <>
      <PageHeader
        title="Subjects & Terms"
        subtitle="Academic calendar, learning areas and who teaches what."
      />
      <Tabs defaultValue="terms">
        <TabsList className="mb-4">
          <TabsTrigger value="terms">Terms</TabsTrigger>
          <TabsTrigger value="calendar">Academic calendar</TabsTrigger>
          <TabsTrigger value="subjects">Learning areas</TabsTrigger>
          <TabsTrigger value="assign">Teaching</TabsTrigger>
        </TabsList>

        <TabsContent value="calendar">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
            <div>
              <h2 className="font-semibold">School academic calendar</h2>
              <p className="text-sm text-muted-foreground">
                Upload the Ministry calendar or add dated activities. Review extracted dates before publishing.
              </p>
            </div>
            {canManage && d && (
              <CalendarUpload
                schoolId={sid!}
                terms={d.terms}
                events={d.calendarEvents}
                subjects={d.subjects}
              />
            )}
          </div>
          {!d?.calendarEvents.length ? (
            <EmptyState>
              No calendar activities have been saved. Upload the academic calendar to add holidays,
              half-term breaks, examination periods and school activities.
            </EmptyState>
          ) : (
            <div className="space-y-2">
              {d.calendarEvents.map((event) => (
                <div key={event.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{event.title}</p>
                      <Badge variant="secondary">{event.event_type.replaceAll("_", " ")}</Badge>
                      {event.shared_with_planner && <Badge variant="outline">AI Planner</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {event.start_date}{event.end_date !== event.start_date ? " → " + event.end_date : ""}
                    </p>
                    {event.description && (
                      <p className="mt-1 text-sm text-muted-foreground">{event.description}</p>
                    )}
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <p>{event.academic_year} academic year</p>
                    <p>{event.teaching_effect.replaceAll("_", " ")}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="terms">
          {canManage && (
            <form
              onSubmit={addTerm}
              className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4"
            >
              <Input
                className="w-24"
                type="number"
                value={term.year}
                onChange={(e) => setTerm({ ...term, year: e.target.value })}
                aria-label="Year"
              />
              <Select value={term.term} onValueChange={(v) => setTerm({ ...term, term: v })}>
                <SelectTrigger className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["1", "2", "3"].map((t) => (
                    <SelectItem key={t} value={t}>
                      Term {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="w-40"
                type="date"
                value={term.start_date}
                onChange={(e) => setTerm({ ...term, start_date: e.target.value })}
                aria-label="Start"
              />
              <Input
                className="w-40"
                type="date"
                value={term.end_date}
                onChange={(e) => setTerm({ ...term, end_date: e.target.value })}
                aria-label="End"
              />
              <label className="text-xs text-muted-foreground">
                Half-term starts
                <Input
                  className="w-40"
                  type="date"
                  value={term.half_term_start}
                  onChange={(e) => setTerm({ ...term, half_term_start: e.target.value })}
                />
              </label>
              <label className="text-xs text-muted-foreground">
                Half-term ends
                <Input
                  className="w-40"
                  type="date"
                  value={term.half_term_end}
                  onChange={(e) => setTerm({ ...term, half_term_end: e.target.value })}
                />
              </label>
              <Button type="submit">Add term</Button>
            </form>
          )}
          {!d?.terms.length ? (
            <EmptyState>No terms yet.</EmptyState>
          ) : (
            <div className="divide-y rounded-xl border bg-card">
              {d.terms.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div>
                    <p className="font-medium">
                      {t.year} · Term {t.term}{" "}
                      {t.is_current && <Badge className="ml-2">Current</Badge>}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t.start_date ?? "?"} → {t.end_date ?? "?"}
                    </p>
                    {(t.half_term_start || t.half_term_end) && (
                      <p className="text-sm text-muted-foreground">
                        Half-term: {t.half_term_start ?? "?"} → {t.half_term_end ?? "?"}
                      </p>
                    )}
                  </div>
                  {canManage && (
                    <div className="flex gap-1">
                      {!t.is_current && (
                        <Button size="sm" variant="outline" onClick={() => makeCurrent(t.id)}>
                          Set current
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Delete"
                        onClick={async () =>
                          fail(
                            (await supabase.from("academic_terms").delete().eq("id", t.id)).error,
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="subjects">
          {canManage && (
            <form
              onSubmit={addSubject}
              className="mb-4 flex flex-wrap gap-3 rounded-xl border bg-card p-4"
            >
              <Input
                required
                placeholder="Learning area"
                className="w-56"
                value={subj.name}
                onChange={(e) => setSubj({ ...subj, name: e.target.value })}
              />
              <Input
                placeholder="Code"
                className="w-24"
                value={subj.code}
                onChange={(e) => setSubj({ ...subj, code: e.target.value })}
              />
              <Button type="submit">Add</Button>
              <Button type="button" variant="outline" onClick={addDefaults}>
                Add standard CBC learning areas
              </Button>
            </form>
          )}
          {!d?.subjects.length ? (
            <EmptyState>No learning areas yet.</EmptyState>
          ) : (
            <div className="space-y-3">
              {d.subjects.map((s) => (
                <div key={s.id} className="rounded-xl border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">
                      {s.name}{" "}
                      {s.code && <span className="text-sm text-muted-foreground">({s.code})</span>}
                    </p>
                    <label className="flex items-center gap-2 text-sm">
                      Active
                      <Switch
                        disabled={!canManage}
                        checked={s.active}
                        onCheckedChange={async (v) =>
                          fail(
                            (await supabase.from("subjects").update({ active: v }).eq("id", s.id))
                              .error,
                          )
                        }
                      />
                    </label>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {GRADES.map((g) => (
                      <button
                        key={g}
                        type="button"
                        disabled={!canManage}
                        onClick={() => toggleGrade(s.id, s.grades, g)}
                        className={`rounded-full border px-2.5 py-0.5 text-xs ${s.grades.includes(g) ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="assign">
          <Select value={cls} onValueChange={setCls}>
            <SelectTrigger className="mb-4 w-56">
              <SelectValue placeholder="Choose a class" />
            </SelectTrigger>
            <SelectContent>
              {d?.classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.stream ? `${c.grade} · ${c.stream}` : c.grade}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!selectedClass ? (
            <EmptyState>Pick a class to assign subject teachers.</EmptyState>
          ) : !classSubjects.length ? (
            <EmptyState>
              No active learning areas are set for {selectedClass.grade}. Tick the grade on the
              Learning areas tab.
            </EmptyState>
          ) : (
            <div className="divide-y rounded-xl border bg-card">
              {classSubjects.map((s) => {
                const a = d?.assigns.find((x) => x.subject_id === s.id && x.class_id === cls);
                return (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                    <p className="font-medium">{s.name}</p>
                    <Select
                      disabled={!canManage}
                      value={a?.teacher_id ?? "none"}
                      onValueChange={(v) => assign(s.id, v)}
                    >
                      <SelectTrigger className="w-56">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No teacher</SelectItem>
                        {d?.teachers.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.first_name} {t.last_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
