import { ReportLetterhead } from "@/components/report-letterhead";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import {
  LIBRARY_CATEGORIES, LIBRARY_CATEGORY_LABELS, COPY_CONDITIONS, COPY_CONDITION_LABELS,
  DEFAULT_LIBRARY_SETTINGS, computeDueDate, loanState, canRenew, canBorrow,
  summarizeCopies, matchesSearch, type LibrarySettings, type LoanLike,
} from "@/lib/library";
import { PageHeader, EmptyState } from "@/components/page-header";
import { ScanImageButton } from "@/components/scan-image-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/library")({
  head: () => ({ meta: [{ title: brandTitle("Library") }, { name: "description", content: "Catalogue books, track copies, issue and return loans, manage reservations and print stock and overdue reports." }, { property: "og:title", content: brandTitle("Library") }, { property: "og:description", content: "Catalogue books, track copies, issue and return loans, manage reservations and print stock and overdue reports." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Library,
});

type Resource = {
  id: string; title: string; author: string | null; subject: string | null; grades: string[];
  publisher: string | null; edition: string | null; isbn: string | null;
  category: string; shelf_location: string | null;
};
type Copy = { id: string; resource_id: string; accession_number: string; condition: string; status: string };
type Loan = {
  id: string; copy_id: string; borrower_type: string; learner_id: string | null; staff_teacher_id: string | null;
  borrower_name: string; assessment_number: string | null; issued_at: string; due_date: string;
  renewed_count: number; returned_at: string | null; return_condition: string | null;
};
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type Teacher = { id: string; first_name: string; last_name: string };

const todayISO = () => new Date().toISOString().slice(0, 10);

function Library() {
  const { school, canManage, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();

  const { data: base } = useQuery({
    queryKey: ["library-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [r, c, l, le, te, st] = await Promise.all([
        supabase.from("library_resources").select("*").eq("school_id", sid!).order("title"),
        supabase.from("library_copies").select("*").eq("school_id", sid!).order("accession_number"),
        supabase.from("library_loans").select("*").eq("school_id", sid!).order("issued_at", { ascending: false }),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
        supabase.from("library_settings").select("*").eq("school_id", sid!).maybeSingle(),
      ]);
      return {
        resources: (r.data ?? []) as Resource[],
        copies: (c.data ?? []) as Copy[],
        loans: (l.data ?? []) as Loan[],
        learners: (le.data ?? []) as Learner[],
        teachers: (te.data ?? []) as Teacher[],
        settings: (st.data as LibrarySettings | null) ?? DEFAULT_LIBRARY_SETTINGS,
      };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["library-base", sid] });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const settings = base?.settings ?? DEFAULT_LIBRARY_SETTINGS;

  return (
    <>
      <PageHeader title="Library" subtitle="Catalogue, copies, loans and reservations — private to your school." />
      <Tabs defaultValue="catalogue">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="catalogue">Catalogue</TabsTrigger>
          <TabsTrigger value="copies">Copies & Stock</TabsTrigger>
          <TabsTrigger value="loans">Issue & Return</TabsTrigger>
          <TabsTrigger value="reservations">Reservations & Overdue</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="catalogue">
          <CatalogueTab sid={sid!} resources={base?.resources ?? []} copies={base?.copies ?? []} canManage={canManage} refresh={refresh} />
        </TabsContent>
        <TabsContent value="copies">
          <CopiesTab sid={sid!} resources={base?.resources ?? []} copies={base?.copies ?? []} loans={base?.loans ?? []} canManage={canManage} refresh={refresh} />
        </TabsContent>
        <TabsContent value="loans">
          <LoansTab sid={sid!} userId={userId} resources={base?.resources ?? []} copies={base?.copies ?? []} loans={base?.loans ?? []} learners={base?.learners ?? []} teachers={base?.teachers ?? []} settings={settings} refresh={refresh} />
        </TabsContent>
        <TabsContent value="reservations">
          <ReservationsTab sid={sid!} resources={base?.resources ?? []} loans={base?.loans ?? []} learners={base?.learners ?? []} teachers={base?.teachers ?? []} settings={settings} canManage={canManage} />
        </TabsContent>
        <TabsContent value="reports">
          <ReportsTab sid={sid!} schoolName={school.name} resources={base?.resources ?? []} copies={base?.copies ?? []} loans={base?.loans ?? []} settings={settings} canManage={canManage} refresh={refresh} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ---------------- Catalogue ----------------

function CatalogueTab({ sid, resources, copies, canManage, refresh }: {
  sid: string; resources: Resource[]; copies: Copy[]; canManage: boolean; refresh: () => void;
}) {
  const empty = { title: "", author: "", subject: "", publisher: "", edition: "", isbn: "", category: "general", shelf_location: "", grades: [] as string[] };
  const [draft, setDraft] = useState(empty);
  const [search, setSearch] = useState("");

  async function add() {
    const title = draft.title.trim();
    if (!title) return;
    const normalized = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase();
    const duplicate = resources.find((resource) =>
      (draft.isbn.trim() && normalized(resource.isbn) === normalized(draft.isbn)) ||
      (normalized(resource.title) === normalized(title) &&
        normalized(resource.author) === normalized(draft.author) &&
        normalized(resource.subject) === normalized(draft.subject))
    );
    if (duplicate) {
      toast.warning(`This title is already in the Library catalogue: “${duplicate.title}”. Open the existing record and add copies there instead of registering it again.`);
      return;
    }
    const { error } = await supabase.from("library_resources").insert({
      school_id: sid, title, author: draft.author.trim() || null,
      subject: draft.subject.trim() || null, publisher: draft.publisher.trim() || null,
      edition: draft.edition.trim() || null, isbn: draft.isbn.trim() || null,
      category: draft.category, shelf_location: draft.shelf_location.trim() || null, grades: draft.grades,
    });
    if (error) toast.error(error.message);
    else { setDraft(empty); toast.success("Resource added to the catalogue."); refresh(); }
  }
  async function remove(id: string) {
    const { error } = await supabase.from("library_resources").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  const shown = resources.filter((r) => matchesSearch(r, search));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <Input placeholder="Search title, author, subject, ISBN or shelf…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <h2 className="font-semibold">Catalogue ({shown.length} of {resources.length})</h2>
        {!shown.length ? <EmptyState>No resources match.</EmptyState> : shown.map((r) => {
          const stock = summarizeCopies(copies.filter((c) => c.resource_id === r.id));
          return (
            <div key={r.id} className="rounded-xl border bg-card p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {[r.author, r.subject, r.publisher && `${r.publisher}${r.edition ? ` (${r.edition})` : ""}`, r.isbn && `ISBN ${r.isbn}`].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {LIBRARY_CATEGORY_LABELS[r.category as keyof typeof LIBRARY_CATEGORY_LABELS] ?? r.category}
                    {r.shelf_location ? ` · ${r.shelf_location}` : ""}
                    {!!r.grades.length ? ` · ${r.grades.join(", ")}` : ""}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={stock.available > 0 ? "default" : "secondary"}>{stock.available}/{stock.total} available</Badge>
                  {canManage && <Button size="sm" variant="ghost" aria-label={`Delete ${r.title}`} onClick={() => remove(r.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Register a resource</h2>
        <Input placeholder="Title" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        <Input placeholder="Author" value={draft.author} onChange={(e) => setDraft((d) => ({ ...d, author: e.target.value }))} />
        <div className="flex gap-2">
          <Input placeholder="Subject / learning area" value={draft.subject} onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))} />
          <Select value={draft.category} onValueChange={(v) => setDraft((d) => ({ ...d, category: v }))}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>{LIBRARY_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{LIBRARY_CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <Input placeholder="Publisher" value={draft.publisher} onChange={(e) => setDraft((d) => ({ ...d, publisher: e.target.value }))} />
          <Input placeholder="Edition" value={draft.edition} onChange={(e) => setDraft((d) => ({ ...d, edition: e.target.value }))} />
        </div>
        <div className="flex gap-2">
          <Input placeholder="ISBN (if available)" value={draft.isbn} onChange={(e) => setDraft((d) => ({ ...d, isbn: e.target.value }))} />
          <Input placeholder="Shelf location (e.g. Shelf B3)" value={draft.shelf_location} onChange={(e) => setDraft((d) => ({ ...d, shelf_location: e.target.value }))} />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium">Grade suitability (none selected = all)</p>
          <div className="grid grid-cols-3 gap-1 text-xs sm:grid-cols-4">
            {GRADES.map((g) => (
              <label key={g} className="flex items-center gap-1">
                <input type="checkbox" checked={draft.grades.includes(g)} onChange={(e) => setDraft((d) => ({ ...d, grades: e.target.checked ? [...d.grades, g] : d.grades.filter((x) => x !== g) }))} />
                {g}
              </label>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ScanImageButton schoolId={sid} kind="book" applyLabel="Fill book details" onApply={(r) => {
            setDraft((d) => ({ ...d, ...Object.fromEntries(r.fields.filter((x) => x.value.trim()).map((x) => [x.key, x.value.trim()])) }));
            toast.info("Scanned book details filled in — review, then Add to catalogue.");
          }} />
          <Button onClick={add} disabled={!draft.title.trim()}><Plus className="mr-2 h-4 w-4" />Add to catalogue</Button>
        </div>
      </div>
    </div>
  );
}

// ---------------- Copies & Stock ----------------

function CopiesTab({ sid, resources, copies, loans, canManage, refresh }: {
  sid: string; resources: Resource[]; copies: Copy[]; loans: Loan[]; canManage: boolean; refresh: () => void;
}) {
  const [resourceId, setResourceId] = useState("");
  const [accession, setAccession] = useState("");
  const [condition, setCondition] = useState("good");
  const resourceName = new Map(resources.map((r) => [r.id, r.title]));
  const activeLoanCopy = new Set(loans.filter((l) => !l.returned_at).map((l) => l.copy_id));

  async function add() {
    if (!resourceId || !accession.trim()) return;
    const { error } = await supabase.from("library_copies").insert({
      school_id: sid, resource_id: resourceId, accession_number: accession.trim(), condition,
    });
    if (error) toast.error(error.code === "23505" ? "That accession number is already in use." : error.message);
    else { setAccession(""); toast.success("Copy registered."); refresh(); }
  }
  async function setCopy(id: string, patch: { condition?: string; status?: string }) {
    const { error } = await supabase.from("library_copies").update(patch).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("library_copies").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3 print:hidden">
        <Select value={resourceId} onValueChange={setResourceId}>
          <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="Resource" /></SelectTrigger>
          <SelectContent>{resources.map((r) => <SelectItem key={r.id} value={r.id}>{r.title}</SelectItem>)}</SelectContent>
        </Select>
        <Input className="w-44" placeholder="Accession / copy no." value={accession} onChange={(e) => setAccession(e.target.value)} />
        <Select value={condition} onValueChange={setCondition}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>{COPY_CONDITIONS.map((c) => <SelectItem key={c} value={c}>{COPY_CONDITION_LABELS[c]}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={add} disabled={!resourceId || !accession.trim()}><Plus className="mr-2 h-4 w-4" />Register copy</Button>
      </div>

      <div className="space-y-2">
        {copies.map((c) => {
          const onLoan = activeLoanCopy.has(c.id);
          return (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
              <div>
                <p className="font-medium">{c.accession_number} <span className="text-xs text-muted-foreground">· {resourceName.get(c.resource_id) ?? "Unknown resource"}</span></p>
                <p className="text-xs text-muted-foreground">Condition: {COPY_CONDITION_LABELS[c.condition as keyof typeof COPY_CONDITION_LABELS] ?? c.condition}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={c.status === "available" ? "default" : c.status === "issued" ? "secondary" : "destructive"}>
                  {onLoan ? "On loan" : c.status}
                </Badge>
                <Select value={c.condition} onValueChange={(v) => setCopy(c.id, { condition: v })}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>{COPY_CONDITIONS.map((x) => <SelectItem key={x} value={x}>{COPY_CONDITION_LABELS[x]}</SelectItem>)}</SelectContent>
                </Select>
                {!onLoan && c.status === "available" && (
                  <Select value={c.status} onValueChange={(v) => setCopy(c.id, { status: v })}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="available">Available</SelectItem>
                      <SelectItem value="lost">Mark lost</SelectItem>
                      <SelectItem value="damaged">Mark damaged</SelectItem>
                      <SelectItem value="retired">Retire</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                {canManage && !onLoan && <Button size="sm" variant="ghost" aria-label={`Delete copy ${c.accession_number}`} onClick={() => remove(c.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>}
              </div>
            </div>
          );
        })}
        {!copies.length && <EmptyState>No copies registered yet — add physical copies with their accession numbers.</EmptyState>}
      </div>
    </div>
  );
}

// ---------------- Issue & Return ----------------

function LoansTab({ sid, userId, resources, copies, loans, learners, teachers, settings, refresh }: {
  sid: string; userId: string; resources: Resource[]; copies: Copy[]; loans: Loan[];
  learners: Learner[]; teachers: Teacher[]; settings: LibrarySettings; refresh: () => void;
}) {
  const [copyId, setCopyId] = useState("");
  const [borrowerType, setBorrowerType] = useState<"learner" | "staff">("learner");
  const [learnerId, setLearnerId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const today = todayISO();

  const activeLoans = loans.filter((l) => !l.returned_at);
  const onLoanCopy = new Set(activeLoans.map((l) => l.copy_id));
  const availableCopies = copies.filter((c) => c.status === "available" && !onLoanCopy.has(c.id));
  const resourceName = new Map(resources.map((r) => [r.id, r.title]));
  const copyInfo = new Map(copies.map((c) => [c.id, c]));

  async function issue() {
    const copy = copies.find((c) => c.id === copyId);
    if (!copy) return;
    let borrowerName = "", learnerRef: string | null = null, teacherRef: string | null = null, assessment: string | null = null;
    if (borrowerType === "learner") {
      const l = learners.find((x) => x.id === learnerId);
      if (!l) return;
      borrowerName = `${l.first_name} ${l.last_name}`; learnerRef = l.id; assessment = l.assessment_number;
    } else {
      const t = teachers.find((x) => x.id === teacherId);
      if (!t) return;
      borrowerName = `${t.first_name} ${t.last_name}`; teacherRef = t.id;
    }
    const borrowerActive = activeLoans.filter((l) => l.borrower_name === borrowerName).length;
    if (!canBorrow(borrowerActive, settings)) {
      toast.warning(`${borrowerName} already has ${borrowerActive} books out — the school limit is ${settings.max_books}.`);
      return;
    }
    const due = computeDueDate(new Date(), settings.loan_days);
    const { error } = await supabase.from("library_loans").insert({
      school_id: sid, copy_id: copy.id, borrower_type: borrowerType,
      learner_id: learnerRef, staff_teacher_id: teacherRef,
      borrower_name: borrowerName, assessment_number: assessment,
      issued_by: userId, due_date: due,
    });
    if (error) { toast.error(error.code === "23505" ? "That copy is already on loan." : error.message); return; }
    await supabase.from("library_copies").update({ status: "issued" }).eq("id", copy.id);
    setCopyId(""); setLearnerId(""); setTeacherId("");
    toast.success(`Issued to ${borrowerName} — due ${due}.`);
    refresh();
  }

  async function renew(loan: Loan) {
    if (!canRenew(loan as LoanLike, settings)) { toast.warning(`Renewal limit reached (${settings.max_renewals}).`); return; }
    const due = computeDueDate(new Date(), settings.loan_days);
    const { error } = await supabase.from("library_loans").update({ due_date: due, renewed_count: loan.renewed_count + 1 }).eq("id", loan.id);
    if (error) toast.error(error.message);
    else { toast.success(`Renewed — new due date ${due}.`); refresh(); }
  }

  async function returnCopy(loan: Loan, condition: string) {
    const { error } = await supabase.from("library_loans").update({
      returned_at: new Date().toISOString(), received_by: userId, return_condition: condition,
    }).eq("id", loan.id);
    if (error) { toast.error(error.message); return; }
    await supabase.from("library_copies").update({
      status: condition === "lost" ? "lost" : condition === "damaged" ? "damaged" : "available",
      condition,
    }).eq("id", loan.copy_id);
    toast.success("Return recorded."); refresh();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border bg-card p-3 print:hidden">
        <h3 className="text-sm font-semibold">Issue a copy <span className="font-normal text-muted-foreground">(loan period {settings.loan_days} days, max {settings.max_books} books per borrower)</span></h3>
        <div className="flex flex-wrap gap-2">
          <Select value={copyId} onValueChange={setCopyId}>
            <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="Available copy" /></SelectTrigger>
            <SelectContent>{availableCopies.map((c) => <SelectItem key={c.id} value={c.id}>{c.accession_number} · {resourceName.get(c.resource_id)}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={borrowerType} onValueChange={(v) => setBorrowerType(v as "learner" | "staff")}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="learner">Learner</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
          </Select>
          {borrowerType === "learner" ? (
            <Select value={learnerId} onValueChange={setLearnerId}>
              <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="Learner (by name / Assessment No.)" /></SelectTrigger>
              <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
            </Select>
          ) : (
            <Select value={teacherId} onValueChange={setTeacherId}>
              <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="Staff member" /></SelectTrigger>
              <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Button onClick={issue} disabled={!copyId || (borrowerType === "learner" ? !learnerId : !teacherId)}>Issue</Button>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Active loans ({activeLoans.length})</h3>
        {activeLoans.map((l) => {
          const state = loanState(l as LoanLike, today);
          const copy = copyInfo.get(l.copy_id);
          return (
            <div key={l.id} className="rounded-xl border bg-card p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {copy?.accession_number} · {resourceName.get(copy?.resource_id ?? "") ?? "Unknown"}{" "}
                  <span className="text-xs text-muted-foreground">→ {l.borrower_name}{l.assessment_number ? ` (${l.assessment_number})` : ""} · {l.borrower_type}</span>
                </p>
                <Badge variant={state === "overdue" ? "destructive" : state === "due_soon" ? "secondary" : "outline"}>
                  {state === "overdue" ? `Overdue (due ${l.due_date})` : `Due ${l.due_date}`}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 print:hidden">
                <Button size="sm" variant="outline" onClick={() => renew(l)} disabled={!canRenew(l as LoanLike, settings)}>
                  Renew ({l.renewed_count}/{settings.max_renewals})
                </Button>
                <Select onValueChange={(v) => returnCopy(l, v)}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="Receive return as…" /></SelectTrigger>
                  <SelectContent>{COPY_CONDITIONS.map((c) => <SelectItem key={c} value={c}>{COPY_CONDITION_LABELS[c]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
          );
        })}
        {!activeLoans.length && <EmptyState>No active loans.</EmptyState>}
      </div>
    </div>
  );
}

// ---------------- Reservations & Overdue ----------------

function ReservationsTab({ sid, resources, loans, learners, teachers, settings, canManage }: {
  sid: string; resources: Resource[]; loans: Loan[]; learners: Learner[]; teachers: Teacher[];
  settings: LibrarySettings; canManage: boolean;
}) {
  const qc = useQueryClient();
  const [resourceId, setResourceId] = useState("");
  const [borrowerType, setBorrowerType] = useState<"learner" | "staff">("learner");
  const [learnerId, setLearnerId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const today = todayISO();

  const { data: reservations } = useQuery({
    queryKey: ["library-reservations", sid],
    enabled: !!sid,
    queryFn: async () => {
      const { data, error } = await supabase.from("library_reservations").select("*").eq("school_id", sid).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["library-reservations", sid] });
  const resourceName = new Map(resources.map((r) => [r.id, r.title]));

  async function reserve() {
    let borrowerName = "", learnerRef: string | null = null, teacherRef: string | null = null, assessment: string | null = null;
    if (borrowerType === "learner") {
      const l = learners.find((x) => x.id === learnerId);
      if (!l || !resourceId) return;
      borrowerName = `${l.first_name} ${l.last_name}`; learnerRef = l.id; assessment = l.assessment_number;
    } else {
      const t = teachers.find((x) => x.id === teacherId);
      if (!t || !resourceId) return;
      borrowerName = `${t.first_name} ${t.last_name}`; teacherRef = t.id;
    }
    const { error } = await supabase.from("library_reservations").insert({
      school_id: sid, resource_id: resourceId, borrower_type: borrowerType,
      learner_id: learnerRef, staff_teacher_id: teacherRef, borrower_name: borrowerName, assessment_number: assessment,
    });
    if (error) toast.error(error.code === "23505" ? "That learner already has a waiting reservation for this title." : error.message);
    else { setLearnerId(""); setTeacherId(""); toast.success("Reservation recorded."); refresh(); }
  }
  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from("library_reservations").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  const overdue = loans.filter((l) => !l.returned_at && l.due_date < today);
  const waiting = (reservations ?? []).filter((r) => r.status === "waiting");

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-semibold">Reservations ({waiting.length} waiting)</h2>
        <div className="space-y-2 rounded-xl border bg-card p-3 print:hidden">
          <Select value={resourceId} onValueChange={setResourceId}>
            <SelectTrigger className="w-full"><SelectValue placeholder="Resource to reserve" /></SelectTrigger>
            <SelectContent>{resources.map((r) => <SelectItem key={r.id} value={r.id}>{r.title}</SelectItem>)}</SelectContent>
          </Select>
          <div className="flex flex-wrap gap-2">
            <Select value={borrowerType} onValueChange={(v) => setBorrowerType(v as "learner" | "staff")}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="learner">Learner</SelectItem><SelectItem value="staff">Staff</SelectItem></SelectContent>
            </Select>
            {borrowerType === "learner" ? (
              <Select value={learnerId} onValueChange={setLearnerId}>
                <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="Learner" /></SelectTrigger>
                <SelectContent>{learners.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.assessment_number}</SelectItem>)}</SelectContent>
              </Select>
            ) : (
              <Select value={teacherId} onValueChange={setTeacherId}>
                <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="Staff member" /></SelectTrigger>
                <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}</SelectContent>
              </Select>
            )}
            <Button onClick={reserve} disabled={!resourceId || (borrowerType === "learner" ? !learnerId : !teacherId)}>Reserve</Button>
          </div>
        </div>
        {waiting.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
            <p>{resourceName.get(r.resource_id) ?? "Unknown"} <span className="text-xs text-muted-foreground">· {r.borrower_name}{r.assessment_number ? ` (${r.assessment_number})` : ""}</span></p>
            <div className="flex gap-2 print:hidden">
              <Button size="sm" variant="outline" onClick={() => setStatus(r.id, "fulfilled")}>Fulfil</Button>
              <Button size="sm" variant="ghost" onClick={() => setStatus(r.id, "cancelled")}>Cancel</Button>
            </div>
          </div>
        ))}
        {!waiting.length && <EmptyState>No waiting reservations.</EmptyState>}
      </div>

      <div className="space-y-2 self-start">
        <h2 className="font-semibold">Overdue loans ({overdue.length})</h2>
        {overdue.map((l) => (
          <div key={l.id} className="rounded-xl border border-destructive/40 bg-card p-3 text-sm">
            <p className="font-medium">{l.borrower_name}{l.assessment_number ? ` (${l.assessment_number})` : ""}</p>
            <p className="text-xs text-muted-foreground">Due {l.due_date} · renewed {l.renewed_count}/{settings.max_renewals} times</p>
          </div>
        ))}
        {!overdue.length && <EmptyState>Nothing overdue — well done!</EmptyState>}
        {canManage && <p className="text-xs text-muted-foreground">Loan rules (days, renewals, max books) are set by school management in Reports → Settings.</p>}
      </div>
    </div>
  );
}

// ---------------- Reports ----------------

function ReportsTab({ sid, schoolName, resources, copies, loans, settings, canManage, refresh }: {
  sid: string; schoolName: string; resources: Resource[]; copies: Copy[]; loans: Loan[];
  settings: LibrarySettings; canManage: boolean; refresh: () => void;
}) {
  const [draft, setDraft] = useState<LibrarySettings | null>(null);
  const [reportView, setReportView] = useState<"complete" | "stock" | "active" | "overdue" | "history">("complete");
  const today = todayISO();
  const resourceName = new Map(resources.map((r) => [r.id, r.title]));
  const copyInfo = new Map(copies.map((c) => [c.id, c]));
  const active = loans.filter((l) => !l.returned_at);
  const overdue = active.filter((l) => l.due_date < today);
  const totals = summarizeCopies(copies);
  const reportTitle = ({ complete: "Library Management Report", stock: "Library Stock Report", active: "Active Borrowing Report", overdue: "Overdue Books Report", history: "Library Borrowing History" } as const)[reportView];
  const reportLoans = reportView === "active" ? active : reportView === "overdue" ? overdue : loans;
  const showStock = reportView === "complete" || reportView === "stock";
  const showHistory = reportView === "complete" || reportView === "active" || reportView === "overdue" || reportView === "history";

  async function saveSettings() {
    const s = draft ?? settings;
    const { error } = await supabase.from("library_settings").upsert({ school_id: sid, ...s, updated_at: new Date().toISOString() });
    if (error) toast.error(error.message);
    else { setDraft(null); toast.success("Library rules saved."); refresh(); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="space-y-1 text-sm font-medium">
          Report to print
          <Select value={reportView} onValueChange={(v) => setReportView(v as typeof reportView)}>
            <SelectTrigger className="w-64"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="complete">Complete library report</SelectItem>
              <SelectItem value="stock">Stock register</SelectItem>
              <SelectItem value="active">Currently issued books</SelectItem>
              <SelectItem value="overdue">Overdue books</SelectItem>
              <SelectItem value="history">Borrowing history</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print / Save as PDF</Button>
      </div>

      {canManage && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3 print:hidden">
          <h3 className="w-full text-sm font-semibold">Library rules (management only)</h3>
          {([["loan_days", "Loan days"], ["max_renewals", "Max renewals"], ["max_books", "Max books per borrower"]] as const).map(([key, label]) => (
            <label key={key} className="text-xs">
              {label}
              <Input
                type="number" className="mt-1 w-28" min={1}
                value={(draft ?? settings)[key]}
                onChange={(e) => setDraft((d) => ({ ...(d ?? settings), [key]: Number(e.target.value) || (d ?? settings)[key] }))}
              />
            </label>
          ))}
          <Button size="sm" onClick={saveSettings} disabled={!draft}>Save rules</Button>
        </div>
      )}

      <article className="library-print-report rounded-xl border bg-card p-6 print:border-0 print:bg-white print:p-0 print:text-black">
        <ReportLetterhead title={reportTitle} printOnly />
        <h2 className="text-lg font-bold print:hidden">{reportTitle} — {schoolName}</h2>
        <p className="text-sm text-muted-foreground print:text-black">Generated {today} · Loan period {settings.loan_days} days · Max {settings.max_books} books per borrower</p>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="rounded-lg border p-3"><p className="text-xl font-bold">{resources.length}</p><p className="text-muted-foreground">Titles</p></div>
          <div className="rounded-lg border p-3"><p className="text-xl font-bold">{totals.total}</p><p className="text-muted-foreground">Copies</p></div>
          <div className="rounded-lg border p-3"><p className="text-xl font-bold">{active.length}</p><p className="text-muted-foreground">On loan</p></div>
          <div className="rounded-lg border p-3"><p className="text-xl font-bold">{overdue.length}</p><p className="text-muted-foreground">Overdue</p></div>
        </div>

        {showStock && <section className="mt-5 break-inside-avoid">
        <h3 className="font-semibold">Stock by title</h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="border-b text-left text-muted-foreground"><tr>{["Title", "Category", "Shelf", "Copies", "Available", "On loan"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {resources.map((r) => {
                const stock = summarizeCopies(copies.filter((c) => c.resource_id === r.id));
                return (
                  <tr key={r.id}>
                    <td className="p-2 font-medium">{r.title}</td>
                    <td className="p-2">{LIBRARY_CATEGORY_LABELS[r.category as keyof typeof LIBRARY_CATEGORY_LABELS] ?? r.category}</td>
                    <td className="p-2">{r.shelf_location ?? "—"}</td>
                    <td className="p-2">{stock.total}</td>
                    <td className="p-2">{stock.available}</td>
                    <td className="p-2">{stock.issued}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        </section>}
        {showHistory && <section className="mt-5">
        <h3 className="font-semibold">{reportView === "active" ? "Currently issued books" : reportView === "overdue" ? "Overdue books" : "Borrowing history"} ({reportLoans.length} records)</h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b text-left text-muted-foreground"><tr>{["Copy", "Title", "Borrower", "Issued", "Due", "Returned", "Condition"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {reportLoans.map((l) => {
                const copy = copyInfo.get(l.copy_id);
                return (
                  <tr key={l.id}>
                    <td className="p-2">{copy?.accession_number ?? "—"}</td>
                    <td className="p-2">{resourceName.get(copy?.resource_id ?? "") ?? "—"}</td>
                    <td className="p-2 font-medium">{l.borrower_name}{l.assessment_number ? ` (${l.assessment_number})` : ""}</td>
                    <td className="p-2">{l.issued_at.slice(0, 10)}</td>
                    <td className="p-2">{l.due_date}</td>
                    <td className="p-2">{l.returned_at ? l.returned_at.slice(0, 10) : "on loan"}</td>
                    <td className="p-2">{l.return_condition ? COPY_CONDITION_LABELS[l.return_condition as keyof typeof COPY_CONDITION_LABELS] : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </section>}
        <footer className="mt-8 hidden border-t pt-3 text-xs print:block">
          <p>Library records generated by Worshipper Edu. This report is for official school record-keeping.</p>
          <div className="mt-8 grid grid-cols-2 gap-8">
            <p className="border-t border-black pt-1">Librarian / Teacher signature &amp; date</p>
            <p className="border-t border-black pt-1">Headteacher / Authorised officer signature &amp; date</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
