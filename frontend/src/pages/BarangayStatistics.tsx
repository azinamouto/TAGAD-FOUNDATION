import React, { useEffect, useState, useId } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import api from '../api/axios';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../modules/auth/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import { BarangaySelection, type BarangayOption } from '../components/BarangaySelection';
import { EmptyStatistics } from '../components/EmptyStatistics';

type Row = { barangay_code: string; period: string; male: string | number; female: string | number; source_reference: string };
type Reference = { barangayId: string; isSynthetic: boolean; barangay: { code: string; name: string } };
type Series = { id: string; code: string; name: string; sourceReference: string; owningOfficeId?: string };
type Preview = { rows: Row[]; sourceFileName: string | null; confirmationToken: string | null; results: { rowNumber: number; input: Row; row?: Row; errors: string[] }[] };
type Statistics = { scope?: { barangayId: string | null }; coverage?: { recorded: number; recordedEligible: number; eligible: number; inactiveRecorded: number }; period: string; rows: { barangayId: string; name: string; isSynthetic: boolean; eligible: boolean; male: number | null; female: number | null; total: number | null; sourceReference: string | null }[]; totals: { male: number; female: number; total: number } | null; missing: number };
const errorMessage = (e: any) => e.response?.data?.error?.message || 'Request failed. Check your connection and retry.';
const fieldStyle = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm';
const display = (value: number | null | undefined) => value == null ? 'No data' : value.toLocaleString();

