import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { MyStaffProfile, TeacherEditDialog } from "@/components/teacher-edit-dialog";
import { TeacherSubjectEditor } from "@/routes/-teacher-subject-editor";
import { linkTeacherAccount } from "@/lib/staff-attendance.functions";
import { decodeTeachingSubjects } from "@/lib/teacher-subjects";
import { TeacherHolidayRosterDownload } from "@/components/teacher-holiday-roster-download";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/teachers")({
  head: () => ({ meta: [{ title: brandTitle("Teachers") }, { name: "description", content: "Manage teacher records and learning-area assignments." }, { property: "og:title", content: brandTitle("Teachers") }, { property: "og:description", content: "Manage teacher records and learning-area assignments." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Teachers,
});

const empty = { teacher_code: "", tsc_number: "", first_name: "", last_name: "", email: "", phone: "", subjects: "" };

function Teachers() {
  const { school, canManage, email, roles } = useSchool();
  const canLinkTeacherAccounts = roles.some((role) => role === "headteacher" || role === "deputy_headteacher");
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<Database["public"]["Tables"]["teachers"]["Row"] | null>(null);
  const [details, setDetails] = useState<Database["public"]["Tables"]["teachers"]["Row"] | null>(null);
  const [linkingTeacher, setLinkingTeacher] = useState<Database["public"]["Tables"]["teachers"]["Row"] | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const sid = school?.id;
  const linkAccount = useServerFn(linkTeacherAccount);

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

  async function linkAccountToTeacher(e: React.FormEvent) {
    e.preventDefault();
    if (!sid || !canLinkTeacherAccounts || !linkingTeacher) return;
    setLinkBusy(true);
    try {
      await linkAccount({
        data: {
          email: accountEmail,
          schoolId: sid,
          teacherId: linkingTeacher.id,
        },
      });
      toast.success("Teacher account linked");
      setLinkingTeacher(null);
      setAccountEmail("");
      qc.invalidateQueries({ queryKey: ["teachers", sid] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not link this account.");
    } finally {
      setLinkBusy(false);
    }
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const activeTeachers = teachers.filter((teacher) => teacher.status === "active");
  const archivedTeachers = teachers.filter((teacher) => teacher.status !== "active");
  const visibleTeachers = showArchived && canManage ? archivedTeachers : activeTeachers;
  const me = email ? activeTeachers.find((t) => t.email?.toLowerCase() === email.toLowerCase()) : undefined;
  const f = (k: keyof typeof empty) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <>
      <PageHeader
        title="Teachers"
        subtitle={`${activeTeachers.length} active · ${archivedTeachers.length} inactive archived`}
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
      {canManage && archivedTeachers.length > 0 && (
        <div className="mb-4 flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={() => setShowArchived((value) => !value)}>
            {showArchived ? "Hide inactive teachers" : `View inactive teachers (${archivedTeachers.length})`}
          </Button>
        </div>
      )}
      {me && <MyStaffProfile key={me.id} teacher={me} onSaved={() => qc.invalidateQueries({ queryKey: ["teachers", sid] })} />}
      {visibleTeachers.length === 0 ? (
        <EmptyState>{showArchived ? "No inactive teachers." : "No active teachers yet."}</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTeachers.map((t) => (
            <div key={t.id} className="rounded-xl border bg-card p-5">
              <div className="flex items-center gap-2"><h3 className="font-semibold">{t.first_name} {t.last_name}</h3>{t.status !== "active" && <Badge variant="outline">Inactive</Badge>}</div>
              <p className="text-xs text-muted-foreground">ID {t.teacher_code}{t.tsc_number ? ` · TSC ${t.tsc_number}` : ""}</p>
              {(t.designation || t.staff_role) && <p className="mt-1 text-xs">{[t.designation, t.staff_role].filter(Boolean).join(" · ")}</p>}
              <p className="mt-2 break-words text-sm">{t.email}{t.phone ? ` · ${t.phone}` : ""}</p>
              <p className="mt-2 text-xs">
                {t.auth_user_id
                  ? <Badge variant="secondary">Account linked</Badge>
                  : canLinkTeacherAccounts && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setLinkingTeacher(t);
                        setAccountEmail(t.email ?? "");
                      }}
                    >
                      Link existing account
                    </Button>
                  )}
              </p>
              <div className="mt-3 flex flex-wrap gap-1">{decodeTeachingSubjects(t.subjects).map((s, i) => <Badge key={`${s.id ?? s.name}-${i}`} variant="secondary" className="max-w-full whitespace-normal">{s.name}{s.grades.length ? ` · ${s.grades.join(", ")}` : ""}</Badge>)}</div>
              {canManage && <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" onClick={() => setDetails(t)}>Edit</Button><Button variant="outline" size="sm" onClick={() => setEditing(t)}>Edit Subjects</Button></div>}
            </div>
          ))}
        </div>
      )}
      {details && details.school_id === sid && canManage && <TeacherEditDialog key={details.id} teacher={details} onClose={() => setDetails(null)} onEditSubjects={() => { setEditing(details); setDetails(null); }} />}
      {editing && editing.school_id === sid && canManage && <TeacherSubjectEditor key={editing.id} teacher={editing} onClose={() => setEditing(null)} />}
      <Dialog
        open={!!linkingTeacher}
        onOpenChange={(open) => {
          if (!open) {
            setLinkingTeacher(null);
            setAccountEmail("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader><DialogTitle>Link existing teacher account</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            Enter the email of an existing account with the an eligible staff role (School Administrator, Headteacher, Deputy Headteacher, Teacher, Class Teacher, Sports Coordinator, Career Guidance Teacher, Librarian or Competition Official or a custom Other Staff title) at {school.name}. No account or teacher record will be created.
          </p>
          <form onSubmit={linkAccountToTeacher} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="teacher-account-email">Account email</Label>
              <Input
                id="teacher-account-email"
                type="email"
                required
                value={accountEmail}
                onChange={(event) => setAccountEmail(event.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setLinkingTeacher(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={linkBusy || !canLinkTeacherAccounts}>
                {linkBusy ? "Linking…" : "Link account"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <TeacherHolidayRosterDownload />
    </>
  );
}
