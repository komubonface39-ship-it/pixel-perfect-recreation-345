import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool, type School } from "@/lib/school-context";
import { STATUS_LABELS, readDetails, resubmitStatus, type ApplicationStatus } from "@/lib/school-application";
import { PageHeader, EmptyState } from "@/components/page-header";
import { ApplicationForm } from "@/components/school-applications/application-form";
import { ApplicationStatusBadge, ApplicationView } from "@/components/school-applications/application-view";
import { APPLICATIONS_KEY, useSchoolApplications, type ApplicationRow } from "@/components/school-applications/use-applications";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/schools")({
  head: () => ({ meta: [{ title: brandTitle("Schools") }, { name: "description", content: "Register schools, review school applications and manage school status." }, { property: "og:title", content: brandTitle("Schools") }, { property: "og:description", content: "Register schools, review school applications and manage school status." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Schools,
});

const REVIEW_TABS: ApplicationStatus[] = ["pending", "correction_requested", "rejected", "cancelled"];

function Schools() {
  const { schools, isSystemAdmin, userId } = useSchool();
  const qc = useQueryClient();
  const applications = useSchoolApplications();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationRow | undefined>();
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [tab, setTab] = useState<ApplicationStatus>("pending");
  const [search, setSearch] = useState("");

  const all = useMemo(() => applications.data ?? [], [applications.data]);
  const open = all.filter((a) => a.status !== "approved");
  const counts = Object.fromEntries(REVIEW_TABS.map((s) => [s, open.filter((a) => a.status === s).length])) as Record<ApplicationStatus, number>;
  const term = search.trim().toLowerCase();
  const listed = (isSystemAdmin ? open.filter((a) => a.status === tab) : open).filter((a) => {
    if (!term) return true;
    const d = readDetails(a.details);
    return [a.schools?.name, a.schools?.school_code, a.schools?.county, d.applicant_name, d.applicant_email].some((v) => v?.toLowerCase().includes(term));
  });
  const viewing = all.find((a) => a.id === viewingId) ?? null;
  const byschool = new Map(all.map((a) => [a.school_id, a]));
  const approved = schools.filter((s) => s.status !== "pending");

  async function setStatus(s: School, status: School["status"]) {
    const { error } = await supabase.from("schools").update({ status }).eq("id", s.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`${s.name} is now ${status}.`);
    qc.invalidateQueries({ queryKey: ["me"] });
    qc.invalidateQueries({ queryKey: APPLICATIONS_KEY });
  }

  function resubmit(a: ApplicationRow) {
    setViewingId(null);
    setEditing(a);
    setFormOpen(true);
  }

  return (
    <>
      <PageHeader
        title="Schools"
        subtitle={isSystemAdmin ? "Review school registrations and manage schools on the platform." : "Schools you belong to and applications you have submitted."}
        action={<Button onClick={() => { setEditing(undefined); setFormOpen(true); }}>Register school</Button>}
      />

      {(isSystemAdmin || open.length > 0) && (
        <section className="mb-8 space-y-4" aria-labelledby="registrations-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="registrations-heading" className="text-lg font-semibold">{isSystemAdmin ? "Pending school registrations" : "Your applications"}</h2>
            {isSystemAdmin && <Input className="w-full sm:w-64" placeholder="Search school, code or applicant" aria-label="Search applications" value={search} onChange={(e) => setSearch(e.target.value)} />}
          </div>
          {isSystemAdmin && (
            <Tabs value={tab} onValueChange={(v) => setTab(v as ApplicationStatus)}>
              <TabsList className="h-auto flex-wrap justify-start">
                {REVIEW_TABS.map((s) => <TabsTrigger key={s} value={s}>{STATUS_LABELS[s]} ({counts[s]})</TabsTrigger>)}
              </TabsList>
            </Tabs>
          )}
          {applications.isLoading ? <p className="text-sm text-muted-foreground">Loading applications…</p>
            : applications.error ? <p role="alert" className="text-sm text-destructive">Applications could not be loaded. {applications.error.message}</p>
            : listed.length === 0 ? <EmptyState>{term ? "No applications match your search." : `No applications are ${STATUS_LABELS[tab].toLowerCase()}.`}</EmptyState>
            : (
              <div className="grid gap-4 md:grid-cols-2">
                {listed.map((a) => {
                  const d = readDetails(a.details);
                  return (
                    <div key={a.id} className="rounded-xl border bg-card p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-lg font-semibold">{a.schools?.name}</h3>
                          <p className="text-sm text-muted-foreground">{a.schools?.school_code} · {a.schools?.school_type}{a.schools?.county ? ` · ${a.schools.county}` : ""}</p>
                        </div>
                        <ApplicationStatusBadge status={a.status} />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {d.applicant_name ? `Applicant: ${d.applicant_name}${d.applicant_phone ? ` · ${d.applicant_phone}` : ""} · ` : ""}Submitted {new Date(a.submitted_at).toLocaleDateString()}
                      </p>
                      {a.decision_reason && <p className="mt-2 line-clamp-2 text-sm"><span className="font-medium">Reason: </span>{a.decision_reason}</p>}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button size="sm" variant={isSystemAdmin ? "default" : "outline"} onClick={() => setViewingId(a.id)}>View application</Button>
                        {resubmitStatus(a.status, a.applicant_id, userId) && <Button size="sm" onClick={() => resubmit(a)}>Update and resubmit</Button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </section>
      )}

      <h2 className="mb-4 text-lg font-semibold">{isSystemAdmin ? "Approved schools" : "Your schools"}</h2>
      {approved.length === 0 ? (
        <EmptyState>{open.length > 0 && !isSystemAdmin ? "Your school appears here once its application is approved." : "No schools yet. Register yours to begin."}</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {approved.map((s) => (
            <div key={s.id} className="rounded-xl border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold">{s.name}</h3>
                  <p className="text-sm text-muted-foreground">{s.school_code} · {s.school_type}{s.county ? ` · ${s.county}` : ""}</p>
                </div>
                <Badge variant={s.status === "active" ? "default" : s.status === "suspended" ? "destructive" : "secondary"} className="capitalize">{s.status}</Badge>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {s.platform_code ? `Worshipper Edu code ${s.platform_code} · ` : ""}{s.levels.join(" · ") || "No levels set"} · Registered {new Date(s.registered_at).toLocaleDateString()}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {isSystemAdmin && s.status !== "active" && <Button size="sm" onClick={() => setStatus(s, "active")}>Activate</Button>}
                {isSystemAdmin && s.status === "active" && <Button size="sm" variant="outline" onClick={() => setStatus(s, "suspended")}>Suspend</Button>}
                {isSystemAdmin && s.status !== "archived" && <Button size="sm" variant="ghost" onClick={() => setStatus(s, "archived")}>Archive</Button>}
                {byschool.has(s.id) && <Button size="sm" variant="ghost" onClick={() => setViewingId(byschool.get(s.id)!.id)}>View application</Button>}
              </div>
            </div>
          ))}
        </div>
      )}

      <ApplicationForm open={formOpen} onOpenChange={setFormOpen} application={editing} />
      <ApplicationView application={viewing} onClose={() => setViewingId(null)} onResubmit={resubmit} />
    </>
  );
}
