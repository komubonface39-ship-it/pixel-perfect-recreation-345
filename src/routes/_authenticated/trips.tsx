import { ReportLetterhead } from "@/components/report-letterhead";
import { brandTitle } from "@/lib/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Printer, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSchool } from "@/lib/school-context";
import { GRADES } from "@/lib/grades";
import { TRIP_STATUS_LABELS, nextStatuses, summarizeParticipants, DEFAULT_RISK_ITEMS, type TripStatus } from "@/lib/trips";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/trips")({
  head: () => ({ meta: [{ title: brandTitle("Educational Trips & Visits") }, { name: "description", content: "Plan trips, track consent and budgets, manage approvals and print trip registers." }, { property: "og:title", content: brandTitle("Educational Trips & Visits") }, { property: "og:description", content: "Plan trips, track consent and budgets, manage approvals and print trip registers." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Trips,
});

type Trip = {
  id: string; title: string; purpose: string; destination: string;
  start_date: string | null; end_date: string | null; learning_objectives: string | null;
  grades: string[]; transport: string | null; emergency_contact: string | null;
  emergency_procedures: string | null; risk_checklist: string[]; budget: number | null;
  status: TripStatus; approved_at: string | null;
};
type Learner = { id: string; first_name: string; last_name: string; assessment_number: string; grade: string };
type CalendarEvent = { id: string; title: string; start_date: string; end_date: string; event_type: string; teaching_effect: string; description: string };

function Trips() {
  const { school, canManage, userId } = useSchool();
  const sid = school?.id;
  const qc = useQueryClient();
  const [tripId, setTripId] = useState("");

  const { data: base } = useQuery({
    queryKey: ["trips-base", sid],
    enabled: !!sid,
    queryFn: async () => {
      const [t, l, te, calendar] = await Promise.all([
        supabase.from("trips").select("*").eq("school_id", sid!).order("created_at", { ascending: false }),
        supabase.from("learners").select("id, first_name, last_name, assessment_number, grade").eq("school_id", sid!).eq("status", "active").order("last_name"),
        supabase.from("teachers").select("id, first_name, last_name, phone").eq("school_id", sid!),
        supabase.from("school_calendar_events").select("id, title, start_date, end_date, event_type, teaching_effect, description").eq("school_id", sid!).order("start_date"),
      ]);
      if (calendar.error) throw calendar.error;
      return { trips: (t.data ?? []) as Trip[], learners: (l.data ?? []) as Learner[], teachers: te.data ?? [], calendarEvents: (calendar.data ?? []) as CalendarEvent[] };
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["trips-base", sid] });

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const trip = base?.trips.find((t) => t.id === tripId) ?? null;

  async function setStatus(t: Trip, status: TripStatus) {
    const payload: { status: TripStatus; approved_by?: string; approved_at?: string } = { status };
    if (status === "approved") { payload.approved_by = userId; payload.approved_at = new Date().toISOString(); }
    const { error } = await supabase.from("trips").update(payload).eq("id", t.id);
    if (error) toast.error(error.message);
    else { toast.success(`Trip marked as ${TRIP_STATUS_LABELS[status]}.`); refresh(); }
  }

  return (
    <>
      <PageHeader title="Educational Trips & Visits" subtitle="Plan trips, track consent and budgets, manage approvals — private to your school." />
      <Tabs defaultValue="trips">
        <TabsList className="mb-4 flex-wrap print:hidden">
          <TabsTrigger value="trips">Trips</TabsTrigger>
          <TabsTrigger value="participants">Participants & Consent</TabsTrigger>
          <TabsTrigger value="safety">Safety & Risk</TabsTrigger>
          <TabsTrigger value="register">Trip Register</TabsTrigger>
        </TabsList>

        <div className="mb-4 print:hidden">
          <Select value={tripId} onValueChange={setTripId}>
            <SelectTrigger className="w-full max-w-md"><SelectValue placeholder="Choose a trip" /></SelectTrigger>
            <SelectContent>{base?.trips.map((t) => <SelectItem key={t.id} value={t.id}>{t.title} · {TRIP_STATUS_LABELS[t.status]}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        <TabsContent value="trips">
          <TripsTab sid={sid!} userId={userId} trips={base?.trips ?? []} calendarEvents={base?.calendarEvents ?? []} canManage={canManage} refresh={refresh} onPick={setTripId} onStatus={setStatus} />
        </TabsContent>
        <TabsContent value="participants">
          <ParticipantsTab sid={sid!} trip={trip} learners={base?.learners ?? []} />
        </TabsContent>
        <TabsContent value="safety">
          <SafetyTab trip={trip} refresh={refresh} />
        </TabsContent>
        <TabsContent value="register">
          <RegisterTab sid={sid!} schoolName={school.name} trip={trip} teachers={base?.teachers ?? []} />
        </TabsContent>
      </Tabs>
    </>
  );
}

// ---------------- Trips ----------------

function TripsTab({ sid, userId, trips, calendarEvents, canManage, refresh, onPick, onStatus }: {
  sid: string; userId: string; trips: Trip[]; calendarEvents: CalendarEvent[]; canManage: boolean;
  refresh: () => void; onPick: (id: string) => void; onStatus: (t: Trip, s: TripStatus) => void;
}) {
  const empty = { title: "", purpose: "", destination: "", start_date: "", end_date: "", learning_objectives: "", transport: "", emergency_contact: "", budget: "", grades: [] as string[] };
  const [draft, setDraft] = useState(empty);
  const dateConflicts = calendarEvents.filter((event) =>
    draft.start_date &&
    draft.end_date &&
    event.start_date <= draft.end_date &&
    event.end_date >= draft.start_date &&
    event.teaching_effect !== "no_block"
  );

  async function add() {
    if (!draft.title.trim() || !draft.purpose.trim() || !draft.destination.trim()) return;
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) { toast.error("End date cannot be before the start date."); return; }
    const { error } = await supabase.from("trips").insert({
      school_id: sid, title: draft.title.trim(), purpose: draft.purpose.trim(), destination: draft.destination.trim(),
      start_date: draft.start_date || null, end_date: draft.end_date || null,
      learning_objectives: draft.learning_objectives.trim() || null, transport: draft.transport.trim() || null,
      emergency_contact: draft.emergency_contact.trim() || null,
      budget: draft.budget ? Number(draft.budget) : null, grades: draft.grades,
      risk_checklist: DEFAULT_RISK_ITEMS.map((item) => ({ item, done: false })),
      created_by: userId,
    });
    if (error) toast.error(error.message);
    else { setDraft(empty); toast.success("Trip created as a draft — submit it for approval when ready."); refresh(); }
  }
  async function remove(id: string) {
    const { error } = await supabase.from("trips").delete().eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        <h2 className="font-semibold">Trips ({trips.length})</h2>
        {!trips.length ? <EmptyState>No trips yet — plan the first one.</EmptyState> : trips.map((t) => (
          <div key={t.id} className="rounded-xl border bg-card p-3 text-sm">
            <button onClick={() => onPick(t.id)} className="block w-full text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium">{t.title}</p>
                <Badge variant={t.status === "approved" || t.status === "confirmed" ? "default" : t.status === "cancelled" ? "destructive" : "secondary"}>{TRIP_STATUS_LABELS[t.status]}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.destination} · {t.start_date ?? "no date"}{t.end_date && t.end_date !== t.start_date ? ` → ${t.end_date}` : ""}
                {t.budget != null ? ` · Budget KES ${Number(t.budget).toLocaleString()}` : ""}
                {!!t.grades.length ? ` · ${t.grades.join(", ")}` : ""}
              </p>
            </button>
            <div className="mt-2 flex flex-wrap gap-2">
              {nextStatuses(t.status, t.approved_at).map((s) => {
                const needsManagement = s === "approved";
                if (needsManagement && !canManage) return null;
                return <Button key={s} size="sm" variant={s === "cancelled" ? "ghost" : "outline"} onClick={() => onStatus(t, s)}>{TRIP_STATUS_LABELS[s]}</Button>;
              })}
              {t.status === "pending_approval" && !canManage && <p className="text-xs text-muted-foreground">Waiting for headteacher / management approval.</p>}
              {canManage && (t.status === "draft" || t.status === "cancelled") && (
                <Button size="sm" variant="ghost" aria-label={`Delete ${t.title}`} onClick={() => remove(t.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-2 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Plan a trip</h2>
        <Input placeholder="Trip title (e.g. Grade 7 Nairobi National Museum visit)" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
        <Input placeholder="Purpose" value={draft.purpose} onChange={(e) => setDraft((d) => ({ ...d, purpose: e.target.value }))} />
        <Input placeholder="Destination" value={draft.destination} onChange={(e) => setDraft((d) => ({ ...d, destination: e.target.value }))} />
        <div className="flex items-center gap-2 text-sm">
          <Input type="date" className="w-full" value={draft.start_date} onChange={(e) => setDraft((d) => ({ ...d, start_date: e.target.value }))} />
          <span>to</span>
          <Input type="date" className="w-full" value={draft.end_date} onChange={(e) => setDraft((d) => ({ ...d, end_date: e.target.value }))} />
        </div>
        {dateConflicts.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
            <p className="font-medium">Check the academic calendar before scheduling this trip.</p>
            <ul className="mt-1 list-disc pl-5">
              {dateConflicts.map((event) => (
                <li key={event.id}>{event.title}: {event.start_date} to {event.end_date} ({event.teaching_effect.replaceAll("_", " ")})</li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted-foreground">This is a warning only. The trip dates are not changed automatically.</p>
          </div>
        )}
        <Textarea rows={2} placeholder="Learning objectives" value={draft.learning_objectives} onChange={(e) => setDraft((d) => ({ ...d, learning_objectives: e.target.value }))} />
        <Input placeholder="Transport arrangements" value={draft.transport} onChange={(e) => setDraft((d) => ({ ...d, transport: e.target.value }))} />
        <Input placeholder="Emergency contact (name & phone)" value={draft.emergency_contact} onChange={(e) => setDraft((d) => ({ ...d, emergency_contact: e.target.value }))} />
        <Input placeholder="Approved budget (KES, optional)" value={draft.budget} onChange={(e) => setDraft((d) => ({ ...d, budget: e.target.value }))} />
        <div>
          <p className="mb-1 text-sm font-medium">Participating grades (none selected = all)</p>
          <div className="grid grid-cols-3 gap-1 text-xs sm:grid-cols-4">
            {GRADES.map((g) => (
              <label key={g} className="flex items-center gap-1">
                <input type="checkbox" checked={draft.grades.includes(g)} onChange={(e) => setDraft((d) => ({ ...d, grades: e.target.checked ? [...d.grades, g] : d.grades.filter((x) => x !== g) }))} />
                {g}
              </label>
            ))}
          </div>
        </div>
        <Button onClick={add} disabled={!draft.title.trim() || !draft.purpose.trim() || !draft.destination.trim()}><Plus className="mr-2 h-4 w-4" />Create draft trip</Button>
      </div>
    </div>
  );
}

// ---------------- Participants & Consent ----------------

function ParticipantsTab({ sid, trip, learners }: { sid: string; trip: Trip | null; learners: Learner[] }) {
  const qc = useQueryClient();
  const [learnerId, setLearnerId] = useState("");

  const { data: participants } = useQuery({
    queryKey: ["trip-participants", trip?.id],
    enabled: !!trip,
    queryFn: async () => {
      const { data, error } = await supabase.from("trip_participants").select("*").eq("trip_id", trip!.id).order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["trip-participants", trip?.id] });
  const learnerName = new Map(learners.map((l) => [l.id, `${l.first_name} ${l.last_name}`]));

  async function add() {
    const learner = learners.find((l) => l.id === learnerId);
    if (!trip || !learner) return;
    if (trip.grades.length && !trip.grades.includes(learner.grade)) {
      toast.warning(`${learner.grade} is not among this trip's participating grades (${trip.grades.join(", ")}).`);
      return;
    }
    const { error } = await supabase.from("trip_participants").insert({
      school_id: sid, trip_id: trip.id, learner_id: learner.id,
      assessment_number: learner.assessment_number, grade: learner.grade,
    });
    if (error) toast.error(error.code === "23505" ? "This learner is already registered for this trip." : error.message);
    else { setLearnerId(""); refresh(); }
  }
  async function update(id: string, patch: { consent?: string; payment_status?: string; attended?: boolean; returned?: boolean; medical_notes?: string | null }) {
    const { error } = await supabase.from("trip_participants").update(patch).eq("id", id);
    if (error) toast.error(error.message); else refresh();
  }

  if (!trip) return <EmptyState>Choose a trip above to manage participants.</EmptyState>;
  const summary = summarizeParticipants((participants ?? []) as import("@/lib/trips").Participant[]);
  const eligible = trip.grades.length ? learners.filter((l) => trip.grades.includes(l.grade)) : learners;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-lg border bg-card p-3"><p className="text-xl font-bold">{summary.total}</p><p className="text-muted-foreground">Registered</p></div>
        <div className="rounded-lg border bg-card p-3"><p className="text-xl font-bold">{summary.given}</p><p className="text-muted-foreground">Consent given</p></div>
        <div className="rounded-lg border bg-card p-3"><p className="text-xl font-bold">{summary.pending}</p><p className="text-muted-foreground">Consent pending</p></div>
        <div className="rounded-lg border bg-card p-3"><p className="text-xl font-bold">{summary.unpaid}</p><p className="text-muted-foreground">Unpaid</p></div>
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-3 print:hidden">
        <Select value={learnerId} onValueChange={setLearnerId}>
          <SelectTrigger className="w-full sm:w-72"><SelectValue placeholder="Learner (by name / Assessment No.)" /></SelectTrigger>
          <SelectContent>{eligible.map((l) => <SelectItem key={l.id} value={l.id}>{l.last_name} {l.first_name} · {l.grade} · {l.assessment_number}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={add} disabled={!learnerId}>Register</Button>
      </div>

      <div className="space-y-2">
        {(participants ?? []).map((p) => (
          <div key={p.id} className="rounded-xl border bg-card p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{learnerName.get(p.learner_id) ?? "Former learner"} <span className="text-xs text-muted-foreground">· {p.assessment_number} · {p.grade}</span></p>
              <Badge variant={p.consent === "given" ? "default" : p.consent === "declined" ? "destructive" : "outline"}>
                {p.consent === "none" ? "consent pending" : `consent ${p.consent}`}
              </Badge>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Select value={p.consent} onValueChange={(v) => update(p.id, { consent: v })}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">Consent pending</SelectItem><SelectItem value="given">Consent given</SelectItem><SelectItem value="declined">Consent declined</SelectItem></SelectContent>
              </Select>
              <Select value={p.payment_status} onValueChange={(v) => update(p.id, { payment_status: v })}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="not_required">No payment</SelectItem><SelectItem value="unpaid">Unpaid</SelectItem><SelectItem value="paid">Paid</SelectItem></SelectContent>
              </Select>
              <label className="flex items-center gap-1 text-xs"><Checkbox checked={p.attended} onCheckedChange={(v) => update(p.id, { attended: !!v })} /> Attended</label>
              <label className="flex items-center gap-1 text-xs"><Checkbox checked={p.returned} onCheckedChange={(v) => update(p.id, { returned: !!v })} /> Returned safely</label>
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">Medical / accessibility notes (sensitive — authorised staff only)</summary>
              <Textarea
                className="mt-1" rows={2} defaultValue={p.medical_notes ?? ""}
                placeholder="Record only what is necessary and authorised (e.g. allergy, medication, mobility need)."
                onBlur={(e) => { if (e.target.value !== (p.medical_notes ?? "")) update(p.id, { medical_notes: e.target.value.trim() || null }); }}
              />
            </details>
          </div>
        ))}
        {!!participants && !participants.length && <EmptyState>No participants registered yet.</EmptyState>}
      </div>
    </div>
  );
}

// ---------------- Safety & Risk ----------------

function SafetyTab({ trip, refresh }: { trip: Trip | null; refresh: () => void }) {
  const [procedures, setProcedures] = useState<string | null>(null);
  if (!trip) return <EmptyState>Choose a trip above to manage safety.</EmptyState>;
  const checklist = (trip.risk_checklist ?? []) as unknown as { item: string; done: boolean }[];
  const doneCount = checklist.filter((c) => c.done).length;

  async function toggleItem(index: number) {
    const next = checklist.map((c, i) => (i === index ? { ...c, done: !c.done } : c));
    const { error } = await supabase.from("trips").update({ risk_checklist: next }).eq("id", trip!.id);
    if (error) toast.error(error.message); else refresh();
  }
  async function saveProcedures() {
    const { error } = await supabase.from("trips").update({ emergency_procedures: (procedures ?? trip!.emergency_procedures ?? "").trim() || null }).eq("id", trip!.id);
    if (error) toast.error(error.message); else { toast.success("Emergency procedures saved."); refresh(); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Risk-assessment checklist ({doneCount}/{checklist.length})</h2>
        <div className="mt-2 space-y-2 text-sm">
          {checklist.map((c, i) => (
            <label key={i} className="flex items-start gap-2">
              <Checkbox checked={c.done} onCheckedChange={() => toggleItem(i)} className="mt-0.5" />
              <span className={c.done ? "text-muted-foreground line-through" : ""}>{c.item}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="space-y-3 self-start rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Emergency procedures</h2>
        {trip.emergency_contact && <p className="text-sm">Emergency contact: <span className="font-medium">{trip.emergency_contact}</span></p>}
        <Textarea
          rows={6}
          value={procedures ?? trip.emergency_procedures ?? ""}
          onChange={(e) => setProcedures(e.target.value)}
          placeholder={"e.g. 1. Supervisors carry the participant register and emergency contacts at all times.\n2. In case of injury: first-aider attends, patron calls the emergency contact and the school.\n3. Head count at every departure point."}
        />
        <Button onClick={saveProcedures}>Save procedures</Button>
      </div>
    </div>
  );
}

// ---------------- Trip Register (printable) ----------------

function RegisterTab({ sid, schoolName, trip, teachers }: { sid: string; schoolName: string; trip: Trip | null; teachers: { id: string; first_name: string; last_name: string; phone: string | null }[] }) {
  const { data } = useQuery({
    queryKey: ["trip-register", trip?.id],
    enabled: !!trip,
    queryFn: async () => {
      const [p, s] = await Promise.all([
        supabase.from("trip_participants").select("*").eq("trip_id", trip!.id).order("grade"),
        supabase.from("trip_supervisors").select("*").eq("trip_id", trip!.id),
      ]);
      const ids = [...new Set((p.data ?? []).map((x) => x.learner_id))];
      const { data: learnerRows } = ids.length
        ? await supabase.from("learners").select("id, first_name, last_name, guardian_name, guardian_phone").in("id", ids)
        : { data: [] as { id: string; first_name: string; last_name: string; guardian_name: string | null; guardian_phone: string | null }[] };
      return { participants: p.data ?? [], supervisors: s.data ?? [], learners: learnerRows ?? [] };
    },
  });
  const qc = useQueryClient();
  const [teacherId, setTeacherId] = useState("");

  async function addSupervisor() {
    if (!trip || !teacherId) return;
    const { error } = await supabase.from("trip_supervisors").insert({ school_id: sid, trip_id: trip.id, teacher_id: teacherId });
    if (error) toast.error(error.code === "23505" ? "That teacher is already a supervisor." : error.message);
    else { setTeacherId(""); qc.invalidateQueries({ queryKey: ["trip-register", trip.id] }); }
  }

  if (!trip) return <EmptyState>Choose a trip above to see its register.</EmptyState>;
  const learnerInfo = new Map((data?.learners ?? []).map((l) => [l.id, l]));
  const teacherName = new Map(teachers.map((t) => [t.id, `${t.first_name} ${t.last_name}${t.phone ? ` (${t.phone})` : ""}`]));
  const summary = summarizeParticipants((data?.participants ?? []) as import("@/lib/trips").Participant[]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Select value={teacherId} onValueChange={setTeacherId}>
          <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="Add supervising teacher" /></SelectTrigger>
          <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.first_name} {t.last_name}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" onClick={addSupervisor} disabled={!teacherId}>Add supervisor</Button>
        <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" />Print register</Button>
      </div>
      <p className="text-xs text-muted-foreground print:hidden">The register contains children's personal and guardian details — share it only with supervisors and authorised staff.</p>

      <div className="rounded-xl border bg-card p-6">
        <ReportLetterhead title="School Trip Report" printOnly>
          <p><b>Destination:</b> {trip.destination} · <b>Dates:</b> {trip.start_date ?? "no date"}{trip.end_date && trip.end_date !== trip.start_date ? ` to ${trip.end_date}` : ""}</p>
          <p><b>Participating learners:</b> {summary.total} · <b>Accompanying teachers:</b> {data?.supervisors.length ? data.supervisors.map((s) => teacherName.get(s.teacher_id)).filter(Boolean).join(", ") : "None assigned"}</p>
        </ReportLetterhead>
        <h2 className="text-lg font-bold">{trip.title}</h2>
        <p className="text-sm text-muted-foreground">
          {schoolName} · {trip.destination} · {trip.start_date ?? "no date"}{trip.end_date && trip.end_date !== trip.start_date ? ` → ${trip.end_date}` : ""} · {TRIP_STATUS_LABELS[trip.status]}
        </p>
        {trip.purpose && <p className="mt-1 text-sm">Purpose: {trip.purpose}</p>}
        {trip.learning_objectives && <p className="mt-1 text-sm">Learning objectives: {trip.learning_objectives}</p>}
        {trip.transport && <p className="mt-1 text-sm">Transport: {trip.transport}</p>}
        {trip.emergency_contact && <p className="mt-1 text-sm">Emergency contact: {trip.emergency_contact}</p>}
        {!!(data?.supervisors.length) && <p className="mt-1 text-sm">Supervisors: {data!.supervisors.map((s) => teacherName.get(s.teacher_id)).filter(Boolean).join(", ")}</p>}

        <h3 className="mt-5 font-semibold">Participant register ({summary.total})</h3>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b text-left text-muted-foreground"><tr>{["Learner", "Assessment No.", "Grade", "Consent", "Payment", "Guardian contact", "Attended", "Returned"].map((h) => <th key={h} className="p-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {(data?.participants ?? []).map((p) => {
                const l = learnerInfo.get(p.learner_id);
                return (
                  <tr key={p.id}>
                    <td className="p-2 font-medium">{l ? `${l.first_name} ${l.last_name}` : "Former learner"}</td>
                    <td className="p-2">{p.assessment_number}</td>
                    <td className="p-2">{p.grade}</td>
                    <td className="p-2">{p.consent === "none" ? "pending" : p.consent}</td>
                    <td className="p-2">{p.payment_status === "not_required" ? "—" : p.payment_status}</td>
                    <td className="p-2">{l?.guardian_name ?? "—"}{l?.guardian_phone ? ` · ${l.guardian_phone}` : ""}</td>
                    <td className="p-2">{p.attended ? "Yes" : "—"}</td>
                    <td className="p-2">{p.returned ? "Yes" : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {trip.emergency_procedures && (
          <>
            <h3 className="mt-5 font-semibold">Emergency procedures</h3>
            <p className="mt-1 whitespace-pre-line text-sm">{trip.emergency_procedures}</p>
          </>
        )}
      </div>
    </div>
  );
}
