import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { resolvePerformance } from "@/lib/performance-settings";
import { useSchoolLetterhead } from "@/components/report-letterhead";
import type { FinalReportModel } from "@/lib/final-report";
import { reportGenerationDate } from "@/lib/report-date";

export interface FinalLearnerReportProps extends HTMLAttributes<HTMLElement> { report: FinalReportModel }
/** Preview-only end-term report; school data views are not exported by the library. */
export const FinalLearnerReport = forwardRef<HTMLElement, FinalLearnerReportProps>(function FinalLearnerReport({report:r,className,...props},ref) {
  const official = useSchoolLetterhead();
  const number = (n:number|null) => n == null ? "—" : n.toFixed(1);
  const overallLevel = resolvePerformance(r.overall,r.bands);
  const hasRemarks = r.rows.some(row=>row.remark);
  const generatedDate = reportGenerationDate();
  return <article ref={ref} {...props} className={cn("final-learner-report",className)}>
    <header className="final-report-header">
      {r.logoUrl && <img src={r.logoUrl} alt={`${r.schoolName} official logo`} />}
      <div><h2>{r.schoolName}</h2><p>END-TERM LEARNER PERFORMANCE REPORT · CBC KENYA</p>{r.contacts && <p>{r.contacts}</p>}</div>
      <div className="final-report-term"><p>{r.year}</p><strong>Term {r.term}</strong>{r.status!=="approved" && <p>{r.status.toUpperCase()} PREVIEW</p>}</div>
    </header>
    <dl className="final-report-details">{[["NAME",r.learnerName],["ASSESSMENT / ADM. NO.",r.number],["GRADE",r.grade],["STREAM",r.stream || "—"],["ACADEMIC YEAR",String(r.year)],["TERM",String(r.term)],["SCHOOL CODE",r.schoolCode],["CLASS TEACHER",r.classTeacher || "—"]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="final-report-scroll"><table className="final-report-table"><thead><tr><th>Learning Area</th><th>Teacher</th>{r.exams.map((exam,i)=><th key={i}>{exam.replaceAll("_"," ")}</th>)}<th>Avg</th></tr></thead><tbody>
      {r.rows.map(row=><tr key={row.subject}><td>{row.subject}</td><td>{row.teacher || "—"}</td>{r.exams.map((exam,i)=>{const cell=row.exams[i];return <td key={i}><div className="final-report-score">{cell ? <><strong title={`${cell.score}/${cell.max}`}>{number(cell.percentage)}</strong><small>{cell.code}</small></>:<span title={row.details?.filter(d=>d.title===exam).map(d=>d.state).join(", ") || "No approved result"}>—</span>}</div></td>;})}<td className="final-report-subject-average"><strong>{number(row.average)}</strong></td></tr>)}
      <tr className="final-report-total"><th colSpan={2}>TOTAL MARKS</th>{r.exams.map((_,i)=>{const cell=r.totals[i];return <td key={i}><div className="final-report-score">{cell ? <><strong>{Number(cell.score.toFixed(1))}</strong><small>/{Number(cell.max.toFixed(1))}</small></>:"—"}</div></td>;})}<td>—</td></tr>
      <tr className="final-report-average"><th colSpan={2}>OVERALL AVERAGE</th>{r.exams.map((_,i)=>{const cell=r.totals[i];return <td key={i}><div className="final-report-score">{cell ? <><strong>{number(cell.percentage)}</strong><small>{cell.code}</small></>:"—"}</div></td>;})}<td><strong>{number(r.overall)}{r.overall==null ? "":"%"}</strong></td></tr>
    </tbody></table></div>
    <div className="final-report-signoffs">
      <section><h3>CLASS TEACHER'S COMMENT</h3><p>{r.teacherComment || "—"}</p><div>Name: {r.classTeacher || "________________"}<br/>Sign: ________________ Date: {generatedDate}</div></section>
      <section><h3>HEAD TEACHER'S COMMENT</h3>{r.overall!=null && <div className="final-report-level"><strong>{number(r.overall)}%</strong><span>{overallLevel?.code ?? "—"}</span></div>}<p>{r.headComment || "—"}</p><div>Term closes: {r.closingDate || "________________"}<br/>Name: {official.headteacherName || r.headTeacher || "________________"}</div>{official.signatureUrl && <img src={official.signatureUrl} alt="Headteacher signature" className="mt-2 h-14 max-w-48 object-contain object-left"/>}<div>Sign: ________________ Date: ________________</div><div>Report generated: {generatedDate}</div></section>
      <section><h3>OFFICIAL SCHOOL STAMP</h3>{official.stampUrl && <img src={official.stampUrl} alt="Official school stamp" className="mt-2 h-24 max-w-48 object-contain object-left"/>}<div>Stamp date: {generatedDate}</div></section>
      <section><h3>ACHIEVEMENT LEVELS · {r.year}</h3>{r.bands.map(b=><div key={b.code}><strong>{b.code}</strong> · {b.label} ({b.min}–{b.max}%)</div>)}</section>
      <section><h3>PARENT / GUARDIAN ACKNOWLEDGEMENT</h3><div>Name: ______________________________<br/>Signature: ___________________________<br/>Date: {generatedDate}____</div></section>
    </div>
    {hasRemarks && <section className="final-report-evidence"><h3>LEARNING AREA REMARKS</h3>{r.rows.filter(row=>row.remark).map(row=><p key={row.subject}><strong>{row.subject}:</strong> {row.remark}</p>)}</section>}
    {(r.strengths || r.improvement) && <section className="final-report-evidence"><h3>STRENGTHS &amp; AREAS FOR IMPROVEMENT</h3><p>{r.strengths}</p><p>{r.improvement}</p></section>}
    <section className="final-report-charts"><h3>PERFORMANCE CHARTS</h3><div className="final-report-chart-panel"><h4>SUBJECT SCORES BY EXAM (%)</h4><div className="final-report-bars">{r.rows.map(row=><div key={row.subject}><div className="final-report-bar-group">{row.exams.map((v,i)=><div key={i} className={`final-report-bar final-report-bar-${i%3}`} style={{height:`${v?.percentage ?? 0}%`}} title={`${r.exams[i]}: ${number(v?.percentage ?? null)}%`} />)}</div><span>{row.subject}</span></div>)}</div><p className="final-report-legend">{r.exams.map((k,i)=><span key={i} className={`final-report-key-${i%3}`}>{k.replaceAll("_"," ")}</span>)}</p></div><div className="final-report-chart-panel"><h4>EXAM AVERAGE TREND</h4><div className="final-report-trend">{r.totals.map((v,i)=><div key={i}><strong>{number(v?.percentage ?? null)}{v ? "%" : ""}</strong><div className="final-report-track"><div style={{height:`${v?.percentage ?? 0}%`}} /></div><span>{r.exams[i]?.replaceAll("_"," ")}</span></div>)}</div></div></section>
    <footer>Generated by {BRAND.product} · {r.schoolName}{r.contacts ? ` · ${r.contacts}`:""}</footer>
  </article>;
});
