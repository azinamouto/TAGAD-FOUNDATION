import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RefreshCw, Search } from 'lucide-react';
import api from '../api/axios';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Skeleton } from '../components/ui/skeleton';
import { useAuth } from '../modules/auth/AuthContext';
import { Callout, EmptyState, PageHeader, SegmentedTabs } from '../components/workspace';

type Series = { id: string; code: string; name: string; sourceReference: string; owningOfficeId: string };
type Barangay = { id: string; code: string; name: string };
type RecordRow = {
  id: string;
  barangay: Barangay;
  period: string;
  male: number;
  female: number;
  sourceReference: string;
  sourceFileName: string | null;
  origin: string;
  batchId: string;
  creatorId: string;
  createdAt: string;
  updatedAt: string;
  creationAudit: { id: string; userId: string | null; createdAt: string } | null;
};
type ImportRow = {
  batchId: string;
  status: string;
  visibleRecords: number;
  firstCreatedAt: string;
  lastCreatedAt: string;
  provenance: { sourceFileName: string; creatorId: string }[];
};
type Result = {
  rows: RecordRow[] | ImportRow[];
  availableBarangays: Barangay[];
  pagination: { page: number; total: number; totalPages: number };
};

const fieldStyle =
  'w-full min-w-0 min-h-[44px] rounded-lg border border-[var(--input)] bg-white px-3 py-2 text-sm text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]';
const originLabels: Record<string, string> = {
  manual: 'Manual / no file recorded',
  csv: 'CSV filename recorded',
  xlsx: 'XLSX filename recorded',
  other: 'Other filename recorded',
};
const timestamp = (value: string) => new Date(value).toLocaleString();
const errorMessage = (e: any) => e.response?.data?.error?.message || 'Request failed. Check your connection and retry.';

