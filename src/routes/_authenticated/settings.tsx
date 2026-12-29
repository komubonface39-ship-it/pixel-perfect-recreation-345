import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { brandTitle } from "@/lib/brand";
import { useSchool } from "@/lib/school-context";
import { usePerformanceSettings } from "@/hooks/use-performance-settings";
import { EDUCATION_LEVELS, defaultBands, validateBands, type EducationLevel, type PerformanceBand } from "@/lib/performance-settings";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SchoolOfficialIdentitySettings } from "@/components/school-official-identity-settings";
import { SchoolContactDetailsSettings } from "@/components/school-contact-details-settings";
import { TeacherDocumentDetailsSettings } from "@/components/teacher-document-details-settings";
import { LearnerRegistrationSettings } from "@/components/learners/learner-registration-settings";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: brandTitle("Performance Level Settings") }, { name: "description", content: "School-specific performance bands for primary, junior and senior learners." }, { property: "og:title", content: brandTitle("Performance Level Settings") }, { property: "og:description", content: "Manage school performance bands while preserving raw marks." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: SettingsPage,
});
function SettingsPage() {
  const { school, roles, isSystemAdmin } = useSchool();
  const query = usePerformanceSettings(school?.id);
  const qc = useQueryClient();
  const [level, setLevel] = useState<EducationLevel>("Lower Primary");
  const [drafts, setDrafts] = useState<Record<string, PerformanceBand[]>>({});
  const [busy, setBusy] = useState(false);
  const editable = isSystemAdmin || roles.includes("school_admin");
  const key = `${school?.id}:${level}`;
  const bands = drafts[key] ?? query.settings[level] ?? defaultBands(level);
  const errors = validateBands(bands);
  const invalid = errors.some((e) => e.length);
  const change = (next: PerformanceBand[]) => setDrafts((d) => ({ ...d, [key]: next }));
  const update = (i: number, field: keyof PerformanceBand, value: string | number) => change(bands.map((b, j) => j === i ? { ...b, [field]: value } : b));
  const move = (i: number, delta: number) => {
    const next = [...bands]; const a = next[i], b = next[i + delta];
    if (!a || !b) return;
    next[i] = b; next[i + delta] = a; change(next);
  };
  async function save() {
    if (!school || !editable || invalid || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from("performance_level_settings").upsert({ school_id: school.id, level, bands: bands.map((b) => ({ ...b, label: b.label.trim(), code: b.code.trim() })) }, { onConflict: "school_id,level" });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["performance-settings", school.id] });
      setDrafts((d) => { const next = { ...d }; delete next[key]; return next; });
      toast.success(`${level} performance settings saved`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save performance settings."); }
    finally { setBusy(false); }
  }
  if (!school) return <EmptyState>Choose a school first.</EmptyState>;
  return <>
    <PageHeader title="Settings" subtitle={school.name} />
    <h2 className="mb-4 text-xl font-semibold">Performance Level Settings</h2>
    <Tabs value={level} onValueChange={(v) => setLevel(v as EducationLevel)}>
      <TabsList className="mb-4 grid h-auto w-full grid-cols-2 gap-1 sm:w-fit sm:grid-cols-4">{EDUCATION_LEVELS.map((l) => <TabsTrigger key={l} value={l} disabled={busy}>{l}</TabsTrigger>)}</TabsList>
    </Tabs>
    {query.error ? <EmptyState>Could not load performance settings. <Button variant="outline" onClick={() => query.refetch()}>Retry</Button></EmptyState> : query.isPending ? <p>Loading settings…</p> : <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{level}</h3><span className="text-sm text-muted-foreground">{editable ? "School-configured bands" : "Read-only"}</span></div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[1000px] text-sm"><thead className="bg-muted"><tr>{["Label", "Code", "Min %", "Max %", "Points", "Descriptor / Remark", "Color", ""].map((h, i) => <th key={i} className="p-2 text-left font-medium">{h}</th>)}</tr></thead>
          <tbody>{bands.map((b, i) => <tr key={i} className="border-t align-top">
            {(["label", "code", "min", "max", "points", "descriptor"] as const).map((f) => <td key={f} className="p-2"><Input aria-label={`${f} band ${i + 1}`} className={f === "descriptor" || f === "label" ? "min-w-48" : "w-20"} disabled={!editable || busy} type={["min", "max", "points"].includes(f) ? "number" : "text"} step={f === "points" ? "any" : "1"} value={typeof b[f] === "number" && Number.isNaN(b[f]) ? "" : b[f]} aria-invalid={!!errors[i]?.length} onChange={(e) => update(i, f, ["min", "max", "points"].includes(f) ? e.target.value === "" ? NaN : Number(e.target.value) : e.target.value)} />{f === "label" && errors[i]?.map((e) => <p key={e} role="alert" className="mt-1 max-w-52 text-xs text-destructive">{e}</p>)}</td>)}
            <td className="p-2"><Input type="color" aria-label={`Color band ${i + 1}`} className="h-9 w-12 p-1" value={b.color} disabled={!editable || busy} onChange={(e) => update(i, "color", e.target.value)} /></td>
            <td className="p-2"><div className="flex">{editable && <><Button variant="ghost" size="icon" aria-label={`Move band ${i + 1} up`} title="Move up" disabled={busy || i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></Button><Button variant="ghost" size="icon" aria-label={`Move band ${i + 1} down`} title="Move down" disabled={busy || i === bands.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></Button><Button variant="ghost" size="icon" aria-label={`Delete band ${i + 1}`} title="Delete band" disabled={busy} onClick={() => change(bands.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button></>}</div></td>
          </tr>)}</tbody></table>
      </div>
      {!bands.length && <p role="alert" className="mt-2 text-sm text-destructive">Add bands covering 0–100.</p>}
      {editable && <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => change([...bands, { label: "", code: "", min: 0, max: 0, points: 0, descriptor: "", color: defaultBands(level)[0]?.color ?? "" }])}><Plus className="mr-2 size-4" />Add band</Button><Button variant="outline" disabled={busy} onClick={() => { if (window.confirm(`Reset ${level} to defaults? Save to apply.`)) change(defaultBands(level)); }}><RotateCcw className="mr-2 size-4" />Reset to defaults</Button><Button disabled={busy || invalid} onClick={save}><Save className="mr-2 size-4" />{busy ? "Saving…" : "Save"}</Button></div>}
    </>}
        <SchoolOfficialIdentitySettings schoolId={school.id} editable={editable} />
        <SchoolContactDetailsSettings schoolId={school.id} editable={editable} />
        <TeacherDocumentDetailsSettings schoolId={school.id} editable={editable} />
        {roles.includes("school_admin") && <LearnerRegistrationSettings schoolId={school.id} />}
  </>;
}
