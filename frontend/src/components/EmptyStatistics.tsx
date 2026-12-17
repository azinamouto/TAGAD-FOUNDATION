import { Link } from 'react-router-dom';
import { Mars, Venus, UsersRound } from 'lucide-react';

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
export function EmptyStatistics({ dashboard, noSources, canWrite }: { dashboard: boolean; noSources: boolean; canWrite: boolean }) {
  return <>
    {dashboard && noSources && <CountSummary totals={null} />}
    <section className="empty-comparison gad-report-chart" aria-label="Male and female comparison chart">
      {noSources ? <>No data yet. {canWrite ? <Link className="analytics-text-link" to="/data-encoding?setup=source">Add a data source</Link> : 'Your office needs to add a data source.'}</> : 'Choose a data source and reporting period to see the counts.'}
    </section>
    <div className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}>
      <table className="analytics-table"><caption className="sr-only">Barangay counts</caption>
        <thead><tr>{['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody><tr><td colSpan={5}>No statistics are available for this selection.</td></tr></tbody>
      </table>
    </div>
  </>;
}
