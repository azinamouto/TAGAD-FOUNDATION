import { Link } from 'react-router-dom';
import { PenLine } from 'lucide-react';
import { buttonVariants } from './ui/button';
import { EmptyState, StatSummaryGrid } from './workspace';

/** Layout for a successfully loaded empty context, never for a failed request. */
export function EmptyStatistics({
  dashboard,
  noSources,
  canWrite = false,
}: {
  dashboard: boolean;
  noSources: boolean;
  canWrite?: boolean;
}) {
  const title = noSources
    ? 'No source series in your office scope'
    : 'Select a source series and reporting period';
  const description = noSources
    ? 'No data yet. Create a series in Data Encoding to start recording counts. Barangays without data stay marked “No data”, never zero.'
    : 'No data yet. Choose one source series and an exact reporting period above to view statistics.';

  return (
    <div className="space-y-5">
      {dashboard && noSources && (
        <StatSummaryGrid totals={null} recordedCount={0} eligibleCount={0} emptyDashboard />
      )}
      <section aria-label="Male and female comparison chart" className="gad-report-chart">
        <EmptyState
          title={title}
          description={description}
          action={
            noSources && canWrite ? (
              <Link
                to="/data-encoding"
                className={buttonVariants({
                  className:
                    'min-h-[44px] rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-5 font-medium',
                })}
              >
                <PenLine className="h-4 w-4 mr-2" aria-hidden="true" />
                Go to Data Encoding
              </Link>
            ) : undefined
          }
        />
      </section>
      <div
        className="table-scroll rounded-xl border border-[var(--border)] bg-white"
        role="region"
        aria-label="Provisional counts table"
        tabIndex={0}
      >
        <table className="analytics-table">
          <caption className="sr-only">GAD-SDD counts within your authorized scope</caption>
          <thead>
            <tr>
              {['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map((label) => (
                <th
                  scope="col"
                  className={label === 'Barangay' || label === 'Source/reference' ? undefined : 'numeric'}
                  key={label}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={5} className="text-[var(--muted-foreground)]">
                No statistics are available for this selection.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
