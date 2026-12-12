import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, GRADES } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { classLabel, streamLabel, streamTaken, streamValue } from "@/lib/class-match";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/classes")({
  head: () => ({ meta: [{ title: brandTitle("Classes & Streams") }, { name: "description", content: "Manage school grades, streams and class teacher assignments." }, { property: "og:title", content: brandTitle("Classes & Streams") }, { property: "og:description", content: "Manage school grades, streams and class teacher assignments." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Classes,
});

type ClassRow = { id: string; grade: string; stream: string | null; class_teacher_id: string | null };

function Classes() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const [grade, setGrade] = useState("Grade 1");
  const [stream, setStream] = useState("");
  const [dialog, setDialog] = useState<{ mode: "rename" | "remove"; row: ClassRow; learners: number | null } | null>(null);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  const { data } = useQuery({
    queryKey: ["classes", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [c, t] = await Promise.all([
        supabase.from("classes").select("*").eq("school_id", sid!),
        supabase.from("teachers").select("id, first_name, last_name").eq("school_id", sid!),
      ]);
      if (c.error) throw c.error;
      return { classes: c.data, teachers: t.data ?? [] };
    },
  });
  // Every page keeps its own copy of the class list, so refresh them all when classes change.
  const refresh = () => qc.invalidateQueries();
  const all: ClassRow[] = data?.classes ?? [];

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (streamTaken(all, grade, stream)) { toast.error(streamValue(stream) ? `${grade} already has a stream called ${streamValue(stream)}.` : `${grade} is already set up without a stream.`); return; }
    const { error } = await supabase.from("classes").insert({ school_id: sid!, grade, stream: streamValue(stream) });
    if (error) { toast.error(error.code === "23505" ? "That stream already exists in this grade." : error.message); return; }
    toast.success(`${classLabel(grade, stream)} added`);
    setStream("");
    refresh();
  }
  async function setTeacher(id: string, tid: string) {
    const { error } = await supabase.from("classes").update({ class_teacher_id: tid === "none" ? null : tid }).eq("id", id);
    if (error) toast.error(error.message);
    refresh();
  }
  async function openDialog(mode: "rename" | "remove", row: ClassRow) {
    setNewName(row.stream ?? "");
    setDialog({ mode, row, learners: null });
    let q = supabase.from("learners").select("id", { count: "exact", head: true }).eq("school_id", sid!).eq("grade", row.grade);
    q = row.stream ? q.eq("stream", row.stream) : q.is("stream", null);
    const { count, error } = await q;
    if (error) { toast.error("Unable to check learners. Please try again."); return; }
    setDialog((d) => (d && d.row.id === row.id ? { ...d, learners: count ?? 0 } : d));
  }
  async function rename(e: React.FormEvent) {
    e.preventDefault();
    if (!dialog) return;
    const { row } = dialog;
    if (streamTaken(all, row.grade, newName, row.id)) { toast.error(streamValue(newName) ? `${row.grade} already has a stream called ${streamValue(newName)}.` : `${row.grade} already has a class without a stream.`); return; }
    setBusy(true);
    const { error } = await supabase.from("classes").update({ stream: streamValue(newName) }).eq("id", row.id);
    setBusy(false);
    if (error) { toast.error(error.code === "23505" ? "That stream already exists in this grade." : error.message); return; }
    toast.success(`Now ${classLabel(row.grade, newName)}`);
    setDialog(null);
    refresh();
  }
  async function remove() {
    if (!dialog) return;
    setBusy(true);
    const { error } = await supabase.from("classes").delete().eq("id", dialog.row.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Class removed");
    setDialog(null);
    refresh();
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const classes = [...all].sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || (a.stream ?? "").localeCompare(b.stream ?? "", undefined, { numeric: true }));
  const blocked = dialog?.mode === "remove" && (dialog.learners ?? 0) > 0;

  return (
    <>
      <PageHeader title="Classes & Streams" subtitle="Set up the grades and streams your school runs. A grade can run without a stream." />
      {canManage && (
        <form onSubmit={add} className="mb-6 flex flex-wrap gap-3 rounded-xl border bg-card p-4">
          <Select value={grade} onValueChange={setGrade}>
            <SelectTrigger className="w-40" aria-label="Grade"><SelectValue /></SelectTrigger>
            <SelectContent>{GRADES.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
          </Select>
          <Input aria-label="Stream name" placeholder="Stream, e.g. A or East (blank = No stream)" value={stream} onChange={(e) => setStream(e.target.value)} className="w-72 max-w-full" />
          <Button type="submit">Add class</Button>
        </form>
      )}
      {classes.length === 0 ? (
        <EmptyState>No classes yet.</EmptyState>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {classes.map((c) => (
            <div key={c.id} className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{c.grade} · {streamLabel(c.stream)}</h3>
                {canManage && (
                  <div className="flex">
                    <Button variant="ghost" size="icon" aria-label={`Rename ${classLabel(c.grade, c.stream)}`} onClick={() => openDialog("rename", c)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Remove ${classLabel(c.grade, c.stream)}`} onClick={() => openDialog("remove", c)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
              </div>
              <p className="mb-1 mt-2 text-xs text-muted-foreground">Class teacher</p>
              <Select value={c.class_teacher_id ?? "none"} onValueChange={(v) => setTeacher(c.id, v)} disabled={!canManage}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not assigned</SelectItem>
                  {data?.teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      )}
      <Dialog open={!!dialog} onOpenChange={(o) => { if (!o) setDialog(null); }}>
        {dialog && (
          <DialogContent>
            {dialog.mode === "rename" ? (
              <form onSubmit={rename} className="space-y-4">
                <DialogHeader>
                  <DialogTitle>Rename stream — {dialog.row.grade}</DialogTitle>
                  <DialogDescription>
                    {dialog.learners === null ? "Checking learners…" : `${dialog.learners} learner${dialog.learners === 1 ? "" : "s"} will follow the new name.`} Marks, attendance, timetables and reports stay attached to this class.
                  </DialogDescription>
                </DialogHeader>
                <Input autoFocus aria-label="New stream name" placeholder="Leave blank for No stream" value={newName} onChange={(e) => setNewName(e.target.value)} />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
                  <Button type="submit" disabled={busy}>Save name</Button>
                </DialogFooter>
              </form>
            ) : (
              <div className="space-y-4">
                <DialogHeader>
                  <DialogTitle>Remove {classLabel(dialog.row.grade, dialog.row.stream)}?</DialogTitle>
                  <DialogDescription>
                    {dialog.learners === null
                      ? "Checking for learners in this class…"
                      : blocked
                        ? `${dialog.learners} learner${dialog.learners === 1 ? " is" : "s are"} in this class. Their records must stay linked; move current learners to another stream first; nothing has been removed.`
                        : "No learners are in this class. It can only be removed if no marks, timetable lessons, progress notes or subject assignments are attached to it."}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
                  <Button type="button" variant="destructive" disabled={busy || blocked || dialog.learners === null} onClick={remove}>Remove class</Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
