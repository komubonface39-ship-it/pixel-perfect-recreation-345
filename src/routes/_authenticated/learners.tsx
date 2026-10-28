import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { nextGrade } from "@/lib/grades";
import { useState } from "react";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/learners")({
  head: () => ({ meta: [{ title: brandTitle("Learners") }, { name: "description", content: "Manage learner enrolment and grade progression." }, { property: "og:title", content: brandTitle("Learners") }, { property: "og:description", content: "Manage learner enrolment and grade progression." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Learners,
});


const empty = { assessment_number: "", admission_number: "", first_name: "", last_name: "", gender: "Female", date_of_birth: "", grade: "Grade 1", stream: "A", guardian_name: "", guardian_phone: "", guardian_email: "", previous_school: "" };

function Learners() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [grade, setGrade] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const sid = school?.id;

  const { data: learners = [] } = useQuery({
    queryKey: ["learners", sid],
    enabled: !!sid,
    queryFn: async () => {
      const { data, error } = await supabase.from("learners").select("*").eq("school_id", sid!).order("last_name");
      if (error) throw error;
      return data;
    },
  });

  const filtered = learners.filter((l) => {
    const s = `${l.first_name} ${l.last_name} ${l.admission_number} ${l.assessment_number}`.toLowerCase();
    return s.includes(q.toLowerCase()) && (grade === "all" || l.grade === grade);
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as typeof empty;
    const { error } = await supabase.from("learners").insert({ ...cleaned, date_of_birth: form.date_of_birth || null, school_id: sid! });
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
    const next = nextGrade(grade);
    const ids = filtered.filter((l) => l.status === "active").map((l) => l.id);
    if (!ids.length) return;
    if (!confirm(`${next ? `Promote ${ids.length} learner(s) to ${next}` : `Mark ${ids.length} learner(s) as graduated`}?`)) return;
    const { error } = await supabase.from("learners").update(next ? { grade: next } : { status: "graduated" }).in("id", ids);
    if (error) { toast.error(error.message); return; }
    toast.success("Done");
    qc.invalidateQueries({ queryKey: ["learners", sid] });
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const f = (k: keyof typeof empty) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <>
      <PageHeader
        title="Learners"
        subtitle={`${learners.length} enrolled at ${school.name}`}
        action={
          canManage && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button>Register learner</Button></DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle>New learner</DialogTitle></DialogHeader>
                <form onSubmit={save} className="grid grid-cols-2 gap-3">
                  <div className="col-span-2 space-y-1.5"><Label>Assessment number (permanent)</Label><Input required {...f("assessment_number")} /></div>
                  <div className="space-y-1.5"><Label>First name</Label><Input required {...f("first_name")} /></div>
                  <div className="space-y-1.5"><Label>Last name</Label><Input required {...f("last_name")} /></div>
                  <div className="space-y-1.5"><Label>Admission no.</Label><Input required {...f("admission_number")} /></div>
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
                    <Select value={form.grade} onValueChange={(v) => setForm({ ...form, grade: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5"><Label>Stream</Label><Input required {...f("stream")} /></div>
                  <div className="space-y-1.5"><Label>Guardian name</Label><Input {...f("guardian_name")} /></div>
                  <div className="space-y-1.5"><Label>Guardian phone</Label><Input type="tel" {...f("guardian_phone")} /></div>
                  <div className="space-y-1.5"><Label>Guardian email</Label><Input type="email" {...f("guardian_email")} /></div>
                  <div className="space-y-1.5"><Label>Previous school</Label><Input {...f("previous_school")} /></div>
                  <Button type="submit" className="col-span-2">Save learner</Button>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />
      <div className="mb-4 flex flex-wrap gap-3">
        <Input placeholder="Search name, admission or assessment no." value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={grade} onValueChange={setGrade}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All grades</SelectItem>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
        </Select>
        {canManage && grade !== "all" && filtered.length > 0 && (
          <Button variant="outline" onClick={promote}>{nextGrade(grade) ? `Promote to ${nextGrade(grade)}` : "Mark as graduated"}</Button>
        )}
      </div>
      {filtered.length === 0 ? (
        <EmptyState>No learners found.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Assessment no.</TableHead><TableHead>Adm.</TableHead><TableHead>Class</TableHead><TableHead>Guardian</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {filtered.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium"><Link to="/learners/$id" params={{ id: l.id }} className="text-primary hover:underline">{l.first_name} {l.last_name}</Link></TableCell>
                  <TableCell>{l.assessment_number}</TableCell>
                  <TableCell>{l.admission_number}</TableCell>
                  <TableCell>{l.grade} {l.stream}</TableCell>
                  <TableCell>{l.guardian_name}{l.guardian_phone ? ` · ${l.guardian_phone}` : ""}</TableCell>
                  <TableCell><Badge variant="secondary" className="capitalize">{l.status}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
