import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TeacherSubjectEditor } from "@/routes/-teacher-subject-editor";
import { decodeTeachingSubjects } from "@/lib/teacher-subjects";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/teachers")({
  head: () => ({ meta: [{ title: brandTitle("Teachers") }, { name: "description", content: "Manage teacher records and learning-area assignments." }, { property: "og:title", content: brandTitle("Teachers") }, { property: "og:description", content: "Manage teacher records and learning-area assignments." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Teachers,
});

const empty = { teacher_code: "", tsc_number: "", first_name: "", last_name: "", email: "", phone: "", subjects: "" };

function Teachers() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Database["public"]["Tables"]["teachers"]["Row"] | null>(null);
  const [tscFor, setTscFor] = useState<{ id: string; name: string; value: string } | null>(null);
  async function saveTsc(e: React.FormEvent) {
    e.preventDefault();
    if (!sid || !canManage || !tscFor) return;
    const { data, error } = await supabase.from("teachers").update({ tsc_number: tscFor.value.trim() || null }).eq("id", tscFor.id).eq("school_id", sid).select("id");
    if (error || !data?.length) { toast.error("The TSC number could not be saved."); return; }
    toast.success("TSC number saved. Schemes, lesson plans and records of work now show it.");
    setTscFor(null);
    qc.invalidateQueries({ queryKey: ["teachers", sid] }); qc.invalidateQueries({ queryKey: ["cl-teachers", sid] });
  }
  const sid = school?.id;

  const { data: teachers = [] } = useQuery({
    queryKey: ["teachers", sid],
    enabled: !!sid,
    queryFn: async () => {
      if (!sid) return [];
      const { data, error } = await supabase.from("teachers").select("*").eq("school_id", sid).order("last_name");
      if (error) throw error;
      return data;
    },
  });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!sid || !canManage) return;
    const { error } = await supabase.from("teachers").insert({
      ...form,
      subjects: form.subjects.split(",").map((s) => s.trim()).filter(Boolean),
      school_id: sid,
    });
    if (error) { toast.error(error.code === "23505" ? "That Teacher ID is already used in this school." : error.message); return; }
    toast.success("Teacher added");
    setForm(empty);
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["teachers", sid] });
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const f = (k: keyof typeof empty) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle={`${teachers.length} on staff`}
        action={
          canManage && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button>Add teacher</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>New teacher</DialogTitle></DialogHeader>
                <form onSubmit={save} className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Teacher ID</Label><Input required {...f("teacher_code")} /></div>
                  <div className="space-y-1.5"><Label>TSC number</Label><Input {...f("tsc_number")} /></div>
                  <div className="space-y-1.5"><Label>First name</Label><Input required {...f("first_name")} /></div>
                  <div className="space-y-1.5"><Label>Last name</Label><Input required {...f("last_name")} /></div>
                  <div className="space-y-1.5"><Label>Email</Label><Input type="email" {...f("email")} /></div>
                  <div className="space-y-1.5"><Label>Phone</Label><Input type="tel" {...f("phone")} /></div>
                  <div className="col-span-2 space-y-1.5"><Label>Subjects (comma separated)</Label><Input placeholder="Mathematics, Kiswahili" {...f("subjects")} /></div>
                  <Button type="submit" className="col-span-2">Save teacher</Button>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />
      {teachers.length === 0 ? (
        <EmptyState>No teachers yet.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {teachers.map((t) => (
            <div key={t.id} className="rounded-xl border bg-card p-5">
              <h3 className="font-semibold">{t.first_name} {t.last_name}</h3>
              <p className="text-xs text-muted-foreground">ID {t.teacher_code}{t.tsc_number ? ` · TSC ${t.tsc_number}` : ""}</p>
              <p className="mt-2 text-sm">{t.email}{t.phone ? ` · ${t.phone}` : ""}</p>
              <div className="mt-3 flex flex-wrap gap-1">{decodeTeachingSubjects(t.subjects).map((s, i) => <Badge key={`${s.id ?? s.name}-${i}`} variant="secondary" className="max-w-full whitespace-normal">{s.name}{s.grades.length ? ` · ${s.grades.join(", ")}` : ""}</Badge>)}</div>
              {canManage && <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => setEditing(t)}>Edit Subjects</Button><Button variant="outline" size="sm" onClick={() => setTscFor({ id: t.id, name: `${t.first_name} ${t.last_name}`, value: t.tsc_number ?? "" })}>{t.tsc_number ? "Edit TSC number" : "Add TSC number"}</Button></div>}
            </div>
          ))}
        </div>
      )}
      <Dialog open={!!tscFor} onOpenChange={(o) => !o && setTscFor(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle className="break-words pr-6">TSC number · {tscFor?.name}</DialogTitle></DialogHeader>
          <form onSubmit={saveTsc} className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="tsc-edit">TSC number</Label><Input id="tsc-edit" maxLength={30} value={tscFor?.value ?? ""} onChange={(e) => tscFor && setTscFor({ ...tscFor, value: e.target.value })} /></div>
            <p className="text-xs text-muted-foreground">It is printed beside the teacher's name on schemes of work, lesson plans and records of work.</p>
            <Button type="submit" className="w-full">Save TSC number</Button>
          </form>
        </DialogContent>
      </Dialog>
      {editing && editing.school_id === sid && canManage && <TeacherSubjectEditor key={editing.id} teacher={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
