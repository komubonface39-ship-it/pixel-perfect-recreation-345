import type { RecordsContent } from "@/lib/planner-records";
import { coverageProgress, recordLessonContent, recordTimeline } from "@/lib/planner-records";
import {
  breakDetails,
  buildSchemeTimeline,
  formatDay,
  scheduledDates,
  specialBanner,
} from "@/lib/scheme-calendar";
import { useDocTeacher, usePrintIdentity, type ClGenerated } from "./shared-data";
import { reportGenerationDate } from "@/lib/report-date";
import { DocHeader } from "./print-view";

export interface RecordsPrintProps {
  doc: ClGenerated;
  content: RecordsContent;
}
export function RecordsPrint({ doc, content }: RecordsPrintProps) {
  const teacher = useDocTeacher(
    doc,
    { teacher_id: content.teacher_id, stream: content.class_name },
    content.teacher,
  );
  const { data: identity } = usePrintIdentity(doc.school_id);
  const generatedDate = reportGenerationDate();
  const timeline = recordTimeline(content);
  const planned = scheduledDates(timeline);
  const progress = coverageProgress(content.rows);
  return (
    <section className="records-work-print bg-card p-4 text-foreground">
      <DocHeader doc={doc} teacher={teacher} heading="Records of Work">
        <span className="col-span-2">
          <b>Coverage:</b> {progress.covered}/{progress.total} lessons ({progress.percentage}%)
        </span>
      </DocHeader>
      <p className="mb-2 text-left text-xs">
        <b>Scheme:</b> {content.scheme_title} · v{content.scheme_version}
        <br />
        <b>Approved curriculum design:</b> {content.design_title}
      </p>
      <table className="records-work-table planner-records-table w-full border-collapse text-xs">
        <colgroup>
          {Array.from({ length: 8 }, (_, i) => (
            <col key={i} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {[
              "WK",
              "LESSON",
              "STRAND",
              "SUB-STRAND",
              "WORK COVERED",
              "LEARNING OUTCOMES",
              "ACTIVITIES",
              "REMARKS",
            ].map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {buildSchemeTimeline(timeline).map((item) => {
            if (item.kind === "special") {
              const d = breakDetails(item.entry, content.term_start);
              return (
                <tr key={item.entry.id} className="cl-special-row">
                  <td>{d.weekLabel}</td>
                  <td colSpan={7}>
                    <b>{specialBanner(item.entry)}</b>
                    {(d.dates || d.duration) && (
                      <span> · {[d.dates, d.duration].filter(Boolean).join(" · ")}</span>
                    )}
                    {item.entry.description && <p>{item.entry.description}</p>}
                  </td>
                </tr>
              );
            }
            const r = content.rows[item.index];
            if (!r) return null;
            const lessonContent = recordLessonContent(r);
            return (
              <tr key={`${r.week}-${r.lesson}`}>
                <td>{r.schedule_status === "unscheduled" ? "UNSCHEDULED" : r.week}</td>
                <td>
                  {r.schedule_status === "unscheduled" ? "—" : r.lesson}
                  {planned[item.index] && (
                    <p className="mt-2">
                      <b>Planned:</b>
                      <br />
                      {formatDay(planned[item.index])}
                    </p>
                  )}
                  {r.date && (
                    <p className="mt-2">
                      <b>Taught:</b>
                      <br />
                      {formatDay(r.date)}
                    </p>
                  )}
                </td>
                <td>{r.strand}</td>
                <td>{r.sub_strand}</td>
                <td>
                  {lessonContent.work}
                  <p className="mt-1 font-semibold">{r.status}</p>
                </td>
                <td>{lessonContent.briefOutcomes}</td>
                <td>{lessonContent.activities}</td>
                <td>{r.remarks}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <footer className="mt-6 grid grid-cols-2 gap-6 text-xs break-inside-avoid">
        <div>
          <p className="font-semibold">Prepared by (Teacher)</p>
          <p className="mt-6 border-t border-foreground pt-1">Name and signature</p>
          <p>Date: {generatedDate}</p>
        </div>
        <div>
          <p className="font-semibold">Verified / Approved by (Headteacher)</p>
          {identity?.headteacherName && <p className="mt-1 font-semibold">{identity.headteacherName}</p>}
          {identity?.signatureUrl && <img src={identity.signatureUrl} alt="Headteacher signature" className="mt-1 h-12 max-w-40 object-contain" />}
          <p className="mt-1 border-t border-foreground pt-1">Headteacher signature</p>
          <p>Date: {generatedDate}</p>
        </div>
        <div className="col-span-2">
          <p className="font-semibold">Official school stamp</p>
          {identity?.stampUrl && <img src={identity.stampUrl} alt="Official school stamp" className="mt-1 h-20 max-w-40 object-contain" />}
          <p className="mt-1">Stamp date: {generatedDate}</p>
        </div>
      </footer>
    </section>
  );
}
