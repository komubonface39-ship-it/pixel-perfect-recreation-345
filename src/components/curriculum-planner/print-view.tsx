import type { LessonPlanContent, SchemeContent, LaboratoryManualContent } from "@/lib/curriculum-planner";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  breakDetails,
  buildSchemeTimeline,
  formatDay,
  formatShort,
  scheduledDates,
  schemeSummary,
  specialBanner,
} from "@/lib/scheme-calendar";
import { useDocTeacher, usePrintIdentity, useSchoolTeachers, type ClGenerated, type DocTeacher } from "./shared-data";
import { reportGenerationDate } from "@/lib/report-date";

function Lines({ text }: { text: string }) {
  return (
    <>
      {text
        .split("\n")
        .filter(Boolean)
        .map((l, i) => (
          <div key={i}>{l}</div>
        ))}
    </>
  );
}

export interface DocHeaderProps {
  doc: ClGenerated;
  teacher: DocTeacher;
  heading: string;
  children?: ReactNode;
}
/** Shared heading for schemes, lesson plans and records: school identity, then teacher and class particulars. */
export function DocHeader({ doc, teacher, heading, children }: DocHeaderProps) {
  const { data: id } = usePrintIdentity(doc.school_id);
  const line = "________________";
  return (
    <header className="mb-3 text-center">
      {id?.logoUrl && (
        <img src={id.logoUrl} alt={`${id.name} logo`} className="mx-auto mb-1 h-14 w-auto" />
      )}
      <p className="text-base font-bold uppercase">{id?.name || "School name"}</p>
      {id?.contacts && <p className="text-[10px]">{[id.county, id.contacts].filter(Boolean).join(" · ")}</p>}
      <p className="text-sm font-bold uppercase">{heading}</p>
      <p className="text-[10px]">Generated: {reportGenerationDate()}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-left text-xs sm:grid-cols-4">
        <span>
          <b>School code:</b> {id?.schoolCode || line}
        </span>
        <span>
          <b>Year:</b> {doc.academic_year ?? "—"}
        </span>
        <span>
          <b>Term:</b> {doc.term ?? "—"}
        </span>
        <span>
          <b>Learning area:</b> {doc.learning_area}
        </span>
        <span>
          <b>Grade:</b> {doc.grade}
        </span>
        <span>
          <b>Stream:</b> {teacher.stream || "—"}
        </span>
        <span>
          <b>Teacher:</b> {teacher.name || line}
        </span>
        <span>
          <b>TSC No.:</b> {teacher.tsc || line}
        </span>
        {children}
      </div>
    </header>
  );
}

