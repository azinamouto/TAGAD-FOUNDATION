import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import api from '../api/axios';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, FileText, FolderKanban, Plus, Printer, Upload } from 'lucide-react';
import { useAuth } from '../modules/auth/AuthContext';
import { Button, buttonVariants } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { BarangaySelection, type BarangayOption } from '../components/BarangaySelection';
import { EmptyStatistics } from '../components/EmptyStatistics';
import {
  Callout,
  PageHeader,
  ProvisionalBanner,
  SelectionCard,
  StatSummaryGrid,
} from '../components/workspace';

type Row = { barangay_code: string; period: string; male: string | number; female: string | number; source_reference: string };
type Reference = { barangayId: string; isSynthetic: boolean; barangay: { code: string; name: string } };
type Series = { id: string; code: string; name: string; sourceReference: string; owningOfficeId?: string };
type Preview = { rows: Row[]; sourceFileName: string | null; confirmationToken: string | null; results: { rowNumber: number; input: Row; row?: Row; errors: string[] }[] };
type Statistics = {
  scope?: { barangayId: string | null };
  coverage?: { recorded: number; recordedEligible: number; eligible: number; inactiveRecorded: number };
  period: string;
  rows: { barangayId: string; name: string; isSynthetic: boolean; eligible: boolean; male: number | null; female: number | null; total: number | null; sourceReference: string | null }[];
  totals: { male: number; female: number; total: number } | null;
  missing: number;
};

const errorMessage = (e: any) => e.response?.data?.error?.message || 'Request failed. Check your connection and retry.';
const fieldStyle =
  'w-full min-h-[44px] rounded-lg border border-[var(--input)] bg-white px-3 py-2 text-sm text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]';
const display = (value: number | null | undefined) => (value == null ? 'No data' : value.toLocaleString());

