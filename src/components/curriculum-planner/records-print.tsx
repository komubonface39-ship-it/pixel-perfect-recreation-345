import type { RecordsContent } from '@/lib/planner-records';
import { coverageProgress, recordTimeline } from '@/lib/planner-records';
import { buildSchemeTimeline, specialBanner } from '@/lib/scheme-calendar';
import { usePrintIdentity, type ClGenerated } from './shared';

export interface RecordsPrintProps { doc: ClGenerated; content: RecordsContent }
export function RecordsPrint({ doc, content }: RecordsPrintProps) {
  const { data: identity } = usePrintIdentity(doc.school_id);
  const progress = coverageProgress(content.rows);
  return <section className="records-work-print bg-card p-4 text-foreground">
    <header className="mb-4 space-y-2 text-center">
      {identity?.logoUrl && <img src={identity.logoUrl} alt={`${identity.name} logo`} className="mx-auto h-14 w-auto" />}
      <h2 className="text-lg font-bold uppercase">{identity?.name ?? 'School'}</h2>
      <h3 className="text-base font-bold uppercase">Records of Work</h3>
      <div className="grid grid-cols-2 gap-2 text-left text-xs sm:grid-cols-3">
        <span><b>Teacher:</b> {content.teacher || '________________'}</span><span><b>Grade / Class:</b> {doc.grade}{content.class_name ? ` / ${content.class_name}` : ''}</span>
        <span><b>Learning area:</b> {doc.learning_area}</span><span><b>Year:</b> {doc.academic_year}</span><span><b>Term:</b> {doc.term}</span>
        <span><b>Coverage:</b> {progress.covered}/{progress.total} lessons ({progress.percentage}%)</span>
      </div>
      <p className="text-left text-xs"><b>Scheme:</b> {content.scheme_title} · v{content.scheme_version}<br /><b>Approved curriculum design:</b> {content.design_title}</p>
    </header>
    <table className="records-work-table planner-records-table w-full border-collapse text-xs">
      <colgroup>{Array.from({ length: 8 }, (_, i) => <col key={i} />)}</colgroup>
      <thead><tr>{['Week', 'Date', 'Lesson Number', 'Strand', 'Sub-strand', 'Content / Work Covered', 'Coverage Status', 'Remarks'].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
      <tbody>{buildSchemeTimeline(recordTimeline(content)).map(item => {
        if (item.kind === 'special') return <tr key={item.entry.id} className="cl-special-row"><td>{item.entry.week}</td><td colSpan={7}><b>{specialBanner(item.entry)}</b>{item.entry.description && <p>{item.entry.description}</p>}</td></tr>;
        const r = content.rows[item.index]; if (!r) return null;
        return <tr key={`${r.week}-${r.lesson}`}><td>{r.week}</td><td>{r.date}</td><td>{r.lesson}</td><td>{r.strand}</td><td>{r.sub_strand}</td>
          <td>{r.actual_work || `Planned (actual work not recorded):\n${r.planned_content}`}</td><td className="font-semibold">{r.status}</td><td>{r.remarks}</td></tr>;
      })}</tbody>
    </table>
    <footer className="mt-6 grid grid-cols-2 gap-6 text-xs break-inside-avoid">
      <p>Prepared by (Teacher)<br /><br />Signature &amp; Date: __________________</p>
      <p>Verified by (Headteacher / HOD)<br /><br />Signature &amp; Date: __________________</p>
      <p className="col-span-2">Institutional stamp / Approval remarks: ___________________________________________</p>
    </footer>
  </section>;
}
