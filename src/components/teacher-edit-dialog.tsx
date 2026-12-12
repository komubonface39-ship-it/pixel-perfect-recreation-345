import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { classLabel } from "@/lib/class-match";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Database } from "@/integrations/supabase/types";

export type TeacherRow = Database["public"]["Tables"]["teachers"]["Row"];
const NONE = "__none";
export const DESIGNATIONS = ["Headteacher / Principal", "Deputy Headteacher", "Senior Teacher", "Head of Department", "Class Teacher", "Subject Teacher", "Intern Teacher"];
export const EMPLOYMENT_TYPES = ["TSC permanent", "TSC intern", "Board of Management", "Contract", "Volunteer"];

/** Trims the text fields of a teacher edit; blanks become null so optional details stay empty rather than "". */
export function teacherPatch(f: Record<string, string>) {
  const t = (k: string) => (f[k] ?? "").trim();
  const n = (k: string) => t(k) || null;
  return {
    teacher_code: t("teacher_code"), first_name: t("first_name"), last_name: t("last_name"),
    tsc_number: n("tsc_number"), national_id: n("national_id"), phone: n("phone"), email: n("email")?.toLowerCase() ?? null,
    gender: n("gender"), designation: n("designation"), staff_role: n("staff_role"),
    employment_type: n("employment_type"), employment_date: n("employment_date"), notes: n("notes"), status: t("status") || "active",
  };
}

const KEYS = ["teacher_code", "first_name", "last_name", "tsc_number", "national_id", "phone", "email", "gender", "designation", "staff_role", "employment_type", "employment_date", "notes", "status"] as const;