export default function BarangayStatistics({
  dashboard = false,
  encoding = false,
  report = false,
}: {
  dashboard?: boolean;
  encoding?: boolean;
  report?: boolean;
}) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const selectionKey = 'gad-selection:' + user?.id;
  const savedSelection = () => {
    try { return JSON.parse(sessionStorage.getItem(selectionKey) || '{}'); } catch { return {}; }
  };

  const [periods, setPeriods] = useState<string[]>([]);
  const [periodsError, setPeriodsError] = useState('');
  const [context, setContext] = useState<{ series: Series[]; references: Reference[]; canWrite: boolean } | null>(null);
  const [seriesId, setSeriesId] = useState<string>(() => searchParams.get('seriesId') ?? savedSelection().seriesId ?? '');
  const [period, setPeriod] = useState<string>(() => searchParams.get('period') ?? savedSelection().period ?? '');
  const [form, setForm] = useState<Row>({ barangay_code: '', period: '', male: '', female: '', source_reference: '' });
  const [seriesForm, setSeriesForm] = useState({ code: '', name: '', sourceReference: '' });
  const [showSeriesForm, setShowSeriesForm] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [barangayIds, setBarangayIds] = useState<string[] | null>(() => {
    try {
      const value = searchParams.has('barangayIds') ? JSON.parse(searchParams.get('barangayIds')!) : savedSelection().barangayIds;
      return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : null;
    } catch { return null; }
  });
  const [result, setResult] = useState<{ key: string; data: Statistics } | null>(null);
  const [available, setAvailable] = useState<{ key: string; options: BarangayOption[] } | null>(null);
  const datasetKey = JSON.stringify([seriesId, period]);
  const requestKey = JSON.stringify([seriesId, period, barangayIds]);
  const stats = result?.key === requestKey ? result.data : null;
  const barangayParams = barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) };
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [savedBatch, setSavedBatch] = useState<{ seriesId: string; batchId: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [fileKey, setFileKey] = useState(0);

  async function loadContext() {
    const { data } = await api.get('/provisional-gad/context');
    if (!Array.isArray(data.data?.series) || !Array.isArray(data.data?.references)) throw new Error('Incomplete source context');
    setContext(data.data);
    setSeriesId((id) => (data.data.series.some((s: Series) => s.id === id) ? id : ''));
  }

  useEffect(() => {
    loadContext().catch((e) => setError(errorMessage(e)));
  }, []);

  useEffect(() => {
    setResult(null);
    setStatsError('');
    if (encoding || !seriesId || !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period)) {
      setStatsLoading(false);
      return;
    }
    const controller = new AbortController();
    setStatsLoading(true);
    api
      .get('/provisional-gad/statistics', {
        params: { seriesId, period, ...barangayParams },
        signal: controller.signal,
      })
      .then((r) => {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, data: r.data.data });
          setAvailable({ key: datasetKey, options: r.data.data.availableBarangays ?? r.data.data.rows });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setStatsError(errorMessage(e));
          if (e.response?.status === 403) setAvailable({ key: datasetKey, options: [] });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStatsLoading(false);
      });
    return () => controller.abort();
  }, [requestKey, refresh, encoding]);

  useEffect(() => {
    try {
      sessionStorage.setItem(selectionKey, JSON.stringify({ seriesId, period, barangayIds }));
    } catch {
      /* Selection persistence is optional. */
    }
  }, [selectionKey, seriesId, period, barangayIds]);

  useEffect(() => {
    const refreshStats = () => setRefresh((n) => n + 1);
    window.addEventListener('gad-statistics-saved', refreshStats);
    window.addEventListener('focus', refreshStats);
    return () => {
      window.removeEventListener('gad-statistics-saved', refreshStats);
      window.removeEventListener('focus', refreshStats);
    };
  }, []);

  useEffect(() => {
    setPeriods([]);
    setPeriodsError('');
    if (!seriesId) return;
    const controller = new AbortController();
    api
      .get('/provisional-gad/periods', { params: { seriesId }, signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted) setPeriods(r.data.data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setPeriodsError(errorMessage(e));
      });
    return () => controller.abort();
  }, [seriesId, refresh]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function edit(key: keyof Row, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setPreview(null);
    setNotice('');
  }

  async function manualPreview(e: React.FormEvent) {
    e.preventDefault();
    setPreview(null);
    await run(async () => {
      const r = await api.post('/provisional-gad/preview', { seriesId, rows: [form] });
      setPreview(r.data.data);
    });
  }

  async function upload(file?: File) {
    setPreview(null);
    if (!file) return;
    await run(async () => {
      const data = new FormData();
      data.append('seriesId', seriesId);
      data.append('file', file);
      const r = await api.post('/provisional-gad/preview', data);
      setPreview(r.data.data);
    });
  }

  async function commit() {
    if (!preview?.confirmationToken) return;
    await run(async () => {
      const r = await api.post('/provisional-gad/commit', { seriesId, ...preview, confirmed: true });
      const savedPeriods = [...new Set(preview.rows.map((row) => row.period))];
      if (savedPeriods.length === 1) {
        setPeriod(savedPeriods[0]);
        setBarangayIds(null);
      }
      setSavedBatch({ seriesId, batchId: r.data.data.batchId });
      setForm({ barangay_code: '', period: '', male: '', female: '', source_reference: '' });
      setPreview(null);
      setNotice('Saved ' + r.data.data.inserted + ' provisional record(s).');
      window.dispatchEvent(new Event('gad-statistics-saved'));
      setFileKey((n) => n + 1);
    });
  }

  async function handleExportCsv() {
    await run(async () => {
      try {
        const r = await api.get('/provisional-gad/export', {
          params: { seriesId, period, ...barangayParams, format: 'csv' },
          responseType: 'blob',
        });
        const url = URL.createObjectURL(r.data);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gad-provisional-${(selectedSeries?.code || 'series').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}-${period}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (e: any) {
        if (e.response?.data instanceof Blob) {
          try {
            e.response.data = JSON.parse(await e.response.data.text());
          } catch {
            /* Preserve fallback error. */
          }
        }
        throw e;
      }
    });
  }

  const total = [form.male, form.female].every((v) => /^\d+$/.test(String(v)) && Number(v) <= 2147483647)
    ? Number(form.male) + Number(form.female)
    : null;
  const selectedSeries = context?.series.find((series) => series.id === seriesId);
  const selectionQuery = new URLSearchParams({
    seriesId,
    period,
    ...(barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }),
  }).toString();
  const recordsLink = (barangayId?: string) =>
    '/barangay-statistics/records?' +
    new URLSearchParams({
      seriesId,
      ...(period ? { period } : {}),
      ...(barangayId
        ? { barangayId }
        : barangayIds === null
          ? {}
          : { barangayIds: JSON.stringify(barangayIds) }),
    });

  const recordedCount =
    stats?.coverage?.recordedEligible ??
    stats?.rows.filter((r) => r.eligible && r.total !== null).length ??
    0;
  const eligibleCount =
    stats?.coverage?.eligible ?? stats?.rows.filter((r) => r.eligible).length ?? 0;

  const pageTitle = dashboard
    ? 'Dashboard'
    : encoding
      ? 'Data Encoding'
      : report
        ? 'GAD-SDD Reports'
        : 'Barangay Statistics';

  const pageDescription = dashboard
    ? 'Canonical provisional counts by sex'
    : encoding
      ? 'Add provisional counts by manual entry or file import'
      : report
        ? 'Printable summary of one series and period'
        : 'Compare male and female counts across barangays';

  const exportButton = (
    <Button
      variant="outline"
      disabled={!stats || statsLoading || busy}
      className="min-h-[40px] rounded-lg border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)] disabled:bg-[var(--muted)] disabled:text-[var(--disabled-text)] disabled:opacity-100 px-3.5"
      onClick={handleExportCsv}
    >
      <Download className="h-4 w-4 mr-1.5" aria-hidden="true" />
      Export CSV
    </Button>
  );

  const headerActions = dashboard ? (
    <>
      {exportButton}
      <Link
        to={'/reports?' + selectionQuery}
        className={buttonVariants({
          className:
            'min-h-[40px] rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-4 font-medium',
        })}
      >
        <FileText className="h-4 w-4 mr-1.5" aria-hidden="true" />
        Open report
      </Link>
    </>
  ) : report ? (
    <>
      <Button
        variant="outline"
        disabled={!stats || statsLoading || busy}
        className="min-h-[40px] rounded-lg border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)] disabled:bg-[var(--muted)] disabled:text-[var(--disabled-text)] disabled:opacity-100 px-3.5"
        onClick={() => window.print()}
      >
        <Printer className="h-4 w-4 mr-1.5" aria-hidden="true" />
        Print report
      </Button>
      {exportButton}
    </>
  ) : !encoding ? (
    <>
      <Link
        to={recordsLink(barangayIds?.length === 1 ? barangayIds[0] : undefined)}
        className={buttonVariants({
          variant: 'outline',
          className:
            'min-h-[40px] rounded-lg border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)] px-3.5 font-medium',
        })}
      >
        <FolderKanban className="h-4 w-4 mr-1.5" aria-hidden="true" />
        Record management
      </Link>
      {exportButton}
    </>
  ) : undefined;

  const currentStep = preview ? 3 : seriesId ? 2 : 1;

  const renderStatsResults = () => (
    <>
      {statsLoading && (
        <div role="status" className="space-y-4">
          <span className="sr-only">Loading persisted statistics…</span>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}

      {statsError && (
        <Callout
          variant="error"
          role="alert"
          action={
            <Button variant="outline" size="sm" onClick={() => setRefresh((n) => n + 1)}>
              Retry statistics
            </Button>
          }
        >
          {statsError}
        </Callout>
      )}

      {!stats && !statsLoading && !statsError && (!seriesId || !period) && (
        <EmptyStatistics
          dashboard={dashboard}
          noSources={context?.series.length === 0}
          canWrite={Boolean(context?.canWrite)}
        />
      )}

      {stats && (
        <div className="space-y-5">
          {!report && (
            <section className="space-y-1 text-sm" aria-label="Report scope">
              <h2 className="font-semibold text-[var(--foreground)]">
                {barangayIds === null
                  ? 'Municipal overview within authorized scope'
                  : barangayIds.length === 1
                    ? 'Individual barangay statistics'
                    : 'Selected barangay comparison'}
              </h2>
              <p className="text-[var(--muted-foreground)]">
                Source: {selectedSeries?.code}: {selectedSeries?.name}. Reference: {selectedSeries?.sourceReference}
              </p>
              <p className="text-[var(--muted-foreground)]">
                Reporting period: {stats.period}. Selection:{' '}
                {barangayIds === null
                  ? 'All available authorized barangays'
                  : stats.rows.map((row) => row.name).join(', ') || 'None'}
                .
              </p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Provisional working report for Talibon. Counts cover recorded rows in your access scope and are not official municipal population totals.
              </p>
            </section>
          )}

          {barangayIds?.length === 0 ? (
            <Callout variant="info" role="status">
              No barangays selected. Select one or more barangays to view counts. The export contains an empty summary only.
            </Callout>
          ) : (
            stats.totals === null && (
              <Callout variant="info" role="status">
                No recorded counts for this source and period. Missing values are not zero.
              </Callout>
            )
          )}

          <StatSummaryGrid
            totals={stats.totals}
            recordedCount={recordedCount}
            eligibleCount={eligibleCount}
          />

          <div className="space-y-2 text-sm text-[var(--muted-foreground)]">
            <p>
              {recordedCount} of {eligibleCount} selected eligible barangays recorded within your authorized{' '}
              {stats.scope?.barangayId ? 'barangay' : 'office'} scope.
            </p>
            {stats.totals && (
              <p>
                Recorded distribution: male{' '}
                {stats.totals.total
                  ? ((stats.totals.male / stats.totals.total) * 100).toFixed(1) + '%'
                  : 'not applicable (zero total)'}
                ; female{' '}
                {stats.totals.total
                  ? ((stats.totals.female / stats.totals.total) * 100).toFixed(1) + '%'
                  : 'not applicable (zero total)'}
                . Percentages describe recorded counts only.
              </p>
            )}
            <p>
              {stats.missing} eligible barangay(s) have no record for this selection. Totals cover recorded rows only.
            </p>
            {stats.missing > 0 && (
              <Callout variant="warning" role="status">
                Incomplete coverage: these totals do not represent all barangays in Talibon.
              </Callout>
            )}
            {!!stats.coverage?.inactiveRecorded && (
              <p>{stats.coverage.inactiveRecorded} recorded barangay(s) have inactive references and remain included in totals.</p>
            )}
            <p className="text-xs">
              Coverage describes available roster evidence in your scope; it does not certify a complete municipality-wide roster or population estimate.
            </p>
          </div>

          {stats.rows.some((r) => r.total !== null) ? (
            <div
              className="overflow-hidden gad-report-chart rounded-xl border border-[var(--border)] bg-white p-4"
              aria-label="Male and female comparison chart"
              role="img"
              style={{
                width: '100%',
                height: Math.max(250, stats.rows.filter((r) => r.total !== null).length * 45),
              }}
            >
              <ResponsiveContainer>
                <BarChart layout="vertical" data={stats.rows.filter((r) => r.total !== null)}>
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={110} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="male" name="Male" fill="var(--chart-1)" isAnimationActive={false} />
                  <Bar dataKey="female" name="Female" fill="var(--chart-2)" isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <section className="analytics-empty gad-report-chart rounded-xl border border-[var(--border)] bg-white p-6 text-center text-sm" aria-label="Male and female comparison chart">
              No recorded data for this selection. Missing observations are not zero counts.
            </section>
          )}

          <div
            className="table-scroll rounded-xl border border-[var(--border)] bg-white"
            role="region"
            aria-label="Provisional counts table"
            tabIndex={0}
          >
            <table className="analytics-table">
              <caption>Counts for {stats.period}; missing values remain “No data”.</caption>
              <thead>
                <tr>
                  {['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map((c) => (
                    <th
                      scope="col"
                      className={c === 'Barangay' || c === 'Source/reference' ? undefined : 'numeric'}
                      key={c}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stats.rows.map((r) => (
                  <tr key={r.barangayId}>
                    <th scope="row">
                      {r.isSynthetic ? '[Synthetic] ' : ''}
                      <Link className="analytics-text-link" to={recordsLink(r.barangayId)}>
                        {r.name}
                      </Link>
                      {!r.eligible && ' (reference inactive)'}
                    </th>
                    <td className="numeric">{display(r.male)}</td>
                    <td className="numeric">{display(r.female)}</td>
                    <td className="numeric">{display(r.total)}</td>
                    <td className="max-w-xs break-words">{r.sourceReference ?? 'No data'}</td>
                  </tr>
                ))}
                {!stats.rows.length && barangayIds?.length !== 0 && (
                  <tr>
                    <td colSpan={5} className="text-[var(--muted-foreground)]">
                      No data yet for this selection. No barangay observations have been recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className={'analytics-dashboard provisional-statistics min-w-0' + (report ? ' gad-print-report' : '')}>
      <PageHeader
        title={pageTitle}
        description={pageDescription}
        actions={headerActions}
        className={report ? 'gad-report-controls' : ''}
      />

      {!report && <ProvisionalBanner />}

      {error && (
        <Callout
          variant={!context ? 'warning' : 'error'}
          role="alert"
          action={
            !context ? (
              <Button variant="outline" size="sm" onClick={() => run(loadContext)}>
                Retry
              </Button>
            ) : undefined
          }
        >
          {error}
        </Callout>
      )}

      {notice && (
        <Callout
          variant="info"
          role="status"
          action={
            savedBatch ? (
              <Link
                className="analytics-text-link text-sm font-semibold"
                to={'/barangay-statistics/records?' + new URLSearchParams(savedBatch)}
              >
                View saved batch records
              </Link>
            ) : undefined
          }
        >
          {notice}
        </Callout>
      )}

      {!context && !error && (
        <div role="status" className="space-y-4">
          <span className="sr-only">Loading source series and references…</span>
          <Skeleton className="h-28 rounded-xl" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
      )}

      {context && (
        <>
          {encoding && (
            <nav aria-label="Encoding steps" className="flex flex-wrap items-center gap-6 px-1">
              {[
                { num: 1, label: 'Choose series' },
                { num: 2, label: 'Enter or import' },
                { num: 3, label: 'Review & confirm' },
              ].map((step) => {
                const isActive = currentStep === step.num;
                const isDone = currentStep > step.num;
                return (
                  <div key={step.num} className="flex items-center gap-2.5 text-sm">
                    <span
                      className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${
                        isActive || isDone
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      {step.num}
                    </span>
                    <span
                      className={
                        isActive
                          ? 'font-semibold text-[var(--primary)]'
                          : isDone
                            ? 'font-medium text-[var(--foreground)]'
                            : 'text-[var(--muted-foreground)]'
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </nav>
          )}

          <div className={report ? 'gad-report-controls' : undefined}>
            <SelectionCard
              series={context.series}
              seriesId={seriesId}
              onSeriesChange={(id) => {
                setSeriesId(id);
                setBarangayIds(null);
                setPreview(null);
                setNotice('');
              }}
              period={period}
              onPeriodChange={(p) => {
                setPeriod(p);
                setBarangayIds(null);
              }}
              periods={periods}
              periodsError={periodsError}
              onRetryPeriods={() => setRefresh((n) => n + 1)}
              busy={busy}
              selectedSeries={selectedSeries}
              showHint={!encoding}
              extraAction={
                encoding && context.canWrite ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[44px] rounded-lg border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)] px-4 font-medium"
                    aria-expanded={showSeriesForm}
                    onClick={() => setShowSeriesForm((v) => !v)}
                  >
                    <Plus className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    New series
                  </Button>
                ) : undefined
              }
            />
          </div>

          {encoding && context.canWrite && showSeriesForm && (
            <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
              <CardContent className="p-5">
                <h2 className="text-base font-semibold text-[var(--foreground)]">Create a source series</h2>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                  Describe what is counted. Ownership is fixed to your current assigned office when the series is created.
                </p>
                <form
                  className="grid gap-4 md:grid-cols-3 mt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(async () => {
                      const r = await api.post('/provisional-gad/series', seriesForm);
                      await loadContext();
                      setSeriesId(r.data.data.id);
                      setSeriesForm({ code: '', name: '', sourceReference: '' });
                      setShowSeriesForm(false);
                      setNotice('Source series created for your assigned office.');
                    });
                  }}
                >
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Stable series code</span>
                    <Input
                      required
                      pattern="[A-Z0-9][A-Z0-9_-]{1,79}"
                      maxLength={80}
                      placeholder="e.g. MSWDO-4PS-2026"
                      value={seriesForm.code}
                      onChange={(e) => setSeriesForm({ ...seriesForm, code: e.target.value })}
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Series name</span>
                    <Input
                      required
                      maxLength={200}
                      placeholder="e.g. 4Ps beneficiaries by barangay"
                      value={seriesForm.name}
                      onChange={(e) => setSeriesForm({ ...seriesForm, name: e.target.value })}
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Series source/reference</span>
                    <Input
                      required
                      maxLength={1000}
                      placeholder="Official logbook or registry reference"
                      value={seriesForm.sourceReference}
                      onChange={(e) => setSeriesForm({ ...seriesForm, sourceReference: e.target.value })}
                    />
                  </label>
                  <div className="md:col-span-3 flex gap-2">
                    <Button
                      disabled={busy}
                      type="submit"
                      className="min-h-[44px] rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-5"
                    >
                      Create series
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-[44px] rounded-lg"
                      onClick={() => setShowSeriesForm(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {context.references.length === 0 && (
            <Callout variant="warning" role="status">
              No eligible barangay roster references are available in your scope. Entry is unavailable until a custodian supplies roster evidence. Seed records and map verification do not establish approval.
            </Callout>
          )}

          {context.references.some((r) => r.isSynthetic) && (
            <Callout variant="warning" role="status">
              Synthetic test fixtures only — these references are not official LGU barangays.
            </Callout>
          )}

          {/* Dashboard */}
          {dashboard && (
            <section className="space-y-4" aria-label="Persisted barangay statistics">
              {available?.key === datasetKey && (
                <div className="gad-report-controls">
                  <BarangaySelection
                    key={datasetKey}
                    options={available.options}
                    value={barangayIds}
                    disabled={busy}
                    onChange={setBarangayIds}
                  />
                </div>
              )}
              {renderStatsResults()}
            </section>
          )}

          {/* Barangay Statistics: 2-column layout */}
          {!dashboard && !encoding && !report && (
            <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)] items-start">
              <div className="gad-report-controls">
                <BarangaySelection
                  key={datasetKey}
                  options={available?.key === datasetKey ? available.options : []}
                  value={barangayIds}
                  disabled={busy}
                  onChange={setBarangayIds}
                />
              </div>
              <section className="min-w-0 space-y-4" aria-label="Persisted barangay statistics">
                {renderStatsResults()}
              </section>
            </div>
          )}

          {/* Reports: paper-style report sheet */}
          {report && (
            <section
              className="analytics-panel space-y-5 shadow-xs"
              aria-label="Persisted barangay statistics"
            >
              <div className="border-b border-[var(--border)] pb-4">
                <h2 className="text-lg font-bold text-[var(--foreground)]">
                  GAD-SDD Report · Municipality of Talibon
                </h2>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                  Series: {selectedSeries ? `${selectedSeries.code} — ${selectedSeries.name}` : 'not selected'} ·
                  Period: {stats?.period || period || 'not selected'} · Provisional counts, coverage {recordedCount} of {eligibleCount} barangays
                </p>
              </div>

              <ProvisionalBanner />

              {stats ? (
                renderStatsResults()
              ) : statsLoading ? (
                <div role="status" className="space-y-3">
                  <span className="sr-only">Loading persisted statistics…</span>
                  <Skeleton className="h-32 rounded-xl" />
                </div>
              ) : statsError ? (
                <Callout
                  variant="error"
                  role="alert"
                  action={
                    <Button variant="outline" size="sm" onClick={() => setRefresh((n) => n + 1)}>
                      Retry statistics
                    </Button>
                  }
                >
                  {statsError}
                </Callout>
              ) : (
                <div className="space-y-4">
                  <section
                    className="analytics-empty gad-report-chart rounded-xl border border-[var(--border)] bg-white p-6 text-center text-sm"
                    aria-label="Male and female comparison chart"
                  >
                    No data yet. Select a source series and period to build the report.
                  </section>
                  <div className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}>
                    <table className="analytics-table">
                      <caption className="sr-only">GAD-SDD counts within your authorized scope</caption>
                      <thead>
                        <tr>
                          {['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map((c) => (
                            <th
                              scope="col"
                              className={c === 'Barangay' || c === 'Source/reference' ? undefined : 'numeric'}
                              key={c}
                            >
                              {c}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td colSpan={5} className="text-[var(--muted-foreground)]">
                            No data. Select a source series and period to build the report. No statistics are available.
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Data Encoding */}
          {encoding && !context.canWrite && (
            <Callout
              variant="info"
              role="status"
              action={
                <Link className="analytics-text-link text-sm font-semibold" to="/barangay-statistics">
                  View authorized statistics
                </Link>
              }
            >
              Your account has read-only access.
            </Callout>
          )}

          {encoding && context.canWrite && (
            <div className="space-y-5">
              <h2 className="sr-only">Encode counts</h2>
              <div className="grid gap-5 lg:grid-cols-2 items-start">
                <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-base font-semibold text-[var(--foreground)]">Manual entry</h2>
                      <Link className="analytics-text-link text-xs" to={recordsLink()}>
                        Review existing records
                      </Link>
                    </div>
                    <form onSubmit={manualPreview}>
                      <fieldset
                        disabled={busy || !seriesId || !context.references.length}
                        className="grid gap-3.5"
                      >
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="grid gap-1.5 text-sm font-medium">
                            <span>Barangay</span>
                            <select
                              aria-label="Barangay"
                              className={fieldStyle}
                              required
                              value={form.barangay_code}
                              onChange={(e) => edit('barangay_code', e.target.value)}
                            >
                              <option value="">Select a reference</option>
                              {context.references.map((r) => (
                                <option key={r.barangayId} value={r.barangay.code}>
                                  {r.isSynthetic ? '[Synthetic] ' : ''}
                                  {r.barangay.name} ({r.barangay.code})
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="grid gap-1.5 text-sm font-medium">
                            <span>Entry reporting period</span>
                            <Input
                              required
                              placeholder="YYYY, YYYY-Q1, or YYYY-MM"
                              pattern="\d{4}(-([Q][1-4]|0[1-9]|1[0-2]))?"
                              className="min-h-[44px] rounded-lg"
                              value={form.period}
                              onChange={(e) => edit('period', e.target.value)}
                            />
                          </label>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="grid gap-1.5 text-sm font-medium">
                            <span>Male</span>
                            <Input
                              aria-label="Male count"
                              required
                              inputMode="numeric"
                              pattern="[0-9]+"
                              placeholder="0"
                              className="min-h-[44px] rounded-lg"
                              value={form.male}
                              onChange={(e) => edit('male', e.target.value)}
                            />
                          </label>
                          <label className="grid gap-1.5 text-sm font-medium">
                            <span>Female</span>
                            <Input
                              aria-label="Female count"
                              required
                              inputMode="numeric"
                              pattern="[0-9]+"
                              placeholder="0"
                              className="min-h-[44px] rounded-lg"
                              value={form.female}
                              onChange={(e) => edit('female', e.target.value)}
                            />
                          </label>
                        </div>

                        <label className="grid gap-1.5 text-sm font-medium">
                          <span>Source/reference</span>
                          <Input
                            required
                            maxLength={1000}
                            placeholder="Document or logbook reference"
                            className="min-h-[44px] rounded-lg"
                            value={form.source_reference}
                            onChange={(e) => edit('source_reference', e.target.value)}
                          />
                        </label>

                        <p className="text-xs text-[var(--muted-foreground)]">
                          Whole numbers only. Enter 0 only when zero was recorded. Blank values are missing and cannot be saved.
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <p aria-live="polite" className="text-sm text-[var(--foreground)]">
                            Calculated total: <strong className="tabular-nums">{display(total)}</strong>
                          </p>
                          <Button
                            type="submit"
                            className="min-h-[44px] rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-4"
                          >
                            Preview manual entry
                          </Button>
                        </div>
                      </fieldset>
                    </form>
                  </CardContent>
                </Card>

                <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
                  <CardContent className="p-5 space-y-4">
                    <div>
                      <h2 className="text-base font-semibold text-[var(--foreground)]">Import CSV or Excel</h2>
                      <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                        Up to 1,000 rows, 2 MB, one worksheet. Use exact reference codes and plain values.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      {(['csv', 'xlsx'] as const).map((format) => (
                        <Button
                          key={format}
                          variant="outline"
                          disabled={busy}
                          className="min-h-[40px] rounded-lg border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)] px-3.5"
                          onClick={() =>
                            run(async () => {
                              const r = await api.get('/provisional-gad/template', {
                                params: { format },
                                responseType: 'blob',
                              });
                              const url = URL.createObjectURL(r.data);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = 'gad-barangay-template.' + format;
                              a.click();
                              setTimeout(() => URL.revokeObjectURL(url), 1000);
                            })
                          }
                        >
                          <Download className="h-4 w-4 mr-1.5" aria-hidden="true" />
                          Download {format.toUpperCase()} template
                        </Button>
                      ))}
                    </div>

                    <label className="grid gap-1.5 text-sm font-medium">
                      <span className="flex items-center gap-1.5">
                        <Upload className="h-4 w-4 text-[var(--muted-foreground)]" aria-hidden="true" />
                        Upload CSV or XLSX
                      </span>
                      <input
                        key={fileKey}
                        type="file"
                        className={fieldStyle}
                        accept=".csv,.xlsx"
                        disabled={busy || !seriesId || !context.references.length}
                        onChange={(e) => upload(e.target.files?.[0])}
                      />
                    </label>
                  </CardContent>
                </Card>
              </div>

              {busy && (
                <p role="status" className="text-sm text-[var(--muted-foreground)]">
                  Processing…
                </p>
              )}

              {preview && (
                <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
                  <CardContent className="p-5 space-y-4">
                    <section className="space-y-3" aria-label="Entry preview">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="text-base font-semibold text-[var(--foreground)]">Review before saving</h3>
                          <p className="text-sm text-[var(--muted-foreground)]">
                            Source: {selectedSeries?.name}.{' '}
                            {preview.results.filter((row) => !row.errors.length).length} valid row(s);{' '}
                            {preview.results.filter((row) => row.errors.length).length} row(s) need attention.
                          </p>
                        </div>
                        <Button
                          disabled={busy || !preview.confirmationToken}
                          className="min-h-[44px] rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-5"
                          onClick={commit}
                        >
                          Confirm and save {preview.results.length} record(s)
                        </Button>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        No records have been saved. Duplicates and conflicting values are rejected; existing data is never replaced.
                      </p>
                      <div className="table-scroll rounded-xl border border-[var(--border)]">
                        <table className="analytics-table">
                          <caption className="sr-only">Import or manual entry preview</caption>
                          <thead>
                            <tr>
                              {['Row', 'Barangay code', 'Period', 'Male', 'Female', 'Total', 'Source/reference', 'Validation'].map((c) => (
                                <th key={c} scope="col">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {preview.results.map((result, i) => {
                              const row = result.row ?? result.input;
                              return (
                                <tr key={i} className={result.errors.length ? 'bg-red-50/80' : ''}>
                                  <td>{result.rowNumber}</td>
                                  <td>{String(row.barangay_code ?? '')}</td>
                                  <td>{String(row.period ?? '')}</td>
                                  <td className="tabular-nums">{String(row.male ?? '')}</td>
                                  <td className="tabular-nums">{String(row.female ?? '')}</td>
                                  <td className="tabular-nums">
                                    {result.row ? display(Number(row.male) + Number(row.female)) : '—'}
                                  </td>
                                  <td className="max-w-xs break-words">{String(row.source_reference ?? '')}</td>
                                  <td className={result.errors.length ? 'text-red-700 font-medium' : 'text-emerald-700 font-medium'}>
                                    {result.errors.join(' ') || 'Valid'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      {!preview.confirmationToken && (
                        <Callout variant="error" role="alert">
                          Fix the highlighted rows and preview again. Nothing can be saved while errors remain.
                        </Callout>
                      )}
                    </section>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
