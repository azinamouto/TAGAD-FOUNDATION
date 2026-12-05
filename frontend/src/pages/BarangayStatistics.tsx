import React, { useEffect, useState, useId, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import api from '../api/axios';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../modules/auth/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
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
const encodingField = 'h-11 min-w-0';
const encodingSelect = `${fieldStyle} ${encodingField} focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 aria-invalid:border-destructive`;
const periodPattern = /^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/;
const periodExamples = 'Annual: 2026 · Quarterly: 2026-Q1 · Monthly: 2026-01';
const emptyEntry = { barangay_code: '', period: String(new Date().getFullYear()), male: '', female: '', source_reference: '' };
const emptySeries = { code: '', name: '', sourceReference: '' };
const validCount = (value: string) => /^\d+$/.test(value) && Number(value) <= 2147483647;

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
  const [context, setContext] = useState<{ series: Series[]; references: Reference[]; canWrite: boolean; canManageRoster?: boolean } | null>(null);
  const [barangaySearch, setBarangaySearch] = useState('');
  const [rosterEvidence, setRosterEvidence] = useState('');
  const [seriesId, setSeriesId] = useState<string>(() => searchParams.get('seriesId') ?? savedSelection().seriesId ?? '');
  const [period, setPeriod] = useState<string>(() => searchParams.get('period') ?? (encoding && searchParams.has('seriesId') ? '' : savedSelection().period ?? ''));
  const [form, setForm] = useState(() => ({ ...emptyEntry, period: encoding && seriesId && periodPattern.test(period) ? period : emptyEntry.period }));
  const [seriesForm, setSeriesForm] = useState(emptySeries);
  const [creatingSeries, setCreatingSeries] = useState(false);
  const [mode, setMode] = useState<'manual' | 'import'>('manual');
  const [file, setFile] = useState<File | null>(null);
  const [manualAttempted, setManualAttempted] = useState(false);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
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
  const selectedSeries = context?.series.find(series => series.id === seriesId);
  const canEnter = Boolean(context?.canWrite && selectedSeries && context.references.length);
  const manualErrors = {
    barangay_code: context?.references.some(reference => reference.barangay.code === form.barangay_code) ? '' : 'Select an eligible barangay.',
    period: periodPattern.test(form.period.trim()) ? '' : 'Enter a year, quarter, or month in the format shown.',
    male: validCount(form.male) ? '' : 'Enter a whole number from 0 to 2,147,483,647.',
    female: validCount(form.female) ? '' : 'Enter a whole number from 0 to 2,147,483,647.',
    source_reference: form.source_reference.trim() ? '' : 'Enter the document or record these counts came from.',
  };
  const total = !manualErrors.male && !manualErrors.female ? Number(form.male) + Number(form.female) : null;
  const badRows = preview?.results.filter(row => row.errors.length).length ?? 0;

  useEffect(() => { if (preview) previewHeading.current?.focus(); }, [preview]);
  useEffect(() => { if (encoding && (error || notice)) feedback.current?.focus(); }, [encoding, error, notice]);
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
  function clearPreview() { setPreview(null); setError(''); setNotice(''); }
  function fieldFeedback(key: keyof Row, hint?: string) {
    const invalid = manualAttempted && !!manualErrors[key];
    return { id: `encoding-${key}`, name: key, 'aria-invalid': invalid || undefined,
      'aria-describedby': [hint, invalid ? `encoding-${key}-error` : undefined].filter(Boolean).join(' ') || undefined };
  }
  function fieldError(key: keyof Row) {
    return manualAttempted && manualErrors[key] && <p id={`encoding-${key}-error`} className="text-sm text-destructive">{manualErrors[key]}</p>;
  }
  function selectSource(id: string, sourceReference = context?.series.find(s => s.id === id)?.sourceReference ?? '') {
    setSeriesId(id); setPeriod(''); setPeriods([]); setPeriodsError(''); setBarangayIds(null);
    setForm({ ...emptyEntry, source_reference: sourceReference }); setBarangaySearch(''); setManualAttempted(false); setFile(null); setFileKey(n => n + 1); setSavedBatch(null); clearPreview();
  }
  function edit(key: keyof Row, value: string) { setForm(form => ({ ...form, [key]: value })); clearPreview(); }
  async function manualPreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canEnter) return;
    clearPreview();
    const invalid = Object.entries(manualErrors).find(([, message]) => message);
    if (invalid) {
      setManualAttempted(true);
      const control = event.currentTarget.elements.namedItem(invalid[0]);
      if (control instanceof HTMLElement) requestAnimationFrame(() => control.focus());
      return;
    }
    setManualAttempted(false);
    await run(async () => { const r = await api.post('/provisional-gad/preview', { seriesId, rows: [form] }); setPreview(r.data.data); });
  }
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canEnter || !file) return;
    clearPreview();
    await run(async () => {
      const data = new FormData(); data.append('seriesId', seriesId); data.append('file', file);
      const r = await api.post('/provisional-gad/preview', data);
      setPreview(r.data.data);
    });
  }
  async function commit() {
    if (busy || !canEnter || !preview?.confirmationToken || badRows) return;
    await run(async () => {
      const r = await api.post('/provisional-gad/commit', { seriesId, ...preview, confirmed: true }).catch(error => {
        if ([400, 409, 422].includes(error.response?.status)) setPreview(null);
        throw error;
      });
      const savedPeriods = [...new Set(preview.rows.map(row => row.period))];
      if (savedPeriods.length === 1) { setPeriod(savedPeriods[0]); setBarangayIds(null); }
      setSavedBatch({ seriesId, batchId: r.data.data.batchId });
      if (mode === 'manual') setForm({ ...emptyEntry, period: savedPeriods[0] ?? emptyEntry.period, source_reference: form.source_reference });
      const inserted = r.data.data.inserted;
      setPreview(null); setNotice(`Saved ${inserted} provisional ${inserted === 1 ? 'record' : 'records'}.`);
      window.dispatchEvent(new Event('gad-statistics-saved')); setFile(null); setFileKey(n => n + 1);
    });
  }
  const selectionQuery = new URLSearchParams({ seriesId, period, ...(barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }) }).toString();
  const recordsLink = (barangayId?: string) => '/barangay-statistics/records?' + new URLSearchParams({ seriesId, ...(period ? { period } : {}), ...(barangayId ? { barangayId } : barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }) });
  return <div className={'analytics-dashboard provisional-statistics min-w-0' + (report ? ' gad-print-report' : '')}>
    <header className="dashboard-intro"><div><p className="dashboard-eyebrow">GAD INTERNAL WORKSPACE</p><h1>{dashboard ? 'Dashboard' : encoding ? 'Data Encoding' : report ? 'GAD-SDD Reports' : 'Barangay Statistics'}</h1>
      <p className="mt-2 text-muted-foreground">{encoding ? 'Enter male and female counts from your office records. Saved statistics remain provisional.' : 'Review male and female counts by source, period, and barangay. Counts remain provisional and are not official population totals or approved LGU statistics.'}</p></div></header>
    {error && <div role="alert" ref={encoding ? feedback : undefined} tabIndex={encoding ? -1 : undefined} className="rounded border border-destructive p-3">{error} {!context && <Button onClick={() => run(loadContext)}>Retry</Button>}</div>}
    {notice && <div role="status" ref={feedback} tabIndex={-1} className="rounded border border-primary/30 bg-primary/5 p-3">{notice} {savedBatch && <Link className="analytics-text-link" to={'/barangay-statistics/records?' + new URLSearchParams(savedBatch)}>View saved batch records</Link>}</div>}
    {!context && !error && <p role="status">Loading source series and references…</p>}
    {context && <>
      {!encoding && <Card className="gad-report-controls"><CardContent className="pt-6 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1">Data source<select aria-label="Data source" className={fieldStyle} value={seriesId} disabled={busy} onChange={e => { setSeriesId(e.target.value); setBarangayIds(null); setPreview(null); setNotice(''); }}>
            <option value="">Select a data source</option>{context.series.map(s => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
          </select></label>
          <label className="space-y-1">Reporting period<Input aria-label="Statistics reporting period" list={periodListId} placeholder="e.g. 2026 or 2026-Q1" value={period} disabled={busy || !seriesId} onChange={e => { setPeriod(e.target.value); setBarangayIds(null); }} /><datalist id={periodListId}>{periods.map(p => <option key={p} value={p} />)}</datalist></label>
        </div>
        <p className="text-sm text-muted-foreground">Choose a recorded period or enter a year (2026), quarter (2026-Q1), or month (2026-01). Periods are shown separately.</p>
        {periodsError && <p role="alert">Could not load recorded periods. <Button variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry periods</Button></p>}
        {period && !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period) && <p role="alert">Use YYYY, YYYY-Q1 to Q4, or YYYY-MM for the reporting period.</p>}
        {selectedSeries && <details><summary className="cursor-pointer text-primary">Source details and verification status</summary><section className="source-metadata" aria-label="Selected source metadata"><dl>
          <div><dt>Source reference</dt><dd>{selectedSeries.sourceReference || 'Not supplied'}</dd></div>
          <div><dt>Office reference</dt><dd>{selectedSeries.owningOfficeId || 'Not supplied'}</dd></div>
          <div><dt>Verification status</dt><dd>Provisional; not approved LGU statistics.</dd></div>
          <div><dt>Reporting scope</dt><dd>One source and exact period within your account access. Separate from the beneficiary registry; counts do not establish program participation. Last update time is not supplied.</dd></div>
        </dl></section></details>}
        {context.series.length === 0 && <p role="status">No source series are available in your office scope.</p>}
      </CardContent></Card>}
      {!encoding && context.references.length === 0 && <p role="status" className="rounded border p-4">No eligible barangay roster references are available in your scope. Entry is unavailable until a custodian supplies roster evidence. Seed records and map verification do not establish approval.</p>}
      {!encoding && context.references.some(r => r.isSynthetic) && <p role="status" className="rounded border p-4">Synthetic test fixtures only — these references are not official LGU barangays.</p>}
      {!encoding && <section className="analytics-panel space-y-4" aria-busy={statsLoading || busy} aria-label="Persisted barangay statistics">
        {available?.key === datasetKey && <div className="gad-report-controls"><BarangaySelection key={datasetKey} options={available.options} value={barangayIds} disabled={busy} onChange={setBarangayIds} /></div>}
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{dashboard ? 'Recorded GAD-SDD counts' : report ? 'Report preview' : 'Barangay comparison'}</h2>
        <div className="flex flex-wrap gap-3 gad-report-controls">
          <Link className="analytics-text-link" to={recordsLink(barangayIds?.length === 1 ? barangayIds[0] : undefined)}>Record management</Link>
          {context.canWrite && <Link className="analytics-text-link" to={'/data-encoding?' + selectionQuery}>Enter or import counts</Link>}
          <Link className="analytics-text-link" to={(report ? '/barangay-statistics?' : '/reports?') + selectionQuery}>{report ? 'View statistics' : 'Open report'}</Link>
          {dashboard && <Link className="analytics-text-link" to={'/barangay-statistics?' + selectionQuery}>View barangay statistics</Link>}
          {report && <Button variant="outline" disabled={!stats || statsLoading || busy} onClick={() => window.print()}>Print report</Button>}
          <Button variant={report ? "default" : "outline"} disabled={!stats || statsLoading || busy} onClick={() => run(async () => {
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
          <dl className="summary-metrics" aria-label="Recorded counts summary">{(['total', 'male', 'female'] as const).map(k => <div className={k === 'total' ? 'summary-total' : undefined} key={k}><dt>{k === 'total' ? 'Total recorded' : k === 'male' ? 'Male' : 'Female'}</dt><dd>{display(stats.totals?.[k])}</dd></div>)}</dl>
          <section className="report-scope space-y-2" aria-label="Report scope">
            <h3 className="font-semibold">{barangayIds === null ? 'Municipal overview within authorized scope' : barangayIds.length === 1 ? 'Individual barangay statistics' : 'Selected barangay comparison'}</h3>
            <p>Source: {selectedSeries?.code}: {selectedSeries?.name}. Reference: {selectedSeries?.sourceReference}</p>
            <p>Reporting period: {stats.period}. Selection: {barangayIds === null ? 'All available authorized barangays' : stats.rows.map(row => row.name).join(', ') || 'None'}.</p>
          </section>
          {barangayIds?.length === 0 ? <p role="status">No barangays selected. Select one or more barangays to view counts. The export contains an empty summary only.</p> : stats.totals === null && <p role="status">No recorded counts for this source and period. Missing values are not zero.</p>}
          <div className="coverage-summary">
            <p><strong>{stats.coverage?.recordedEligible ?? stats.rows.filter(r => r.eligible && r.total !== null).length} of {stats.coverage?.eligible ?? stats.rows.filter(r => r.eligible).length}</strong> eligible barangays recorded</p>
            <p><strong>{stats.missing}</strong> missing records</p>
            {stats.missing > 0 && <a className="analytics-text-link gad-report-detail-controls" href="#counts-table">Review missing barangays</a>}
          </div>
          {stats.missing > 0 && <p role="status">Incomplete coverage: totals cover recorded rows only and do not represent all barangays in Talibon.</p>}
          {stats.totals && <p className="text-muted-foreground">Recorded distribution: male {stats.totals.total ? (stats.totals.male / stats.totals.total * 100).toFixed(1) + '%' : 'not applicable (zero total)'}; female {stats.totals.total ? (stats.totals.female / stats.totals.total * 100).toFixed(1) + '%' : 'not applicable (zero total)'}. Missing records are not zero counts.</p>}
          {!!stats.coverage?.inactiveRecorded && <p>{stats.coverage.inactiveRecorded} recorded barangay(s) have inactive references and remain included in totals.</p>}
          <p className="text-sm text-muted-foreground">Coverage describes available roster evidence in your scope; it does not certify a complete municipality-wide roster or population estimate.</p>
          {stats.rows.some(r => r.total !== null) && <div className="overflow-hidden gad-report-chart" aria-label="Male and female comparison chart" role="img" style={{ width: '100%', height: Math.max(250, stats.rows.filter(r => r.total !== null).length * 45) }}>
            <ResponsiveContainer><BarChart layout="vertical" data={stats.rows.filter(r => r.total !== null)}><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={100} tick={{ fontSize: 12 }} tickFormatter={(name: string) => name.length > 15 ? name.slice(0, 14) + "..." : name} /><Tooltip formatter={(value) => Number(value).toLocaleString()} /><Legend /><Bar dataKey="male" name="Male" fill="var(--chart-1)" isAnimationActive={false} /><Bar dataKey="female" name="Female" fill="var(--chart-2)" isAnimationActive={false} /></BarChart></ResponsiveContainer>
          </div>}
          {!stats.rows.some(r => r.total !== null) && <section className="analytics-empty gad-report-chart" aria-label="Male and female comparison chart">No recorded data for this selection. Missing observations are not zero counts.</section>}
          <div id="counts-table" className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}><table className="analytics-table"><caption className="text-left mb-2">Counts for {stats.period}; missing values remain “No data”.</caption><thead><tr>{['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map(c => <th scope="col" className={c === 'Barangay' || c === 'Source/reference' ? undefined : 'numeric'} key={c}>{c}</th>)}</tr></thead><tbody>
            {stats.rows.map(r => <tr key={r.barangayId} className="border-t"><th scope="row">{r.isSynthetic ? '[Synthetic] ' : ''}<Link className="analytics-text-link" to={recordsLink(r.barangayId)}>{r.name}</Link>{!r.eligible && ' (reference inactive)'}</th><td className="numeric">{display(r.male)}</td><td className="numeric">{display(r.female)}</td><td className="numeric">{display(r.total)}</td><td className="max-w-xs break-words">{r.sourceReference ?? 'No data'}</td></tr>)}
            {!stats.rows.length && <tr><td colSpan={5}>No data yet for this selection. No barangay observations have been recorded.</td></tr>}
          </tbody></table></div>
        </>}
      </section>}
      {encoding && !context.canWrite && <p role="status">Your account has read-only access. <Link className="analytics-text-link" to="/barangay-statistics">View authorized statistics</Link></p>}
      {encoding && context.canWrite && <Card className="min-w-0"><CardContent className="min-w-0 space-y-5 pt-6">
        <h2 className="sr-only">Encode counts</h2>
        <Tabs value={mode} onValueChange={value => {
          if (busy || value === mode || (value !== 'manual' && value !== 'import')) return;
          setMode(value); setFile(null); clearPreview();
        }} className="gap-5">
          <TabsList aria-label="Entry mode" className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-11 sm:w-fit">
            <TabsTrigger value="manual" disabled={busy} className="px-2 data-active:text-primary sm:px-5">Manual Entry</TabsTrigger>
            <TabsTrigger value="import" disabled={busy} className="px-2 data-active:text-primary sm:px-5">CSV/Excel Import</TabsTrigger>
          </TabsList>
          <div className="space-y-3">
            {context.series.length ? <div className="grid gap-1 sm:max-w-lg">
              <label htmlFor="encoding-source" className="font-medium">Data source</label>
              <select id="encoding-source" className={encodingSelect} value={seriesId} disabled={busy} aria-describedby={!selectedSeries ? 'encoding-source-help' : undefined} onChange={event => selectSource(event.target.value)}>
                <option value="">Select a source series</option>{context.series.map(series => <option key={series.id} value={series.id}>{series.code} — {series.name}</option>)}
              </select>
              {!selectedSeries && <p id="encoding-source-help" className="text-muted-foreground">Choose the source for these counts.</p>}
            </div> : <p className="font-medium">No source series in your office. Create one to get started.</p>}
            <Button variant="outline" aria-expanded={creatingSeries} disabled={busy} onClick={() => setCreatingSeries(open => !open)}>{creatingSeries ? 'Hide source form' : 'Add source'}</Button>
            {creatingSeries && <form className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:max-w-lg" onSubmit={event => {
              event.preventDefault();
              if (busy) return;
              run(async () => {
                const response = await api.post('/provisional-gad/series', seriesForm);
                await loadContext(); selectSource(response.data.data.id, seriesForm.sourceReference); setSeriesForm(emptySeries); setCreatingSeries(false);
                setNotice('Source series created for your assigned office.');
              });
            }}>
              <fieldset disabled={busy} className="grid min-w-0 gap-3">
                <label>Source code<Input className={encodingField} placeholder="e.g. OFFICE-2026" required pattern="[A-Z0-9][A-Z0-9_\-]{1,79}" maxLength={80} value={seriesForm.code} onChange={event => setSeriesForm({ ...seriesForm, code: event.target.value.toUpperCase() })} /></label>
                <label>Source name<Input className={encodingField} required maxLength={200} value={seriesForm.name} onChange={event => setSeriesForm({ ...seriesForm, name: event.target.value })} /></label>
                <label>Source document or reference<Input className={encodingField} required maxLength={1000} value={seriesForm.sourceReference} onChange={event => setSeriesForm({ ...seriesForm, sourceReference: event.target.value })} /></label>
                <Button type="submit" className="h-11 justify-self-start">Create source</Button>
              </fieldset>
            </form>}
          </div>
          {context.canManageRoster && <details className="rounded-lg border p-3" open={!context.references.length || undefined}>
            <summary className="cursor-pointer font-medium">Set up Talibon barangay roster</summary>
            <form className="mt-3 grid gap-3" onSubmit={event => {
              event.preventDefault();
              if (busy) return;
              run(async () => {
                const response = await api.post('/provisional-gad/roster', { evidence: rosterEvidence });
                await loadContext(); setRosterEvidence('');
                setNotice(`Roster ready: ${response.data.data.checked} barangays checked; ${response.data.data.activated} activated.`);
              });
            }}>
              <p className="text-sm text-muted-foreground">Use the <a className="underline" href="https://psa.gov.ph/classification/psgc/barangays/0701243000" target="_blank" rel="noreferrer">PSA PSGC directory</a>. Existing records are reused. Approval and changes are audited.</p>
              <label>Roster approval document or reference<Input required maxLength={700} disabled={busy} value={rosterEvidence} onChange={event => setRosterEvidence(event.target.value)} /></label>
              <Button disabled={busy} type="submit" className="justify-self-start">Set up verified roster</Button>
            </form>
          </details>}
          {!context.references.length && !context.canManageRoster && <p id="encoding-roster-help" role="status">Ask an administrator to set up your barangay roster.</p>}
          <TabsContent value="manual" className="min-w-0 border-t pt-5">
            <form onSubmit={manualPreview} noValidate>
              <fieldset disabled={busy} aria-describedby={!context.references.length && !context.canManageRoster ? 'encoding-roster-help' : context.series.length && !selectedSeries ? 'encoding-source-help' : undefined} className="grid min-w-0 gap-4 sm:grid-cols-2">
                <div className="grid gap-1 self-start">
                  <label htmlFor="encoding-barangay_code" className="font-medium">Barangay</label>
                  <Input aria-label="Search barangays" type="search" placeholder="Search name or code" value={barangaySearch} onChange={event => setBarangaySearch(event.target.value)} />
                  <select {...fieldFeedback('barangay_code')} className={encodingSelect} required value={form.barangay_code} onChange={event => edit('barangay_code', event.target.value)}>
                    <option value="">Select a barangay</option>{context.references.filter(reference => reference.barangay.code === form.barangay_code || `${reference.barangay.name} ${reference.barangay.code}`.toLocaleLowerCase().includes(barangaySearch.trim().toLocaleLowerCase())).map(reference => <option key={reference.barangayId} value={reference.barangay.code}>{reference.isSynthetic ? '[Synthetic] ' : ''}{reference.barangay.name} ({reference.barangay.code})</option>)}
                  </select>
                  {fieldError('barangay_code')}
                </div>
                <div className="grid gap-1">
                  <label htmlFor="encoding-period" className="font-medium">Reporting period</label>
                  <div className="flex flex-wrap gap-2">
                    <select aria-label="Period type" className={encodingSelect} value={form.period.includes('-Q') ? 'quarter' : form.period.includes('-') ? 'month' : 'year'} onChange={event => edit('period', (form.period.slice(0, 4) || emptyEntry.period) + (event.target.value === 'quarter' ? '-Q1' : event.target.value === 'month' ? '-01' : ''))}>
                      <option value="year">Year</option><option value="quarter">Quarter</option><option value="month">Month</option>
                    </select>
                    <select {...fieldFeedback('period')} aria-label="Year" className={encodingSelect} value={form.period.slice(0, 4)} onChange={event => edit('period', event.target.value + form.period.slice(4))}>
                      {[...new Set([emptyEntry.period, form.period.slice(0, 4), ...Array.from({ length: 127 }, (_, i) => String(Number(emptyEntry.period) + 1 - i))])].filter(Boolean).sort().reverse().map(year => <option key={year}>{year}</option>)}
                    </select>
                    {form.period.includes('-') && <select aria-label={form.period.includes('-Q') ? 'Quarter' : 'Month'} className={encodingSelect} value={form.period.slice(5)} onChange={event => edit('period', form.period.slice(0, 5) + event.target.value)}>
                      {(form.period.includes('-Q') ? ['Q1', 'Q2', 'Q3', 'Q4'] : Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))).map(value => <option key={value} value={value}>{value.startsWith('Q') ? value : new Date(2000, Number(value) - 1).toLocaleString('en', { month: 'long' })}</option>)}
                    </select>}
                  </div>
                  {fieldError('period')}
                </div>
                {(['male', 'female'] as const).map(count => <div key={count} className="grid gap-1 self-start">
                  <label htmlFor={`encoding-${count}`} className="font-medium">{count === 'male' ? 'Male count' : 'Female count'}</label>
                  <Input {...fieldFeedback(count, 'encoding-count-help')} className={encodingField} required inputMode="numeric" value={form[count]} onChange={event => edit(count, event.target.value)} />
                  {fieldError(count)}
                </div>)}
                <p id="encoding-count-help" className="text-muted-foreground sm:col-span-2">Use whole numbers. Enter 0 only when zero was recorded.</p>
                <div className="grid gap-1 sm:col-span-2">
                  <label htmlFor="encoding-source_reference" className="font-medium">Source/reference</label>
                  <Input {...fieldFeedback('source_reference')} className={encodingField} required maxLength={1000} placeholder="Document title or reference number" value={form.source_reference} onChange={event => edit('source_reference', event.target.value)} />
                  {fieldError('source_reference')}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 p-3 sm:col-span-2">
                  <p aria-live="polite" aria-atomic="true">Total: <strong className="tabular-nums">{total === null ? '—' : display(total)}</strong></p>
                  <Button type="submit" disabled={busy || !canEnter} className="h-11 w-full sm:w-auto">Preview manual entry</Button>
                </div>
              </fieldset>
              {periodsError && <p className="mt-2 text-muted-foreground">Could not load recorded periods. You can still enter one.</p>}
            </form>
          </TabsContent>
          <TabsContent value="import" className="min-w-0 space-y-4 border-t pt-5">
            <div className="space-y-2">
              <h3 className="font-semibold">Download a template</h3>
              <div className="flex flex-wrap gap-2">
                {(['csv', 'xlsx'] as const).map(format => <Button key={format} variant="outline" className="h-11" disabled={busy} onClick={() => run(async () => {
                  const response = await api.get('/provisional-gad/template', { params: { format }, responseType: 'blob' });
                  const url = URL.createObjectURL(response.data);
                  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `gad-barangay-template.${format}`;
                  anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
                })}>Download {format.toUpperCase()} template</Button>)}
              </div>
              <p className="text-muted-foreground">Keep the template headers and use exact barangay codes. {periodExamples}.</p>
              {!!context.references.length && <details>
                <summary className="w-fit cursor-pointer text-primary underline focus-visible:outline-2 focus-visible:outline-ring">Look up eligible barangay codes</summary>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">{context.references.map(reference => <li key={reference.barangayId}><span className="font-mono">{reference.barangay.code}</span> — {reference.barangay.name}{reference.isSynthetic ? ' (synthetic)' : ''}</li>)}</ul>
              </details>}
            </div>
            <form onSubmit={upload} className="space-y-2 rounded-lg border bg-muted/30 p-4">
              <h3 className="font-semibold"><label htmlFor="encoding-file">Upload CSV or XLSX</label></h3>
              <p id="encoding-file-help" className="text-muted-foreground">Up to 1,000 rows and 2 MB. For Excel, use one worksheet with plain values.</p>
              <Input id="encoding-file" key={fileKey} type="file" className="h-auto min-h-11 py-2 file:mr-3" accept=".csv,.xlsx" disabled={busy || !canEnter} aria-describedby="encoding-file-help" onChange={event => {
                clearPreview();
                const next = event.target.files?.[0] ?? null;
                if (next && (!/\.(csv|xlsx)$/i.test(next.name) || next.size > 2 * 1024 * 1024)) {
                  setFile(null); setError('Choose a CSV or XLSX file no larger than 2 MB.'); event.target.value = ''; return;
                }
                setFile(next);
              }} />
              <Button type="submit" className="h-11 w-full sm:w-auto" disabled={busy || !canEnter || !file}>Preview import</Button>
            </form>
          </TabsContent>
        </Tabs>
        {selectedSeries && <Link className="analytics-text-link inline-block" to={'/barangay-statistics/records?' + new URLSearchParams({ seriesId, ...(mode === 'manual' && periodPattern.test(form.period.trim()) ? { period: form.period.trim() } : {}) })}>Review existing records and conflicts</Link>}
        {busy && <p role="status">Processing…</p>}
        {preview && <section className="space-y-3 border-t pt-5" aria-label="Entry preview">
          <h3 ref={previewHeading} tabIndex={-1} className="text-lg font-semibold">Review before saving</h3>
          <p className="break-words">{selectedSeries?.name}{preview.sourceFileName ? ` · ${preview.sourceFileName}` : ''} · {preview.results.length - badRows} valid, {badRows} with errors</p>
          <p className="text-muted-foreground">Nothing is saved yet. Existing records won’t be overwritten.</p>
          <div className="overflow-x-auto rounded-lg border focus-visible:outline-2 focus-visible:outline-ring" tabIndex={0} role="region" aria-label="Preview rows"><table className="w-full text-sm [&_td]:p-2"><caption className="sr-only">Import or manual entry preview</caption>
            <thead className="bg-muted"><tr>{['Row', 'Barangay code', 'Period', 'Male', 'Female', 'Total', 'Source/reference', 'Validation'].map(title => <th scope="col" className="p-2 text-left" key={title}>{title}</th>)}</tr></thead>
            <tbody>{preview.results.map(result => { const row = result.row ?? result.input; return <tr key={result.rowNumber} className={result.errors.length ? 'border-t bg-destructive/10' : 'border-t'}>
              <td>{result.rowNumber}</td><td>{String(row.barangay_code ?? '')}</td><td className="whitespace-nowrap">{String(row.period ?? '')}</td><td>{String(row.male ?? '')}</td><td>{String(row.female ?? '')}</td>
              <td>{result.row ? display(Number(row.male) + Number(row.female)) : '—'}</td><td className="max-w-xs wrap-anywhere">{String(row.source_reference ?? '')}</td><td>{result.errors.join(' ') || 'Valid'}</td></tr>; })}</tbody>
          </table></div>
          {!preview.confirmationToken && <p role="alert">Fix the highlighted rows and preview again. Nothing can be saved while errors remain.</p>}
          <Button className="h-11 w-full sm:w-auto" disabled={busy || !canEnter || !preview.confirmationToken || !!badRows} onClick={commit}>{busy ? 'Saving records...' : `Confirm and save ${preview.results.length} ${preview.results.length === 1 ? 'record' : 'records'}`}</Button>
        </section>}
      </CardContent></Card>}

    </>}
  </div>;
}
