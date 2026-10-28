import { BRAND, brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import {
  LEARNER_LINK_STATUS_LABELS,
  nextLearnerLinkStatuses,
  type LearnerLinkStatus,
} from "@/lib/learner-portal";
import { linkLearnerAccount, setLearnerLinkStatus } from "@/lib/learner.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/learner-access")({
  head: () => ({ meta: [{ title: brandTitle("Learner Portal Access") }, { name: "description", content: "Link learner sign-in accounts to their records, approve requests and supervise learner portal access." }, { property: "og:title", content: brandTitle("Learner Portal Access") }, { property: "og:description", content: "Link learner sign-in accounts to their records, approve requests and supervise learner portal access." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: LearnerAccess,
});

type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string; stream: string; status: string };
type Link = {
  id: string; learner_id: string; learner_user_id: string; status: LearnerLinkStatus;
  supervision_note: string | null; created_at: string; approved_at: string | null;
};

function LearnerAccess() {
  const { school, canManage } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;

  const { data } = useQuery({
    queryKey: ["learner-access", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [links, learners] = await Promise.all([
        supabase.from("learner_links").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade, stream, status").eq("school_id", sid!).order("first_name"),
      ]);
      if (links.error) toast.error(links.error.message);
      if (learners.error) toast.error(learners.error.message);
      return { links: (links.data ?? []) as Link[], learners: (learners.data ?? []) as Learner[] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["learner-access", sid] });

  if (!school) return <EmptyState>Choose a school first.</EmptyState>;
  if (!canManage)
    return <EmptyState>Only school management can supervise learner portal access.</EmptyState>;

  const links = data?.links ?? [];
  const learners = data?.learners ?? [];
  const pending = links.filter((l) => l.status === "pending");
  const decided = links.filter((l) => l.status !== "pending");
  const nameOf = (id: string) => {
    const l = learners.find((x) => x.id === id);
    return l ? `${l.first_name} ${l.last_name} · ${l.grade} · AN ${l.assessment_number}` : "Learner";
  };

  return (
    <>
      <PageHeader
        title="Learner Portal Access"
        subtitle="Link learner accounts to their records after verifying identity. Learners only ever see their own published records."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <LearnerLinkCreator learners={learners} onDone={refresh} />

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Requests awaiting approval ({pending.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!pending.length ? (
              <p className="text-sm text-muted-foreground">No pending requests.</p>
            ) : (
              pending.map((l) => <LinkCard key={l.id} link={l} label={nameOf(l.learner_id)} onDone={refresh} />)
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader className="pb-2"><CardTitle className="text-base">Linked accounts history</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {!decided.length ? (
            <p className="text-sm text-muted-foreground">No approved or revoked links yet.</p>
          ) : (
            decided.map((l) => <LinkCard key={l.id} link={l} label={nameOf(l.learner_id)} onDone={refresh} />)
          )}
        </CardContent>
      </Card>
    </>
  );
}

function LinkCard({ link, label, onDone }: { link: Link; label: string; onDone: () => void }) {
  const [note, setNote] = useState(link.supervision_note ?? "");
  const [busy, setBusy] = useState(false);
  const actions = nextLearnerLinkStatuses(link.status);

  async function decide(status: "approved" | "revoked") {
    setBusy(true);
    try {
      await setLearnerLinkStatus({ data: note.trim() ? { linkId: link.id, status, supervisionNote: note.trim() } : { linkId: link.id, status } });
      toast.success(status === "approved" ? "Learner access approved." : "Learner access revoked.");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action failed.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{label}</span>
        <Badge variant={link.status === "approved" ? "default" : link.status === "revoked" ? "destructive" : "secondary"}>
          {LEARNER_LINK_STATUS_LABELS[link.status]}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        Requested {new Date(link.created_at).toLocaleString()}
        {link.approved_at ? ` · approved ${new Date(link.approved_at).toLocaleString()}` : ""}
      </p>
      {link.supervision_note && <p className="text-xs text-muted-foreground">Supervision note: {link.supervision_note}</p>}
      {actions.length > 0 && (
        <>
          <Textarea
            placeholder="Identity / supervision note (e.g. verified with class teacher, guardian present)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
          />
          <div className="flex gap-2">
            {actions.includes("approved") && (
              <Button size="sm" onClick={() => decide("approved")} disabled={busy}>Approve</Button>
            )}
            <Button size="sm" variant="destructive" onClick={() => decide("revoked")} disabled={busy}>Revoke</Button>
          </div>
        </>
      )}
    </div>
  );
}

function LearnerLinkCreator({ learners, onDone }: { learners: Learner[]; onDone: () => void }) {
  const [learnerId, setLearnerId] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!learnerId || !email.trim()) { toast.error("Choose a learner and enter their account email."); return; }
    setBusy(true);
    try {
      await linkLearnerAccount({ data: note.trim() ? { email, learnerId, supervisionNote: note.trim() } : { email, learnerId } });
      toast.success("Learner account linked and approved.");
      setLearnerId(""); setEmail(""); setNote(""); onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Linking failed.");
    }
    setBusy(false);
  }

  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Link a learner account directly</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          The learner signs up with their own email first, then you link that account here after verifying identity.
          For younger learners, involve a parent or guardian and record it in the supervision note.
        </p>
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger><SelectValue placeholder="Choose a learner" /></SelectTrigger>
          <SelectContent>
            {learners.map((l) => (
              <SelectItem key={l.id} value={l.id}>{l.first_name} {l.last_name} · {l.grade} · AN {l.assessment_number}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input placeholder="Learner's account email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Textarea placeholder="Identity / supervision note (optional)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <Button onClick={submit} disabled={busy}>{busy ? "Linking…" : "Link account"}</Button>
      </CardContent>
    </Card>
  );
}
