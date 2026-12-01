import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, CheckCircle2, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import { PageHeader, EmptyState } from "@/components/page-header";
import { CurriculumDesigns } from "@/components/curriculum-design-upload";
import { findDesign, parseEntries, strandsOf, subStrandsOf, type CurriculumDesign } from "@/lib/curriculum";
import { recordsOfWorkRows } from "@/lib/records-of-work";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

type Scheme = { id: string; learning_area: string; grade: string; term: number; year: number; teacher_name: string; tsc_number: string | null; subject_id: string | null };
type Lesson = { id: string; scheme_id: string; week: number; lesson: number; strand: string; sub_strand: string | null; specific_outcomes: string | null; key_inquiry_questions: string | null; core_competencies: string | null; values: string | null; pcis: string | null; learning_experiences: string | null; resources: string | null; assessment_methods: string | null; reflection: string | null; status: string; taught_at: string | null };
type Rwc = { id: string; lesson_plan_id: string; taught_at: string; reflections: string | null };

const LESSON_FIELDS: [keyof Lesson, string][] = [
  ["strand", "Strand"], ["sub_strand", "Sub-strand"], ["specific_outcomes", "Specific Learning Outcomes"],
  ["key_inquiry_questions", "Key Inquiry Questions"], ["core_competencies", "Core Competencies"], ["values", "Values"], ["pcis", "PCIs"],
  ["learning_experiences", "Suggested Learning Experiences"], ["resources", "Learning Resources"], ["assessment_methods", "Assessment Methods"], ["reflection", "Reflection"],
];

export function RecordsOfWorkPage() {
  return <Planning recordsOnly />;
}

export function Planning({ recordsOnly = false }: { recordsOnly?: boolean }) {
  const { school, canManage, loading } = useSchool();
  const [schemeId, setSchemeId] = useState("");
  if (loading) return <p role="status">Loading school…</p>;
  if (!school) return <EmptyState>Select a school first.</EmptyState>;
  if (recordsOnly) return <>
    <div className="print:hidden"><PageHeader title="Records of Work" subtitle={school.name} /></div>
    <Schemes sid={school.id} schemeId={schemeId} setSchemeId={setSchemeId} recordsOnly />
  </>;
  return (
    <>
      <div className="print:hidden"><PageHeader title="Schemes & Lesson Plans" subtitle="KICD-format schemes of work, lesson plans and records of work covered." /></div>
      <Tabs defaultValue="schemes">
        <TabsList className="print:hidden"><TabsTrigger value="schemes">Schemes & lessons</TabsTrigger><TabsTrigger value="designs">Curriculum designs</TabsTrigger>{canManage && <TabsTrigger value="settings">Print settings</TabsTrigger>}</TabsList>
        <TabsContent value="schemes"><Schemes sid={school.id} schemeId={schemeId} setSchemeId={setSchemeId} /></TabsContent>
        <TabsContent value="designs"><DesignsTab sid={school.id} /></TabsContent>
        {canManage && <TabsContent value="settings"><PrintSettings sid={school.id} /></TabsContent>}
      </Tabs>
    </>
  );
}

function DesignsTab({ sid }: { sid: string }) {
  const { data: subjects } = useQuery({
    queryKey: ["design-subjects", sid],
    queryFn: async () => {
      const { data, error } = await supabase.from("subjects").select("id, name").eq("school_id", sid).eq("active", true).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  return <CurriculumDesigns sid={sid} subjects={subjects ?? []} />;
}

function usePrintSettings(sid: string) {
  return useQuery({
    queryKey: ["print-settings", sid],
    queryFn: async () => {
      const { data, error } = await supabase.from("school_print_settings").select("*").eq("school_id", sid).maybeSingle();
      if (error) throw error;
      let logoUrl: string | null = null;
      if (data?.logo_path) logoUrl = (await supabase.storage.from("school_assets").createSignedUrl(data.logo_path, 3600)).data?.signedUrl ?? null;
      return { showLogo: !!data?.show_logo, logoPath: data?.logo_path ?? null, logoUrl };
    },
  });
}

function PrintSettings({ sid }: { sid: string }) {
  const qc = useQueryClient();
  const { data } = usePrintSettings(sid);
  const save = async (patch: { show_logo?: boolean; logo_path?: string }) => {
    const { error } = await supabase.from("school_print_settings").upsert({ school_id: sid, show_logo: data?.showLogo ?? false, logo_path: data?.logoPath ?? null, ...patch, updated_at: new Date().toISOString() });
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: ["print-settings", sid] });
  };
  async function upload(f: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) { toast.error("Logo must be PNG, JPG or WebP."); return; }
    if (f.size > 2 * 1024 * 1024) { toast.error("Logo must be under 2 MB."); return; }
    const path = `${sid}/logo-${Date.now()}.${f.type.split("/")[1]}`;
    const { error } = await supabase.storage.from("school_assets").upload(path, f, { contentType: f.type, upsert: true });
    if (error) { toast.error(`Upload failed: ${error.message}`); return; }
    await save({ logo_path: path });
    toast.success("School logo uploaded.");
  }
  return (
    <div className="max-w-lg space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="show-logo">Display School Logo on Printed Documents</Label>
        <Switch id="show-logo" checked={data?.showLogo ?? false} onCheckedChange={(v) => save({ show_logo: v })} />
      </div>
      <div className="space-y-1.5">
        <Label>School logo</Label>
        <Input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
        {data?.logoUrl ? <img src={data.logoUrl} alt="School logo" className="h-[60px] w-auto" /> : <p className="text-xs text-muted-foreground">No logo uploaded yet.</p>}
      </div>
    </div>
  );
}

