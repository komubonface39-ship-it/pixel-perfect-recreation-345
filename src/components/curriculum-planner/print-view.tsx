import type { LessonPlanContent, SchemeContent } from "@/lib/curriculum-planner";
import { buildSchemeTimeline, schemeSummary, specialBanner } from "@/lib/scheme-calendar";
import { usePrintIdentity, type ClGenerated } from "./shared";

function Lines({ text }: { text: string }) {
  return <>{text.split("\n").filter(Boolean).map((l, i) => <div key={i}>{l}</div>)}</>;
}

function Header({ doc, teacher, heading }: { doc: ClGenerated; teacher: string; heading: string }) {
  const { data: id } = usePrintIdentity(doc.school_id);
  return (
    <header className="mb-3 text-center">
      {id?.logoUrl && <img src={id.logoUrl} alt="" className="mx-auto mb-1 h-14 w-auto" />}
      <p className="text-base font-bold uppercase">{id?.name || "School name"}</p>
      <p className="text-sm font-bold uppercase">{heading}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-left text-xs sm:grid-cols-3">
        <span><b>Learning area:</b> {doc.learning_area}</span><span><b>Grade:</b> {doc.grade}</span>
        <span><b>Term:</b> {doc.term ?? "—"}</span><span><b>Year:</b> {doc.academic_year ?? "—"}</span>
        <span><b>Teacher:</b> {teacher || "________________"}</span>
      </div>
    </header>
  );
}

function Signatures() {
  return (
    <div className="mt-6 grid grid-cols-2 gap-8 text-xs" style={{ breakInside: "avoid" }}>
      {["Prepared by (Teacher)", "Checked by (HOD)", "Approved by (Headteacher / Deputy)", "School stamp"].map((s) => (
        <div key={s}><p className="font-semibold">{s}</p><p className="mt-6 border-t border-foreground pt-1">Name, signature and date</p></div>
      ))}
    </div>
  );
}

const cell = "border border-foreground p-1.5 align-top";

export function PrintView({ doc, teacher }: { doc: ClGenerated; teacher: string }) {
  if (doc.kind === "scheme") {
    const c = doc.content as unknown as SchemeContent;
    return (
      <div className="cl-print cl-print-landscape p-4">
        <Header doc={doc} teacher={teacher} heading="Scheme of work" />
        {(() => { const s = schemeSummary({ ...c, rows: c.rows ?? [] }); return <p className="mb-2 text-xs"><b>Lessons planned:</b> {s.lessonsPlanned} · <b>Teaching weeks:</b> {s.teachingWeeks}{s.calendarEntries ? <> · <b>Calendar entries:</b> {s.calendarEntries}</> : null}</p>; })()}
        <table className="cl-scheme-table w-full border-collapse">
          <colgroup>{["cl-col-week", "cl-col-lesson", "cl-col-strand", "cl-col-substrand", "cl-col-outcomes", "cl-col-experiences", "cl-col-inquiry", "cl-col-resources", "cl-col-assessment", "cl-col-reflection"].map((c) => <col key={c} className={c} />)}</colgroup>
          <thead><tr>{["Week", "L.SN", "Strand", "Sub-strand", "Lesson Learning Outcomes", "Learning Experiences", "Key Inquiry Questions", "Learning Resources", "Assessment Methods", "Remarks"].map((h) => <th key={h} scope="col" className={`${cell} text-left`}>{h}</th>)}</tr></thead>
          <tbody>{buildSchemeTimeline({ ...c, rows: c.rows ?? [] }).map((it) => {
            if (it.kind === "special") { const e = it.entry; return (
              <tr key={e.id} className="cl-special-row">
                <td className={cell}>{e.week}</td>
                <td className={`${cell} text-center`} colSpan={9}><b className="tracking-wide">{specialBanner(e)}</b>{e.description.trim() && <div className="mt-1 text-left"><Lines text={e.description} /></div>}</td>
              </tr>); }
            const r = it.row; return (
            <tr key={`l-${it.index}`}>
              <td className={cell}>{r.week}</td><td className={cell}>{r.lesson}</td><td className={cell}>{r.strand}</td><td className={cell}>{r.sub_strand}</td>
              <td className={cell}><Lines text={r.specific_outcomes} /></td><td className={cell}><Lines text={r.learning_experiences} /></td>
              <td className={cell}><Lines text={r.key_inquiry_questions} /></td><td className={cell}><Lines text={r.resources} /></td>
              <td className={cell}><Lines text={r.assessment_methods} /></td><td className={`${cell} break-words`}><Lines text={r.remarks} /></td>
            </tr>); })}</tbody>
        </table>
        <Signatures />
      </div>
    );
  }
  const p = doc.content as unknown as LessonPlanContent;
  const info: [string, string][] = [["Date", p.date], ["Week", String(doc.week ?? "")], ["Lesson", String(doc.lesson ?? "")], ["Duration", p.duration], ["Strand", p.strand], ["Sub-strand", p.sub_strand]];
  const curriculum: [string, string][] = [["Specific learning outcomes", p.specific_outcomes], ["Key inquiry questions", p.key_inquiry_questions], ["Core competencies", p.core_competencies], ["Values", p.values], ["PCIs", p.pcis], ["Learning resources", p.resources]];
  const extra: [string, string][] = [["Differentiated learning", p.differentiated_learning], ["Remedial activities", p.remedial_activities], ["Enrichment activities", p.enrichment_activities], ["Homework", p.homework], ["Teacher reflection", p.teacher_reflection], ["Lesson evaluation", p.lesson_evaluation]];
  return (
    <div className="cl-print bg-background p-4 text-xs text-foreground">
      <Header doc={doc} teacher={teacher} heading="Lesson plan" />
      <table className="mb-3 w-full border-collapse"><tbody>{info.map(([k, v]) => <tr key={k}><th className={`${cell} w-40 bg-muted text-left`}>{k}</th><td className={cell}>{v}</td></tr>)}</tbody></table>
      <table className="mb-3 w-full border-collapse"><tbody>{curriculum.map(([k, v]) => <tr key={k}><th className={`${cell} w-40 bg-muted text-left`}>{k}</th><td className={cell}><Lines text={v} /></td></tr>)}</tbody></table>
      <table className="mb-3 w-full border-collapse">
        <thead><tr>{["Lesson stage", "Teacher activities", "Learner activities", "Assessment"].map((h) => <th key={h} className={`${cell} bg-muted text-left`}>{h}</th>)}</tr></thead>
        <tbody>{(p.procedure ?? []).map((s, i) => <tr key={i} style={{ breakInside: "avoid" }}><td className={`${cell} font-semibold`}>{s.stage}</td><td className={cell}><Lines text={s.teacher_activities} /></td><td className={cell}><Lines text={s.learner_activities} /></td><td className={cell}><Lines text={s.assessment} /></td></tr>)}</tbody>
      </table>
      <table className="w-full border-collapse"><tbody>{extra.filter(([, v]) => v.trim()).map(([k, v]) => <tr key={k} style={{ breakInside: "avoid" }}><th className={`${cell} w-40 bg-muted text-left`}>{k}</th><td className={cell}><Lines text={v} /></td></tr>)}</tbody></table>
      <Signatures />
    </div>
  );
}
