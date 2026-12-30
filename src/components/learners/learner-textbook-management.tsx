import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string; stream: string | null };
type Resource = { id: string; title: string; author: string | null; subject: string | null; isbn: string | null; grades: string[] };
type Copy = { id: string; resource_id: string; accession_number: string; condition: string; status: string };
type Loan = { id: string; copy_id: string; learner_id: string | null; borrower_name: string; assessment_number: string | null; issued_at: string; due_date: string; returned_at: string | null; return_condition: string | null };

const emptyBook = { title: "", author: "", subject: "", grade: "", publisher: "", edition: "", isbn: "", shelf_location: "", copies: "0" };

export function LearnerTextbookManagement() {
  const { school, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [copyId, setCopyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [showBookForm, setShowBookForm] = useState(false);
  const [book, setBook] = useState(emptyBook);

  const { data, isPending, isError } = useQuery({
    queryKey: ["learner-textbook-management", sid],
    enabled: Boolean(sid),
    queryFn: async () => {
      const [learnersResult, resourcesResult, catalogueResult, copiesResult, loansResult] = await Promise.all([
        supabase.from("learners").select("id,first_name,last_name,assessment_number,grade,stream").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("library_resources").select("id,title,author,subject,grades,isbn").eq("school_id", sid!).eq("category", "textbook").order("title"),
        supabase.from("library_resources").select("id,title,author,subject,isbn").eq("school_id", sid!),
        supabase.from("library_copies").select("id,resource_id,accession_number,condition,status").eq("school_id", sid!).order("accession_number"),
        supabase.from("library_loans").select("id,copy_id,learner_id,borrower_name,assessment_number,issued_at,due_date,returned_at,return_condition").eq("school_id", sid!).eq("borrower_type", "learner").order("issued_at", { ascending: false }),
      ]);
      const failure = [learnersResult, resourcesResult, catalogueResult, copiesResult, loansResult].find((result) => result.error);
      if (failure?.error) throw failure.error;
      return {
        learners: (learnersResult.data ?? []) as Learner[],
        resources: (resourcesResult.data ?? []) as Resource[],
        catalogue: catalogueResult.data ?? [],
        copies: (copiesResult.data ?? []) as Copy[],
        loans: (loansResult.data ?? []) as Loan[],
      };
    },
  });

  const learners = data?.learners ?? [];
  const resources = data?.resources ?? [];
  const catalogue = data?.catalogue ?? [];
  const copies = data?.copies ?? [];
  const loans = data?.loans ?? [];
  const selectedLearner = learners.find((learner) => learner.id === learnerId);
  const activeLoans = loans.filter((loan) => !loan.returned_at);
  const issuedCopyIds = new Set(activeLoans.map((loan) => loan.copy_id));
  const resourceById = useMemo(() => new Map(resources.map((resource) => [resource.id, resource])), [resources]);
  const copyById = useMemo(() => new Map(copies.map((copy) => [copy.id, copy])), [copies]);
  const availableCopies = copies.filter((copy) => copy.status === "available" && !issuedCopyIds.has(copy.id));
  const learnerLoans = activeLoans.filter((loan) => loan.learner_id === learnerId);

  async function registerBook(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sid || busy) return;
    const title = book.title.trim();
    const copyCount = Number(book.copies);
    if (!title) return toast.error("Enter the textbook title.");
    if (!Number.isInteger(copyCount) || copyCount < 0 || copyCount > 500) return toast.error("Enter a valid copy count between 0 and 500.");
    const normalized = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase();
    const duplicate = catalogue.find((resource) =>
      (book.isbn.trim() && normalized(resource.isbn) === normalized(book.isbn)) ||
      (normalized(resource.title) === normalized(title) &&
        normalized(resource.author) === normalized(book.author) &&
        normalized(resource.subject) === normalized(book.subject))
    );
    if (duplicate) {
      toast.warning(`This textbook is already in the shared Library catalogue: “${duplicate.title}”. Use the existing title and add copies in Library Management.`);
      return;
    }
    setBusy(true);
    try {
      const { data: created, error } = await supabase.from("library_resources").insert({
        school_id: sid,
        title,
        author: book.author.trim() || null,
        subject: book.subject.trim() || null,
        grades: book.grade ? [book.grade] : [],
        publisher: book.publisher.trim() || null,
        edition: book.edition.trim() || null,
        isbn: book.isbn.trim() || null,
        shelf_location: book.shelf_location.trim() || null,
        category: "textbook",
      }).select("id").single();
      if (error) throw error;

      if (copyCount > 0) {
        const stamp = Date.now().toString(36).toUpperCase();
        const rows = Array.from({ length: copyCount }, (_, index) => ({
          school_id: sid,
          resource_id: created.id,
          accession_number: `TXT-${stamp}-${String(index + 1).padStart(3, "0")}`,
          condition: "good",
          status: "available",
        }));
        const { error: copiesError } = await supabase.from("library_copies").insert(rows);
        if (copiesError) throw copiesError;
      }
      toast.success(copyCount ? "Textbook registered and physical copies added to Library inventory." : "Textbook details saved. Add physical copies when the school has them.");
      setBook(emptyBook);
      setShowBookForm(false);
      await qc.invalidateQueries({ queryKey: ["learner-textbook-management", sid] });
      await qc.invalidateQueries({ queryKey: ["library-base", sid] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not register this textbook.");
    } finally {
      setBusy(false);
    }
  }

  async function issueBook() {
    if (!sid || !selectedLearner || !copyId || busy) return;
    const copy = copies.find((item) => item.id === copyId);
    if (!copy || copy.status !== "available" || issuedCopyIds.has(copy.id)) {
      toast.error("This book copy is no longer available. Refresh and select another copy.");
      return;
    }
    const resource = resourceById.get(copy.resource_id);
    if (!resource) return;
    setBusy(true);
    const dueDate = `${new Date().getFullYear()}-12-31`;
    const { error } = await supabase.from("library_loans").insert({
      school_id: sid,
      copy_id: copy.id,
      borrower_type: "learner",
      learner_id: selectedLearner.id,
      borrower_name: `${selectedLearner.first_name} ${selectedLearner.last_name}`,
      assessment_number: selectedLearner.assessment_number,
      issued_by: userId,
      due_date: dueDate,
      notes: "Textbook issued through Learner Administration.",
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      toast.success(`${resource.title} issued to ${selectedLearner.first_name}.`);
      setCopyId("");
      await qc.invalidateQueries({ queryKey: ["learner-textbook-management", sid] });
      await qc.invalidateQueries({ queryKey: ["library-base", sid] });
    }
  }

  async function returnBook(loan: Loan) {
    if (busy || !sid) return;
    setBusy(true);
    const { error } = await supabase.from("library_loans").update({
      returned_at: new Date().toISOString(),
      return_condition: "good",
      received_by: userId,
      notes: "Returned through Learner Administration.",
    }).eq("id", loan.id).eq("school_id", sid).is("returned_at", null);
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Book return recorded.");
      await qc.invalidateQueries({ queryKey: ["learner-textbook-management", sid] });
      await qc.invalidateQueries({ queryKey: ["library-base", sid] });
    }
  }

  if (!school) return <EmptyState>Choose a school to manage learner textbooks.</EmptyState>;

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
      <PageHeader title="Textbook Management" subtitle="Register school textbooks, allocate mandatory books, and record temporary borrowing against each learner." />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Library textbook catalogue</h3>
          <p className="text-sm text-muted-foreground">Search existing titles or manually enter a textbook that is not yet in the Library.</p>
        </div>
        <Button type="button" variant="outline" onClick={() => setShowBookForm((value) => !value)}>
          <Plus className="mr-2 h-4 w-4" />{showBookForm ? "Close registration" : "Register textbook"}
        </Button>
      </div>

      {showBookForm && (
        <form onSubmit={registerBook} className="space-y-3 rounded-lg border bg-muted/20 p-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1 sm:col-span-2 lg:col-span-3"><Label htmlFor="textbook-title">Book title *</Label><Input id="textbook-title" required value={book.title} onChange={(e) => setBook({ ...book, title: e.target.value })} placeholder="Enter the full textbook title" /></div>
            <div className="space-y-1"><Label htmlFor="textbook-author">Author</Label><Input id="textbook-author" value={book.author} onChange={(e) => setBook({ ...book, author: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="textbook-subject">Subject</Label><Input id="textbook-subject" value={book.subject} onChange={(e) => setBook({ ...book, subject: e.target.value })} placeholder="e.g. Mathematics" /></div>
            <div className="space-y-1"><Label htmlFor="textbook-grade">Grade / class</Label><Input id="textbook-grade" value={book.grade} onChange={(e) => setBook({ ...book, grade: e.target.value })} placeholder="e.g. Grade 5" /></div>
            <div className="space-y-1"><Label htmlFor="textbook-publisher">Publisher</Label><Input id="textbook-publisher" value={book.publisher} onChange={(e) => setBook({ ...book, publisher: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="textbook-edition">Edition</Label><Input id="textbook-edition" value={book.edition} onChange={(e) => setBook({ ...book, edition: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="textbook-isbn">ISBN</Label><Input id="textbook-isbn" value={book.isbn} onChange={(e) => setBook({ ...book, isbn: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="textbook-shelf">Shelf location (optional)</Label><Input id="textbook-shelf" value={book.shelf_location} onChange={(e) => setBook({ ...book, shelf_location: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="textbook-copies">Physical copies available now</Label><Input id="textbook-copies" type="number" min="0" max="500" step="1" value={book.copies} onChange={(e) => setBook({ ...book, copies: e.target.value })} /><p className="text-xs text-muted-foreground">Enter 0 to save the book details only. You can add copies later in Library Management.</p></div>
          </div>
          <div className="flex justify-end"><Button type="submit" disabled={busy}><Plus className="mr-2 h-4 w-4" />{busy ? "Saving…" : "Save textbook to Library"}</Button></div>
        </form>
      )}

      <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
        <div className="space-y-1">
          <label className="text-sm font-medium">Select learner</label>
          <Select value={learnerId} onValueChange={(value) => { setLearnerId(value); setCopyId(""); }}>
            <SelectTrigger><SelectValue placeholder="Choose a learner" /></SelectTrigger>
            <SelectContent>{learners.map((learner) => <SelectItem key={learner.id} value={learner.id}>{learner.first_name} {learner.last_name} · {learner.assessment_number} · {learner.grade}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-sm font-medium">Select textbook copy</label>
          <Select value={copyId} onValueChange={setCopyId}>
            <SelectTrigger><SelectValue placeholder="Choose an available textbook" /></SelectTrigger>
            <SelectContent>{availableCopies.map((copy) => {
              const resource = resourceById.get(copy.resource_id);
              return <SelectItem key={copy.id} value={copy.id}>{resource?.title ?? "Textbook"} · {copy.accession_number}</SelectItem>;
            })}</SelectContent>
          </Select>
        </div>
        <Button disabled={!selectedLearner || !copyId || busy} onClick={issueBook}><BookOpen className="mr-2 h-4 w-4" />Issue book</Button>
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        <Badge variant="secondary">{resources.length} textbook titles</Badge>
        <Badge variant="secondary">{copies.length} registered copies</Badge>
        <Badge variant="secondary">{activeLoans.length} books currently issued</Badge>
        <Badge variant="secondary">{availableCopies.length} available copies</Badge>
      </div>

      {isPending ? <p className="py-6 text-center text-sm text-muted-foreground">Loading textbook records…</p> : isError ? <EmptyState>Textbook records could not be loaded. Check that the school's Library module is available and try again.</EmptyState> : !resources.length ? (
        <EmptyState>No textbook titles are registered yet. Use Register textbook above to enter details, even when the school has no physical copies.</EmptyState>
      ) : !learners.length ? <EmptyState>There are no active learners in this school.</EmptyState> : !learnerId ? (
        <EmptyState>Select a learner to view their textbook record and issue books.</EmptyState>
      ) : (
        <div className="space-y-3">
          <div>
            <h3 className="font-semibold">{selectedLearner?.first_name} {selectedLearner?.last_name}</h3>
            <p className="text-xs text-muted-foreground">{selectedLearner?.assessment_number} · {selectedLearner?.grade}{selectedLearner?.stream ? ` · ${selectedLearner.stream}` : ""}</p>
          </div>
          {learnerLoans.length ? learnerLoans.map((loan) => {
            const copy = copyById.get(loan.copy_id);
            const resource = copy ? resourceById.get(copy.resource_id) : undefined;
            return (
              <div key={loan.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                <div>
                  <p className="font-semibold">{resource?.title ?? "Textbook"}</p>
                  <p className="text-xs text-muted-foreground">Copy {copy?.accession_number ?? "—"} · Issued {new Date(loan.issued_at).toLocaleDateString()} · Due {new Date(loan.due_date).toLocaleDateString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>Issued</Badge>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => returnBook(loan)}><RotateCcw className="mr-2 h-4 w-4" />Record return</Button>
                </div>
              </div>
            );
          }) : <EmptyState>No textbooks are currently recorded against this learner.</EmptyState>}
        </div>
      )}
      <p className="text-xs text-muted-foreground">Book details are saved in the school's shared Library catalogue. A title can be registered with zero physical copies, then copies can be added later. Only physical copies can be issued or borrowed.</p>
    </section>
  );
}
