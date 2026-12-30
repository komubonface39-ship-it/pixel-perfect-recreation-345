import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string; stream: string | null };
type Resource = { id: string; title: string; subject: string | null; grades: string[] };
type Copy = { id: string; resource_id: string; accession_number: string; condition: string; status: string };
type Loan = { id: string; copy_id: string; learner_id: string | null; borrower_name: string; assessment_number: string | null; issued_at: string; due_date: string; returned_at: string | null; return_condition: string | null };

export function LearnerTextbookManagement() {
  const { school, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");
  const [copyId, setCopyId] = useState("");
  const [busy, setBusy] = useState(false);

  const { data, isPending, isError } = useQuery({
    queryKey: ["learner-textbook-management", sid],
    enabled: Boolean(sid),
    queryFn: async () => {
      const [learnersResult, resourcesResult, copiesResult, loansResult] = await Promise.all([
        supabase.from("learners").select("id,first_name,last_name,assessment_number,grade,stream").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("library_resources").select("id,title,subject,grades").eq("school_id", sid!).eq("category", "textbook").order("title"),
        supabase.from("library_copies").select("id,resource_id,accession_number,condition,status").eq("school_id", sid!).order("accession_number"),
        supabase.from("library_loans").select("id,copy_id,learner_id,borrower_name,assessment_number,issued_at,due_date,returned_at,return_condition").eq("school_id", sid!).eq("borrower_type", "learner").order("issued_at", { ascending: false }),
      ]);
      const failure = [learnersResult, resourcesResult, copiesResult, loansResult].find((result) => result.error);
      if (failure?.error) throw failure.error;
      return {
        learners: (learnersResult.data ?? []) as Learner[],
        resources: (resourcesResult.data ?? []) as Resource[],
        copies: (copiesResult.data ?? []) as Copy[],
        loans: (loansResult.data ?? []) as Loan[],
      };
    },
  });

  const learners = data?.learners ?? [];
  const resources = data?.resources ?? [];
  const copies = data?.copies ?? [];
  const loans = data?.loans ?? [];
  const selectedLearner = learners.find((learner) => learner.id === learnerId);
  const activeLoans = loans.filter((loan) => !loan.returned_at);
  const issuedCopyIds = new Set(activeLoans.map((loan) => loan.copy_id));
  const resourceById = useMemo(() => new Map(resources.map((resource) => [resource.id, resource])), [resources]);
  const copyById = useMemo(() => new Map(copies.map((copy) => [copy.id, copy])), [copies]);
  const availableCopies = copies.filter((copy) => copy.status === "available" && !issuedCopyIds.has(copy.id));
  const learnerLoans = activeLoans.filter((loan) => loan.learner_id === learnerId);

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
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.from("library_loans").update({
      returned_at: new Date().toISOString(),
      return_condition: "good",
      received_by: userId,
      notes: "Returned through Learner Administration.",
    }).eq("id", loan.id).eq("school_id", sid!).is("returned_at", null);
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
      <PageHeader title="Textbook Management" subtitle="Issue textbooks to individual learners and keep a record of every book currently held." />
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
        <EmptyState>No textbook titles are registered yet. First add textbook titles and physical copies in the Library catalogue, then issue them here.</EmptyState>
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
      <p className="text-xs text-muted-foreground">Book copies are shared with the school's Library inventory. Each issue is recorded against one learner and one physical copy; returns update the same loan record. The default return date is 31 December of the current year.</p>
    </section>
  );
}
