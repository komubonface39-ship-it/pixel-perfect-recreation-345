import { forwardRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";
import { resolvePerformance } from "@/lib/performance-settings";
import type { FinalReportModel } from "@/lib/final-report";

export interface FinalLearnerReportProps extends HTMLAttributes<HTMLElement> { report: FinalReportModel }
/** Preview-only school report; the consumer library does not export school data views. */
export const FinalLearnerReport = forwardRef<HTMLElement, FinalLearnerReportProps>(function FinalLearnerReport({report:r,className,...props},ref) {
  const number = (n:number|null) => n == null ? "—" : n.toFixed(1);
  return <article ref={ref} {...props} className={cn("final-learner-report",className)}>
    <header className="final-report-header">
      {r.logoUrl && <img src={r.logoUrl} alt={`${r.schoolName} official logo`} />}
      <div><h2>{r.schoolName}</h2>{r.contacts && <p>{r.contacts}</p>}<p>LEARNER'S FINAL ACADEMIC REPORT</p></div>
      <div className="final-report-term"><strong>{r.year}</strong><p>Term {r.term}</p><p>{r.status === "approved" ? "APPROVED" : `${r.status.toUpperCase()} PREVIEW`}</p></div>
    </header>
    <dl className="final-report-details">{[["NAME",r.learnerName],["ASSESSMENT / ADM. NO.",r.number],["GRADE",r.grade],["STREAM",r.stream || "—"],["ACADEMIC YEAR",String(r.year)],["TERM",String(r.term)],["CLASS TEACHER",r.classTeacher || "—"],["SCHOOL CODE",r.schoolCode]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="final-report-scroll"><table className="final-report-table"><thead><tr><th>Learning Area</th><th>Teacher</th>{r.exams.map(k=><th key={k}>{k.replaceAll("_"," ").toUpperCase()}</th>)}<th>Avg % / Level</th></tr></thead><tbody>
      {r.rows.map(row=><tr key={row.subject}><td>{row.subject}</td><td>{row.teacher || "—"}</td>{row.exams.map((v,i)=><td key={i}>{v ? <><strong>{v.score}/{v.max}</strong><small>{v.code} · {number(v.percentage)}%</small></> : "—"}</td>)}<td><strong>{number(row.average)}</strong><small>{row.code}</small></td></tr>)}
      <tr className="final-report-total"><th colSpan={2}>TOTAL MARKS</th>{r.totals.map((v,i)=><td key={i}>{v ? `${v.score}/${v.max}` : "—"}</td>)}<td>—</td></tr>
      <tr className="final-report-average"><th colSpan={2}>OVERALL AVERAGE</th>{r.totals.map((v,i)=><td key={i}>{v ? `${number(v.percentage)}%` : "—"}</td>)}<td><strong>{number(r.overall)}{r.overall == null ? "" : "%"}</strong></td></tr>
    </tbody></table></div>
    <div className="final-report-signoffs">
      <section><h3>CLASS TEACHER'S COMMENT</h3><p>{r.teacherComment || "—"}</p><div>Name: {r.classTeacher || "________________"}<br/>Signature: ________________ Date: ________________</div></section>
      <section><h3>HEADTEACHER'S COMMENT</h3><p>{r.headComment || "—"}</p><div>Name: {r.headTeacher || "________________"}<br/>Signature: ________________ Date: ________________</div>{r.date && <div>Approved: {r.date}</div>}<div>Term closes: {r.closingDate || "________________"}</div></section>
      <section><h3>ACHIEVEMENT LEVELS</h3>{r.bands.map(b=><div key={b.code}>{b.code} · {b.label} ({b.min}–{b.max}%)</div>)}</section>
      <section><h3>PARENT / GUARDIAN ACKNOWLEDGEMENT</h3><div>Name: ______________________________<br/>Signature: ___________________________<br/>Date: _______________________________</div><div>School stamp: ________________________</div></section>
    </div>
    <section className="final-report-charts"><h3>PERFORMANCE CHARTS</h3><h4>SUBJECT SCORES BY ASSESSMENT (%)</h4><div className="final-report-bars">{r.rows.map(row=><div key={row.subject}><div className="final-report-bar-group">{row.exams.map((v,i)=><div key={i} className={`final-report-bar final-report-bar-${i%3}`} style={{height:`${v?.percentage ?? 0}%`}} title={`${r.exams[i]}: ${number(v?.percentage ?? null)}%`} />)}</div><span>{row.subject}</span></div>)}</div><p className="final-report-legend">{r.exams.map((k,i)=><span key={k} className={`final-report-key-${i%3}`}>{k.replaceAll("_"," ")}</span>)}</p><h4>ASSESSMENT AVERAGE TREND</h4><div className="final-report-trend">{r.totals.map((v,i)=><div key={i}><strong>{number(v?.percentage ?? null)}{v ? "%" : ""}</strong><div className="final-report-track"><div style={{height:`${v?.percentage ?? 0}%`}} /></div><span>{r.exams[i]?.replaceAll("_"," ")}</span></div>)}</div></section>
    {r.overall != null && <p className="final-report-overall">Overall level: {resolvePerformance(r.overall,r.bands)?.label ?? "—"}</p>}
    <footer>{BRAND.product} · {r.schoolName} · {BRAND.company}</footer>
  </article>;
});