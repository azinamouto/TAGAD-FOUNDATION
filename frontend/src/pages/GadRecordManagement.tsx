import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useAuth } from '../modules/auth/AuthContext';

type Series = { id: string; code: string; name: string; sourceReference: string; owningOfficeId: string };
type Barangay = { id: string; code: string; name: string };
type RecordRow = { id: string; barangay: Barangay; period: string; male: number; female: number; sourceReference: string;
  sourceFileName: string | null; origin: string; batchId: string; creatorId: string; createdAt: string; updatedAt: string;
  creationAudit: { id: string; userId: string | null; createdAt: string } | null };
type ImportRow = { batchId: string; status: string; visibleRecords: number; firstCreatedAt: string; lastCreatedAt: string;
  provenance: { sourceFileName: string; creatorId: string }[] };
type Result = { rows: RecordRow[] | ImportRow[]; availableBarangays: Barangay[]; pagination: { page: number; total: number; totalPages: number } };
const fieldStyle = 'w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm';
const originLabels: Record<string, string> = { manual: 'Manual / no file recorded', csv: 'CSV filename recorded', xlsx: 'XLSX filename recorded', other: 'Other filename recorded' };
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
  const selectedSeries = context?.find(series => series.id === seriesId);
  const tableData = data ?? (context && !selectedSeries ? { rows: [], availableBarangays: [], pagination: { page: 1, total: 0, totalPages: 0 } } : null);
  useEffect(() => {
    const controller = new AbortController(); setContext(null); setContextError('');
    api.get('/provisional-gad/context', { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) setContext(r.data.data.series);
    }).catch(e => { if (!controller.signal.aborted) setContextError(errorMessage(e)); });
    return () => controller.abort();
  }, [user?.id, contextRefresh]);
  useEffect(() => {
    if (!selectedSeries || !validPeriod) return;
    const controller = new AbortController();
    api.get('/provisional-gad/' + mode, { signal: controller.signal, params: {
      seriesId, ...(cluster === null ? {} : { barangayIds: cluster }), ...(search ? { search } : {}), ...(period ? { period } : {}), ...(barangayId ? { barangayId } : {}), ...(origin ? { origin } : {}), ...(batchId ? { batchId } : {}), page, limit: 20,
    } }).then(r => { if (!controller.signal.aborted) {
      setResponse({ key, data: r.data.data }); setOptions({ seriesId, rows: r.data.data.availableBarangays });
    } }).catch(e => { if (!controller.signal.aborted) {
      setResponse({ key, error: errorMessage(e) });
      if (e.response?.status === 403) setOptions({ seriesId, rows: [] });
    } });
    return () => controller.abort();
  }, [key, selectedSeries, validPeriod]);
  useEffect(() => {
    const reload = () => setRefresh(n => n + 1);
    window.addEventListener('focus', reload); window.addEventListener('gad-statistics-saved', reload);
    return () => { window.removeEventListener('focus', reload); window.removeEventListener('gad-statistics-saved', reload); };
  }, []);
  function filter(action: () => void) { action(); setPage(1); setBatchId(''); }
  return <div className="analytics-dashboard management-page min-w-0">
    <header className="dashboard-intro"><div><p className="dashboard-eyebrow">GAD INTERNAL WORKSPACE</p><h1>Record management</h1>
      <p className="mt-2 text-muted-foreground">Find recorded counts, source documents, and import batches within your account access.</p>
      <div className="mt-3 flex flex-wrap gap-4"><Link className="analytics-text-link" to="/data-encoding">Enter or import counts</Link><Link className="analytics-text-link" to="/dashboard">View dashboard</Link></div>
    </div></header>
    <p className="rounded border p-4">Records are read-only. Corrections require approved roles, source ownership, and review rules. Existing counts are retained.</p>
    {contextError && <p role="alert">{contextError} <Button onClick={() => setContextRefresh(n => n + 1)}>Retry source series</Button></p>}
    {!context && !contextError && <p role="status">Loading source series…</p>}
    {context && <section className="analytics-panel space-y-4" aria-label="Record filters">
      <div className="grid gap-4 md:grid-cols-2">
        <label>Data source<select className={fieldStyle} value={seriesId} onChange={e => filter(() => { setSeriesId(e.target.value); setBarangayId(''); setCluster(null); })}>
          <option value="">Select a data source</option>{context.map(series => <option key={series.id} value={series.id}>{series.code} — {series.name}</option>)}
        </select></label>
        <label>Reporting period<Input placeholder="All periods, or YYYY / YYYY-Q1 / YYYY-MM" value={period} onChange={e => filter(() => setPeriod(e.target.value))} /></label>
        <label>Barangay<select className={fieldStyle} value={barangayId} onChange={e => filter(() => setBarangayId(e.target.value))}>
          <option value="">All authorized barangays</option>{(options?.seriesId === seriesId ? options.rows : []).map(b => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
        </select></label>
        <label>Entry method<select className={fieldStyle} value={origin} onChange={e => filter(() => setOrigin(e.target.value))}>
          <option value="">All recorded origins</option>{Object.entries(originLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); filter(() => setSearch(searchDraft.trim())); }}>
        <label className="min-w-0 flex-1">Search records<Input type="search" maxLength={200} value={searchDraft} onChange={e => setSearchDraft(e.target.value)} placeholder="Barangay name/code, source reference or filename" /></label>
        <Button type="submit">Search</Button>
        {search && <Button type="button" variant="outline" onClick={() => filter(() => { setSearch(''); setSearchDraft(''); })}>Clear search</Button>}
      </form>
      {(period || barangayId || origin || search || cluster !== null || batchId) && <Button variant="outline" onClick={() => { setPeriod(''); setBarangayId(''); setOrigin(''); setSearch(''); setSearchDraft(''); setCluster(null); setBatchId(''); setPage(1); }}>Clear filters</Button>}
      {search && <p>Applied search: {search}</p>}
      {!validPeriod && <p role="alert">Use YYYY, YYYY-Q1 to Q4, or YYYY-MM. Leave blank for all periods.</p>}
      <p className="text-sm text-muted-foreground">Periods are matched exactly; records across periods are listed separately, never summed. Origin is based on the stored filename; no filename does not prove a legacy record was entered manually.</p>
      {selectedSeries && <p className="break-words">Source document: {selectedSeries.sourceReference}<br />Owning office reference: {selectedSeries.owningOfficeId}</p>}
      {context.length === 0 && <p>No source series are available in your office scope.</p>}
    </section>}
    <section className="analytics-panel min-w-0 space-y-4" aria-label="Managed GAD records">
      <div className="flex flex-wrap gap-3">
        <Button variant={mode === 'records' ? 'default' : 'outline'} aria-pressed={mode === 'records'} onClick={() => filter(() => setMode('records'))}>Records</Button>
        <Button variant={mode === 'imports' ? 'default' : 'outline'} aria-pressed={mode === 'imports'} onClick={() => filter(() => setMode('imports'))}>Import history</Button>
        <Button variant="outline" disabled={!selectedSeries || !validPeriod} onClick={() => setRefresh(n => n + 1)}>Refresh records</Button>
      </div>
      {cluster !== null && <p>Limited to the barangay selection opened from statistics. <Button variant="outline" onClick={() => { setCluster(null); setPage(1); }}>Show all authorized barangays</Button></p>}
      {batchId && <p className="break-all">Batch: {batchId} <Button variant="outline" onClick={() => { setBatchId(''); setPage(1); }}>Clear batch filter</Button></p>}
      {mode === 'imports' && <p>Only file-backed persisted activity is available. Failed, cancelled and preview-only attempts were not stored. Record counts and timestamps reflect only rows matching your filters and access; they may represent part of a batch.</p>}
      {!selectedSeries && <p>Select a source series to review its records.</p>}
      {selectedSeries && validPeriod && !current && <p role="status">Loading {mode === 'records' ? 'records' : 'import history'}…</p>}
      {current?.error && <p role="alert">{current.error} <Button onClick={() => setRefresh(n => n + 1)}>Retry records</Button></p>}
      {tableData && <>
        {data && <p role="status">{data.pagination.total} {mode === 'records' ? 'record(s)' : 'persisted batch(es)'} match the current filters.</p>}
        {!tableData.rows.length && <p>{selectedSeries ? 'No persisted records match these filters.' : context?.length === 0 ? 'No data yet. Create a source series to begin.' : 'Select a source series to load records.'} Missing records are not zero counts.</p>}<div className="max-w-full overflow-x-auto rounded border" role="region" aria-label={mode === 'records' ? 'Record table' : 'Import history table'} tabIndex={0}>
          {mode === 'records' ? <table className="analytics-table record-table"><caption className="sr-only">Persisted GAD counts and creation evidence</caption>
            <thead><tr>{['Barangay / period', 'Male', 'Female', 'Total', 'Source and origin', 'Saved on / details'].map(title => <th className="p-3" scope="col" key={title}>{title}</th>)}</tr></thead>
            <tbody>{(tableData.rows as RecordRow[]).map(row => <tr className="border-t align-top" key={row.id}>
              <th scope="row" className="p-3 font-medium">{row.barangay.name}<br />{row.barangay.code}<br />{row.period}</th>
              <td className="p-3 tabular-nums">{row.male.toLocaleString()}</td><td className="p-3 tabular-nums">{row.female.toLocaleString()}</td><td className="p-3 tabular-nums font-medium">{(row.male + row.female).toLocaleString()}</td>
              <td className="p-3"><div className="min-w-40 max-w-sm break-words">{row.sourceReference}<br />{originLabels[row.origin]}<br />{row.sourceFileName ?? 'No filename recorded'}</div></td>
              <td className="p-3"><time dateTime={row.createdAt}>{timestamp(row.createdAt)}</time><details><summary className="cursor-pointer">Source and record details</summary><dl className="mt-2 max-w-sm break-all space-y-2">
                <div><dt>Record ID</dt><dd>{row.id}</dd></div><div><dt>Batch ID</dt><dd>{row.batchId || 'Not recorded'}</dd></div>
                <div><dt>Creator reference</dt><dd>{row.creatorId}</dd></div><div><dt>Stored update timestamp</dt><dd>{timestamp(row.updatedAt)}</dd></div>
                <div><dt>Creation audit</dt><dd>{row.creationAudit ? <>{row.creationAudit.id}<br />Actor: {row.creationAudit.userId ?? 'Not available'}<br />{timestamp(row.creationAudit.createdAt)}</> : 'No creation audit available'}</dd></div>
              </dl><p className="mt-2 text-muted-foreground">This view shows creation evidence; correction versions are not available.</p></details></td>
            </tr>)}</tbody></table> : <table className="analytics-table record-table"><caption className="sr-only">Persisted file-backed import activity in current scope</caption>
            <thead><tr>{['Batch / files', 'Status', 'Matching records', 'Matching timestamps', 'Provenance'].map(title => <th className="p-3" scope="col" key={title}>{title}</th>)}</tr></thead>
            <tbody>{(tableData.rows as ImportRow[]).map(row => <tr className="border-t align-top" key={row.batchId}>
              <th scope="row" className="p-3 font-medium"><div className="max-w-sm break-all">{row.provenance.map((p, i) => <p key={i}>{p.sourceFileName}</p>)}<span className="text-sm font-normal text-muted-foreground">Batch: {row.batchId}</span></div></th>
              <td className="p-3">{row.status}</td><td className="p-3">{row.visibleRecords}</td>
              <td className="p-3">First: <time dateTime={row.firstCreatedAt}>{timestamp(row.firstCreatedAt)}</time><br />Last: <time dateTime={row.lastCreatedAt}>{timestamp(row.lastCreatedAt)}</time></td>
              <td className="p-3"><details><summary className="cursor-pointer">Creator references</summary>{row.provenance.map((p, i) => <p className="break-all" key={i}>{p.creatorId}</p>)}</details>
                <Button variant="outline" onClick={() => { setBatchId(row.batchId); setMode('records'); setPage(1); }}>View batch records</Button></td>
            </tr>)}</tbody></table>}
        </div>
        {data && <nav className="management-pagination" aria-label="Record pagination">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Previous page</Button>
          <span aria-live="polite">Page {page} of {Math.max(1, data.pagination.totalPages)} - {data.pagination.total ? `${(page - 1) * 20 + 1}-${Math.min(page * 20, data.pagination.total)} of ${data.pagination.total}` : '0 results'}</span>
          <Button variant="outline" disabled={page >= data.pagination.totalPages} onClick={() => setPage(n => n + 1)}>Next page</Button>
        </nav>}
      </>}
    </section>
  </div>;
}
