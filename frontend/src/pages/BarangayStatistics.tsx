import React, { useEffect, useState, useId, useRef } from 'react';
import { BarangayGraphs, RegistryGraphs } from '../components/BarangayGraphs';
import api from '../api/axios';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../modules/auth/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card, CardContent } from '../components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { BarangaySelection, type BarangayOption } from '../components/BarangaySelection';
import { ArrowRight, ChartColumn, CheckCircle2, Download, FileSpreadsheet, FolderKanban, Info, ListChecks, PenLine, Plus, Printer, Search } from 'lucide-react';
import { PopulationPublication } from '../components/PopulationPublication';
import { BarangayApproval } from '../components/BarangayApproval';
import { CountReview, EntrySteps, type Row, type Preview } from '../components/CountReview';
import { CountSummary, EmptyStatistics } from '../components/EmptyStatistics';

type Place = { code: string; name: string };
type Reference = { barangayId: string; isSynthetic: boolean; barangay: Place };
const searchKey = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
type Series = { id: string; code: string; name: string; sourceReference: string; owningOfficeId?: string };
type Statistics = { completeMunicipalCoverage: boolean; scope?: { barangayId: string | null }; coverage?: { recorded: number; recordedEligible: number; eligible: number; inactiveRecorded: number }; period: string; rows: { barangayId: string; code: string; name: string; isSynthetic: boolean; eligible: boolean; male: number | null; female: number | null; total: number | null; sourceReference: string | null }[]; totals: { male: number; female: number; total: number } | null; missing: number };
const errorMessage = (e: any) => e.response?.data?.error?.message?.replace(/roster/gi, 'barangay list') || 'Request failed. Check your connection and retry.';
const fieldStyle = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm';
const display = (value: number | null | undefined) => value == null ? 'No data' : value.toLocaleString();
const encodingField = 'h-11 min-w-0';
const encodingSelect = `${fieldStyle} ${encodingField} focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 aria-invalid:border-destructive`;
const periodPattern = /^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/;
const periodExamples = 'Annual: 2026 · Quarterly: 2026-Q1 · Monthly: 2026-01';
const emptyEntry = { barangay_code: '', period: String(new Date().getFullYear()), male: '', female: '', source_reference: '' };
function reportCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return 'REPORT-' + Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
}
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
  const [context, setContext] = useState<{ series: Series[]; references: Reference[]; pendingBarangays?: Place[]; canWrite: boolean; canManageRoster?: boolean; unmatched?: string[] } | null>(null);
  const [barangaySearch, setBarangaySearch] = useState('');
  const [approvalOpen, setApprovalOpen] = useState(encoding && searchParams.get('setup') === 'roster');
  const [seriesId, setSeriesId] = useState<string>(() => searchParams.get('seriesId') ?? savedSelection().seriesId ?? '');
  const [period, setPeriod] = useState<string>(() => searchParams.get('period') ?? (encoding && searchParams.has('seriesId') ? '' : savedSelection().period ?? ''));
  const [form, setForm] = useState(() => ({ ...emptyEntry, period: encoding && seriesId && periodPattern.test(period) ? period : emptyEntry.period }));
  const [reportTitle, setReportTitle] = useState('');
  const [creatingSeries, setCreatingSeries] = useState(encoding && searchParams.get('setup') === 'source');
  const [mode, setMode] = useState<'manual' | 'import'>('manual');
  const [file, setFile] = useState<File | null>(null);
  const [manualAttempted, setManualAttempted] = useState(false);
  const entryStart = useRef<HTMLSelectElement>(null);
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
  const newReport = creatingSeries || !context?.series.length;
  const title = reportTitle.trim();
  const duplicateReport = context?.series.some(s => s.name.trim().toLowerCase() === title.toLowerCase());
  const reportError = newReport
    ? !title ? 'Enter the report title or document number.' : duplicateReport ? 'This report is already on the list. Choose it from saved reports.' : ''
    : !selectedSeries ? 'Choose a report.' : '';
  const manualErrors = {
    barangay_code: context?.references.some(reference => reference.barangay.code === form.barangay_code) ? '' : 'Choose a barangay from the list.',
    period: periodPattern.test(form.period.trim()) ? '' : 'Enter a year, quarter, or month in the format shown.',
    male: validCount(form.male) ? '' : 'Enter a whole number from 0 to 2,147,483,647.',
    female: validCount(form.female) ? '' : 'Enter a whole number from 0 to 2,147,483,647.',
    source_reference: reportError || (!newReport && !form.source_reference.trim() ? 'Enter the document title or number.' : ''),
  };
  const total = !manualErrors.male && !manualErrors.female ? Number(form.male) + Number(form.female) : null;
  const badRows = preview?.results.filter(row => row.errors.length).length ?? 0;


  useEffect(() => { if (encoding && (error || notice)) feedback.current?.focus(); }, [encoding, error, notice]);
  async function loadContext() {
    const { data } = await api.get('/provisional-gad/context');
    if (!Array.isArray(data.data?.series) || !Array.isArray(data.data?.references)) throw new Error('Incomplete source context');
    setContext(data.data);
    if (encoding && !context) {
      const sources: Series[] = data.data.series;
      const initial = sources.find(s => s.id === seriesId) ?? (!seriesId && sources.length === 1 ? sources[0] : undefined);
      if (initial) {
        const target = data.data.references.find((r: Reference) => r.barangayId === searchParams.get('barangayId'));
        setForm(current => ({ ...current, barangay_code: target?.barangay.code ?? '', source_reference: initial.sourceReference ?? '' }));
      }
    }
    setSeriesId(id => data.data.series.some((s: Series) => s.id === id) ? id :
      (dashboard || encoding) && !id && data.data.series.length === 1 ? data.data.series[0].id : '');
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
      .then(r => { if (!controller.signal.aborted) {
        setPeriods(r.data.data);
        if (dashboard && !searchParams.has('period') && r.data.data.length === 1) setPeriod(value => value || r.data.data[0]);
      } })
      .catch(e => { if (!controller.signal.aborted) setPeriodsError(errorMessage(e)); });
    return () => controller.abort();
  }, [seriesId, refresh]);
  async function run(action: () => Promise<void>) {
    setBusy(true); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  function clearPreview() { setSavedBatch(null); setPreview(null); setError(''); setNotice(''); }
  function returnToEntry() {
    clearPreview();
    setManualAttempted(false);
    requestAnimationFrame(() => {
      if (mode === 'manual') entryStart.current?.focus();
      else document.getElementById('encoding-file')?.focus();
    });
  }
  function fieldFeedback(key: keyof Row, hint?: string) {
    const invalid = manualAttempted && !!manualErrors[key];
    return { id: `encoding-${key}`, name: key, 'aria-invalid': invalid || undefined,
      'aria-describedby': [hint, invalid ? `encoding-${key}-error` : undefined].filter(Boolean).join(' ') || undefined };
  }
  function fieldError(key: keyof Row) {
    return manualAttempted && manualErrors[key] && <p id={`encoding-${key}-error`} className="text-sm text-destructive">{manualErrors[key]}</p>;
  }
  function selectSource(id: string) {
    const report = context?.series.find(s => s.id === id);
    setSeriesId(id);
    setPeriod(''); setPeriods([]); setPeriodsError(''); setBarangayIds(null);
    setForm(current => ({ ...current, source_reference: report?.sourceReference ?? '' }));
    setManualAttempted(false);
    clearPreview();
  }
  // A new report is saved only by the explicitly labelled action. Reuse its
  // ID even if preview fails, so correcting a row never creates a second report.
  async function resolveReport() {
    if (!newReport) return seriesId;
    const { data } = await api.post('/provisional-gad/series', { code: reportCode(), name: title, sourceReference: title });
    const saved: Series = data.data;
    if (!saved?.id) throw new Error('Missing report ID');
    setContext(current => current && ({ ...current, series: [...current.series, saved] }));
    setSeriesId(saved.id); setPeriod(''); setBarangayIds(null);
    setForm(current => ({ ...current, source_reference: title }));
    setReportTitle(''); setCreatingSeries(false);
    return saved.id;
  }
  function edit(key: keyof Row, value: string) { setForm(form => ({ ...form, [key]: value })); clearPreview(); }
  async function manualPreview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !context?.canWrite || !context.references.length || selectedPlace?.pending) return;
    clearPreview();
    const invalid = Object.entries(manualErrors).find(([, message]) => message);
    if (invalid) {
      setManualAttempted(true);
      const control = invalid[0] === 'source_reference' && !newReport && !selectedSeries
        ? document.getElementById('encoding-source') : event.currentTarget.elements.namedItem(invalid[0]);
      if (control instanceof HTMLElement) {
        const details = control.closest('details');
        if (details) details.open = true;
        requestAnimationFrame(() => control.focus());
      }
      return;
    }
    setManualAttempted(false);
    await run(async () => {
      const id = await resolveReport();
      const row = newReport ? { ...form, source_reference: title } : form;
      const r = await api.post('/provisional-gad/preview', { seriesId: id, rows: [row] });
      setPreview(r.data.data);
    });
  }
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !context?.canWrite || !context.references.length || !file) return;
    if (reportError) {
      setManualAttempted(true);
      document.getElementById(newReport ? 'encoding-source_reference' : 'encoding-source')?.focus();
      return;
    }
    clearPreview();
    await run(async () => {
      const data = new FormData(); data.append('seriesId', await resolveReport()); data.append('file', file);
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
      setPeriod(savedPeriods.length === 1 ? savedPeriods[0] : ''); setBarangayIds(null);
      setSavedBatch({ seriesId, batchId: r.data.data.batchId });
      setBarangaySearch('');
      if (mode === 'manual') setForm({ ...emptyEntry, period: savedPeriods[0] ?? emptyEntry.period, source_reference: form.source_reference });
      const inserted = r.data.data.inserted;
      setPreview(null); setNotice(`Saved ${inserted} ${inserted === 1 ? 'record' : 'records'}.`);
      window.dispatchEvent(new Event('gad-statistics-saved')); setFile(null); setFileKey(n => n + 1);
    });
  }
  const selectionQuery = new URLSearchParams({ seriesId, period, ...(barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }) }).toString();
  const recordsLink = (barangayId?: string) => '/barangay-statistics/records?' + new URLSearchParams({ seriesId, ...(period ? { period } : {}), ...(barangayId ? { barangayId } : barangayIds === null ? {} : { barangayIds: JSON.stringify(barangayIds) }) });
  const query = searchKey(barangaySearch);
  const choices = encoding ? [
    ...(context?.references ?? []).map(({ barangay, isSynthetic }) => ({ ...barangay, isSynthetic, pending: false })),
    ...(context?.pendingBarangays ?? []).map(place => ({ ...place, isSynthetic: false, pending: true })),
  ] : [];
  const matchingBarangays = choices.filter(({ name, code }) => searchKey(name + ' ' + code).includes(query));
  const selectedPlace = choices.find(place => place.code === form.barangay_code);
  const placeLabel = (place: typeof choices[number]) =>
    `${place.isSynthetic ? '[Synthetic] ' : ''}${place.name} (${place.code})`;
  function placeOptions(pending: boolean) {
    const places = matchingBarangays.filter(place => place.pending === pending);
    if (!places.length) return null;
    return <optgroup label={pending ? 'Needs setup' : 'Ready for counts'}>
      {places.map(place => <option key={place.code} value={place.code}>{placeLabel(place)}</option>)}
    </optgroup>;
  }
  function chooseBarangay(code: string) {
    edit('barangay_code', code);
    setBarangaySearch('');
  }
  const needsApproval = context && (!context.references.length || (mode === 'manual' && selectedPlace?.pending));
  const approvalNote = needsApproval && <div className="setup-note col-span-2 flex-wrap" role="status">
    <span className="min-w-0 flex-1 basis-48">
      {mode === 'manual' && selectedPlace?.pending && <strong>{selectedPlace.name} · {selectedPlace.code}. </strong>}
      {context.canManageRoster
        ? 'Confirm the barangay list once before saving counts.'
        : 'Ask an administrator to confirm the barangay list before saving counts.'}
    </span>
    {context.canManageRoster && <Button type="button" variant="outline" disabled={busy} onClick={() => setApprovalOpen(true)}>
      <ListChecks aria-hidden />Review list
    </Button>}
  </div>;
  const reportField = context && <div className="col-span-2 grid min-w-0 gap-1">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <label htmlFor={newReport ? 'encoding-source_reference' : 'encoding-source'} className="font-medium">Where did these counts come from?</label>
      {!!context.series.length && <button type="button" className="font-medium text-primary hover:underline" disabled={busy}
        onClick={() => { setCreatingSeries(!creatingSeries); setManualAttempted(false); clearPreview(); }}>
        {newReport ? 'Use saved report' : '+ New report'}
      </button>}
    </div>
    {newReport ? <>
      <Input {...fieldFeedback('source_reference', 'report-help')} disabled={busy} className={encodingField} required maxLength={200}
        autoFocus={searchParams.get('setup') === 'source' || !!context.series.length}
        placeholder="Report title or document number" value={reportTitle}
        onChange={event => { setReportTitle(event.target.value); clearPreview(); }} />
      <p id="report-help" className="text-muted-foreground">Use the title on your document. Your office can reuse it for other barangays.</p>
      {fieldError('source_reference')}
    </> : <>
      <select id="encoding-source" disabled={busy} className={encodingSelect} value={seriesId}
        aria-invalid={manualAttempted && !!reportError || undefined} onChange={event => selectSource(event.target.value)}>
        <option value="">Choose a saved report</option>
        {context.series.map(report => <option key={report.id} value={report.id}>{report.name}{context.series.some(other => other.id !== report.id && other.name === report.name) ? ' · ' + report.code : ''}</option>)}
      </select>
      {manualAttempted && reportError && <p className="text-destructive">{reportError}</p>}
      {mode === 'manual' && selectedSeries && <details key={selectedSeries.id} open={!selectedSeries.sourceReference || undefined}>
        <summary className="w-fit py-3 text-primary">Edit document details</summary>
        <label htmlFor="encoding-source_reference">Document title or number</label>
        <Input {...fieldFeedback('source_reference')} className={encodingField} required maxLength={1000}
          value={form.source_reference} onChange={event => edit('source_reference', event.target.value)} />
        {fieldError('source_reference')}
      </details>}
    </>}
  </div>;
  return <div className={'analytics-dashboard provisional-statistics min-w-0' + (report ? ' gad-print-report' : encoding ? ' entry-page' : '')}>
    {dashboard ? <header className="dashboard-hero">
      <h1>Dashboard</h1>
      <p>Barangay counts and GAD programs in Talibon.</p>
      <div className="hero-actions">
        {context?.canWrite && <Link className="action-primary" to={'/data-encoding?' + selectionQuery}><Plus aria-hidden />Enter counts</Link>}
        <Link to="/programs"><FolderKanban aria-hidden />View programs</Link>
      </div>
    </header> : <header className="dashboard-intro"><div>
      <h1>{encoding ? 'Add counts' : report ? 'Barangay reports' : 'Barangay Statistics'}</h1>
      <p className="text-muted-foreground">{encoding ? 'Choose a barangay and enter the numbers from your report.' : report ? 'Choose a report and period to print or download.' : 'Compare male and female counts across barangays for one reporting period.'}</p>
    </div></header>}
    {error && <div role="alert" ref={encoding ? feedback : undefined} tabIndex={encoding ? -1 : undefined} className="rounded border border-destructive p-3">{error} {!context && <Button onClick={() => run(loadContext)}>Retry</Button>}</div>}
    {!context && !error && <p role="status">Loading reports…</p>}
    {context && <>
      {!encoding && <section className="analytics-panel counts-panel" aria-busy={statsLoading || busy} aria-label="Persisted barangay statistics">
        <div className="counts-heading">
          <h2><ChartColumn aria-hidden />{dashboard ? 'Barangay counts' : report ? 'Report preview' : 'Barangay comparison'}</h2>
          {dashboard && <Link className="view-statistics" to={'/barangay-statistics?' + selectionQuery}>View barangay statistics <ArrowRight size={18} aria-hidden /></Link>}
        </div>
        <div className="gad-report-controls counts-filters">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="min-w-0 font-medium">Data source<select aria-label="Data source" className={fieldStyle} value={seriesId} disabled={busy || !context.series.length} onChange={e => { setSeriesId(e.target.value); setBarangayIds(null); setPreview(null); setNotice(''); }}>
            <option value="">{context.series.length ? "Choose a report" : "No reports yet"}</option>{context.series.map(s => <option key={s.id} value={s.id}>{s.name} · {s.code}</option>)}
          </select></label>
          <label className="min-w-0 font-medium">Reporting period<Input aria-label="Statistics reporting period" list={periodListId} placeholder={seriesId ? "Choose or type a period" : "Choose a report first"} value={period} disabled={busy || !seriesId} onChange={e => { setPeriod(e.target.value); setBarangayIds(null); }} /><datalist id={periodListId}>{periods.map(p => <option key={p} value={p} />)}</datalist></label>
        </div>
        {seriesId && !period && periods.length > 0 && <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Saved periods</span>
          {periods.slice(0, 5).map(p => <button key={p} className="rounded-xl bg-muted px-3 font-semibold text-primary hover:bg-accent"
            disabled={busy} onClick={() => { setPeriod(p); setBarangayIds(null); }}>{p}</button>)}
        </div>}
        {seriesId && !period && !periods.length && <p className="text-sm text-muted-foreground">Enter a year, quarter or month, like 2026, 2026-Q1 or 2026-01.</p>}
        {periodsError && <p role="alert">Could not load recorded periods. <Button variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry periods</Button></p>}
        {period && !/^\d{4}(?:-(?:Q[1-4]|0[1-9]|1[0-2]))?$/.test(period) && <p role="alert">Enter a period like 2026, 2026-Q1 or 2026-01.</p>}
        <div className="filter-options">
        {selectedSeries && <details><summary className="cursor-pointer text-primary">Report details</summary><section className="source-metadata" aria-label="Selected source metadata"><dl>
          <div><dt>Document title or number</dt><dd>{selectedSeries.sourceReference || 'Not supplied'}</dd></div>
          <div><dt>Office ID</dt><dd>{selectedSeries.owningOfficeId || 'Not supplied'}</dd></div>
          <div><dt>Status</dt><dd>Saved counts are private until a super admin publishes the complete report.</dd></div>
          <div><dt>What’s included</dt><dd>Only counts from this source and period are included. Registry records and program attendance are separate.</dd></div>
        </dl></section></details>}
        {available?.key === datasetKey && <BarangaySelection key={datasetKey} options={available.options} value={barangayIds} disabled={busy} onChange={setBarangayIds} />}
        </div>
        </div>
        {!!context.series.length && !context.references.length && <div role="status" className="setup-note gad-report-controls">
          <Info aria-hidden size={20} />
          <p>{context.canManageRoster && context.canWrite
            ? <>Before saving counts, <Link className="underline font-semibold" to="/data-encoding?setup=roster">confirm the barangay list</Link> once for your office.</>
            : 'Ask an administrator to set up the approved barangay list before entering counts.'}</p>
        </div>}
        {context.references.some(r => r.isSynthetic) && <p role="status">Test data only. These barangays are for practice.</p>}
        {statsLoading && <p role="status">Loading counts…</p>}
        {statsError && <p role="alert">{statsError} <Button variant="outline" onClick={() => setRefresh(n => n + 1)}>Retry statistics</Button></p>}
        {!stats && !statsLoading && !statsError && (!seriesId || !period) && <EmptyStatistics needsList={!context.references.length} canManageList={!!context.canManageRoster} canWrite={context.canWrite} dashboard={dashboard} noSources={context.series.length === 0} />}
        {stats && <>
          <CountSummary totals={stats.totals} />
          {report && <section className="report-scope space-y-2" aria-label="Report scope">
            <h3 className="font-semibold">{barangayIds === null ? 'All barangays you can view' : barangayIds.length === 1 ? 'Individual barangay statistics' : 'Selected barangay comparison'}</h3>
            <p>Report: {selectedSeries?.name} · {selectedSeries?.code}. Document: {selectedSeries?.sourceReference}</p>
            <p>Reporting period: {stats.period}. Selection: {barangayIds === null ? 'All available barangays' : stats.rows.map(row => row.name).join(', ') || 'None'}.</p>
          </section>}
          {barangayIds?.length === 0 ? <p role="status">No barangays selected. Select one or more barangays to view counts. The export contains an empty summary only.</p> : stats.totals === null && <p role="status">No recorded counts for this report and period. Missing values are not zero.</p>}
          <div className="coverage-summary">
            <p><strong>{stats.coverage?.recordedEligible ?? stats.rows.filter(r => r.eligible && r.total !== null).length} of {stats.coverage?.eligible ?? stats.rows.filter(r => r.eligible).length}</strong> barangays reported</p>
            <p><strong>{stats.missing}</strong> missing {stats.missing === 1 ? 'report' : 'reports'}</p>
            {stats.missing > 0 && <a className="analytics-text-link gad-report-detail-controls" href="#counts-table">Review missing barangays</a>}
          </div>
          {stats.scope?.barangayId === null && barangayIds === null && selectedSeries &&
            <PopulationPublication key={datasetKey} seriesId={seriesId} reportName={selectedSeries.name} period={stats.period}
              rows={stats.rows} complete={stats.completeMunicipalCoverage} missing={stats.missing} />}
          {stats.missing > 0 && <p role="status">Totals include only the barangays that reported.</p>}
          {!!stats.coverage?.inactiveRecorded && <p>{stats.coverage.inactiveRecorded} recorded barangay(s) have inactive references and remain included in totals.</p>}
          {stats.rows.some(r => r.total !== null) && <BarangayGraphs rows={stats.rows} />}
          {!stats.rows.some(r => r.total !== null) && <section className="analytics-empty gad-report-chart" aria-label="Male and female comparison chart">No counts to chart. Missing reports are not zero counts.</section>}
          <div id="counts-table" className="table-scroll" role="region" aria-label="Provisional counts table" tabIndex={0}><table className="analytics-table"><caption className="text-left mb-2">Counts for {stats.period} · “No data” means no report.</caption><thead><tr>{['Barangay', 'Male', 'Female', 'Total', 'Source/reference'].map(c => <th scope="col" className={c === 'Barangay' || c === 'Source/reference' ? undefined : 'numeric'} key={c}>{c}</th>)}</tr></thead><tbody>
            {stats.rows.map(r => <tr key={r.barangayId} className="border-t"><th scope="row">{r.isSynthetic ? '[Synthetic] ' : ''}<Link className="analytics-text-link" to={recordsLink(r.barangayId)}>{r.name}</Link>{!r.eligible && ' (reference inactive)'}</th><td className="numeric">{display(r.male)}</td><td className="numeric">{display(r.female)}</td><td className="numeric">{display(r.total)}</td><td className="max-w-xs break-words">{r.total === null && r.eligible && context.canWrite && context.references.some(ref => ref.barangayId === r.barangayId)
                ? <Link className="analytics-text-link gad-report-detail-controls" aria-label={'Add counts for ' + r.name} to={'/data-encoding?' + new URLSearchParams({ seriesId, period, barangayId: r.barangayId })}>Add counts</Link>
                : r.sourceReference ?? 'No data'}</td></tr>)}
            {!stats.rows.length && <tr><td colSpan={5}>No counts for this selection.</td></tr>}
          </tbody></table></div>
        </>}
        <div className="count-actions gad-report-controls">
          <Link className="analytics-text-link" to={recordsLink(barangayIds?.length === 1 ? barangayIds[0] : undefined)}>View records</Link>
          {!dashboard && context.canWrite && <Link className="analytics-text-link" to={'/data-encoding?' + selectionQuery}>Enter or import counts</Link>}
          <Link className="analytics-text-link" to={(report ? '/barangay-statistics?' : '/reports?') + selectionQuery}>{report ? 'View statistics' : 'Open report'}</Link>
          {report && <Button variant="outline" disabled={!stats || statsLoading || busy} onClick={() => window.print()}><Printer aria-hidden />Print report</Button>}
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
          })}><Download aria-hidden />Export CSV</Button>
        </div>
        <p className="count-note"><Info size={17} aria-hidden />Only approved reports covering all 25 barangays can appear on the public page.</p>
      </section>}
      {encoding && !context.canWrite && <p role="status">Your account has read-only access. <Link className="analytics-text-link" to="/barangay-statistics">View authorized statistics</Link></p>}
      {encoding && context.canWrite && <Card className="min-w-0 gap-0 py-0 ring-0"><CardContent className="min-w-0 space-y-4 px-4 py-5 sm:p-6">
        <h2 className="sr-only">Encode counts</h2>
        {context.canManageRoster && <BarangayApproval open={approvalOpen} onClose={() => setApprovalOpen(false)}
          unmatched={context.unmatched ?? []} onConfirm={async evidence => {
            try {
              await api.post('/provisional-gad/roster', { evidence });
              await loadContext();
              setNotice('Barangay list confirmed. You can continue entering counts.');
            } catch (e) { throw new Error(errorMessage(e)); }
          }} />}
        <EntrySteps step={savedBatch ? 2 : preview ? 1 : 0} />
        {notice && <div role="status" ref={feedback} tabIndex={-1} className="entry-success">
          <p><CheckCircle2 size={22} aria-hidden />{notice}</p>
          {savedBatch && <>
            <span>Your counts are saved privately. Publishing is a separate step.</span>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={returnToEntry}><Plus aria-hidden />{mode === 'manual' ? 'Add another barangay' : 'Upload another file'}</Button>
              {period && <Link className="analytics-text-link" to={'/barangay-statistics?' + selectionQuery}>View saved counts</Link>}
              <Link className="analytics-text-link" to={'/barangay-statistics/records?' + new URLSearchParams(savedBatch)}>View saved batch records</Link>
            </div>
          </>}
        </div>}
        {preview && <CountReview preview={preview} source={selectedSeries?.name ?? ''}
          barangay={selectedPlace?.name}
          busy={busy} onEdit={returnToEntry} onSave={commit} />}
        <div hidden={!!preview || !!savedBatch}>
        <Tabs value={mode} onValueChange={value => {
          if (busy || value === mode || (value !== 'manual' && value !== 'import')) return;
          setMode(value); setFile(null); clearPreview();
        }} className="gap-4">
          <TabsList aria-label="Entry mode" className="grid w-full grid-cols-2 group-data-horizontal/tabs:h-11">
            <TabsTrigger value="manual" disabled={busy} className="px-2 data-active:text-primary sm:px-5"><PenLine aria-hidden />Type counts</TabsTrigger>
            <TabsTrigger value="import" disabled={busy} className="px-2 data-active:text-primary sm:px-5"><FileSpreadsheet aria-hidden />Upload a file</TabsTrigger>
          </TabsList>
          <TabsContent value="manual" className="min-w-0">
            <form onSubmit={manualPreview} noValidate>
              <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-4">
                <div className="col-span-2 grid min-w-0 gap-1 self-start">
                  <label htmlFor="encoding-barangay_code" className="font-medium">Barangay</label>
                  <div className="grid min-w-0 gap-2 sm:grid-cols-[2fr_3fr]">
                  <div className="relative min-w-0"><Search className="absolute top-3 left-3 text-muted-foreground" size={19} aria-hidden />
                    <Input aria-label="Search barangays" type="search" className="pl-10" placeholder="Search name or code" value={barangaySearch} onChange={event => {
                      setBarangaySearch(event.target.value);
                      if (form.barangay_code) edit('barangay_code', '');
                    }} />
                  </div>
                  <select ref={entryStart} {...fieldFeedback('barangay_code')} className={encodingSelect} required value={form.barangay_code} onChange={event => chooseBarangay(event.target.value)}>
                    <option value="">Select a barangay</option>
                    {placeOptions(false)}
                    {placeOptions(true)}
                  </select>
                  </div>
                  {query && !form.barangay_code && (matchingBarangays.length ?
                    <div className="grid max-h-52 gap-1 overflow-y-auto p-1">
                      {matchingBarangays.map(place =>
                        <button key={place.code} className="flex flex-wrap items-center justify-between gap-x-2 rounded-xl bg-muted px-3 py-2 text-left font-medium text-primary hover:bg-accent" type="button"
                          onClick={() => chooseBarangay(place.code)}>
                          {placeLabel(place)}{place.pending && <small className="text-muted-foreground">Needs setup</small>}
                        </button>)}
                    </div> : <p role="status">No matching barangays. Check the name or code.</p>)}
                  {!selectedPlace?.pending && fieldError('barangay_code')}
                </div>
                <div className="col-span-2 grid min-w-0 gap-1">
                  <label htmlFor="encoding-period" className="font-medium">Reporting period</label>
                  <div className="entry-period">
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
                {(['male', 'female'] as const).map(count => <div key={count} className="grid min-w-0 gap-1 self-start">
                  <label htmlFor={`encoding-${count}`} className="font-medium">{count === 'male' ? 'Male count' : 'Female count'}</label>
                  <Input {...fieldFeedback(count, 'encoding-count-help')} className="h-12 min-w-0 tabular-nums" required inputMode="numeric" placeholder="Count" value={form[count]} onChange={event => edit(count, event.target.value)} />
                  {fieldError(count)}
                </div>)}
                <p id="encoding-count-help" className="col-span-2 -mt-2 text-muted-foreground">Use whole numbers. Only enter 0 for a confirmed zero.</p>
                {reportField}
                {approvalNote}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary/5 p-3 col-span-2">
                  <p aria-live="polite" aria-atomic="true">Total: <strong className="tabular-nums">{total === null ? '—' : display(total)}</strong></p>
                  <Button type="submit" disabled={busy || !!needsApproval} className="h-11 w-full sm:w-auto">{newReport ? 'Save report & review counts' : 'Review counts'}<ArrowRight aria-hidden /></Button>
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
                <summary className="w-fit cursor-pointer text-primary underline focus-visible:outline-2 focus-visible:outline-ring">Find barangay codes</summary>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">{context.references.map(reference => <li key={reference.barangayId}><span className="font-mono">{reference.barangay.code}</span> — {reference.barangay.name}{reference.isSynthetic ? ' (synthetic)' : ''}</li>)}</ul>
              </details>}
            </div>
            <form onSubmit={upload} className="space-y-2 rounded-lg border bg-muted/30 p-4">
              <h3 className="font-semibold"><label htmlFor="encoding-file">Upload CSV or XLSX</label></h3>
              <p id="encoding-file-help" className="text-muted-foreground">Up to 1,000 rows and 2 MB. For Excel, use one worksheet with plain values.</p>
              <Input id="encoding-file" key={fileKey} type="file" className="h-auto min-h-11 py-2 file:mr-3" accept=".csv,.xlsx" disabled={busy || !!needsApproval} aria-describedby="encoding-file-help" onChange={event => {
                clearPreview();
                const next = event.target.files?.[0] ?? null;
                if (next && (!/\.(csv|xlsx)$/i.test(next.name) || next.size > 2 * 1024 * 1024)) {
                  setFile(null); setError('Choose a CSV or XLSX file no larger than 2 MB.'); event.target.value = ''; return;
                }
                setFile(next);
              }} />
              {reportField}
              {approvalNote}
              <Button type="submit" className="h-11 w-full sm:w-auto" disabled={busy || !!needsApproval || !file}>{newReport ? 'Save report & review file' : 'Preview import'}</Button>
            </form>
          </TabsContent>
        </Tabs>
        </div>
        {selectedSeries && !savedBatch && <Link className="analytics-text-link inline-block" to={'/barangay-statistics/records?' + new URLSearchParams({ seriesId, ...(mode === 'manual' && periodPattern.test(form.period.trim()) ? { period: form.period.trim() } : {}) })}>Check saved records</Link>}
        {busy && !preview && <p role="status">Checking…</p>}
      </CardContent></Card>}

    </>}
    {dashboard && <RegistryGraphs />}
  </div>;
}
