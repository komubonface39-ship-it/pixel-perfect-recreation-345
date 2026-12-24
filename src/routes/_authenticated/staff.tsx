import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, ROLE_LABELS, type AppRole } from "@/lib/school-context";
import { grantSchoolRole, listSchoolStaff } from "@/lib/staff.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({ meta: [{ title: brandTitle("Staff Access") }, { name: "description", content: "Manage school-scoped staff roles and access." }, { property: "og:title", content: brandTitle("Staff Access") }, { property: "og:description", content: "Manage school-scoped staff roles and access." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Staff,
});

const GRANTABLE = (Object.keys(ROLE_LABELS) as AppRole[]).filter((r) => r !== "system_admin");

function Staff() {
  const { school, canManage, isSystemAdmin, schools, setSchoolId } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const grant = useServerFn(grantSchoolRole);
  const list = useServerFn(listSchoolStaff);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AppRole>("teacher");
  const [busy, setBusy] = useState(false);

  const { data: staff = [] } = useQuery({
    queryKey: ["staff", sid],
    enabled: !!sid && (canManage || isSystemAdmin),
    queryFn: () => list({ data: { schoolId: sid! } }),
  });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await grant({ data: { email, role, schoolId: sid! } });
      toast.success("Access granted");
      setEmail("");
      qc.invalidateQueries({ queryKey: ["staff", sid] });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function revoke(id: string) {
    const { error } = await supabase.from("user_roles").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["staff", sid] });
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  if (!canManage && !isSystemAdmin) return <EmptyState>Only school administrators and headteachers can manage staff access.</EmptyState>;

  return (
    <>
      <PageHeader title="Staff Access" subtitle="Give people roles at this school. They must sign up first." />
      <form onSubmit={add} className="mb-6 flex flex-wrap gap-3 rounded-xl border bg-card p-4">
        <Input type="email" required placeholder="person@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="w-64" />
        <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>{GRANTABLE.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
        </Select>
        <Button type="submit" disabled={busy}>Grant access</Button>
      </form>
      {staff.length === 0 ? (
        <EmptyState>No one has access yet.</EmptyState>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {staff.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-medium">{s.email}</p>
                <p className="text-sm text-muted-foreground">{ROLE_LABELS[s.role]}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Revoke" onClick={() => revoke(s.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
