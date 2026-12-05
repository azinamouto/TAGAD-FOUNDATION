/** Layout for a successfully loaded empty context, never for a failed request. */
export function EmptyStatistics({ dashboard, noSources }: { dashboard: boolean; noSources: boolean }) {
  const message = noSources ? 'No data yet. No source series are available in your authorized scope.' : 'Select a source series and reporting period to view statistics.';
  return <>
    {dashboard && noSources && <div className="stat-breakdown" aria-label="Recorded counts summary">
      {['Male', 'Female', 'Total'].map(label => <div className="rounded-lg border bg-card p-4" key={label}>
        <p>{label}</p><p className="text-2xl font-semibold tabular-nums">No data</p><p>No recorded data</p>
      </div>)}
      <p>These cards summarize recorded data only; missing barangay observations are not zero counts.</p>
    </div>}
    <section className="analytics-empty gad-report-chart min-h-48" aria-label="Male and female comparison chart"><p>{message}</p></section>
    <div className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}>
      <table className="analytics-table"><caption>GAD-SDD counts within your authorized scope</caption>
        <thead><tr>{['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody><tr><td colSpan={5}>{message} No statistics are available for this selection.</td></tr></tbody>
      </table>
    </div>
  </>;
}
