import { Link } from 'react-router-dom';
import { Mars, Venus, UsersRound, FilePlus2, ListChecks, ArrowRight } from 'lucide-react';

type Totals = { male: number; female: number; total: number };

export function CountSummary({ totals }: { totals: Totals | null }) {
  const maleShare = totals?.total ? totals.male / totals.total * 100 : null;
  return <>
    <div role="group" aria-label="Recorded counts summary">
      <dl className="summary-metrics">
        {([['total', 'Total recorded', UsersRound], ['male', 'Male', Mars], ['female', 'Female', Venus]] as const).map(([key, label, Icon]) =>
        <div key={key} className={'summary-' + key}>
          <dt><span className="metric-icon"><Icon aria-hidden /></span>{label}</dt>
          <dd>{totals ? totals[key].toLocaleString() : 'No data'}</dd>
        </div>)}
      </dl>
      {!totals && <span className="sr-only">No recorded data. Missing counts are different from zero.</span>}
    </div>
    {maleShare !== null && totals && <div className="distribution">
      <div className="flex flex-wrap justify-between gap-2 font-medium">
        <span>Male {maleShare.toFixed(2)}%</span>
        <span>Female {(totals.female / totals.total * 100).toFixed(2)}%</span>
      </div>
      <div className="distribution-bar" aria-hidden><div style={{ width: maleShare + '%' }} /></div>
    </div>}
    {totals?.total === 0 && <p>Percentages are unavailable because the recorded total is zero.</p>}
  </>;
}

/** Render only after the office context has loaded successfully. */
export function EmptyStatistics({ dashboard, noSources, needsList, canManageList, canWrite }: {
  dashboard: boolean; noSources: boolean; needsList: boolean; canManageList: boolean; canWrite: boolean;
}) {
  return <>
    <section className="empty-comparison gad-report-chart" aria-label="Male and female comparison chart">
      {noSources ? <>
        <h3 className="font-semibold text-foreground">No data yet</h3>
        {canWrite ? <div className="setup-links">
          {needsList && (canManageList
            ? <Link to="/data-encoding?setup=roster"><ListChecks aria-hidden /><span>Confirm the barangay list<small>One time only, with your office’s approval.</small></span><ArrowRight aria-hidden /></Link>
            : <p>Ask an administrator to confirm the barangay list.</p>)}
          <Link to="/data-encoding?setup=source"><FilePlus2 aria-hidden /><span>Enter your first counts<small>Use the title on your report.</small></span><ArrowRight aria-hidden /></Link>
        </div> : 'Your office hasn’t saved a report yet.'}
      </> : 'Choose a report and period to see the counts.'}
    </section>
    {dashboard && noSources && <CountSummary totals={null} />}
    <div className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}>
      <table className="analytics-table"><caption className="sr-only">Barangay counts</caption>
        <thead><tr>{['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody><tr><td colSpan={5}>No statistics are available for this selection.</td></tr></tbody>
      </table>
    </div>
  </>;
}
