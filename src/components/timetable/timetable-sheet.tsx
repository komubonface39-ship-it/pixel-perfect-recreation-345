import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { DAY_SHORT, activityAt, columnTimes, fmt, type TtSettings, type TtSlot } from "@/lib/timetable-engine";

export interface SheetHeader { schoolName: string; logoUrl: string | null; title: string; classLabel: string; stream?: string | undefined; classTeacher?: string | undefined; term: number; year: number }
export interface TimetableSheetProps {
  settings: TtSettings; slots: TtSlot[]; header: SheetHeader;
  subjectName: (id: string) => string; teacherName?: (id: string | null) => string;
  /** Present only in edit mode: click any lesson cell to edit it. */
  onCell?: ((day: number, period: number) => void) | undefined;
  clashCells?: Set<string>; footer?: ReactNode;
}
const actClass = (k: string) => (k === "games" ? "tt-act-games" : k === "clubs" ? "tt-act-clubs" : k === "health" ? "tt-act-health" : "tt-act-other");

/** One class timetable laid out like the reference sheets: days down, periods across, breaks as tall merged columns. */
export function TimetableSheet({ settings, slots, header, subjectName, teacherName, onCell, clashCells, footer }: TimetableSheetProps) {
  const times = columnTimes(settings);
  const align = settings.logo.align === "left" ? "justify-start" : settings.logo.align === "right" ? "justify-end" : "justify-center";
  const fullActivity = (colId: string) => { const a = activityAt(settings, 1, colId); return a && [1, 2, 3, 4, 5].every((d) => activityAt(settings, d, colId)?.id === a.id) ? a : null; };
  const cellSlots = (day: number, period: number) => slots.filter((s) => s.day === day && s.period === period);
  const lessonText = (list: TtSlot[]) => {
    if (list[0]?.block) return <><span className="block">{list[0].block}</span><span className="block text-[0.55rem] font-semibold normal-case">{list.map((s) => subjectName(s.subject_id)).join(" / ")}</span></>;
    return list.map((s) => <span key={s.id ?? s.subject_id} className="block">{subjectName(s.subject_id)}{teacherName && s.teacher_id && <span className="block text-[0.55rem] font-semibold normal-case">{teacherName(s.teacher_id)}</span>}</span>);
  };
  return <section className="tt-sheet rounded-md border p-3">
    <header className="mb-2 space-y-1">
      <div className={`flex items-center gap-3 ${align}`}>
        {header.logoUrl && <img src={header.logoUrl} alt={`${header.schoolName} logo`} style={{ height: settings.logo.size }} className="w-auto max-w-full object-contain" />}
        <div className={settings.logo.align === "center" ? "text-center" : ""}>
          <p className="text-sm font-bold uppercase">{header.schoolName}</p>
          <h2 className="tt-title font-display text-xl font-bold sm:text-2xl">{header.title}</h2>
        </div>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs font-semibold uppercase">
        <span>Class: {header.classLabel}</span>{header.stream && <span>Stream: {header.stream}</span>}
        <span>Class teacher: {header.classTeacher || "________________"}</span><span>Term: {header.term}</span><span>Year: {header.year}</span>
      </div>
    </header>
    <div className="overflow-x-auto">
      <table className="tt-table min-w-[760px]">
        <colgroup><col style={{ width: "7%" }} />{times.map((c) => <col key={c.id} style={{ width: `${(c.kind === "lesson" ? 93 / Math.max(1, times.filter((x) => x.kind === "lesson").length + times.filter((x) => x.kind !== "lesson").length * 0.45) : 93 * 0.45 / Math.max(1, times.filter((x) => x.kind === "lesson").length + times.filter((x) => x.kind !== "lesson").length * 0.45))}%` }} />)}</colgroup>
        <thead><tr><th scope="col">DAY</th>{times.map((c) => <th key={c.id} scope="col">{fmt(c.start)}<br />{fmt(c.end)}</th>)}</tr></thead>
        <tbody>{[1, 2, 3, 4, 5].map((day) => {
          const cells: ReactNode[] = []; let skip = 0;
          times.forEach((c, i) => {
            const period = i + 1;
            if (skip) { skip--; return; }
            if (c.kind !== "lesson") {
              if (day === 1) { const word = (c.label || (c.kind === "lunch" ? "LUNCH" : "BREAK")).toUpperCase(); cells.push(<td key={c.id} rowSpan={5} className={c.kind === "lunch" ? "tt-lunch" : "tt-break"}><div className="flex h-full flex-col justify-around gap-2 py-2">{word.replace(/\s/g, "").split("").map((ch, k) => <span key={k}>{ch}</span>)}</div></td>); }
              return;
            }
            const full = fullActivity(c.id);
            if (full) { if (day === 1) cells.push(<td key={c.id} rowSpan={5} className={`tt-act ${actClass(full.kind)}`}>{full.label}</td>); return; }
            const act = activityAt(settings, day, c.id);
            if (act) { cells.push(<td key={c.id} className={`tt-act ${actClass(act.kind)}`}>{act.label}</td>); return; }
            const list = cellSlots(day, period);
            const dbl = list[0]?.double_group && cellSlots(day, period + 1).some((s) => s.double_group === list[0]!.double_group);
            if (dbl) skip = 1;
            const key = `${day}:${period}`;
            const content = list.length ? <>{lessonText(list)}{dbl && <span className="block text-[0.55rem]">(DOUBLE)</span>}</> : null;
            cells.push(<td key={c.id} colSpan={dbl ? 2 : 1} className={`tt-lesson ${list.some((s) => s.locked) ? "tt-locked" : ""} ${clashCells?.has(key) ? "tt-clash" : ""}`}>
              {onCell ? <button type="button" onClick={() => onCell(day, period)} className="block min-h-10 w-full rounded-sm px-0.5 uppercase focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Edit ${DAY_SHORT[day - 1]} period ${period}`}>{content ?? <span className="text-muted-foreground">+</span>}{list.some((s) => s.locked) && <Lock className="mx-auto h-3 w-3" aria-label="Locked" />}</button> : content}
            </td>);
          });
          return <tr key={day} className="h-14"><th scope="row" className="tt-day">{DAY_SHORT[day - 1]}</th>{cells}</tr>;
        })}</tbody>
      </table>
    </div>
    {footer}
  </section>;
}
