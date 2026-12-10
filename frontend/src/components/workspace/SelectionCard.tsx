import React, { useId } from 'react';
import { Card, CardContent } from '../ui/card';
import { Input } from '../ui/input';
import { Button } from '../ui/button';

export type SelectionSeries = {
  id: string;
  code: string;
  name: string;
  sourceReference: string;
  owningOfficeId?: string;
};

const fieldStyle =
  'w-full min-h-[44px] rounded-lg border border-[var(--input)] bg-white px-3 py-2 text-sm text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]';

export function SelectionCard({
  series,
  seriesId,
  onSeriesChange,
  period,
  onPeriodChange,
  periods,
  periodsError,
  onRetryPeriods,
  busy = false,
  selectedSeries,
  extraAction,
  showHint = true,
  className = '',
}: {
  series: SelectionSeries[];
  seriesId: string;
  onSeriesChange: (id: string) => void;
  period: string;
  onPeriodChange: (period: string) => void;
  periods: string[];
  periodsError?: string;
  onRetryPeriods?: () => void;
  busy?: boolean;
  selectedSeries?: SelectionSeries;
  extraAction?: React.ReactNode;
  showHint?: boolean;
  className?: string;
}) {
  const periodListId = useId();
  const invalidPeriod = Boolean(period && !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period));

  return (
    <Card className={`border-[var(--border)] bg-white rounded-xl shadow-none ${className}`.trim()}>
      <CardContent className="p-5 space-y-3">
        <div
          className={`grid gap-4 items-end ${
            extraAction ? 'md:grid-cols-[1fr_1fr_auto]' : 'md:grid-cols-2'
          }`}
        >
          <label className="grid gap-1.5 text-sm font-medium text-[var(--foreground)]">
            <span>Source series</span>
            <select
              aria-label="Source series"
              className={fieldStyle}
              value={seriesId}
              disabled={busy}
              onChange={(e) => onSeriesChange(e.target.value)}
            >
              <option value="">Select one source series</option>
              {series.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-[var(--foreground)]">
            <span>Reporting period</span>
            <Input
              aria-label="Statistics reporting period"
              list={periodListId}
              placeholder="YYYY, YYYY-Q1 or YYYY-MM"
              className="min-h-[44px] rounded-lg border-[var(--input)] bg-white text-sm"
              value={period}
              disabled={busy}
              onChange={(e) => onPeriodChange(e.target.value)}
            />
            <datalist id={periodListId}>
              {periods.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </label>

          {extraAction && <div className="flex items-end">{extraAction}</div>}
        </div>

        {showHint && (
          <p className="text-xs text-[var(--muted-foreground)]">
            One source series and one exact period at a time. Annual, quarterly and monthly periods are never combined.
          </p>
        )}

        {periodsError && (
          <p role="alert" className="text-sm text-red-700 flex flex-wrap items-center gap-2">
            <span>Could not load recorded periods.</span>
            {onRetryPeriods && (
              <Button variant="outline" size="sm" onClick={onRetryPeriods}>
                Retry periods
              </Button>
            )}
          </p>
        )}

        {invalidPeriod && (
          <p role="alert" className="text-sm text-red-700">
            Use YYYY, YYYY-Q1 to Q4, or YYYY-MM for the reporting period.
          </p>
        )}

        {selectedSeries && (
          <section className="source-metadata" aria-label="Selected source metadata">
            <dl>
              <div>
                <dt>Source reference</dt>
                <dd>{selectedSeries.sourceReference || 'Not supplied'}</dd>
              </div>
              <div>
                <dt>Owning office reference</dt>
                <dd>{selectedSeries.owningOfficeId || 'Not supplied'}</dd>
              </div>
              <div>
                <dt>Verification status</dt>
                <dd>Provisional; not approved LGU statistics.</dd>
              </div>
              <div>
                <dt>Reporting scope</dt>
                <dd>One source series and exact period, within your account access. Last update time is not supplied.</dd>
              </div>
            </dl>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