function Signatures({ schoolId, teacher }: { schoolId: string; teacher: DocTeacher }) {
  const { data: id } = usePrintIdentity(schoolId);
  const { data: staff = [] } = useSchoolTeachers(schoolId);
  const hod = staff.find((person) => /head\s*of\s*department|\bhod\b/i.test(`${person.designation ?? ""} ${person.staff_role ?? ""}`));
  const { data: hodSignature } = useQuery({
    queryKey: ["cl-hod-signature", schoolId, hod?.id, hod?.signature_path],
    enabled: !!hod?.signature_path?.startsWith(`${schoolId}/`),
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("school-official-assets").createSignedUrl(hod!.signature_path!, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  const generatedDate = reportGenerationDate();
  return (
    <div className="mt-6 grid grid-cols-2 gap-8 text-xs" style={{ breakInside: "avoid" }}>
      <div>
        <p className="font-semibold">Prepared by (Teacher)</p>
        <p className="mt-1 font-semibold">{teacher.name || "Teacher name not recorded"}</p>
        {teacher.signatureUrl && <img src={teacher.signatureUrl} alt={`${teacher.name} signature`} className="mt-1 h-12 max-w-40 object-contain" />}
        <p className="mt-1 border-t border-foreground pt-1">Teacher signature</p>
        <p>Date: {generatedDate}</p>
      </div>
      <div>
        <p className="font-semibold">Checked by (HOD)</p>
        {hod && <p className="mt-1 font-semibold">{hod.first_name} {hod.last_name}</p>}
        {hodSignature && <img src={hodSignature} alt="HOD signature" className="mt-1 h-12 max-w-40 object-contain" />}
        <p className="mt-1 border-t border-foreground pt-1">HOD signature</p>
        <p>Date: {generatedDate}</p>
      </div>
      <div>
        <p className="font-semibold">Approved by (Headteacher)</p>
        {id?.headteacherName && <p className="mt-1 font-semibold">{id.headteacherName}</p>}
        {id?.signatureUrl && <img src={id.signatureUrl} alt="Headteacher signature" className="mt-1 h-12 max-w-40 object-contain" />}
        <p className="mt-1 border-t border-foreground pt-1">Headteacher signature</p>
        <p>Date: {generatedDate}</p>
      </div>
      <div>
        <p className="font-semibold">Official school stamp</p>
        {id?.stampUrl && <img src={id.stampUrl} alt="Official school stamp" className="mt-1 h-20 max-w-40 object-contain" />}
        <p className="mt-1 border-t border-foreground pt-1">Stamp date: {generatedDate}</p>
      </div>
    </div>
  );
}

const cell = "border border-foreground p-1.5 align-top";

export function PrintView({
  doc,
  teacher: fallbackTeacher,
}: {
  doc: ClGenerated;
  teacher: string;
}) {
  const teacher = useDocTeacher(
    doc,
    doc.content as { teacher_id?: string; stream?: string },
    fallbackTeacher,
  );
  if (doc.kind === "laboratory_manual") {
    const m = doc.content as unknown as LaboratoryManualContent;
    const sections: [string, string[]][] = [
      ["Learning outcomes", m.learning_outcomes ?? []],
      ["Apparatus", m.apparatus ?? []],
      ["Materials", m.materials ?? []],
      ["Identified hazards", m.hazards ?? []],
      ["Safety precautions", m.safety_precautions ?? []],
      ["Teacher preparation", m.teacher_preparation ?? []],
      ["Procedure", m.procedure ?? []],
      ["Expected observations", m.expected_observations ?? []],
      ["Analysis questions", m.analysis_questions ?? []],
      ["Assessment", m.assessment ?? []],
      ["Disposal and clean-up", m.disposal ?? []],
      ["Teacher notes", m.teacher_notes ?? []],
    ];
    return (
      <div className="cl-print bg-background p-4 text-xs text-foreground">
        <DocHeader doc={doc} teacher={teacher} heading="STEM Laboratory / Practical Manual" />
        <div className="mb-3 grid grid-cols-2 gap-2 border p-3">
          <p><b>Strand:</b> {m.strand}</p><p><b>Sub-strand:</b> {m.sub_strand}</p>
          <p><b>Activity type:</b> {m.activity_type?.replaceAll("_", " ")}</p>
          <p><b>Risk level:</b> {m.risk_level?.toUpperCase()}</p>
        </div>
        <h2 className="mb-2 text-lg font-bold">{m.title}</h2>
        <p className="mb-2"><b>Purpose:</b> {m.purpose}</p>
        <p className="mb-2"><b>Curriculum link:</b> {m.curriculum_link}</p>
        <p className="mb-3"><b>Scientific background:</b> {m.background}</p>
        {sections.map(([heading, items]) => items?.length ? (
          <section key={heading} className="mb-3 break-inside-avoid">
            <h3 className="border-b pb-1 font-bold">{heading}</h3>
            <ol className="list-decimal space-y-1 py-2 pl-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ol>
          </section>
        ) : null)}
        {(m.observation_table ?? []).map((table, i) => (
          <section key={i} className="mb-3">
            <h3 className="font-bold">{table.heading || "Observation table"}</h3>
            <table className="w-full border-collapse"><thead><tr>{table.columns.map((col, j) => <th key={j} className={cell}>{col}</th>)}</tr></thead>
              <tbody>{Array.from({ length: Math.min(Math.max(table.rows, 1), 20) }, (_, row) => <tr key={row}>{table.columns.map((_, col) => <td key={col} className={cell}>&nbsp;</td>)}</tr>)}</tbody>
            </table>
          </section>
        ))}
        {(m.observation_checklist ?? []).length > 0 && <section className="mb-4 break-inside-avoid">
          <h3 className="mb-2 border-b pb-1 font-bold">Learner performance observation checklist</h3>
          <p className="mb-2 text-[10px]">Tick one performance level for each learner and record evidence. This is an editable classroom observation aid, not an official KICD rubric.</p>
          <table className="w-full border-collapse"><thead><tr>{["Practical action", "Observable indicator", "EE", "ME", "AE", "BE", "Evidence / tick"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
            <tbody>{m.observation_checklist.map((item, i) => <tr key={i}><td className={cell}>{item.action}</td><td className={cell}>{item.indicator}</td><td className={cell}>{item.ee}</td><td className={cell}>{item.me}</td><td className={cell}>{item.ae}</td><td className={cell}>{item.be}</td><td className={cell}>&nbsp;<br />&nbsp;</td></tr>)}</tbody>
          </table>
        </section>}
        <p className="mb-3"><b>Conclusion:</b> {m.conclusion_prompt}</p>
        <div className="mb-3 border p-3"><b>Supervision requirement:</b> {m.supervision}</div>
        <p className="mb-3 text-[10px] text-muted-foreground">Safety reminder: A qualified teacher must verify hazards, equipment, school procedures and local requirements before the activity. AI-generated guidance is not a substitute for a formal risk assessment.</p>
        <Signatures schoolId={doc.school_id} teacher={teacher} />
      </div>
    );
  }
  if (doc.kind === "curriculum_activity") {
    const a = doc.content as unknown as { title: string; activity: string; purpose: string; materials: string[]; procedure: string[]; criteria: { action: string; indicator: string; ee: string; me: string; ae: string; be: string }[]; teacher_notes: string[]; strand?: string; sub_strand?: string };
    return <div className="cl-print bg-background p-4 text-xs text-foreground">
      <DocHeader doc={doc} teacher={teacher} heading="Curriculum Activity & Learner Observation Checklist" />
      <div className="mb-3 grid grid-cols-2 gap-2 border p-3"><p><b>Strand:</b> {a.strand || "—"}</p><p><b>Sub-strand:</b> {a.sub_strand || "—"}</p></div>
      <h2 className="mb-2 text-lg font-bold">{a.title}</h2><p className="mb-3"><b>Activity:</b> {a.activity}</p><p className="mb-3"><b>Purpose:</b> {a.purpose}</p>
      {a.materials?.length > 0 && <section className="mb-3"><h3 className="font-bold">Materials</h3><ul className="list-disc pl-5">{a.materials.map((v,i)=><li key={i}>{v}</li>)}</ul></section>}
      {a.procedure?.length > 0 && <section className="mb-3"><h3 className="font-bold">Procedure</h3><ol className="list-decimal pl-5">{a.procedure.map((v,i)=><li key={i}>{v}</li>)}</ol></section>}
      <h3 className="mb-2 font-bold">Learner performance observation checklist</h3><p className="mb-2 text-[10px]">Teacher: observe each learner and tick one level for each criterion. This is an editable classroom observation aid, not an official KICD rubric.</p>
      <table className="w-full border-collapse"><thead><tr>{["Action", "Observable indicator", "EE", "ME", "AE", "BE", "Learner / evidence"].map(h=><th key={h} className={cell}>{h}</th>)}</tr></thead><tbody>{(a.criteria ?? []).map((v,i)=><tr key={i}><td className={cell}>{v.action}</td><td className={cell}>{v.indicator}</td><td className={cell}>{v.ee}</td><td className={cell}>{v.me}</td><td className={cell}>{v.ae}</td><td className={cell}>{v.be}</td><td className={cell}>&nbsp;<br />&nbsp;</td></tr>)}</tbody></table>
      {a.teacher_notes?.length > 0 && <section className="my-3"><h3 className="font-bold">Teacher notes</h3><ul className="list-disc pl-5">{a.teacher_notes.map((v,i)=><li key={i}>{v}</li>)}</ul></section>}
      <Signatures schoolId={doc.school_id} teacher={teacher} />
    </div>;
  }
  if (doc.kind === "scheme") {
    const c = doc.content as unknown as SchemeContent;
    const dates = scheduledDates({ ...c, rows: c.rows ?? [] });
    return (
      <div className="cl-print cl-print-landscape p-4">
        <DocHeader doc={doc} teacher={teacher} heading="Scheme of work">
          {c.lesson_minutes ? (
            <span>
              <b>Lesson:</b> {c.lesson_minutes} minutes
            </span>
          ) : null}
        </DocHeader>
        {(() => {
          const s = schemeSummary({ ...c, rows: c.rows ?? [] });
          return (
            <p className="mb-2 text-xs">
              <b>Lessons planned:</b> {s.lessonsPlanned} · <b>Teaching weeks:</b> {s.teachingWeeks}
              {s.unscheduledLessons ? (
                <>
                  {" "}
                  · <b>Unscheduled:</b> {s.unscheduledLessons}
                </>
              ) : null}
              {s.calendarEntries ? (
                <>
                  {" "}
                  · <b>Calendar entries:</b> {s.calendarEntries}
                </>
              ) : null}
            </p>
          );
        })()}
        <table className="cl-scheme-table w-full border-collapse">
          <colgroup>
            {[
              "cl-col-week",
              "cl-col-lesson",
              "cl-col-strand",
              "cl-col-substrand",
              "cl-col-outcomes",
              "cl-col-experiences",
              "cl-col-inquiry",
              "cl-col-resources",
              "cl-col-assessment",
              "cl-col-reflection",
            ].map((c) => (
              <col key={c} className={c} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {[
                "Week",
                "L.SN",
                "Strand",
                "Sub-strand",
                "Lesson Learning Outcomes",
                "Learning Experiences",
                "Key Inquiry Questions",
                "Learning Resources",
                "Assessment Methods",
                "Remarks",
              ].map((h) => (
                <th key={h} scope="col" className={`${cell} text-left`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {buildSchemeTimeline({ ...c, rows: c.rows ?? [] }).map((it) => {
              if (it.kind === "special") {
                const e = it.entry;
                const d = breakDetails(e, c.term_start);
                return (
                  <tr key={e.id} className="cl-special-row">
                    <td className={cell}>{d.weekLabel}</td>
                    <td className={`${cell} text-center`} colSpan={9}>
                      <b className="tracking-wide">{specialBanner(e)}</b>
                      {(d.dates || d.duration) && (
                        <div>{[d.dates, d.duration].filter(Boolean).join(" · ")}</div>
                      )}
                      {e.description.trim() && (
                        <div className="mt-1 text-left">
                          <Lines text={e.description} />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              }
              const r = it.row;
              return (
                <tr key={`l-${it.index}`}>
                  <td className={cell}>
                    {r.schedule_status === "unscheduled" ? "UNSCHEDULED" : r.week}
                    {dates[it.index] && <div>{formatShort(dates[it.index])}</div>}
                  </td>
                  <td className={cell}>{r.schedule_status === "unscheduled" ? "—" : r.lesson}</td>
                  <td className={cell}>{r.strand}</td>
                  <td className={cell}>{r.sub_strand}</td>
                  <td className={cell}>
                    <Lines text={r.specific_outcomes} />
                  </td>
                  <td className={cell}>
                    <Lines text={r.learning_experiences} />
                  </td>
                  <td className={cell}>
                    <Lines text={r.key_inquiry_questions} />
                  </td>
                  <td className={cell}>
                    <Lines text={r.resources} />
                  </td>
                  <td className={cell}>
                    <Lines text={r.assessment_methods} />
                  </td>
                  <td className={`${cell} break-words`}>
                    <Lines text={r.remarks} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <Signatures schoolId={doc.school_id} teacher={teacher} />
      </div>
    );
  }
  const p = doc.content as unknown as LessonPlanContent;
  const info: [string, string][] = [
    ["Date", formatDay(p.date) || p.date],
    ["Week", String(doc.week ?? "")],
    ["Lesson", String(doc.lesson ?? "")],
    ["Duration", p.duration],
    ["Strand", p.strand],
    ["Sub-strand", p.sub_strand],
  ];
  const curriculum: [string, string][] = [
    ["Specific learning outcomes", p.specific_outcomes],
    ["Key inquiry questions", p.key_inquiry_questions],
    ["Core competencies", p.core_competencies],
    ["Values", p.values],
    ["PCIs", p.pcis],
    ["Learning resources", p.resources],
    ["Assessment methods", p.assessment_methods ?? ""],
  ];
  const extra: [string, string][] = [
    ["Differentiated learning", p.differentiated_learning],
    ["Remedial activities", p.remedial_activities],
    ["Enrichment activities", p.enrichment_activities],
    ["Homework", p.homework],
    ["Teacher's remarks and reflection", p.teacher_reflection],
    ["Lesson evaluation", p.lesson_evaluation],
  ];
  return (
    <div className="cl-print bg-background p-4 text-xs text-foreground">
      <DocHeader doc={doc} teacher={teacher} heading="Lesson plan" />
      <table className="mb-3 w-full border-collapse">
        <tbody>
          {info.map(([k, v]) => (
            <tr key={k}>
              <th className={`${cell} w-40 bg-muted text-left`}>{k}</th>
              <td className={cell}>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="mb-3 w-full border-collapse">
        <tbody>
          {curriculum
            .filter(([k, v]) => k !== "Assessment methods" || v.trim())
            .map(([k, v]) => (
              <tr key={k}>
                <th className={`${cell} w-40 bg-muted text-left`}>{k}</th>
                <td className={cell}>
                  <Lines text={v} />
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <table className="mb-3 w-full border-collapse">
        <thead>
          <tr>
            {["Lesson stage", "Teacher activities", "Learner activities", "Assessment"].map((h) => (
              <th key={h} className={`${cell} bg-muted text-left`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(p.procedure ?? []).map((s, i) => (
            <tr key={i} style={{ breakInside: "avoid" }}>
              <td className={`${cell} font-semibold`}>{s.stage}</td>
              <td className={cell}>
                <Lines text={s.teacher_activities} />
              </td>
              <td className={cell}>
                <Lines text={s.learner_activities} />
              </td>
              <td className={cell}>
                <Lines text={s.assessment} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <table className="w-full border-collapse">
        <tbody>
          {extra
            .filter(([k, v]) => v.trim() || k.startsWith("Teacher"))
            .map(([k, v]) => (
              <tr key={k} style={{ breakInside: "avoid" }}>
                <th className={`${cell} w-40 bg-muted text-left`}>{k}</th>
                <td className={`${cell} h-10`}>
                  <Lines text={v} />
                </td>
              </tr>
            ))}
        </tbody>
      </table>
      <Signatures schoolId={doc.school_id} teacher={teacher} />
    </div>
  );
}
