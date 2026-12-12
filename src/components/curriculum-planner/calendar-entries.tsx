import type { SchemeContent } from "@/lib/curriculum-planner";
import { schemeSummary } from "@/lib/scheme-calendar";

export function SchemeSummaryLine({ scheme }: { scheme: SchemeContent }) {
  const s = schemeSummary(scheme);
  return <p className="text-sm text-muted-foreground">{s.lessonsPlanned} lessons planned across {s.teachingWeeks} teaching weeks · {s.calendarEntries} calendar entries{s.nonTeachingWeeks ? ` (${s.nonTeachingWeeks} non-teaching weeks)` : ""}</p>;
}