export default function BarangayStatistics({ dashboard = false, encoding = false, report = false }: { dashboard?: boolean; encoding?: boolean; report?: boolean }) {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const selectionKey = 'gad-selection:' + user?.id;
  const periodListId = useId();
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
  const [preview, setPreview] = useState<Preview | null>(null);
  const [barangayIds, setBarangayIds] = useState<string[] | null>(() => {
    try {
      const value = searchParams.has('barangayIds') ? JSON.parse(searchParams.get('barangayIds')!) : savedSelection().barangayIds;
      return Array.isArray(value) && value.every(id => typeof id === 'string') ? value : null;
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
    setSeriesId(id => data.data.series.some((s: Series) => s.id === id) ? id : '');
  }
  useEffect(() => { loadContext().catch(e => setError(errorMessage(e))); }, []);
  useEffect(() => {
    setResult(null); setStatsError('');
    if (encoding || !seriesId || !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period)) { setStatsLoading(false); return; }
    const controller = new AbortController();
    setStatsLoading(true);
    api.get('/provisional-gad/statistics', { params: { seriesId, period, ...barangayParams }, signal: controller.signal })
      .then(r => { if (!controller.signal.aborted) {
        setResult({ key: requestKey, data: r.data.data });
        setAvailable({ key: datasetKey, options: r.data.data.availableBarangays ?? r.data.data.rows });
      } })
      .catch(e => { if (!controller.signal.aborted) {
        setStatsError(errorMessage(e));
        if (e.response?.status === 403) setAvailable({ key: datasetKey, options: [] });
      } })
      .finally(() => { if (!controller.signal.aborted) setStatsLoading(false); });
    return () => controller.abort();
  }, [requestKey, refresh, encoding]);
  useEffect(() => {
    try { sessionStorage.setItem(selectionKey, JSON.stringify({ seriesId, period, barangayIds })); } catch { /* Selection persistence is optional. */ }
  }, [selectionKey, seriesId, period, barangayIds]);
  useEffect(() => {
    const refreshStats = () => setRefresh(n => n + 1);
    window.addEventListener('gad-statistics-saved', refreshStats);
    window.addEventListener('focus', refreshStats);
    return () => { window.removeEventListener('gad-statistics-saved', refreshStats); window.removeEventListener('focus', refreshStats); };
  }, []);
  useEffect(() => {
    setPeriods([]); setPeriodsError('');
    if (!seriesId) return;
    const controller = new AbortController();
    api.get('/provisional-gad/periods', { params: { seriesId }, signal: controller.signal })
      .then(r => { if (!controller.signal.aborted) setPeriods(r.data.data); })
      .catch(e => { if (!controller.signal.aborted) setPeriodsError(errorMessage(e)); });
    return () => controller.abort();
  }, [seriesId, refresh]);
  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  function edit(key: keyof Row, value: string) { setForm(f => ({ ...f, [key]: value })); setPreview(null); setNotice(''); }
  async function manualPreview(e: React.FormEvent) {
    e.preventDefault(); setPreview(null);
    await run(async () => { const r = await api.post('/provisional-gad/preview', { seriesId, rows: [form] }); setPreview(r.data.data); });
  }
  async function upload(file?: File) {
    setPreview(null);
    if (!file) return;
    await run(async () => {
      const data = new FormData(); data.append('seriesId', seriesId); data.append('file', file);
      const r = await api.post('/provisional-gad/preview', data);
      setPreview(r.data.data);
    });
  }
  async function commit() {
    if (!preview?.confirmationToken) return;
    await run(async () => {
      const r = await api.post('/provisional-gad/commit', { seriesId, ...preview, confirmed: true });
      const savedPeriods = [...new Set(preview.rows.map(row => row.period))];
      if (savedPeriods.length === 1) { setPeriod(savedPeriods[0]); setBarangayIds(null); }
      setSavedBatch({ seriesId, batchId: r.data.data.batchId });
      setForm({ barangay_code: '', period: '', male: '', female: '', source_reference: '' });
      setPreview(null); setNotice('Saved ' + r.data.data.inserted + ' provisional record(s).');
      window.dispatchEvent(new Event('gad-statistics-saved')); setFileKey(n => n + 1);
    });
  }
  const total = [form.male, form.female].every(v => /^\d+$/.test(String(v)) && Number(v) <= 2147483647) ? Number(form.male) + Number(form.female) : null;
  const selectedSeries = context?.series.find(series => series.id === seriesId);
  const selectionQuery = new URLSearchParams({ seriesId, period, ...(barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }) }).toString();
  const recordsLink = (barangayId?: string) => '/barangay-statistics/records?' + new URLSearchParams({ seriesId, ...(period ? { period } : {}), ...(barangayId ? { barangayId } : barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }) });
  return <div className={'analytics-dashboard provisional-statistics min-w-0' + (report ? ' gad-print-report' : '')}>
    <header className="dashboard-intro"><div><p className="dashboard-eyebrow">GAD INTERNAL WORKSPACE</p><h1>{dashboard ? 'Dashboard' : encoding ? 'Data Encoding' : report ? 'GAD-SDD Reports' : 'Barangay Statistics'}</h1>
      <p className="mt-2 text-muted-foreground">Provisional male/female counts from identified sources. These are not official population totals or approved LGU statistics. These counts are separate from the beneficiary registry and do not establish program participation.</p></div></header>
    {error && <div role="alert" className="rounded border border-destructive p-3">{error} {!context && <Button onClick={() => run(loadContext)}>Retry</Button>}</div>}
    {notice && <div role="status" className="rounded border p-3">{notice} {savedBatch && <Link className="analytics-text-link" to={'/barangay-statistics/records?' + new URLSearchParams(savedBatch)}>View saved batch records</Link>}</div>}
    {!context && !error && <p role="status">Loading source series and references…</p>}
    {context && <>
      <Card className="gad-report-controls"><CardContent className="pt-6 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1">Source series<select aria-label="Source series" className={fieldStyle} value={seriesId} disabled={busy} onChange={e => { setSeriesId(e.target.value); setBarangayIds(null); setPreview(null); setNotice(''); }}>
            <option value="">Select one source series</option>{context.series.map(s => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
          </select></label>
          <label className="space-y-1">Statistics reporting period<Input aria-label="Statistics reporting period" list={periodListId} placeholder="YYYY, YYYY-Q1, or YYYY-MM" value={period} disabled={busy} onChange={e => { setPeriod(e.target.value); setBarangayIds(null); }} /><datalist id={periodListId}>{periods.map(p => <option key={p} value={p} />)}</datalist></label>
        </div>
        <p className="text-sm text-muted-foreground">Choose a recorded period or enter an exact period to check for missing data.</p>
        {periodsError && <p role="alert">Could not load recorded periods. <Button variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry periods</Button></p>}
        <p className="text-sm text-muted-foreground">Only one source series and one exact reporting period are shown at a time. Annual, quarterly and monthly labels are kept separate.</p>
        {period && !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period) && <p role="alert">Use YYYY, YYYY-Q1 to Q4, or YYYY-MM for the reporting period.</p>}
        {selectedSeries && <section className="source-metadata" aria-label="Selected source metadata"><dl>
          <div><dt>Source reference</dt><dd>{selectedSeries.sourceReference || 'Not supplied'}</dd></div>
          <div><dt>Owning office reference</dt><dd>{selectedSeries.owningOfficeId || 'Not supplied'}</dd></div>
          <div><dt>Verification status</dt><dd>Provisional; not approved LGU statistics.</dd></div>
          <div><dt>Reporting scope</dt><dd>One source series and exact period, within your account access. Last update time is not supplied.</dd></div>
        </dl></section>}
        {context.series.length === 0 && <p role="status">No source series are available in your office scope.</p>}
        {encoding && context.canWrite && <details><summary className="cursor-pointer font-medium">Create a source series</summary>
          <form className="grid gap-3 mt-3" onSubmit={e => { e.preventDefault(); run(async () => {
            const r = await api.post('/provisional-gad/series', seriesForm); await loadContext(); setSeriesId(r.data.data.id); setNotice('Source series created for your assigned office.');
          }); }}>
            <p className="text-sm text-muted-foreground">Describe what is counted. Ownership is fixed to your current assigned office when the series is created.</p>
            <label>Stable series code<Input required pattern="[A-Z0-9][A-Z0-9_-]{1,79}" maxLength={80} value={seriesForm.code} onChange={e => setSeriesForm({ ...seriesForm, code: e.target.value })} /></label>
            <label>Series name<Input required maxLength={200} value={seriesForm.name} onChange={e => setSeriesForm({ ...seriesForm, name: e.target.value })} /></label>
            <label>Series source/reference<Input required maxLength={1000} value={seriesForm.sourceReference} onChange={e => setSeriesForm({ ...seriesForm, sourceReference: e.target.value })} /></label>
            <Button disabled={busy} type="submit">Create series</Button>
          </form></details>}
      </CardContent></Card>
      {context.references.length === 0 && <p role="status" className="rounded border p-4">No eligible barangay roster references are available in your scope. Entry is unavailable until a custodian supplies roster evidence. Seed records and map verification do not establish approval.</p>}
      {context.references.some(r => r.isSynthetic) && <p role="status" className="rounded border p-4">Synthetic test fixtures only — these references are not official LGU barangays.</p>}
      {!encoding && <section className="analytics-panel space-y-4" aria-label="Persisted barangay statistics">
        {available?.key === datasetKey && <div className="gad-report-controls"><BarangaySelection key={datasetKey} options={available.options} value={barangayIds} disabled={busy} onChange={setBarangayIds} /></div>}
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{dashboard ? 'Canonical GAD-SDD counts' : 'Persisted barangay statistics'}</h2>
        <div className="flex flex-wrap gap-3 gad-report-controls">
          <Link className="analytics-text-link" to={recordsLink(barangayIds?.length === 1 ? barangayIds[0] : undefined)}>Record management</Link>
          {context.canWrite && <Link className="analytics-text-link" to={'/data-encoding?' + selectionQuery}>Enter or import counts</Link>}
          <Link className="analytics-text-link" to={(report ? '/barangay-statistics?' : '/reports?') + selectionQuery}>{report ? 'View statistics' : 'Open report'}</Link>
          {dashboard && <Link className="analytics-text-link" to={'/barangay-statistics?' + selectionQuery}>View barangay statistics</Link>}
          {report && <Button variant="outline" disabled={!stats || statsLoading || busy} onClick={() => window.print()}>Print report</Button>}
          <Button variant="outline" disabled={!stats || statsLoading || busy} onClick={() => run(async () => {
            try {
              const r = await api.get('/provisional-gad/export', { params: { seriesId, period, ...barangayParams, format: 'csv' }, responseType: 'blob' });
              const url = URL.createObjectURL(r.data); const a = document.createElement('a');
              a.href = url; a.download = `gad-provisional-${(selectedSeries?.code || 'series').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}-${period}.csv`;
              document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch (e: any) {
              if (e.response?.data instanceof Blob) {
                try { e.response.data = JSON.parse(await e.response.data.text()); } catch { /* Preserve fallback error. */ }
              }
              throw e;
            }
          })}>Export CSV</Button>
        </div></div>
        {!seriesId || !period ? <p>Select a source series and reporting period to view records.</p> : null}
        {statsLoading && <p role="status">Loading persisted statistics…</p>}
        {statsError && <p role="alert">{statsError} <Button variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry statistics</Button></p>}
        {!stats && !statsLoading && !statsError && (!seriesId || !period) && <EmptyStatistics dashboard={dashboard} noSources={context.series.length === 0} />}
        {stats && <>
          <section className="space-y-2" aria-label="Report scope">
            <h3 className="font-semibold">{barangayIds === null ? 'Municipal overview within authorized scope' : barangayIds.length === 1 ? 'Individual barangay statistics' : 'Selected barangay comparison'}</h3>
            <p>Source: {selectedSeries?.code}: {selectedSeries?.name}. Reference: {selectedSeries?.sourceReference}</p>
            <p>Reporting period: {stats.period}. Selection: {barangayIds === null ? 'All available authorized barangays' : stats.rows.map(row => row.name).join(', ') || 'None'}.</p>
            <p>Provisional working report for Talibon. Counts cover recorded rows in your access scope and are not official municipal population totals.</p>
          </section>
          {barangayIds?.length === 0 ? <p role="status">No barangays selected. Select one or more barangays to view counts. The export contains an empty summary only.</p> : stats.totals === null && <p role="status">No recorded counts for this source and period. Missing values are not zero.</p>}
          <div className="stat-breakdown" aria-label="Canonical summary">{(['male', 'female', 'total'] as const).map(k => <div className="min-w-24 rounded-lg border bg-card p-4" key={k}><p className="capitalize">{k}</p><p className="text-2xl font-semibold tabular-nums">{display(stats.totals?.[k] ?? (dashboard ? 0 : null))}</p>{stats.totals === null && <p>No recorded data</p>}</div>)}</div>
          <p>{stats.coverage?.recordedEligible ?? stats.rows.filter(r => r.eligible && r.total !== null).length} of {stats.coverage?.eligible ?? stats.rows.filter(r => r.eligible).length} selected eligible barangays recorded within your authorized {stats.scope?.barangayId ? 'barangay' : 'office'} scope.</p>
          {stats.totals && <p>Recorded distribution: male {stats.totals.total ? (stats.totals.male / stats.totals.total * 100).toFixed(1) + '%' : 'not applicable (zero total)'}; female {stats.totals.total ? (stats.totals.female / stats.totals.total * 100).toFixed(1) + '%' : 'not applicable (zero total)'}. Percentages describe recorded counts only.</p>}
          <p>{stats.missing} eligible barangay(s) have no record for this selection. Totals cover recorded rows only.</p>
          {stats.missing > 0 && <p role="status">Incomplete coverage: these totals do not represent all barangays in Talibon.</p>}
          {!!stats.coverage?.inactiveRecorded && <p>{stats.coverage.inactiveRecorded} recorded barangay(s) have inactive references and remain included in totals.</p>}
          <p className="text-sm text-muted-foreground">Coverage describes available roster evidence in your scope; it does not certify a complete municipality-wide roster or population estimate.</p>
          {stats.rows.some(r => r.total !== null) && <div className="overflow-hidden gad-report-chart" aria-label="Male and female comparison chart" role="img" style={{ width: '100%', height: Math.max(250, stats.rows.filter(r => r.total !== null).length * 45) }}>
            <ResponsiveContainer><BarChart layout="vertical" data={stats.rows.filter(r => r.total !== null)}><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={110} /><Tooltip /><Legend /><Bar dataKey="male" name="Male" fill="var(--chart-1)" isAnimationActive={false} /><Bar dataKey="female" name="Female" fill="var(--chart-2)" isAnimationActive={false} /></BarChart></ResponsiveContainer>
          </div>}
          {!stats.rows.some(r => r.total !== null) && <section className="analytics-empty gad-report-chart min-h-48" aria-label="Male and female comparison chart">No recorded data for this selection. Missing observations are not zero counts.</section>}
          <div className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}><table className="analytics-table"><caption className="text-left mb-2">Counts for {stats.period}; missing values remain “No data”.</caption><thead><tr>{['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map(c => <th scope="col" className={c === 'Barangay' || c === 'Source/reference' ? undefined : 'numeric'} key={c}>{c}</th>)}</tr></thead><tbody>
            {stats.rows.map(r => <tr key={r.barangayId} className="border-t"><th scope="row">{r.isSynthetic ? '[Synthetic] ' : ''}<Link className="analytics-text-link" to={recordsLink(r.barangayId)}>{r.name}</Link>{!r.eligible && ' (reference inactive)'}</th><td className="numeric">{display(r.male)}</td><td className="numeric">{display(r.female)}</td><td className="numeric">{display(r.total)}</td><td className="max-w-xs break-words">{r.sourceReference ?? 'No data'}</td></tr>)}
            {!stats.rows.length && <tr><td colSpan={5}>No data yet for this selection. No barangay observations have been recorded.</td></tr>}
          </tbody></table></div>
        </>}
      </section>}
      {encoding && !context.canWrite && <p role="status">Your account has read-only access. <Link className="analytics-text-link" to="/barangay-statistics">View authorized statistics</Link></p>}
      {encoding && context.canWrite && <Card><CardContent className="pt-6 space-y-5">
        <h2 className="text-xl font-semibold">Encode counts</h2>
        <p>Choose or create a source series above. Every row requires a barangay code, exact reporting period, male count, female count, and source/reference. Use whole non-negative counts; enter 0 only when zero was recorded. Blank values are missing and cannot be saved.</p>
        <p>Preview first, resolve all validation errors, then confirm once. A source, period and barangay can have only one record. Duplicates and conflicting values are rejected; existing data is never replaced.</p>
        <Link className="analytics-text-link" to={recordsLink()}>Review existing records and conflicts</Link>
        <form onSubmit={manualPreview}>
          <fieldset disabled={busy || !seriesId || !context.references.length} className="grid gap-4 md:grid-cols-2">
            <label>Barangay<select aria-label="Barangay" className={fieldStyle} required value={form.barangay_code} onChange={e => edit('barangay_code', e.target.value)}><option value="">Select a reference</option>
              {context.references.map(r => <option key={r.barangayId} value={r.barangay.code}>{r.isSynthetic ? '[Synthetic] ' : ''}{r.barangay.name} ({r.barangay.code})</option>)}</select></label>
            <label>Entry reporting period<Input required placeholder="YYYY, YYYY-Q1, or YYYY-MM" pattern="\d{4}(-([Q][1-4]|0[1-9]|1[0-2]))?" value={form.period} onChange={e => edit('period', e.target.value)} /></label>
            <label>Male count<Input required inputMode="numeric" pattern="[0-9]+" value={form.male} onChange={e => edit('male', e.target.value)} /></label>
            <label>Female count<Input required inputMode="numeric" pattern="[0-9]+" value={form.female} onChange={e => edit('female', e.target.value)} /></label>
            <label className="md:col-span-2">Source/reference<Input required maxLength={1000} value={form.source_reference} onChange={e => edit('source_reference', e.target.value)} /></label>
            <p aria-live="polite">Calculated total: <strong>{display(total)}</strong></p><Button type="submit">Preview manual entry</Button>
          </fieldset>
        </form>
        <div className="border-t pt-4 space-y-3">
          <h3 className="font-semibold">Import CSV or Excel</h3>
          <p className="text-sm text-muted-foreground">Up to 1,000 rows and 2 MB. Use exact reference codes. XLSX must have one worksheet with plain values and the same columns as the CSV template.</p>
          {(['csv', 'xlsx'] as const).map(format => <Button key={format} variant="outline" disabled={busy} onClick={() => run(async () => {
            const r = await api.get('/provisional-gad/template', { params: { format }, responseType: 'blob' });
            const url = URL.createObjectURL(r.data); const a = document.createElement('a'); a.href = url; a.download = 'gad-barangay-template.' + format; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
          })}>Download {format.toUpperCase()} template</Button>)}
          <label className="block">Upload CSV or XLSX<input key={fileKey} type="file" className={fieldStyle} accept=".csv,.xlsx" disabled={busy || !seriesId || !context.references.length} onChange={e => upload(e.target.files?.[0])} /></label>
        </div>
        {busy && <p role="status">Processing…</p>}
        {preview && <section className="space-y-3" aria-label="Entry preview">
          <h3 className="font-semibold">Review before saving</h3><p>Source: {selectedSeries?.name}. {preview.results.filter(row => !row.errors.length).length} valid row(s); {preview.results.filter(row => row.errors.length).length} row(s) need attention.</p><p>No records have been saved. Existing coordinates will never be overwritten.</p>
          <div className="overflow-x-auto"><table className="w-full text-sm"><caption className="sr-only">Import or manual entry preview</caption>
            <thead><tr>{['Row', 'Barangay code', 'Period', 'Male', 'Female', 'Total', 'Source/reference', 'Validation'].map(c => <th className="text-left p-2" key={c}>{c}</th>)}</tr></thead>
            <tbody>{preview.results.map((result, i) => { const row = result.row ?? result.input; return <tr key={i} className={result.errors.length ? 'bg-destructive/10' : ''}>
              <td className="p-2">{result.rowNumber}</td><td>{String(row.barangay_code ?? '')}</td><td>{String(row.period ?? '')}</td><td>{String(row.male ?? '')}</td><td>{String(row.female ?? '')}</td>
              <td>{result.row ? display(Number(row.male) + Number(row.female)) : '—'}</td><td className="max-w-xs break-words">{String(row.source_reference ?? '')}</td><td>{result.errors.join(' ') || 'Valid'}</td></tr>; })}</tbody>
          </table></div>
          {!preview.confirmationToken && <p role="alert">Fix the highlighted rows and preview again. Nothing can be saved while errors remain.</p>}
          <Button disabled={busy || !preview.confirmationToken} onClick={commit}>Confirm and save {preview.results.length} record(s)</Button>
        </section>}
      </CardContent></Card>}

    </>}
  </div>;
}
