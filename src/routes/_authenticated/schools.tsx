import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, type School } from "@/lib/school-context";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/schools")({
  head: () => ({ meta: [{ title: brandTitle("Schools") }, { name: "description", content: "Register schools and manage school approval and status." }, { property: "og:title", content: brandTitle("Schools") }, { property: "og:description", content: "Register schools and manage school approval and status." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Schools,
});

const LEVELS = ["Pre-Primary", "Primary", "Junior School", "Senior School"];

function Schools() {
  const { schools, isSystemAdmin, userId, setSchoolId } = useSchool();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", school_code: "", school_type: "Public", county: "", levels: [] as string[] });

  async function register(e: React.FormEvent) {
    e.preventDefault();
    const { data, error } = await supabase.from("schools").insert({ ...form, created_by: userId }).select().single();
    if (error) { toast.error(error.code === "23505" ? "That school code is already registered." : error.message); return; }
    toast.success("School registered — awaiting approval.");
    setOpen(false);
    setSchoolId(data.id);
    qc.invalidateQueries({ queryKey: ["me"] });
  }

  async function setStatus(s: School, status: School["status"]) {
    const { error } = await supabase.from("schools").update({ status }).eq("id", s.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`${s.name} is now ${status}.`);
    qc.invalidateQueries({ queryKey: ["me"] });
  }

  return (
    <>
      <PageHeader
        title="Schools"
        subtitle={isSystemAdmin ? "All schools on the platform." : "Schools you belong to."}
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button>Register school</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Register a school</DialogTitle></DialogHeader>
              <form onSubmit={register} className="space-y-3">
                <div className="space-y-1.5"><Label>Official name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>School code</Label><Input required value={form.school_code} onChange={(e) => setForm({ ...form, school_code: e.target.value.toUpperCase() })} /></div>
                  <div className="space-y-1.5"><Label>County</Label><Input value={form.county} onChange={(e) => setForm({ ...form, county: e.target.value })} /></div>
                </div>
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <Select value={form.school_type} onValueChange={(v) => setForm({ ...form, school_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{["Public", "Private", "Faith-based", "Special needs"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Education levels</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {LEVELS.map((l) => (
                      <label key={l} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={form.levels.includes(l)} onCheckedChange={(c) => setForm({ ...form, levels: c ? [...form.levels, l] : form.levels.filter((x) => x !== l) })} />
                        {l}
                      </label>
                    ))}
                  </div>
                </div>
                <Button type="submit" className="w-full">Submit for approval</Button>
              </form>
            </DialogContent>
          </Dialog>
        }
      />
      {schools.length === 0 ? (
        <EmptyState>No schools yet. Register yours to begin.</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {schools.map((s) => (
            <div key={s.id} className="rounded-xl border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-semibold">{s.name}</h3>
                  <p className="text-sm text-muted-foreground">{s.school_code} · {s.school_type}{s.county ? ` · ${s.county}` : ""}</p>
                </div>
                <Badge variant={s.status === "active" ? "default" : s.status === "suspended" ? "destructive" : "secondary"} className="capitalize">{s.status}</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{s.levels.join(" · ") || "No levels set"} · Registered {new Date(s.registered_at).toLocaleDateString()}</p>
              {isSystemAdmin && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {s.status !== "active" && <Button size="sm" onClick={() => setStatus(s, "active")}>{s.status === "pending" ? "Approve" : "Activate"}</Button>}
                  {s.status === "active" && <Button size="sm" variant="outline" onClick={() => setStatus(s, "suspended")}>Suspend</Button>}
                  {s.status !== "archived" && <Button size="sm" variant="ghost" onClick={() => setStatus(s, "archived")}>Archive</Button>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
