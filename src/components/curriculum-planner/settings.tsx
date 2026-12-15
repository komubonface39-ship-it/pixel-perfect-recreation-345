import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldBlock } from "./shared";
import { useClSettings } from "./shared-data";

export function PlannerSettings() {
  const qc = useQueryClient();
  const { data } = useClSettings();
  const [f, setF] = useState({ weeks: "12", lpw: "5", dur: "40", teacher: "" });
  useEffect(() => {
    if (data)
      setF({
        weeks: String(data.default_weeks),
        lpw: String(data.default_lessons_per_week),
        dur: String(data.default_duration_minutes),
        teacher: data.teacher_name,
      });
  }, [data]);
  async function save() {
    const w = Number(f.weeks),
      l = Number(f.lpw),
      d = Number(f.dur);
    if (!(w >= 1 && w <= 16) || !(l >= 1 && l <= 12) || !(d >= 10 && d <= 180))
      return void toast.error("Weeks 1–16, lessons per week 1–12, duration 10–180 minutes.");
    const { error } = await supabase.from("cl_settings").upsert({
      id: true,
      default_weeks: w,
      default_lessons_per_week: l,
      default_duration_minutes: d,
      teacher_name: f.teacher.trim(),
      updated_at: new Date().toISOString(),
    });
    if (error) return void toast.error("Settings could not be saved.");
    toast.success("Settings saved.");
    qc.invalidateQueries({ queryKey: ["cl-settings"] });
  }
  const num = (v: string) => v.replace(/\D/g, "").slice(0, 3);
  return (
    <section className="max-w-xl space-y-4 rounded-xl border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <FieldBlock label="Default teaching weeks" htmlFor="st-w">
          <Input
            id="st-w"
            inputMode="numeric"
            value={f.weeks}
            onChange={(e) => setF({ ...f, weeks: num(e.target.value) })}
          />
        </FieldBlock>
        <FieldBlock label="Lessons per week" htmlFor="st-l">
          <Input
            id="st-l"
            inputMode="numeric"
            value={f.lpw}
            onChange={(e) => setF({ ...f, lpw: num(e.target.value) })}
          />
        </FieldBlock>
        <FieldBlock label="Lesson minutes" htmlFor="st-d">
          <Input
            id="st-d"
            inputMode="numeric"
            value={f.dur}
            onChange={(e) => setF({ ...f, dur: num(e.target.value) })}
          />
        </FieldBlock>
      </div>
      <FieldBlock label="Teacher name on printed documents" htmlFor="st-t">
        <Input
          id="st-t"
          value={f.teacher}
          onChange={(e) => setF({ ...f, teacher: e.target.value })}
          placeholder="Leave blank for a line to write on"
        />
      </FieldBlock>
      <p className="text-xs text-muted-foreground">
        The school name and logo printed on documents come from the school chosen in the sidebar and
        its print settings under Schemes &amp; Lessons.
      </p>
      <Button onClick={save}>Save settings</Button>
    </section>
  );
}
