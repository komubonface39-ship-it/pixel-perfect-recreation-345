import { ArrowDown, ArrowUp, CalendarPlus, Trash2 } from "lucide-react";
import type { SchemeContent } from "@/lib/curriculum-planner";
import { SPECIAL_ENTRY_TYPES, schemeSummary, specialEntries, type SchemeSpecialEntry, type SpecialEntryType } from "@/lib/scheme-calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { FieldBlock, SimpleSelect } from "./shared";

export function SchemeSummaryLine({ scheme }: { scheme: SchemeContent }) {
  const s = schemeSummary(scheme);
  return <p className="text-sm text-muted-foreground">{s.lessonsPlanned} lessons planned across {s.teachingWeeks} teaching weeks · {s.calendarEntries} calendar entries{s.nonTeachingWeeks ? ` (${s.nonTeachingWeeks} non-teaching weeks)` : ""}</p>;
}

export interface CalendarEntriesEditorProps { scheme: SchemeContent; onChange: (c: SchemeContent) => void; allowAssessmentAsLesson?: boolean }
export function CalendarEntriesEditor({ scheme, onChange, allowAssessmentAsLesson = true }: CalendarEntriesEditorProps) {
  const list = specialEntries(scheme);
  const set = (next: SchemeSpecialEntry[]) => onChange({ ...scheme, special_entries: next });
  const patch = (id: string, p: Partial<SchemeSpecialEntry>) => set(list.map((e) => (e.id === id ? { ...e, ...p } : e)));
  const lessonsIn = (w: number) => scheme.rows.filter((r) => r.week === w).length;
  const add = () => set([...list, { id: crypto.randomUUID(), week: 1, after_lesson: 0, type: "half_term", title: "", description: "", counts_as_lesson: false }]);
  const move = (e: SchemeSpecialEntry, dir: -1 | 1) => {
    const max = lessonsIn(e.week); const pos = Math.min(e.after_lesson, max) + dir;
    if (pos < 0) return e.week > 1 && patch(e.id, { week: e.week - 1, after_lesson: lessonsIn(e.week - 1) });
    if (pos > max) return patch(e.id, { week: e.week + 1, after_lesson: 0 });
    patch(e.id, { after_lesson: pos });
  };
  return (
    <section className="space-y-3 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-semibold">School calendar entries</h3><p className="text-xs text-muted-foreground">Optional breaks, assessments and events. They are not counted as lessons.</p></div>
        <Button variant="outline" size="sm" onClick={add}><CalendarPlus className="mr-1 h-4 w-4" />Add calendar entry</Button>
      </div>
      {list.map((e, n) => (
        <div key={e.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-4">
          <FieldBlock label="Entry type" htmlFor={`se${n}-type`}><SimpleSelect id={`se${n}-type`} value={e.type} options={SPECIAL_ENTRY_TYPES} onChange={(v) => patch(e.id, { type: v as SpecialEntryType, counts_as_lesson: v === "assessment" ? e.counts_as_lesson : false })} /></FieldBlock>
          <FieldBlock label="Week" htmlFor={`se${n}-week`}><Input id={`se${n}-week`} type="number" min={1} value={e.week} onChange={(ev) => { const v = Number(ev.target.value); if (Number.isInteger(v) && v > 0) patch(e.id, { week: v }); }} /></FieldBlock>
          <FieldBlock label="Position (after lesson; 0 = start of week)" htmlFor={`se${n}-pos`}><Input id={`se${n}-pos`} type="number" min={0} max={lessonsIn(e.week)} value={Math.min(e.after_lesson, lessonsIn(e.week))} onChange={(ev) => { const v = Number(ev.target.value); if (Number.isInteger(v) && v >= 0) patch(e.id, { after_lesson: v }); }} /></FieldBlock>
          <div className="flex items-end gap-1">
            <Button variant="outline" size="icon" aria-label="Move earlier" onClick={() => move(e, -1)}><ArrowUp className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" aria-label="Move later" onClick={() => move(e, 1)}><ArrowDown className="h-4 w-4" /></Button>
            <Button variant="outline" size="icon" aria-label="Remove calendar entry" onClick={() => set(list.filter((x) => x.id !== e.id))}><Trash2 className="h-4 w-4" /></Button>
          </div>
          <FieldBlock label={e.type === "other" ? "Title" : "Title (optional, replaces the default)"} htmlFor={`se${n}-title`}><Input id={`se${n}-title`} value={e.title} onChange={(ev) => patch(e.id, { title: ev.target.value })} /></FieldBlock>
          <div className="md:col-span-3"><FieldBlock label={e.type === "assessment" ? "Assessment description" : "Description (optional)"} htmlFor={`se${n}-desc`}><Textarea id={`se${n}-desc`} rows={2} value={e.description} onChange={(ev) => patch(e.id, { description: ev.target.value })} /></FieldBlock></div>
          {allowAssessmentAsLesson && e.type === "assessment" && <div className="flex items-center gap-2 md:col-span-4"><Checkbox id={`se${n}-count`} checked={e.counts_as_lesson} onCheckedChange={(v) => patch(e.id, { counts_as_lesson: v === true })} /><Label htmlFor={`se${n}-count`}>Count this assessment as a teaching lesson</Label></div>}
        </div>
      ))}
    </section>
  );
}
