import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function nairobiInput(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
const toNairobiIso = (value: string) => new Date(`${value}:00+03:00`).toISOString();

export function LearnerRegistrationSettings({ schoolId }: { schoolId: string }) {
  const [opens, setOpens] = useState("");
  const [closes, setCloses] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    const { data, error } = await (supabase as any).from("learner_registration_windows")
      .select("opens_at,closes_at").eq("school_id", schoolId).maybeSingle();
    if (error) { toast.error("Could not load learner registration settings."); return; }
    setOpens(data?.opens_at ? nairobiInput(data.opens_at) : "");
    setCloses(data?.closes_at ? nairobiInput(data.closes_at) : "");
    setSaved(!!data);
  }
  useEffect(() => { void load(); }, [schoolId]);

  async function save() {
    if (!opens || !closes || new Date(toNairobiIso(closes)) <= new Date(toNairobiIso(opens))) {
      toast.error("Choose a closing date and time after the opening date and time.");
      return;
    }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");
      const { error } = await (supabase as any).from("learner_registration_windows").upsert({
        school_id: schoolId, opens_at: toNairobiIso(opens), closes_at: toNairobiIso(closes),
        updated_by: auth.user.id, updated_at: new Date().toISOString(),
      }, { onConflict: "school_id" });
      if (error) throw error;
      setSaved(true);
      toast.success("Learner registration window saved.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save registration window.");
    } finally { setBusy(false); }
  }

  async function closeNow() {
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Please sign in again.");
      const now = new Date();
      const closesAt = now.toISOString();
      const opensAt = new Date(now.getTime() - 60_000).toISOString();
      const { error } = await (supabase as any).from("learner_registration_windows").upsert({
        school_id: schoolId, opens_at: opensAt, closes_at: closesAt, updated_by: auth.user.id, updated_at: closesAt,
      }, { onConflict: "school_id" });
      if (error) throw error;
      setOpens(nairobiInput(opensAt)); setCloses(nairobiInput(closesAt)); setSaved(true);
      toast.success("Teacher learner registration is now closed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not close registration.");
    } finally { setBusy(false); }
  }

  const openNow = saved && Date.now() >= new Date(toNairobiIso(opens)).getTime()
    && Date.now() < new Date(toNairobiIso(closes)).getTime();

  return <section className="mt-8 space-y-4 rounded-xl border p-4">
    <div><h2 className="text-lg font-semibold">Learner Registration Window</h2>
      <p className="text-sm text-muted-foreground">Allow teachers and class teachers to register learners only during this period. Times use East Africa Time (EAT).</p></div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm font-medium">Opens at (EAT)<Input type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} disabled={busy} /></label>
      <label className="space-y-1 text-sm font-medium">Closes at (EAT)<Input type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} disabled={busy} /></label>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${openNow ? "bg-emerald-100 text-emerald-800" : "bg-muted text-muted-foreground"}`}>{openNow ? "Teacher registration open" : "Teacher registration closed"}</span>
      <Button onClick={save} disabled={busy || !opens || !closes}>{busy ? "Saving…" : "Save registration period"}</Button>
      <Button variant="outline" onClick={closeNow} disabled={busy || !saved}>Close now</Button>
    </div>
    <p className="text-xs text-muted-foreground">School Administrators, Headteachers and Deputy Headteachers retain their existing registration permissions. The time window controls teacher and class-teacher registration, including bulk intake.</p>
  </section>;
}