function Schemes({ sid, schemeId, setSchemeId, recordsOnly = false }: { sid: string; schemeId: string; setSchemeId: (s: string) => void; recordsOnly?: boolean }) {
  const qc = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: ["schemes", sid],
    queryFn: async () => {
      const [s, sub] = await Promise.all([
        supabase.from("schemes_of_work").select("*").eq("school_id", sid).order("year", { ascending: false }).order("term", { ascending: false }),
        supabase.from("subjects").select("id, name, grades").eq("school_id", sid).eq("active", true).order("name"),
      ]);
      if (s.error) throw s.error;
      return { schemes: (s.data ?? []) as Scheme[], subjects: sub.data ?? [] };
    },
  });
  const year = new Date().getFullYear();
  const [f, setF] = useState({ subject_id: "", grade: "", term: "1", year: String(year), teacher_name: "", tsc_number: "" });
  async function create() {
    const subj = data?.subjects.find((s) => s.id === f.subject_id);
    if (!subj || !f.grade || !f.teacher_name.trim()) { toast.error("Choose learning area, grade and teacher's name."); return; }
    const { data: row, error } = await supabase.from("schemes_of_work").insert({ school_id: sid, subject_id: subj.id, learning_area: subj.name, grade: f.grade, term: +f.term, year: +f.year, teacher_name: f.teacher_name.trim(), tsc_number: f.tsc_number.trim() || null }).select("id").single();
    if (error) { toast.error(error.message); return; }
    toast.success("Scheme of work created."); qc.invalidateQueries({ queryKey: ["schemes", sid] }); setSchemeId(row.id);
  }
  const selectedId = schemeId || (recordsOnly ? data?.schemes[0]?.id ?? "" : "");
  const scheme = data?.schemes.find((s) => s.id === selectedId);
  return (
    <div className="space-y-4">
      {!recordsOnly && <div className="grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-6 print:hidden">
        <Select value={f.subject_id} onValueChange={(v) => setF({ ...f, subject_id: v })}><SelectTrigger><SelectValue placeholder="Learning area" /></SelectTrigger><SelectContent>{data?.subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select>
        <Select value={f.grade} onValueChange={(v) => setF({ ...f, grade: v })}><SelectTrigger><SelectValue placeholder="Grade" /></SelectTrigger><SelectContent>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select>
        <Select value={f.term} onValueChange={(v) => setF({ ...f, term: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["1", "2", "3"].map((t) => <SelectItem key={t} value={t}>Term {t}</SelectItem>)}</SelectContent></Select>
        <Input type="number" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} aria-label="Year" />
        <Input placeholder="Teacher's name" value={f.teacher_name} onChange={(e) => setF({ ...f, teacher_name: e.target.value })} />
        <Input placeholder="TSC number (optional)" aria-label="TSC number" value={f.tsc_number} onChange={(e) => setF({ ...f, tsc_number: e.target.value })} />
        <Button onClick={create}><Plus className="mr-1 h-4 w-4" />New scheme</Button>
      </div>}
      <div className="print:hidden">
        {isPending ? <p role="status">Loading schemes…</p> : error ? <p role="alert" className="text-destructive">Could not load schemes: {error.message}</p> : !data?.schemes.length ? <EmptyState>{recordsOnly ? "No school schemes of work are saved for this school yet." : "No schemes of work yet. Create one above."}</EmptyState> : (
          <Select value={selectedId} onValueChange={setSchemeId}><SelectTrigger className="max-w-xl" aria-label="Select scheme of work"><SelectValue placeholder="Open a scheme of work" /></SelectTrigger>
            <SelectContent>{data.schemes.map((s) => <SelectItem key={s.id} value={s.id}>{s.learning_area} · {s.grade} · Term {s.term} {s.year} · {s.teacher_name}</SelectItem>)}</SelectContent></Select>
        )}
      </div>
      {scheme && <SchemeWorkspace key={scheme.id} sid={sid} scheme={scheme} recordsOnly={recordsOnly} />}
    </div>
  );
}

function SchemeWorkspace({ sid, scheme, recordsOnly = false }: { sid: string; scheme: Scheme; recordsOnly?: boolean }) {
  const qc = useQueryClient();
  const { school, userId } = useSchool();
  const print = usePrintSettings(sid).data;
  const key = ["lessons", scheme.id];
  const { data, isPending, error } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [l, r] = await Promise.all([
        supabase.from("lesson_plans").select("*").eq("school_id", sid).eq("scheme_id", scheme.id).order("week").order("lesson"),
        supabase.from("records_of_work_covered").select("*").eq("school_id", sid).eq("scheme_id", scheme.id).order("taught_at"),
      ]);
      if (l.error) throw l.error;
      if (r.error) throw r.error;
      return { lessons: (l.data ?? []) as Lesson[], rwc: (r.data ?? []) as Rwc[] };
    },
  });
  const blank = { week: "1", lesson: "1", strand: "", sub_strand: "", specific_outcomes: "", key_inquiry_questions: "", core_competencies: "", values: "", pcis: "", learning_experiences: "", resources: "", assessment_methods: "", reflection: "" };
  const { data: design } = useQuery({
    queryKey: ["curriculum-design", sid, scheme.learning_area, scheme.grade],
    queryFn: async () => {
      const { data, error } = await supabase.from("curriculum_designs").select("*").eq("school_id", sid);
      if (error) throw error;
      const designs = (data ?? []).map((d) => ({ ...d, entries: parseEntries(d.entries) })) as CurriculumDesign[];
      return findDesign(designs, scheme.learning_area, scheme.grade);
    },
  });
  const [tsc, setTsc] = useState(scheme.tsc_number ?? "");
  async function saveTsc() {
    const { error } = await supabase.from("schemes_of_work").update({ tsc_number: tsc.trim() || null }).eq("school_id", sid).eq("id", scheme.id);
    if (error) toast.error(error.message);
    else { toast.success("TSC number saved."); qc.invalidateQueries({ queryKey: ["schemes", sid] }); }
  }
  const [d, setD] = useState(blank);
  const [doc, setDoc] = useState<"scheme" | "rwc">(recordsOnly ? "rwc" : "scheme");
  const [teach, setTeach] = useState<Lesson | null>(null);
  const [reflect, setReflect] = useState("");

  async function add() {
    if (!d.strand.trim()) { toast.error("Strand is required."); return; }
    const { error } = await supabase.from("lesson_plans").insert({ ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim() || null])), strand: d.strand.trim(), week: +d.week, lesson: +d.lesson, scheme_id: scheme.id, school_id: sid });
    if (error) { toast.error(error.code === "23505" ? "That week and lesson already exist." : error.message); return; }
    setD({ ...blank, week: d.week, lesson: String(+d.lesson + 1) }); qc.invalidateQueries({ queryKey: key });
  }
  async function markTaught() {
    if (!teach) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from("records_of_work_covered").insert({ school_id: sid, scheme_id: scheme.id, lesson_plan_id: teach.id, taught_at: now, taught_by: userId, reflections: reflect.trim() || null });
    if (error) { toast.error(error.code === "23505" ? "Already logged as taught." : error.message); return; }
    const u = await supabase.from("lesson_plans").update({ status: "Taught", taught_at: now }).eq("id", teach.id);
    if (u.error) { toast.error(u.error.message); return; }
    toast.success("Lesson marked as taught and logged in Records of Work Covered.");
    setTeach(null); setReflect(""); qc.invalidateQueries({ queryKey: key });
  }
  async function remove(id: string) {
    const { error } = await supabase.from("lesson_plans").delete().eq("id", id);
    if (error) toast.error(error.message); else qc.invalidateQueries({ queryKey: key });
  }
  const lessons = data?.lessons ?? [];
  const workRows = recordsOfWorkRows(lessons, data?.rwc ?? []);
  const showLogo = !!(print?.showLogo && print.logoUrl);

  return (
    <div className="space-y-4">
      {!recordsOnly && <div className="grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        <div className="grid grid-cols-2 gap-2"><Input type="number" min={1} value={d.week} onChange={(e) => setD({ ...d, week: e.target.value })} aria-label="Week" placeholder="Week" /><Input type="number" min={1} value={d.lesson} onChange={(e) => setD({ ...d, lesson: e.target.value })} aria-label="Lesson" placeholder="Lesson" /></div>
        {design ? (
          <>
            <Select value={d.strand} onValueChange={(v) => setD({ ...d, strand: v, sub_strand: "" })}>
              <SelectTrigger><SelectValue placeholder="Strand (from curriculum design)" /></SelectTrigger>
              <SelectContent>{strandsOf(design).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={d.sub_strand} disabled={!d.strand} onValueChange={(v) => {
              const entry = subStrandsOf(design, d.strand).find((e) => e.sub_strand === v);
              setD({ ...d, sub_strand: v, ...(entry ? { specific_outcomes: entry.specific_outcomes, key_inquiry_questions: entry.key_inquiry_questions, learning_experiences: entry.learning_experiences, resources: entry.resources, assessment_methods: entry.assessment_methods } : {}) });
            }}>
              <SelectTrigger><SelectValue placeholder={d.strand ? "Sub-strand (from curriculum design)" : "Choose a strand first"} /></SelectTrigger>
              <SelectContent>{subStrandsOf(design, d.strand).map((e) => <SelectItem key={e.sub_strand} value={e.sub_strand}>{e.sub_strand}</SelectItem>)}</SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-3">Choosing a sub-strand fills in the outcomes, inquiry questions, experiences, resources and assessment methods from the uploaded curriculum design — edit them freely before adding the lesson.</p>
          </>
        ) : (
          <>
            <Input placeholder="Strand" value={d.strand} onChange={(e) => setD({ ...d, strand: e.target.value })} />
            <Input placeholder="Sub-strand" value={d.sub_strand} onChange={(e) => setD({ ...d, sub_strand: e.target.value })} />
          </>
        )}
        {LESSON_FIELDS.filter(([k]) => k !== "strand" && k !== "sub_strand").map(([k, label]) => (
          <Textarea key={k} rows={2} placeholder={label} value={d[k as keyof typeof d]} onChange={(e) => setD({ ...d, [k]: e.target.value })} />
        ))}
        <Button onClick={add}><Plus className="mr-1 h-4 w-4" />Add lesson</Button>
      </div>}

      <div className="flex flex-wrap gap-2 print:hidden">
        {!recordsOnly && <><Button variant={doc === "scheme" ? "default" : "outline"} onClick={() => setDoc("scheme")}>Scheme of work</Button>
        <Button variant={doc === "rwc" ? "default" : "outline"} onClick={() => setDoc("rwc")}>Records of Work</Button></>}
        <Button variant="outline" disabled={isPending || !!error} onClick={() => window.print()}><Printer className="mr-1 h-4 w-4" />Print / PDF</Button>
      </div>
      {isPending && <p role="status">Loading lesson records…</p>}
      {error && <p role="alert" className="text-destructive">Could not load lesson records: {error.message}</p>}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Label htmlFor="scheme-tsc">Teacher's TSC number</Label>
        <Input id="scheme-tsc" className="w-48" value={tsc} onChange={(e) => setTsc(e.target.value)} />
        <Button variant="outline" onClick={saveTsc}>Save TSC number</Button>
      </div>

      <div className={`kicd-doc rounded-lg border bg-card p-4 text-foreground print:border-0 print:p-0 ${doc === "scheme" ? "scheme-template" : "records-work-print"}`}>
        <header className="scheme-heading mb-4 border-b-2 border-primary pb-4">
          <div className="flex items-center gap-4">
          {showLogo && print?.logoUrl && <img src={print.logoUrl} alt="School logo" className="h-16 w-auto shrink-0" />}
          <div className={`flex-1 ${showLogo ? "text-left" : "text-center"}`}>
            <p className="text-xs font-bold tracking-wide">REPUBLIC OF KENYA — MINISTRY OF EDUCATION</p>
            <p className="scheme-title text-xl font-bold text-primary">{doc === "scheme" ? "COMPETENCY-BASED CURRICULUM (CBC) SCHEMES OF WORK" : "RECORD OF WORK COVERED"}</p>
          </div>
          </div>
          <div className="scheme-details mt-4 grid grid-cols-1 gap-x-6 gap-y-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <p><b>School:</b> {school?.name}</p><p><b>Learning Area:</b> {scheme.learning_area}</p>
            <p><b>Grade Level:</b> {scheme.grade}</p><p><b>Term / Year:</b> {scheme.term} / {scheme.year}</p>
            <p><b>Teacher's Name:</b> {scheme.teacher_name}</p><p><b>TSC Number:</b> {scheme.tsc_number || "________________"}</p>
          </div>
        </header>

        {doc === "scheme" ? (
          !lessons.length ? <p className="p-4 text-center text-sm text-gray-500">No lessons yet.</p> : (
            <div className="overflow-x-auto">
              <table className="kicd-table scheme-table w-full min-w-[1100px] border-collapse text-xs">
                <colgroup>{[4, 4, 8, 9, 13, 10, 13, 14, 9, 9, 7].map((width, i) => <col key={i} span={1} className={`scheme-col-${width}`} />)}<col className="print:hidden" /></colgroup>
                <thead><tr>{["WK", "LES", "STRAND", "SUB-STRAND", "SPECIFIC LEARNING OUTCOMES", "KEY INQUIRY QUESTIONS", "CORE COMPETENCIES / VALUES / PCIS", "SUGGESTED LEARNING EXPERIENCES", "LEARNING RESOURCES", "ASSESSMENT METHODS", "REFLECTION"].map((h) => <th key={h}>{h}</th>)}<th className="print:hidden">Actions</th></tr></thead>
                <tbody>{lessons.map((l) => (
                  <tr key={l.id} className="align-top">
                    <td>{l.week}</td><td>{l.lesson}</td><td>{l.strand}</td><td>{l.sub_strand}</td>
                    <td>{l.specific_outcomes}</td><td>{l.key_inquiry_questions}</td>
                    <td>{l.core_competencies && <p><b>Competency:</b> {l.core_competencies}</p>}{l.values && <p><b>Value:</b> {l.values}</p>}{l.pcis && <p><b>PCI:</b> {l.pcis}</p>}</td>
                    <td>{l.learning_experiences}</td><td>{l.resources}</td><td>{l.assessment_methods}</td>
                    <td>{data?.rwc.find((r) => r.lesson_plan_id === l.id)?.reflections || l.reflection}</td>
                    <td className="print:hidden">
                      <Badge variant="secondary">{l.status}</Badge>
                      {l.status !== "Taught" && <div className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => setTeach(l)}><CheckCircle2 className="mr-1 h-3 w-3" />Mark as Taught</Button>
                        <Button size="icon" variant="ghost" aria-label="Delete lesson" onClick={() => remove(l.id)}><Trash2 className="h-3 w-3" /></Button>
                      </div>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )
        ) : (
          !workRows.length ? <p className="p-4 text-center text-sm text-muted-foreground">No lesson records yet.</p> : (
            <div className="overflow-x-auto">
            <table className="records-work-table kicd-table w-full min-w-[900px] border-collapse text-xs">
              <thead><tr>{["Actual teaching date & time", "Wk/Lsn", "Strand / Sub-strand", "Coverage / Status", "Saved CBC remark", "Additional comments"].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
              <tbody>{workRows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td>{r.taughtAt ? new Date(r.taughtAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Nairobi" }) : "—"}</td>
                  <td>{r.weekLesson}</td>
                  <td>{r.strand}</td>
                  <td className="font-semibold">{r.status}</td>
                  <td>{r.cbcRemark}</td>
                  <td>{r.comments}</td>
                </tr>))}</tbody>
            </table>
            </div>
          )
        )}

        <footer className="mt-8 grid gap-6 text-xs sm:grid-cols-2 print:grid-cols-2" style={{ breakInside: "avoid" }}>
          <div><p className="font-semibold">Prepared By:</p><p className="mt-8 border-b border-black" /><p>Teacher's Signature &amp; Date</p></div>
          <div><p className="font-semibold">Verified &amp; Approved By:</p><p className="mt-8 border-b border-black" /><p>Headteacher/Principal's Signature &amp; Date</p></div>
          <div className="sm:col-span-2 print:col-span-2"><p className="font-semibold">Headteacher/Principal's Remarks and Institutional Stamp</p><div className="mt-1 h-28 border border-dashed border-black" /></div>
        </footer>
      </div>

      <Dialog open={!!teach} onOpenChange={(o) => !o && setTeach(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark as Taught — Week {teach?.week}, Lesson {teach?.lesson}</DialogTitle></DialogHeader>
          <Label htmlFor="reflect">Reflections on Learner Performance</Label>
          <Textarea id="reflect" rows={4} value={reflect} onChange={(e) => setReflect(e.target.value)} placeholder="How did learners respond? What needs follow-up?" />
          <DialogFooter><Button onClick={markTaught}>Confirm taught</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
