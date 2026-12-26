import { brandTitle } from "@/lib/brand";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { LearnerPassportAvatar } from "@/components/learner-passport-photo";
import { useSchool } from "@/lib/school-context";
import { classLabel, streamMatches } from "@/lib/class-match";
import { SESSIONS, SESSION_LABEL, SESSION_OPTIONS, leftAfterMorning, statusLabel, summarizeRegister, totalAbsent, totalPresent, type Session } from "@/lib/attendance-register";
import { ReportLetterhead, ReportSignatures } from "@/components/report-letterhead";
import { AbsenceNotifications } from "@/components/absence-notifications";
import type { Database } from "@/integrations/supabase/types";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/attendance")({
  head: () => ({ meta: [{ title: brandTitle("Attendance") }, { name: "description", content: "Morning and afternoon class registers with corrections and printing." }, { property: "og:title", content: brandTitle("Attendance") }, { property: "og:description", content: "Morning and afternoon class registers with corrections and printing." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Attendance,
});

type Status = Database["public"]["Enums"]["attendance_status"];
const CLS: Record<Status, string> = {
  present: "bg-success text-primary-foreground", late: "bg-warning text-accent-foreground",
  absent: "bg-destructive text-destructive-foreground", authorized: "bg-secondary text-secondary-foreground",
};
const today = () => new Date().toISOString().slice(0, 10);
type Mark = { status: Status; reason: string };
type Marks = Record<string, Record<Session, Mark>>;

function Attendance() {
  const { school, userId, canManage } = useSchool();
  const qc = useQueryClient();
  const sid = school?.id;
  const [cls, setCls] = useState("");
  const [date, setDate] = useState(today());
  const [marks, setMarks] = useState<Marks>({});
  const [busy, setBusy] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["classes-list", sid],
    enabled: !!sid,
    queryFn: async () => (await supabase.from("classes").select("*").eq("school_id", sid!).order("grade")).data ?? [],
  });
  const klass = classes.find((c) => c.id === cls);

  const { data } = useQuery({
    queryKey: ["register", sid, cls, date],
    enabled: !!klass,
    queryFn: async () => {
      const { data: gradeLearners } = await supabase.from("learners").select("id, first_name, last_name, admission_number, gender, stream, passport_photo_path")
        .eq("school_id", sid!).eq("grade", klass!.grade).eq("status", "active").order("last_name");
      const classLearners = (gradeLearners ?? []).filter((l) => streamMatches(l.stream, klass!.stream));
      const photoPaths = classLearners.map((l) => l.passport_photo_path).filter((path): path is string => Boolean(path));
      const signedPhotos = photoPaths.length ? await supabase.storage.from("learner-passports").createSignedUrls(photoPaths, 3600) : { data: [], error: null };
      if (signedPhotos.error) throw signedPhotos.error;
      const photoUrls = new Map((signedPhotos.data ?? []).filter((item) => item.path && item.signedUrl).map((item) => [item.path!, item.signedUrl!]));
      const learners = classLearners.map((l) => ({ ...l, passport_photo_url: l.passport_photo_path ? photoUrls.get(l.passport_photo_path) ?? null : null }));
      const ids = learners.map((l) => l.id);
      const rows: Database["public"]["Tables"]["attendance"]["Row"][] = [];
      for (let i = 0; i < ids.length; i += 100) {
        const r = await supabase.from("attendance").select("*").eq("school_id", sid!).eq("date", date).in("learner_id", ids.slice(i, i + 100));
        if (r.error) throw r.error;
        rows.push(...r.data);
      }
      const who = [...new Set(rows.map((r) => r.recorded_by).filter((x): x is string => !!x))];
      const { data: people } = who.length ? await supabase.from("profiles").select("id, full_name").in("id", who) : { data: [] };
      const rowIds = rows.map((r) => r.id);
      const corrections = canManage && rowIds.length ? (await supabase.from("attendance_corrections").select("*").in("attendance_id", rowIds).order("changed_at", { ascending: false }).limit(100)).data ?? [] : [];
      return { learners, rows, names: new Map((people ?? []).map((p) => [p.id, p.full_name])), corrections };
    },
  });
  const rowFor = (learnerId: string, session: Session) => data?.rows.find((r) => r.learner_id === learnerId && r.session === session);
  const saved = (session: Session) => !!data?.rows.some((r) => r.session === session);

  useEffect(() => {
    if (!data) return;
    const m: Marks = {};
    data.learners.forEach((l) => {
      m[l.id] = { morning: { status: "present", reason: "" }, afternoon: { status: "present", reason: "" } };
      for (const s of SESSIONS) { const r = data.rows.find((x) => x.learner_id === l.id && x.session === s); if (r) m[l.id]![s] = { status: r.status, reason: r.reason ?? "" }; }
    });
    setMarks(m);
  }, [data]);

  const { data: summary } = useQuery({
    queryKey: ["att-summary", sid, date],
    enabled: !!sid,
    queryFn: async () => {
      const c: Record<Session, Record<string, number>> = { morning: {}, afternoon: {} };
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase.from("attendance").select("status, session").eq("school_id", sid!).eq("date", date).order("id").range(from, from + 999);
        data?.forEach((r) => { const t = c[r.session as Session]; if (t) t[r.status] = (t[r.status] ?? 0) + 1; });
        if (!data || data.length < 1000) break;
      }
      return c;
    },
  });

  async function save(session: Session) {
    if (!data || !sid) return;
    setBusy(true);
    const inserts = data.learners.filter((l) => !rowFor(l.id, session)).map((l) => ({
      school_id: sid, learner_id: l.id, date, session, status: marks[l.id]![session].status, reason: marks[l.id]![session].reason || null, recorded_by: userId,
    }));
    const updates = data.learners.filter((l) => {
      const r = rowFor(l.id, session), m = marks[l.id]![session];
      return r && (r.status !== m.status || (r.reason ?? "") !== m.reason);
    });
    let err = inserts.length ? (await supabase.from("attendance").insert(inserts)).error : null;
    for (const l of updates) {
      if (err) break;
      const m = marks[l.id]![session];
      err = (await supabase.from("attendance").update({ status: m.status, reason: m.reason || null }).eq("id", rowFor(l.id, session)!.id)).error;
    }
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["register"] });
    qc.invalidateQueries({ queryKey: ["att-summary"] });
    if (err) { toast.error(err.code === "23505" ? `The ${session} register for this class was just saved by someone else. It has been reloaded; check it before making corrections.` : err.message); return; }
    toast.success(saved(session) ? `${SESSION_LABEL[session]} register updated (${updates.length} correction${updates.length === 1 ? "" : "s"})` : `${SESSION_LABEL[session]} register saved`);
  }

  if (!school) return <EmptyState>Choose or register a school first.</EmptyState>;
  const info = (session: Session) => {
    const rows = data?.rows.filter((r) => r.session === session) ?? [];
    if (!rows.length) return "Not yet marked";
    const first = rows.reduce((a, b) => (a.updated_at < b.updated_at ? a : b)), last = rows.reduce((a, b) => (a.updated_at > b.updated_at ? a : b));
    const by = [...new Set(rows.map((r) => (r.recorded_by && data?.names.get(r.recorded_by)) || "School staff"))].join(", ");
    const time = (v: string) => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    return `Marked by ${by} · ${new Date(first.updated_at).toLocaleDateString()} ${time(first.updated_at)}${last.updated_at !== first.updated_at ? ` · last change ${time(last.updated_at)}` : ""}`;
  };
  const regRows = (data?.rows ?? []).map((r) => ({ learner_id: r.learner_id, date: r.date, session: r.session, status: r.status }));
  const left = leftAfterMorning(regRows);
  const totals = data ? summarizeRegister(data.learners, regRows).days[0] : undefined;
  const nameOf = (id: string) => { const l = data?.learners.find((x) => x.id === id); return l ? `${l.first_name} ${l.last_name}` : "Learner"; };

  return (
    <>
      <div className="print:hidden">
      <PageHeader title="Attendance" subtitle="Morning and afternoon class register. Each session is marked and saved on its own."
        action={<Link to="/attendance-report" className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-secondary">Attendance report</Link>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        {SESSIONS.map((s) => (
          <div key={s} className="rounded-xl border bg-card p-3">
            <p className="text-xs font-semibold uppercase text-muted-foreground">{SESSION_LABEL[s]} · whole school</p>
            <div className="mt-1 grid grid-cols-4 gap-2">{SESSION_OPTIONS[s].map((o) => (
              <div key={o.value}><p className="font-display text-xl font-bold">{summary?.[s][o.value] ?? 0}</p><p className="text-xs text-muted-foreground">{o.label}</p></div>
            ))}</div>
          </div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <Select value={cls} onValueChange={setCls}>
          <SelectTrigger className="w-52"><SelectValue placeholder="Choose a class" /></SelectTrigger>
          <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{classLabel(c.grade, c.stream)}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} className="w-44" aria-label="Register date" />
        {!!data?.learners.length && <Button variant="outline" onClick={() => window.print()}>Print / save as PDF</Button>}
      </div>
      {!klass ? <EmptyState>Pick a class to take the register.</EmptyState> : !data?.learners.length ? (
        <EmptyState>No active learners in {classLabel(klass.grade, klass.stream)}.</EmptyState>
      ) : (
        <>
          <div className="mb-2 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">{SESSIONS.map((s) => <p key={s}><b className="text-foreground">{SESSION_LABEL[s]}:</b> {info(s)}</p>)}</div>
          <div className="divide-y rounded-xl border bg-card">
            {data.learners.map((l) => (
              <div key={l.id} className="grid gap-2 p-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-start lg:gap-6">
                <div className="flex min-w-0 items-center gap-3">
                  <LearnerPassportAvatar schoolId={sid!} learnerId={l.id} photoPath={l.passport_photo_path} photoUrl={l.passport_photo_url} name={`${l.first_name} ${l.last_name}`} size="sm" />
                  <div className="min-w-0"><p className="truncate font-medium">{l.first_name} {l.last_name}</p>
                  <p className="text-xs text-muted-foreground">{[l.admission_number, l.gender].filter(Boolean).join(" · ")}</p></div>
                </div>
                {SESSIONS.map((s) => {
                  const m = marks[l.id]?.[s];
                  return (
                    <div key={s} role="group" aria-label={`${SESSION_LABEL[s]} attendance for ${l.first_name} ${l.last_name}`}>
                      <p className="mb-1 text-xs font-medium text-muted-foreground">{SESSION_LABEL[s]}{!rowFor(l.id, s) && saved(s) ? " · not marked" : ""}</p>
                      <div className="flex items-center gap-1">
                        {SESSION_OPTIONS[s].map((o) => (
                          <button key={o.value} type="button" aria-label={o.label} title={o.label} aria-pressed={m?.status === o.value}
                            onClick={() => setMarks({ ...marks, [l.id]: { ...marks[l.id]!, [s]: { status: o.value, reason: m?.reason ?? "" } } })}
                            className={`h-9 min-w-9 rounded-md border px-2 text-sm font-semibold ${m?.status === o.value ? CLS[o.value] : "text-muted-foreground"}`}>
                            {o.short}
                          </button>
                        ))}
                      </div>
                      {m && m.status !== "present" && (
                        <Input placeholder="Reason" aria-label={`${SESSION_LABEL[s]} reason`} value={m.reason} maxLength={300} className="mt-1 w-full lg:w-44"
                          onChange={(e) => setMarks({ ...marks, [l.id]: { ...marks[l.id]!, [s]: { ...m, reason: e.target.value } } })} />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">P present · L late · A absent · AA approved absence · LE left early / authorised departure</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {SESSIONS.map((s) => <Button key={s} variant={s === "morning" ? "default" : "outline"} onClick={() => save(s)} disabled={busy}>{saved(s) ? `Save ${s} corrections` : `Save ${s} register`}</Button>)}
          </div>
          {!!left.length && (
            <div className="mt-4 rounded-xl border border-warning bg-card p-4">
              <h2 className="font-semibold">Present in the morning, absent in the afternoon ({left.length})</h2>
              <ul className="mt-1 text-sm">{left.map((r) => <li key={r.learner_id}>{nameOf(r.learner_id)} · {statusLabel("afternoon", r.status)}</li>)}</ul>
            </div>
          )}
          {!!data.corrections.length && (
            <details className="mt-4 rounded-xl border bg-card p-4">
              <summary className="cursor-pointer font-semibold">Corrections on this date ({data.corrections.length})</summary>
              <ul className="mt-2 space-y-1 text-sm">{data.corrections.map((c) => {
                const r = data.rows.find((x) => x.id === c.attendance_id); const s = (r?.session ?? "morning") as Session;
                return <li key={c.id}>{r ? nameOf(r.learner_id) : "Learner"} · {SESSION_LABEL[s]}: {c.old_status ? statusLabel(s, c.old_status) : "—"} → {c.new_status ? statusLabel(s, c.new_status) : "—"} · {new Date(c.changed_at).toLocaleString()}</li>;
              })}</ul>
            </details>
          )}
        </>
      )}
      <AbsenceNotifications />
      </div>
      {klass && !!data?.learners.length && (
        <div className="hidden print:block">
          <ReportLetterhead title="Daily Class Attendance Register">
            <p className="text-center"><b>Class:</b> {classLabel(klass.grade, klass.stream)} · <b>Date:</b> {new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · <b>Enrolment:</b> {data.learners.length}</p>
          </ReportLetterhead>
          <table className="w-full border-collapse text-xs">
            <thead><tr>{["#", "Learner", "Adm. no.", "Gender", "Morning", "Afternoon", "Remarks"].map((h) => <th key={h} className="border border-foreground p-1 text-left">{h}</th>)}</tr></thead>
            <tbody>{data.learners.map((l, i) => {
              const am = rowFor(l.id, "morning"), pm = rowFor(l.id, "afternoon");
              return <tr key={l.id}><td className="border border-foreground p-1">{i + 1}</td><td className="border border-foreground p-1">{l.first_name} {l.last_name}</td><td className="border border-foreground p-1">{l.admission_number}</td><td className="border border-foreground p-1">{l.gender}</td>
                <td className="border border-foreground p-1">{am ? statusLabel("morning", am.status) : "Not marked"}</td><td className="border border-foreground p-1">{pm ? statusLabel("afternoon", pm.status) : "Not marked"}</td>
                <td className="border border-foreground p-1">{[am?.reason, pm?.reason].filter(Boolean).join("; ")}</td></tr>;
            })}</tbody>
          </table>
          <table className="mt-3 w-full border-collapse text-xs">
            <thead><tr>{["Session", "Boys present", "Boys absent", "Girls present", "Girls absent", "Total present", "Total absent"].map((h) => <th key={h} className="border border-foreground p-1 text-left">{h}</th>)}</tr></thead>
            <tbody>{SESSIONS.map((s) => { const t = totals?.[s]; return <tr key={s}><td className="border border-foreground p-1 font-semibold">{SESSION_LABEL[s]}</td>{t ? [t.boysPresent, t.boysAbsent, t.girlsPresent, t.girlsAbsent, totalPresent(t), totalAbsent(t)].map((v, i) => <td key={i} className="border border-foreground p-1">{v}</td>) : <td colSpan={6} className="border border-foreground p-1">Not marked</td>}</tr>; })}</tbody>
          </table>
          <p className="mt-2 text-xs">{SESSIONS.map((s) => `${SESSION_LABEL[s]}: ${info(s)}`).join(" | ")}</p>
          <ReportSignatures roles={["Class teacher", "Deputy headteacher", "Headteacher", "Official school stamp"]} />
        </div>
      )}
    </>
  );
}