/** Full staff-record editor for school managers. Updates the existing row only, so no second teacher is ever created. */
export function TeacherEditDialog({ teacher, onClose, onEditSubjects }: { teacher: TeacherRow; onClose: () => void; onEditSubjects: () => void }) {
  const qc = useQueryClient();
  const sid = teacher.school_id;
  const [f, setF] = useState<Record<string, string>>(() => Object.fromEntries(KEYS.map((k) => [k, teacher[k] ?? ""])));
  const [busy, setBusy] = useState(false);
  const classes = useQuery({
    queryKey: ["classes-list", sid],
    queryFn: async () => (await supabase.from("classes").select("*").eq("school_id", sid).order("grade")).data ?? [],
  });
  const [mine, setMine] = useState<Set<string> | null>(null);
  useEffect(() => { if (classes.data && !mine) setMine(new Set(classes.data.filter((c) => c.class_teacher_id === teacher.id).map((c) => c.id))); }, [classes.data, mine, teacher.id]);
  const history = useQuery({
    queryKey: ["teacher-audit", teacher.id],
    queryFn: async () => {
      const { data } = await supabase.from("audit_log").select("user_id, action, created_at").eq("school_id", sid).eq("entity", "teachers").eq("entity_id", teacher.id).order("created_at", { ascending: false }).limit(5);
      const ids = [...new Set((data ?? []).map((r) => r.user_id).filter((x): x is string => !!x))];
      const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
      const name = new Map((people ?? []).map((p) => [p.id, p.full_name]));
      return (data ?? []).map((r) => ({ ...r, who: (r.user_id && name.get(r.user_id)) || "A school administrator" }));
    },
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const pick = (k: string, label: string, options: string[]) => (
    <div className="space-y-1.5"><Label>{label}</Label>
      <Select value={f[k] || NONE} onValueChange={(v) => setF({ ...f, [k]: v === NONE ? "" : v })}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value={NONE}>Not set</SelectItem>{[...new Set([...options, ...(f[k] ? [f[k]!] : [])])].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
      </Select></div>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data, error } = await supabase.from("teachers").update(teacherPatch(f)).eq("id", teacher.id).eq("school_id", sid).select("id");
      if (error) throw new Error(error.code === "23505" ? "That Teacher ID is already used by another teacher in this school." : error.message);
      if (!data?.length) throw new Error("You are not allowed to edit this teacher.");
      for (const c of classes.data ?? []) {
        const want = mine?.has(c.id) ?? false, has = c.class_teacher_id === teacher.id;
        if (want === has) continue;
        const r = await supabase.from("classes").update({ class_teacher_id: want ? teacher.id : null }).eq("id", c.id).eq("school_id", sid);
        if (r.error) throw new Error(`Details saved, but ${classLabel(c.grade, c.stream)} could not be updated: ${r.error.message}`);
      }
      toast.success("Teacher details saved. Timetables, plans and reports now show the new details.");
      await qc.invalidateQueries();
      onClose();
    } catch (err) { toast.error(err instanceof Error ? err.message : "The details could not be saved."); }
    finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle className="break-words pr-6">Edit teacher · {teacher.first_name} {teacher.last_name}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="te-first">First name</Label><Input id="te-first" required maxLength={80} value={f["first_name"]} onChange={set("first_name")} /></div>
          <div className="space-y-1.5"><Label htmlFor="te-last">Last name</Label><Input id="te-last" required maxLength={80} value={f["last_name"]} onChange={set("last_name")} /></div>
          <div className="space-y-1.5"><Label htmlFor="te-code">Teacher ID</Label><Input id="te-code" required maxLength={40} value={f["teacher_code"]} onChange={set("teacher_code")} /></div>
          <div className="space-y-1.5"><Label htmlFor="te-tsc">TSC number</Label><Input id="te-tsc" maxLength={30} value={f["tsc_number"]} onChange={set("tsc_number")} /></div>
          <div className="space-y-1.5"><Label htmlFor="te-nid">National ID number</Label><Input id="te-nid" maxLength={40} value={f["national_id"]} onChange={set("national_id")} /></div>
          {pick("gender", "Gender", ["Female", "Male"])}
          <div className="space-y-1.5"><Label htmlFor="te-phone">Phone number</Label><Input id="te-phone" type="tel" maxLength={40} value={f["phone"]} onChange={set("phone")} /></div>
          <div className="space-y-1.5"><Label htmlFor="te-email">Email address</Label><Input id="te-email" type="email" maxLength={200} value={f["email"]} onChange={set("email")} /></div>
          {pick("designation", "Designation", DESIGNATIONS)}
          <div className="space-y-1.5"><Label htmlFor="te-role">Staff role / responsibility</Label><Input id="te-role" maxLength={120} placeholder="e.g. Games master" value={f["staff_role"]} onChange={set("staff_role")} /></div>
          {pick("employment_type", "Employment terms", EMPLOYMENT_TYPES)}
          <div className="space-y-1.5"><Label htmlFor="te-date">Date employed</Label><Input id="te-date" type="date" value={f["employment_date"]} onChange={set("employment_date")} /></div>
          <div className="space-y-1.5"><Label>Status</Label>
            <Select value={f["status"] || "active"} onValueChange={(v) => setF({ ...f, status: v })}>
              <SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger>
              <SelectContent>{[...new Set(["active", "on leave", "transferred", "inactive", f["status"] || "active"])].map((o) => <SelectItem key={o} value={o}>{o[0]!.toUpperCase() + o.slice(1)}</SelectItem>)}</SelectContent>
            </Select></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="te-notes">Other details</Label><Textarea id="te-notes" maxLength={1000} rows={2} value={f["notes"]} onChange={set("notes")} /></div>
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium">Class teacher of</legend>
            {!classes.data?.length ? <p className="text-xs text-muted-foreground">No classes have been set up yet.</p> : (
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2">{classes.data.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5 text-sm"><input type="checkbox" className="size-4" checked={mine?.has(c.id) ?? false}
                  onChange={(e) => { const n = new Set(mine); if (e.target.checked) n.add(c.id); else n.delete(c.id); setMine(n); }} />{classLabel(c.grade, c.stream)}</label>
              ))}</div>
            )}
            <p className="mt-1 text-xs text-muted-foreground">Ticking a class replaces its current class teacher.</p>
          </fieldset>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2 border-t pt-3 text-sm">
            <span className="text-muted-foreground">Subjects taught and the grades for each subject:</span>
            <Button type="button" variant="outline" size="sm" onClick={onEditSubjects}>Edit subjects and grades</Button>
          </div>
          {!!history.data?.length && (
            <div className="sm:col-span-2 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">Edit history</p>
              {history.data.map((h, i) => <p key={i}>{h.action === "insert" ? "Added" : "Edited"} by {h.who} on {new Date(h.created_at).toLocaleString()}</p>)}
            </div>
          )}
          <Button type="submit" disabled={busy} className="sm:col-span-2">{busy ? "Saving…" : "Save changes"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Lets a signed-in teacher correct their own phone, gender and National ID; everything else stays with the school office. */
export function MyStaffProfile({ teacher, onSaved }: { teacher: TeacherRow; onSaved: () => void }) {
  const [phone, setPhone] = useState(teacher.phone ?? "");
  const [gender, setGender] = useState(teacher.gender ?? "");
  const [nid, setNid] = useState(teacher.national_id ?? "");
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.rpc("update_my_staff_profile", { _teacher: teacher.id, _phone: phone, _gender: gender, _national_id: nid });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Your details were saved."); onSaved();
  }
  return (
    <form onSubmit={save} className="mb-6 rounded-xl border bg-card p-5">
      <h2 className="font-semibold">My staff profile</h2>
      <p className="text-xs text-muted-foreground">{teacher.first_name} {teacher.last_name} · ID {teacher.teacher_code}{teacher.tsc_number ? ` · TSC ${teacher.tsc_number}` : ""}. Ask the school office to change your name, TSC number, email or duties.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div className="space-y-1.5"><Label htmlFor="my-phone">Phone number</Label><Input id="my-phone" type="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Gender</Label>
          <Select value={gender || NONE} onValueChange={(v) => setGender(v === NONE ? "" : v)}>
            <SelectTrigger aria-label="Gender"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value={NONE}>Not set</SelectItem><SelectItem value="Female">Female</SelectItem><SelectItem value="Male">Male</SelectItem></SelectContent>
          </Select></div>
        <div className="space-y-1.5"><Label htmlFor="my-nid">National ID number</Label><Input id="my-nid" maxLength={40} value={nid} onChange={(e) => setNid(e.target.value)} /></div>
      </div>
      <Button type="submit" size="sm" className="mt-3" disabled={busy}>Save my details</Button>
    </form>
  );
}
