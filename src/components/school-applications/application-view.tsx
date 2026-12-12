import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { DETAIL_GROUPS, REVIEW_ACTIONS, STATUS_LABELS, actionsFor, changedSinceOriginal, confirmText, decisionError, readDetails, resubmitStatus, type ApplicationStatus, type ReviewAction } from "@/lib/school-application";
import { APPLICATIONS_KEY, openApplicationDocument, useApplicationDocuments, type ApplicationRow } from "./use-applications";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const EVENT_LABELS: Record<string, string> = {
  submitted: "Application submitted", approved: "Approved", correction_requested: "Correction requested", rejected: "Rejected",
  cancelled: "Cancelled", resubmitted: "Resubmitted by applicant", reopened: "Reopened", imported: "Existing school",
};

export function ApplicationStatusBadge({ status }: { status: ApplicationStatus }) {
  const variant = status === "approved" ? "default" : status === "rejected" || status === "cancelled" ? "destructive" : status === "correction_requested" ? "outline" : "secondary";
  return <Badge variant={variant}>{STATUS_LABELS[status]}</Badge>;
}

function when(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm">{value.trim() ? value : <span className="text-muted-foreground">Not provided</span>}</dd>
    </div>
  );
}

export interface ApplicationViewProps {
  application: ApplicationRow | null;
  onClose: () => void;
  onResubmit: (application: ApplicationRow) => void;
}

export function ApplicationView({ application, onClose, onResubmit }: ApplicationViewProps) {
  const { isSystemAdmin, userId } = useSchool();
  const qc = useQueryClient();
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const docs = useApplicationDocuments(application?.id);
  const events = useQuery({
    queryKey: ["school-application-events", application?.id],
    enabled: !!application,
    queryFn: async () => {
      const { data, error } = await supabase.from("school_application_events").select("*").eq("application_id", application!.id).order("created_at", { ascending: false }).order("id", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  if (!application) return null;
  const school = application.schools;
  const details = readDetails(application.details);
  const changes = school ? changedSinceOriginal(application.original, { name: school.name, school_code: school.school_code, school_type: school.school_type, county: school.county ?? "", levels: school.levels }, details) : [];
  const rule = action ? REVIEW_ACTIONS[action] : null;
  const problem = action ? decisionError(action, application.status, reason, isSystemAdmin) : null;

  async function decide() {
    if (!action || !application || problem) return;
    setBusy(true);
    const { error } = await supabase.rpc("review_school_application", { _application: application.id, _action: action, _reason: reason.trim() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    let message = REVIEW_ACTIONS[action].done;
    if (action === "approve") {
      const { data } = await supabase.from("schools").select("platform_code").eq("id", application.school_id).single();
      if (data?.platform_code) message += `. Worshipper Edu school code: ${data.platform_code}`;
    }
    toast.success(`${message}.`);
    setAction(null);
    setReason("");
    await Promise.all([qc.invalidateQueries({ queryKey: APPLICATIONS_KEY }), qc.invalidateQueries({ queryKey: ["me"] }), qc.invalidateQueries({ queryKey: ["school-application-events"] })]);
    onClose();
  }

  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-2">{school?.name ?? "School application"} <ApplicationStatusBadge status={application.status} /></DialogTitle>
            <DialogDescription>
              Submitted {when(application.submitted_at)}{application.resubmitted_at ? ` · resubmitted ${when(application.resubmitted_at)}` : ""}
            </DialogDescription>
          </DialogHeader>

          {application.decision_reason && application.status !== "approved" && (
            <div className="rounded-lg border border-accent bg-accent/10 p-3 text-sm"><span className="font-semibold">Reason given: </span>{application.decision_reason}</div>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">School</h3>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Field label="Official name" value={school?.name ?? ""} />
              <Field label="Official school code" value={school?.school_code ?? ""} />
              <Field label="Worshipper Edu school code" value={school?.platform_code ?? (application.status === "approved" ? "" : "Assigned on approval")} />
              <Field label="Type" value={school?.school_type ?? ""} />
              <Field label="Education levels" value={school?.levels.join(", ") ?? ""} />
              <Field label="County" value={school?.county ?? ""} />
            </dl>
          </section>
          {DETAIL_GROUPS.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-sm font-semibold">{group.title}</h3>
              <dl className="grid gap-3 sm:grid-cols-3">{group.fields.map(([key, label]) => <Field key={key} label={label} value={details[key]} />)}</dl>
            </section>
          ))}
          {details.notes.trim() && <section className="space-y-1"><h3 className="text-sm font-semibold">Notes from the applicant</h3><p className="text-sm">{details.notes}</p></section>}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Supporting documents</h3>
            {docs.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (docs.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No documents were uploaded.</p> : (
              <ul className="space-y-1.5">
                {(docs.data ?? []).map((d) => (
                  <li key={d.id}>
                    <button type="button" className="flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={async () => { const err = await openApplicationDocument(d.file_path); if (err) toast.error(err); }}>
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{d.file_name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{new Date(d.created_at).toLocaleDateString()}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {changes.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Changed since the original submission</h3>
              <ul className="space-y-1 text-sm">
                {changes.map((c) => <li key={c.label}><span className="font-medium">{c.label}:</span> <span className="text-muted-foreground line-through">{c.before || "blank"}</span> → {c.after || "blank"}</li>)}
              </ul>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Decision history</h3>
            <ol className="space-y-2">
              {(events.data ?? []).map((e) => (
                <li key={e.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-3"><span className="font-medium">{EVENT_LABELS[e.action] ?? e.action}</span><span className="text-xs text-muted-foreground">{when(e.created_at)}</span></div>
                  <p className="text-xs text-muted-foreground">
                    {e.action === "imported" ? "Recorded automatically" : e.action === "submitted" || e.action === "resubmitted" ? `Applicant${e.actor_name ? ` — ${e.actor_name}` : ""}` : `Reviewed by ${e.actor_name || "System Administrator"}`}
                  </p>
                  {e.reason && <p className="mt-1">{e.reason}</p>}
                </li>
              ))}
            </ol>
          </section>

          <div className="flex flex-wrap gap-2 border-t pt-4">
            {isSystemAdmin && actionsFor(application.status).map((a) => (
              <Button key={a} size="sm" variant={a === "approve" || a === "reopen" ? "default" : a === "request_correction" ? "outline" : "destructive"} onClick={() => { setReason(""); setAction(a); }}>
                {REVIEW_ACTIONS[a].label}
              </Button>
            ))}
            {resubmitStatus(application.status, application.applicant_id, userId) && <Button size="sm" onClick={() => onResubmit(application)}>Update and resubmit</Button>}
            <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!action} onOpenChange={(o) => { if (!o && !busy) setAction(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{rule?.label}?</AlertDialogTitle>
            <AlertDialogDescription>{school?.name}: {action ? confirmText(action, application.status) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          {rule && rule.reason !== "none" && (
            <div className="space-y-1.5">
              <Label htmlFor="decision-reason">Reason{rule.reason === "required" ? " (required)" : " (optional)"}</Label>
              <Textarea id="decision-reason" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="This is shown to the applicant and kept in the history." />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
            <Button onClick={decide} disabled={busy || !!problem} variant={action === "reject" || action === "cancel" ? "destructive" : "default"}>{busy ? "Saving…" : `Confirm: ${rule?.label.toLowerCase()}`}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
