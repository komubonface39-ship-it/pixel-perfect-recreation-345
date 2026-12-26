import { StreamSelect } from "@/components/stream-select";
import { classLabel, streamValue } from "@/lib/class-match";
import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import { transferLearner } from "@/lib/learner.functions";
import { PageHeader, EmptyState } from "@/components/page-header";
import { ScanImageButton } from "@/components/scan-image-dialog";
import { LearnerDocuments } from "@/components/learner-documents";
import { LearnerBooks } from "@/components/learner-books";
import { LearnerPassportAvatar, LearnerPassportPhotoEditor } from "@/components/learner-passport-photo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/learners_/$id")({
  head: () => ({ meta: [{ title: brandTitle("Learner profile") }, { name: "description", content: "Review learner details, transfers and enrolment history." }, { property: "og:title", content: brandTitle("Learner profile") }, { property: "og:description", content: "Review learner details, transfers and enrolment history." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: LearnerProfile,
});

const STATUSES = ["active", "suspended", "left", "graduated", "archived"];
const EVENT_LABEL: Record<string, string> = { enrolled: "Enrolled", grade: "Grade changed", stream: "Stream changed", status: "Status changed", transfer: "Transferred" };

function LearnerProfile() {
  const { id } = Route.useParams();
  const { canManage, isSystemAdmin, userId, school, roles } = useSchool();
  const qc = useQueryClient();
  const transfer = useServerFn(transferLearner);

  const { data, isLoading } = useQuery({
    queryKey: ["learner", id],
    queryFn: async () => {
      const [l, h] = await Promise.all([
        supabase.from("learners").select("*").eq("id", id).maybeSingle(),
        supabase.from("learner_history").select("*").eq("learner_id", id).order("created_at", { ascending: false }),
      ]);
      if (l.error) throw l.error;
      return { learner: l.data, history: h.data ?? [] };
    },
  });
  const learner = data?.learner;
  const [form, setForm] = useState<Record<string, string>>({});
  useEffect(() => {
    if (learner)
      setForm({
        first_name: learner.first_name, last_name: learner.last_name, admission_number: learner.admission_number,
        gender: learner.gender, date_of_birth: learner.date_of_birth ?? "", grade: learner.grade, stream: learner.stream ?? "",
        guardian_name: learner.guardian_name ?? "", guardian_phone: learner.guardian_phone ?? "", guardian_email: learner.guardian_email ?? "", status: learner.status,
        county_of_origin: learner.county_of_origin ?? "", sub_county: learner.sub_county ?? "", village_estate: learner.village_estate ?? "",
      });
  }, [learner]);
  const [tr, setTr] = useState({ code: "", grade: "", stream: "" });
  const [trOpen, setTrOpen] = useState(false);
  const editable = canManage || isSystemAdmin;
  const photoEditable = isSystemAdmin || roles.some((role) => role !== "parent" && role !== "learner");
  const refresh = () => qc.invalidateQueries({ queryKey: ["learner", id] });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!learner) return <EmptyState>Learner not found, or you don't have access.</EmptyState>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
    const { error } = await supabase.from("learners").update({ ...cleaned, stream: streamValue(cleaned["stream"]), date_of_birth: form["date_of_birth"] || null, county_of_origin: cleaned["county_of_origin"] || null, sub_county: cleaned["sub_county"] || null, village_estate: cleaned["village_estate"] || null }).eq("id", id);
    if (error) { toast.error(error.code === "23505" ? "Admission number already used." : error.message); return; }
    toast.success("Saved");
    refresh();
  }
  async function doTransfer(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await transfer({ data: { learnerId: id, targetCode: tr.code, grade: tr.grade, stream: tr.stream } });
      toast.success(`Transferred to ${r.school}`);
      setTrOpen(false);
      qc.invalidateQueries();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }
  const field = (k: string, label: string, type = "text") => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type={type} disabled={!editable} value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
    </div>
  );
  const pick = (k: string, label: string, opts: string[]) => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select disabled={!editable} value={form[k] ?? ""} onValueChange={(v) => setForm({ ...form, [k]: v, ...(k === "grade" ? { stream: "" } : {}) })}>
        <SelectTrigger className="capitalize"><SelectValue /></SelectTrigger>
        <SelectContent>{opts.map((o) => <SelectItem key={o} value={o} className="capitalize">{o}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <>
      <Link to="/learners" className="mb-4 inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="mr-1 h-4 w-4" />Learners</Link>
      <PageHeader
        title={`${learner.first_name} ${learner.last_name}`}
        subtitle={`Assessment no. ${learner.assessment_number} · ${classLabel(learner.grade, learner.stream, " ")}${learner.previous_school ? ` · from ${learner.previous_school}` : ""}`}
        action={
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize">{learner.status}</Badge>
            {editable && (
              <ScanImageButton schoolId={learner.school_id} kind="learner" applyLabel="Fill profile form"
                onApply={(r) => { setForm((f) => ({ ...f, ...Object.fromEntries(r.fields.filter((x) => x.value.trim()).map((x) => [x.key, x.value.trim()])) })); toast.info("Scanned values filled in — review and press Save."); }} />
            )}
            {editable && (
              <Dialog open={trOpen} onOpenChange={setTrOpen}>
                <DialogTrigger asChild><Button variant="outline">Transfer</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Transfer to another school</DialogTitle></DialogHeader>
                  <form onSubmit={doTransfer} className="space-y-3">
                    <p className="text-sm text-muted-foreground">The assessment number and full history move with the learner. You will lose access once transferred.</p>
                    <div className="space-y-1.5"><Label>New school code</Label><Input required value={tr.code} onChange={(e) => setTr({ ...tr, code: e.target.value.toUpperCase() })} /></div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5"><Label>Grade (optional)</Label><Input placeholder={learner.grade} value={tr.grade} onChange={(e) => setTr({ ...tr, grade: e.target.value })} /></div>
                      <div className="space-y-1.5"><Label>Stream (optional)</Label><Input placeholder={learner.stream ?? "No stream"} value={tr.stream} onChange={(e) => setTr({ ...tr, stream: e.target.value })} /></div>
                    </div>
                    <Button type="submit" className="w-full">Confirm transfer</Button>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        }
      />
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
        <LearnerPassportAvatar schoolId={learner.school_id} learnerId={learner.id} photoPath={learner.passport_photo_path} name={`${learner.first_name} ${learner.last_name}`} size="lg" />
        <div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">{learner.first_name} {learner.last_name}</h2><p className="text-sm text-muted-foreground">Admission no. {learner.admission_number || "—"} · Assessment no. {learner.assessment_number || "—"}</p><p className="text-sm text-muted-foreground">{learner.grade} · {learner.stream || "No stream"} · {school?.name || "School"}</p></div>
      </section>
      <div className="grid gap-6 lg:grid-cols-3">
        <LearnerPassportPhotoEditor schoolId={learner.school_id} learnerId={learner.id} photoPath={learner.passport_photo_path} name={`${learner.first_name} ${learner.last_name}`} editable={photoEditable} onSaved={refresh} />
        <form onSubmit={save} className="grid grid-cols-2 gap-3 rounded-xl border bg-card p-5 lg:col-span-2">
          {field("first_name", "First name")}
          {field("last_name", "Last name")}
          {field("admission_number", "Admission no.")}
          {pick("gender", "Gender", ["Female", "Male"])}
          {field("date_of_birth", "Date of birth", "date")}
          {pick("status", "Status", STATUSES)}
          {pick("grade", "Grade", GRADES)}
          <div className="space-y-1.5"><Label>Stream</Label><StreamSelect schoolId={learner.school_id} grade={form["grade"] ?? learner.grade} value={form["stream"] ?? ""} onChange={(v) => setForm({ ...form, stream: v })} disabled={!editable} /></div>
          {field("guardian_name", "Guardian name")}
          {field("guardian_phone", "Guardian phone", "tel")}
          {field("guardian_email", "Guardian email", "email")}
          {field("county_of_origin", "County of origin")}
          {field("sub_county", "Sub-county")}
          {field("village_estate", "Village / estate")}
          {editable && <Button type="submit" className="col-span-2">Save changes</Button>}
        </form>
        <section className="rounded-xl border bg-card p-5">
          <h2 className="text-lg font-semibold">History</h2>
          <ol className="mt-3 space-y-3 border-l pl-4 text-sm">
            {data!.history.map((h) => (
              <li key={h.id}>
                <p className="font-medium">{EVENT_LABEL[h.event] ?? h.event}</p>
                <p className="text-muted-foreground">{h.from_value ? `${h.from_value} → ` : ""}{h.to_value}</p>
                <p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleDateString()}</p>
              </li>
            ))}
          </ol>
        </section>
        <LearnerDocuments learnerId={learner.id} schoolId={learner.school_id} userId={userId} canDelete={editable} />
        <LearnerBooks learner={learner} userId={userId} />
      </div>
    </>
  );
}
