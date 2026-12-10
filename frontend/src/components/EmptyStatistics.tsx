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
    ? 'Create a series in Data Encoding to start recording counts. Barangays without data stay marked “No data”, never zero.'
    : 'Choose one source series and an exact reporting period above to view statistics.';

  return (
    <div className="space-y-5">
      {dashboard && noSources && (
        <StatSummaryGrid totals={null} recordedCount={0} eligibleCount={0} emptyDashboard />
      )}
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
    </div>
  );
}
