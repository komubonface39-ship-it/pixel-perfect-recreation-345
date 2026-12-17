import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft, Check, X } from "lucide-react";
import { toast } from "sonner";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { formatTimestamp } from "@/lib/staff-attendance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/page-header";

type CorrectionRequest = Database["public"]["Tables"]["attendance_correction_requests"]["Row"];

export const Route = createFileRoute("/_authenticated/staff-attendance-correction-review")({
  head: () => ({ meta: [{ title: brandTitle("Staff Attendance Correction Review") }] }),
  component: StaffAttendanceCorrectionReviewPage,
});

function StaffAttendanceCorrectionReviewPage() {
  const { school, roles, isSystemAdmin, loading, schools } = useSchool();
  const schoolId = school?.id;
  const canReview = isSystemAdmin || roles.some((role) => role === "headteacher" || role === "deputy_headteacher");
  const requestsQuery = useQuery({
    queryKey: ["staff-attendance-correction-review", isSystemAdmin ? "all-schools" : schoolId],
    enabled: !loading && canReview && (isSystemAdmin || !!schoolId),
    queryFn: async () => {
      if (!canReview || (!isSystemAdmin && !schoolId)) {
        throw new Error("An authorized school manager or System Administrator is required.");
      }
      const rows: CorrectionRequest[] = [];
      for (let from = 0; ; from += 1000) {
        let query = supabase
          .from("attendance_correction_requests")
          .select("*")
          .eq("status", "pending")
          .order("created_at", { ascending: true });
        if (!isSystemAdmin && schoolId) query = query.eq("school_id", schoolId);
        const { data, error } = await query.range(from, from + 999);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
  });

  if (loading) return <p role="status" className="text-sm text-muted-foreground">Checking correction review access…</p>;
  if (!canReview) return <EmptyState>Only the headteacher, deputy headteacher or System Administrator can review attendance corrections.</EmptyState>;
  if (!isSystemAdmin && !school) return <EmptyState>Choose a school to review its attendance corrections.</EmptyState>;

  return (
    <>
      <PageHeader
        title="Staff Attendance Correction Review"
        subtitle={isSystemAdmin ? "Pending requests across schools" : `${school?.name} · pending requests`}
      />
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm">
          <Link to="/staff-attendance"><ArrowLeft className="mr-2 h-4 w-4" />Back to staff attendance</Link>
        </Button>
      </div>
      {requestsQuery.error ? (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          Could not load pending correction requests: {requestsQuery.error.message}
        </p>
      ) : requestsQuery.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Loading pending requests…</p>
      ) : requestsQuery.data?.length ? (
        <div className="mx-auto max-w-4xl space-y-4">
          {requestsQuery.data.map((request) => (
            <CorrectionReviewCard
              key={request.id}
              request={request}
              schoolName={schools.find((school) => school.id === request.school_id)?.name ?? "School"}
            />
          ))}
        </div>
      ) : (
        <EmptyState>No pending staff attendance corrections.</EmptyState>
      )}
    </>
  );
}

function CorrectionReviewCard({ request, schoolName }: { request: CorrectionRequest; schoolName: string }) {
  const queryClient = useQueryClient();
  const [decisionReason, setDecisionReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function decide(approve: boolean) {
    setSaving(true);
    try {
      const { error } = await supabase.rpc("review_staff_attendance_correction", {
        _request: request.id,
        _approve: approve,
        // The database accepts no reason; the generated argument type cannot express it.
        _decision_reason: (decisionReason.trim() || null) as unknown as string,
      });
      if (error) throw new Error(error.message);
      toast.success(approve ? "Correction approved." : "Correction rejected.");
      await queryClient.invalidateQueries({ queryKey: ["staff-attendance-correction-review"] });
      await queryClient.invalidateQueries({ queryKey: ["staff-attendance-correction-requests"] });
      await queryClient.invalidateQueries({ queryKey: ["staff-attendance"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not decide this correction request.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="rounded-2xl border bg-card p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{schoolName} correction request</h2>
          <p className="mt-1 break-all text-xs text-muted-foreground">Request ID {request.id}</p>
          <p className="break-all text-xs text-muted-foreground">School ID {request.school_id} · Requester ID {request.requested_by}</p>
        </div>
        <Badge variant="outline">Pending</Badge>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3">
          <h3 className="text-sm font-medium">Recorded times</h3>
          <p className="mt-2 text-sm">In: {formatTimestamp(request.original_clock_in_at)}</p>
          <p className="text-sm">Out: {request.original_clock_out_at ? formatTimestamp(request.original_clock_out_at) : "Not recorded"}</p>
        </div>
        <div className="rounded-lg border p-3">
          <h3 className="text-sm font-medium">Requested times</h3>
          <p className="mt-2 text-sm">In: {formatTimestamp(request.requested_clock_in_at)}</p>
          <p className="text-sm">Out: {request.requested_clock_out_at ? formatTimestamp(request.requested_clock_out_at) : "Not recorded"}</p>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-wrap text-sm"><span className="font-medium">Staff reason: </span>{request.reason}</p>
      <p className="mt-1 text-xs text-muted-foreground">Submitted {formatTimestamp(request.created_at)}</p>
      <label className="mt-4 block space-y-1 text-sm font-medium">
        Decision note (optional)
        <textarea
          className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal"
          value={decisionReason}
          onChange={(event) => setDecisionReason(event.target.value)}
          maxLength={2000}
          disabled={saving}
        />
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={() => decide(true)} disabled={saving}>
          <Check className="mr-2 h-4 w-4" />{saving ? "Saving…" : "Approve"}
        </Button>
        <Button variant="destructive" onClick={() => decide(false)} disabled={saving}>
          <X className="mr-2 h-4 w-4" />Reject
        </Button>
      </div>
    </article>
  );
}
