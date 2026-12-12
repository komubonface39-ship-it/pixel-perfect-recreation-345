import { StreamSelect } from "@/components/stream-select";
import { classLabel, streamValue } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { nextGrade } from "@/lib/grades";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { fetchLearnerPage, fetchPromotionIds, LEARNERS_PAGE_SIZE } from "@/lib/learner-directory";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, GRADES } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { BulkRegister } from "@/components/learners/bulk-register";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/learners")({
  head: () => ({ meta: [{ title: brandTitle("Learners") }, { name: "description", content: "Manage learner enrolment and grade progression." }, { property: "og:title", content: brandTitle("Learners") }, { property: "og:description", content: "Manage learner enrolment and grade progression." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Learners,
});


const empty = { assessment_number: "", admission_number: "", first_name: "", last_name: "", gender: "Female", date_of_birth: "", grade: "Grade 1", stream: "", guardian_name: "", guardian_phone: "", guardian_email: "", previous_school: "" };

function Learners() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [grade, setGrade] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [promoting, setPromoting] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const sid = school?.id;

  useEffect(() => {
    const timer = setTimeout(() => { setSearch(q.trim()); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ["learners", sid, grade, search, page],
    enabled: Boolean(sid),
    queryFn: ({ signal }) => {
      if (!sid) throw new Error("Choose a school first.");
      return fetchLearnerPage(supabase, { schoolId: sid, grade, search }, page, signal);
    },
  });
  const learners = data?.learners ?? [];
  const total = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / LEARNERS_PAGE_SIZE));
  useEffect(() => {
    if (data && page >= pages) setPage(pages - 1);
  }, [data, page, pages]);
  const searchPending = q.trim() !== search;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!sid || !canManage) return;
    const cleaned = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as typeof empty;
    const { error } = await supabase.from("learners").insert({ ...cleaned, stream: streamValue(cleaned.stream), date_of_birth: form.date_of_birth || null, school_id: sid });
    if (error) {
      if (error.code === "23505") { toast.error("A learner with this assessment or admission number already exists."); return; }
      { toast.error(error.message); return; }
    }
    toast.success("Learner registered");
    setForm(empty);
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["learners", sid] });
  }

  async function promote() {
    if (!sid || !canManage || grade === "all" || searchPending || promoting) return;
    const next = nextGrade(grade);
    setPromoting(true);
    try {
      const ids = await fetchPromotionIds(supabase, { schoolId: sid, grade, search });
      if (!ids.length) { toast.info("No active learners match these filters."); return; }
      if (!confirm(`${next ? `Promote ${ids.length} learner(s) to ${next}` : `Mark ${ids.length} learner(s) as graduated`}? This includes all matching pages.`)) return;
      for (let i = 0; i < ids.length; i += LEARNERS_PAGE_SIZE) {
        const { error } = await supabase.from("learners").update(next ? { grade: next } : { status: "graduated" })
          .eq("school_id", sid).eq("grade", grade).eq("status", "active").in("id", ids.slice(i, i + LEARNERS_PAGE_SIZE));
        if (error) throw error;
      }
      toast.success("Done");
    } catch {
      toast.error("Promotion could not be completed. Check the register before retrying; earlier batches may have saved.");
    } finally {
      setPromoting(false);
      qc.invalidateQueries({ queryKey: ["learners", sid] });
    }
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const f = (k: keyof typeof empty) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <>
      <PageHeader
        title="Learners"
        subtitle={`${data ? `${total} matching learner(s)` : "Learner register"} at ${school.name}`}
        action={
          canManage && (
            <div className="flex flex-wrap gap-2">
            <BulkRegister schoolId={school.id} onRegistered={() => qc.invalidateQueries({ queryKey: ["learners", sid] })} />
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button>Register learner</Button></DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>New learner</DialogTitle></DialogHeader>
                <form onSubmit={save} className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1.5"><Label>Assessment number (permanent)</Label><Input required {...f("assessment_number")} /></div>
                  <div className="space-y-1.5"><Label>First name</Label><Input required {...f("first_name")} /></div>
                  <div className="space-y-1.5"><Label>Last name</Label><Input required {...f("last_name")} /></div>
                  <div className="space-y-1.5"><Label>Admission no. <span className="text-muted-foreground">(optional)</span></Label><Input {...f("admission_number")} /></div>
                  <div className="space-y-1.5">
                    <Label>Gender</Label>
                    <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="Female">Female</SelectItem><SelectItem value="Male">Male</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Date of birth</Label><Input type="date" {...f("date_of_birth")} /></div>
                  <div className="space-y-1.5">
                    <Label>Grade</Label>
                    <Select value={form.grade} onValueChange={(v) => setForm({ ...form, grade: v, stream: "" })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Stream <span className="text-muted-foreground">(optional)</span></Label><StreamSelect allowTyping schoolId={sid} grade={form.grade} value={form.stream} onChange={(v) => setForm({ ...form, stream: v })} /></div>
                  <div className="space-y-1.5"><Label>Guardian name</Label><Input {...f("guardian_name")} /></div>
                  <div className="space-y-1.5"><Label>Guardian phone</Label><Input type="tel" {...f("guardian_phone")} /></div>
                  <div className="space-y-1.5"><Label>Guardian email</Label><Input type="email" {...f("guardian_email")} /></div>
                  <div className="space-y-1.5"><Label>Previous school</Label><Input {...f("previous_school")} /></div>
                  <Button type="submit" className="col-span-2">Save learner</Button>
                </form>
              </DialogContent>
            </Dialog>
            </div>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input aria-label="Search learners" placeholder="Search name, admission or assessment no." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={grade} onValueChange={(value) => { setGrade(value); setPage(0); }}>
          <SelectTrigger aria-label="Filter by grade" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All grades</SelectItem>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
        </Select>
        {canManage && grade !== "all" && total > 0 && (
          <Button variant="outline" disabled={promoting || isFetching || searchPending} onClick={promote}>{promoting ? "Promoting…" : nextGrade(grade) ? `Promote to ${nextGrade(grade)}` : "Mark as graduated"}</Button>
        )}
      </div>
      {isError ? (
        <div role="alert" className="space-y-3 py-8"><p>Could not load learners. Please try again.</p><Button variant="outline" onClick={() => refetch()}>Try again</Button></div>
      ) : isPending ? (
        <div role="status" className="py-8 text-muted-foreground">Loading learners…</div>
      ) : learners.length === 0 ? (
        <EmptyState>No learners found.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Assessment no.</TableHead><TableHead>Adm.</TableHead><TableHead>Class</TableHead><TableHead>Guardian</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {learners.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium"><Link to="/learners/$id" params={{ id: l.id }} className="text-primary hover:underline">{l.first_name} {l.last_name}</Link></TableCell>
                  <TableCell>{l.assessment_number}</TableCell>
                  <TableCell>{l.admission_number || <span className="text-muted-foreground">Not assigned</span>}</TableCell>
                  <TableCell>{classLabel(l.grade, l.stream, " ")}</TableCell>
                  <TableCell>{l.guardian_name}{l.guardian_phone ? ` · ${l.guardian_phone}` : ""}</TableCell>
                  <TableCell><Badge variant="secondary" className="capitalize">{l.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {!isError && !isPending && total > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Learner pagination">
          <p role="status" className="text-sm text-muted-foreground">{page * LEARNERS_PAGE_SIZE + 1}–{Math.min((page + 1) * LEARNERS_PAGE_SIZE, total)} of {total} · Page {page + 1} of {pages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" aria-label="Previous page" title="Previous page" disabled={page === 0 || isFetching || searchPending || promoting} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon" aria-label="Next page" title="Next page" disabled={page + 1 >= pages || isFetching || searchPending || promoting} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
          </div>
        </div>
      )}
    </>
  );
}