export default function GadRecordManagement() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [context, setContext] = useState<Series[] | null>(null);
  const [contextError, setContextError] = useState('');
  const [contextRefresh, setContextRefresh] = useState(0);
  const [seriesId, setSeriesId] = useState(() => params.get('seriesId') || '');
  const [period, setPeriod] = useState(() => params.get('period') || '');
  const [barangayId, setBarangayId] = useState(() => params.get('barangayId') || '');
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [cluster, setCluster] = useState(() => params.get('barangayIds'));
  const [origin, setOrigin] = useState('');
  const [batchId, setBatchId] = useState(() => params.get('batchId') || '');
  const [mode, setMode] = useState<'records' | 'imports'>('records');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [response, setResponse] = useState<{ key: string; data?: Result; error?: string } | null>(null);
  const [options, setOptions] = useState<{ seriesId: string; rows: Barangay[] } | null>(null);

  const key = JSON.stringify([user?.id, seriesId, period, barangayId, origin, batchId, cluster, search, mode, page, refresh]);
  const current = response?.key === key ? response : null;
  const validPeriod = !period || /^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period);
  const data = current?.data;
  const selectedSeries = context?.find((series) => series.id === seriesId);
  const tableData =
    data ??
    (context && !selectedSeries
      ? { rows: [], availableBarangays: [], pagination: { page: 1, total: 0, totalPages: 0 } }
      : null);

  useEffect(() => {
    const controller = new AbortController();
    setContext(null);
    setContextError('');
    api
      .get('/provisional-gad/context', { signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted) setContext(r.data.data.series);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setContextError(errorMessage(e));
      });
    return () => controller.abort();
  }, [user?.id, contextRefresh]);

  useEffect(() => {
    if (!selectedSeries || !validPeriod) return;
    const controller = new AbortController();
    api
      .get('/provisional-gad/' + mode, {
        signal: controller.signal,
        params: {
          seriesId,
          ...(cluster === null ? {} : { barangayIds: cluster }),
          ...(search ? { search } : {}),
          ...(period ? { period } : {}),
          ...(barangayId ? { barangayId } : {}),
          ...(origin ? { origin } : {}),
          ...(batchId ? { batchId } : {}),
          page,
          limit: 20,
        },
      })
      .then((r) => {
        if (!controller.signal.aborted) {
          setResponse({ key, data: r.data.data });
          setOptions({ seriesId, rows: r.data.data.availableBarangays });
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setResponse({ key, error: errorMessage(e) });
          if (e.response?.status === 403) setOptions({ seriesId, rows: [] });
        }
      });
    return () => controller.abort();
  }, [key, selectedSeries, validPeriod]);

  useEffect(() => {
    const reload = () => setRefresh((n) => n + 1);
    window.addEventListener('focus', reload);
    window.addEventListener('gad-statistics-saved', reload);
    return () => {
      window.removeEventListener('focus', reload);
      window.removeEventListener('gad-statistics-saved', reload);
    };
  }, []);

  function filter(action: () => void) {
    action();
    setPage(1);
    setBatchId('');
  }

  return (
    <div className="analytics-dashboard min-w-0">
      <PageHeader
        title="Record Management"
        description="Review saved counts and their provenance"
      />

      <Callout variant="warning" role="status">
        Corrections are disabled pending approved review rules (D02, D08, D09). Records are retained.
      </Callout>

      {contextError && (
        <Callout
          variant="warning"
          role="alert"
          action={
            <Button variant="outline" size="sm" onClick={() => setContextRefresh((n) => n + 1)}>
              Retry source series
            </Button>
          }
        >
          {contextError}
        </Callout>
      )}

      {!context && !contextError && (
        <div role="status" className="space-y-4">
          <span className="sr-only">Loading source series…</span>
          <Skeleton className="h-32 rounded-xl" />
        </div>
      )}

      {context && (
        <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
          <CardContent className="p-5 space-y-4">
            <section className="space-y-4" aria-label="Record filters">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Source series</span>
                  <select
                    className={fieldStyle}
                    value={seriesId}
                    onChange={(e) =>
                      filter(() => {
                        setSeriesId(e.target.value);
                        setBarangayId('');
                        setCluster(null);
                      })
                    }
                  >
                    <option value="">Select one source series</option>
                    {context.map((series) => (
                      <option key={series.id} value={series.id}>
                        {series.code} — {series.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Period</span>
                  <Input
                    aria-label="Reporting period"
                    placeholder="All periods"
                    className="min-h-[44px] rounded-lg"
                    value={period}
                    onChange={(e) => filter(() => setPeriod(e.target.value))}
                  />
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Barangay</span>
                  <select
                    aria-label="Authorized barangay"
                    className={fieldStyle}
                    value={barangayId}
                    onChange={(e) => filter(() => setBarangayId(e.target.value))}
                  >
                    <option value="">All authorized</option>
                    {(options?.seriesId === seriesId ? options.rows : []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Origin</span>
                  <select
                    aria-label="Entry origin"
                    className={fieldStyle}
                    value={origin}
                    onChange={(e) => filter(() => setOrigin(e.target.value))}
                  >
                    <option value="">All origins</option>
                    {Object.entries(originLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <form
                className="flex flex-wrap items-end gap-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  filter(() => setSearch(searchDraft.trim()));
                }}
              >
                <label className="min-w-0 flex-1 grid gap-1.5 text-sm font-medium">
                  <span className="sr-only">Search records</span>
                  <Input
                    type="search"
                    maxLength={200}
                    value={searchDraft}
                    onChange={(e) => setSearchDraft(e.target.value)}
                    placeholder="Search barangay name/code, source reference or filename"
                    className="min-h-[44px] rounded-lg"
                  />
                </label>
                <Button
                  type="submit"
                  variant="outline"
                  className="min-h-[44px] rounded-lg border-[var(--border)] bg-white px-4"
                >
                  <Search className="h-4 w-4 mr-1.5" aria-hidden="true" />
                  Search
                </Button>
                {search && (
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[44px] rounded-lg"
                    onClick={() =>
                      filter(() => {
                        setSearch('');
                        setSearchDraft('');
                      })
                    }
                  >
                    Clear search
                  </Button>
                )}
              </form>

              {search && <p className="text-sm text-[var(--muted-foreground)]">Applied search: {search}</p>}
              {!validPeriod && (
                <p role="alert" className="text-sm text-red-700">
                  Use YYYY, YYYY-Q1 to Q4, or YYYY-MM. Leave blank for all periods.
                </p>
              )}
              {selectedSeries && (
                <p className="text-xs text-[var(--muted-foreground)] break-words">
                  Source reference: {selectedSeries.sourceReference} · Owning office reference: {selectedSeries.owningOfficeId}
                </p>
              )}
              {context.length === 0 && (
                <p className="text-sm text-[var(--muted-foreground)]">No source series are available in your office scope.</p>
              )}
            </section>
          </CardContent>
        </Card>
      )}

      <section className="space-y-4 min-w-0" aria-label="Managed GAD records">
        <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              value={mode}
              onChange={(nextMode) => filter(() => setMode(nextMode))}
              options={[
                { value: 'records', label: 'Records' },
                { value: 'imports', label: 'Import history' },
              ]}
            />
            <Button
              variant="outline"
              disabled={!selectedSeries || !validPeriod}
              className="min-h-[40px] rounded-lg border-[var(--border)] bg-white"
              onClick={() => setRefresh((n) => n + 1)}
            >
              <RefreshCw className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Refresh records
            </Button>
          </CardContent>
        </Card>

        {cluster !== null && (
          <Callout
            variant="info"
            action={
              <Button variant="outline" size="sm" onClick={() => { setCluster(null); setPage(1); }}>
                Show all authorized barangays
              </Button>
            }
          >
            Limited to the barangay selection opened from statistics.
          </Callout>
        )}

        {batchId && (
          <Callout
            variant="info"
            action={
              <Button variant="outline" size="sm" onClick={() => { setBatchId(''); setPage(1); }}>
                Clear batch filter
              </Button>
            }
          >
            <span className="break-all">Batch: {batchId}</span>
          </Callout>
        )}

        {mode === 'imports' && (
          <p className="text-xs text-[var(--muted-foreground)] px-1">
            Only file-backed persisted activity is available. Failed, cancelled and preview-only attempts were not stored.
          </p>
        )}

        {selectedSeries && validPeriod && !current && (
          <div role="status" className="space-y-3">
            <span className="sr-only">Loading {mode === 'records' ? 'records' : 'import history'}…</span>
            <Skeleton className="h-48 rounded-xl" />
          </div>
        )}

        {current?.error && (
          <Callout
            variant="error"
            role="alert"
            action={
              <Button variant="outline" size="sm" onClick={() => setRefresh((n) => n + 1)}>
                Retry records
              </Button>
            }
          >
            {current.error}
          </Callout>
        )}

        {tableData && (
          <div className="space-y-3">
            {data && (
              <p role="status" className="text-xs text-[var(--muted-foreground)] px-1">
                {data.pagination.total} {mode === 'records' ? 'record(s)' : 'persisted batch(es)'} match the current filters.
              </p>
            )}

            <div
              className="table-scroll rounded-xl border border-[var(--border)] bg-white"
              role="region"
              aria-label={mode === 'records' ? 'Record table' : 'Import history table'}
              tabIndex={0}
            >
              {mode === 'records' ? (
                <table className="analytics-table">
                  <caption className="sr-only">Persisted GAD counts and creation evidence</caption>
                  <thead>
                    <tr>
                      {['Barangay / period', 'Male', 'Female', 'Source & origin', 'Creation evidence'].map((title) => (
                        <th scope="col" key={title}>
                          {title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(tableData.rows as RecordRow[]).map((row) => (
                      <tr key={row.id}>
                        <th scope="row">
                          <span className="font-semibold text-[var(--foreground)]">{row.barangay.name}</span>
                          <br />
                          <span className="text-xs text-[var(--muted-foreground)]">
                            {row.barangay.code} · {row.period}
                          </span>
                        </th>
                        <td className="tabular-nums">{row.male.toLocaleString()}</td>
                        <td className="tabular-nums">{row.female.toLocaleString()}</td>
                        <td>
                          <div className="min-w-40 max-w-sm break-words">
                            {row.sourceReference}
                            <br />
                            <span className="text-xs text-[var(--muted-foreground)]">
                              {originLabels[row.origin]} · {row.sourceFileName ?? 'No filename recorded'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <time dateTime={row.createdAt}>{timestamp(row.createdAt)}</time>
                          <details className="mt-1.5 text-xs">
                            <summary className="cursor-pointer font-medium text-[var(--primary)]">
                              Record provenance
                            </summary>
                            <dl className="mt-2 max-w-sm break-all space-y-1.5 text-[var(--muted-foreground)]">
                              <div>
                                <dt className="font-semibold text-[var(--foreground)]">Record ID</dt>
                                <dd>{row.id}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold text-[var(--foreground)]">Batch ID</dt>
                                <dd>{row.batchId || 'Not recorded'}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold text-[var(--foreground)]">Creator reference</dt>
                                <dd>{row.creatorId}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold text-[var(--foreground)]">Stored update timestamp</dt>
                                <dd>{timestamp(row.updatedAt)}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold text-[var(--foreground)]">Creation audit</dt>
                                <dd>
                                  {row.creationAudit ? (
                                    <>
                                      {row.creationAudit.id}
                                      <br />
                                      Actor: {row.creationAudit.userId ?? 'Not available'}
                                      <br />
                                      {timestamp(row.creationAudit.createdAt)}
                                    </>
                                  ) : (
                                    'No creation audit available'
                                  )}
                                </dd>
                              </div>
                            </dl>
                            <p className="mt-2 text-[var(--muted-foreground)]">
                              This view shows creation evidence; correction versions are not available.
                            </p>
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="analytics-table">
                  <caption className="sr-only">Persisted file-backed import activity in current scope</caption>
                  <thead>
                    <tr>
                      {['Batch / files', 'Status', 'Matching records', 'Matching timestamps', 'Provenance'].map((title) => (
                        <th scope="col" key={title}>
                          {title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(tableData.rows as ImportRow[]).map((row) => (
                      <tr key={row.batchId}>
                        <th scope="row">
                          <div className="max-w-sm break-all">
                            {row.batchId}
                            {row.provenance.map((p, i) => (
                              <p key={i} className="text-xs text-[var(--muted-foreground)]">
                                {p.sourceFileName}
                              </p>
                            ))}
                          </div>
                        </th>
                        <td>{row.status}</td>
                        <td className="tabular-nums">{row.visibleRecords}</td>
                        <td className="text-xs">
                          First: <time dateTime={row.firstCreatedAt}>{timestamp(row.firstCreatedAt)}</time>
                          <br />
                          Last: <time dateTime={row.lastCreatedAt}>{timestamp(row.lastCreatedAt)}</time>
                        </td>
                        <td>
                          <details className="mb-2 text-xs">
                            <summary className="cursor-pointer font-medium text-[var(--primary)]">
                              Creator references
                            </summary>
                            {row.provenance.map((p, i) => (
                              <p className="break-all mt-1" key={i}>
                                {p.creatorId}
                              </p>
                            ))}
                          </details>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setBatchId(row.batchId);
                              setMode('records');
                              setPage(1);
                            }}
                          >
                            View batch records
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {!tableData.rows.length && (
                <div className="p-4">
                  <EmptyState
                    className="border-0 py-10"
                    title={selectedSeries ? 'No records match these filters' : 'No records yet'}
                    description={
                      selectedSeries
                        ? 'No persisted records match these filters. Missing records are not zero counts.'
                        : context?.length === 0
                          ? 'No data yet. Create a source series to begin. Missing records are not zero counts.'
                          : 'Select a source series to review its records. Missing records are not zero counts.'
                    }
                    action={
                      context?.length === 0 ? (
                        <Link className="analytics-text-link text-sm" to="/data-encoding">
                          Go to Data Encoding
                        </Link>
                      ) : undefined
                    }
                  />
                </div>
              )}
            </div>

            {data && (
              <nav className="flex flex-wrap items-center justify-between gap-3 pt-1" aria-label="Record pagination">
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    disabled={page <= 1}
                    className="min-h-[40px] rounded-lg"
                    onClick={() => setPage((n) => n - 1)}
                  >
                    Previous page
                  </Button>
                  <Button
                    variant="outline"
                    disabled={page >= data.pagination.totalPages}
                    className="min-h-[40px] rounded-lg"
                    onClick={() => setPage((n) => n + 1)}
                  >
                    Next page
                  </Button>
                </div>
                <span className="text-sm text-[var(--muted-foreground)]">
                  Page {page} of {Math.max(1, data.pagination.totalPages)}
                </span>
              </nav>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
