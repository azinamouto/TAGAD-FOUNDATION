import React, { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '../components/ui/dialog';
import { useAuth } from '../modules/auth/AuthContext';
import api from '../api/axios';

type Item = {
  id: string; title?: string; name?: string; datasetCode?: string; tableCode?: string;
  domain?: string; expectedUnit?: string; rowGrain?: string; sourceAgency?: string;
  reportingYear?: number; publicationStatus?: string; observationsCount?: number;
  isArchived?: boolean; isSystemTable?: boolean;
  indicators?: { id: string; name: string; indicatorCode: string }[];
  dimensionBindings?: { dimension: { id: string; name: string } }[];
};
type Action = 'Create dataset' | 'Create table' | 'Edit table' | 'Add indicator' | 'Add dimension' |
  'Archive' | 'Restore' | 'Validate' | 'Mark official' | 'Publish' | 'Withdraw' | 'History';
const transitions = {
  Validate: ['validate', 'VALIDATED'], 'Mark official': ['official', 'OFFICIAL'],
  Publish: ['publish', 'PUBLISHED'], Withdraw: ['withdraw', 'WITHDRAWN'],
};
const errorText = (e: any) => e.response?.data?.error?.details?.[0]?.message ||
  e.response?.data?.error?.message || 'Request failed. Check your connection and try again.';
const codePattern = '[A-Za-z0-9_\\-]+';

export default function Catalog({ tables }: { tables: boolean }) {
  const { isSuperAdmin } = useAuth();
  const base = tables ? '/admin/table-builder' : '/admin/datasets';
  const title = tables ? 'Table Builder' : 'Datasets';
  const create = tables ? 'Create table' : 'Create dataset';
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ items: Item[]; total: number; pages: number }>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState<{ action: Action; item?: Item }>();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [history, setHistory] = useState<{ id: string; action: string; timestamp: string; reason?: string }[]>();
  const [dimensionId, setDimensionId] = useState('');
  const [dimensions, setDimensions] = useState<{ id: string; name: string }[]>();
  const { action, item } = dialog ?? {};

  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    setError('');
    const params = { page, limit: 12, search: query || undefined,
      ...(filter ? tables ? { isArchived: filter } : { status: filter } : {}) };
    api.get(base, { params, signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      const { totalPages, total } = data.meta.pagination;
      if (page > Math.max(1, totalPages)) return setPage(Math.max(1, totalPages));
      setResult({ items: data.data, total, pages: Math.max(1, totalPages) });
    }).catch(e => { if (!controller.signal.aborted) setError(errorText(e)); });
    return () => controller.abort();
  }, [base, page, query, filter, revision]);

  useEffect(() => {
    if (action !== 'History' && action !== 'Add dimension') return;
    const controller = new AbortController();
    const url = base + (action === 'History' ? '/' + item!.id + '/history' : '/dimension-dictionary');
    api.get(url, { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      if (action === 'History') setHistory(data.data.history);
      else setDimensions(data.data.filter((d: { id: string }) => !item?.dimensionBindings?.some(b => b.dimension.id === d.id)));
    }).catch(e => { if (!controller.signal.aborted) setFormError(errorText(e)); });
    return () => controller.abort();
  }, [action, item, base]);

  function open(action: Action, item?: Item) {
    setFormError(''); setNotice(''); setHistory(undefined); setDimensions(undefined); setDimensionId('');
    setDialog({ action, item });
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !action || action === 'History') return;
    const values = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([k, v]) => [k, String(v).trim()]));
    setBusy(true); setFormError('');
    try {
      if (action === 'Create dataset') {
        await api.post(base, { ...values, reportingYear: Number(values.reportingYear), geographicLevel: 'BARANGAY' });
      } else if (action === 'Create table') await api.post(base, values);
      else if (action === 'Edit table') await api.put(base + '/' + item!.id, values);
      else if (action === 'Add indicator') await api.post(base + '/tables/' + item!.id + '/indicators', { ...values, title: values.name });
      else if (action === 'Add dimension') {
        if (values.dimensionId) await api.post(base + '/tables/' + item!.id + '/dimensions', { dimensionId: values.dimensionId });
        else {
          const { data } = await api.post(base + '/dimensions', { dimensionCode: values.dimensionCode, name: values.name });
          setDimensions(list => [...(list ?? []), data.data]);
          setDimensionId(data.data.id);
          setFormError('');
          setNotice('Dimension created. Confirm to bind it to this table.');
          return;
        }
      } else if (action === 'Archive' || action === 'Restore') {
        await api.put(base + '/' + item!.id, { isArchived: action === 'Archive' });
      } else {
        const [route, targetStatus] = transitions[action];
        await api.post(base + '/' + item!.id + '/' + route, { ...values, targetStatus });
      }
      setNotice('Saved changes for ' + (values.title || values.name || item?.title || item?.name) + '.');
      setDialog(undefined);
      if (!item) { setFilter(''); setQuery(''); setPage(1); }
      setRevision(n => n + 1);
    } catch (e) { setFormError(errorText(e)); }
    finally { setBusy(false); }
  }

  return <div className="analytics-dashboard min-w-0">
    <header className="dashboard-intro flex flex-wrap items-center justify-between gap-4">
      <div><p className="dashboard-eyebrow">STATISTICAL CATALOG</p><h1>{title}</h1>
        <p className="mt-2 text-muted-foreground">{tables ? 'Choose what each row represents and which values the table will show.' :
          'Review sources and past releases. Drafts contain descriptions only.'}</p></div>
      <Button onClick={() => open(create)}><Plus aria-hidden />{create}</Button>
    </header>
    <section className="analytics-panel space-y-5">
      <form className="flex flex-wrap items-end gap-3" onSubmit={e => {
        e.preventDefault(); setPage(1); setQuery(String(new FormData(e.currentTarget).get('search')).trim());
      }}>
        <label className="grid min-w-0 flex-1 gap-1">Search by name or code
          <Input key={query} type="search" name="search" defaultValue={query} onChange={e => { if (!e.target.value) { setPage(1); setQuery(''); } }} />
        </label>
        <label className="grid gap-1">Status
          <select className="h-9 rounded-md border bg-background px-3 text-sm" value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {tables ? <><option value="false">Active</option><option value="true">Archived</option></> :
              ['DRAFT','VALIDATED','OFFICIAL','PUBLISHED','WITHDRAWN'].map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        <Button variant="outline" type="submit"><Search aria-hidden />Search</Button>
      </form>
      {notice && !dialog && <p role="status">{notice}</p>}
      {error ? <p role="alert">{error} <Button variant="outline" onClick={() => setRevision(n => n + 1)}>Retry</Button></p> :
        !result ? <p role="status">Loading catalog…</p> : !result.items.length ? <p>No matching {tables ? 'tables' : 'datasets'}.</p> :
        <>
          <div className="divide-y">{result.items.map(row => {
            const next = row.publicationStatus === 'DRAFT' ? 'Validate' : row.publicationStatus === 'VALIDATED' ? 'Mark official' :
              row.publicationStatus === 'OFFICIAL' && isSuperAdmin ? 'Publish' : null;
            return <article className="flex flex-wrap items-center justify-between gap-4 py-5" key={row.id}>
              <div className="min-w-0 flex-1 basis-60 space-y-1 break-words">
                <p className="text-xs font-semibold tracking-wide text-primary">{row.tableCode ?? row.datasetCode} · {tables ? row.isArchived ? 'ARCHIVED' : 'ACTIVE' : row.publicationStatus}</p>
                <h2 className="text-lg font-semibold">{row.title ?? row.name}</h2>
                <p className="text-sm text-muted-foreground">{(tables ? [row.domain, row.rowGrain, row.expectedUnit] :
                  [row.sourceAgency, row.reportingYear, row.observationsCount + ' observations']).filter(Boolean).join(' · ')}</p>
                {tables && <p className="text-sm">Dimensions {row.dimensionBindings?.map(b => b.dimension.name).join(', ') || '—'}<br/>
                  Indicators {row.indicators?.map(i => i.name + ' (' + i.indicatorCode + ')').join(', ') || '—'}</p>}
              </div>
              <div className="flex flex-wrap gap-2">{tables ? <>
                {!row.isArchived && <>
                  <Button variant="outline" onClick={() => open('Edit table', row)}>Edit table</Button>
                  <Button variant="outline" onClick={() => open('Add dimension', row)}>Add dimension</Button>
                  <Button variant="outline" onClick={() => open('Add indicator', row)}>Add indicator</Button>
                </>}
                {!row.isSystemTable && <Button variant="ghost" onClick={() => open(row.isArchived ? 'Restore' : 'Archive', row)}>{row.isArchived ? 'Restore' : 'Archive'}</Button>}
              </> : <>
                <Button variant="outline" onClick={() => open('History', row)}>History</Button>
                {next && <Button onClick={() => open(next, row)}>{next}</Button>}
                {row.publicationStatus !== 'WITHDRAWN' && <Button variant="ghost" onClick={() => open('Withdraw', row)}>Withdraw</Button>}
              </>}</div>
            </article>;
          })}</div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{result.total} results · Page {page} of {result.pages}</span>
            <div className="flex gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button variant="outline" disabled={page >= result.pages} onClick={() => setPage(page + 1)}>Next</Button></div>
          </div>
        </>}
    </section>
    <Dialog open={!!dialog} onOpenChange={value => { if (!busy && !value) setDialog(undefined); }}>
      <DialogContent className="portal-theme max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{action}{item && ' · ' + (item.name ?? item.title)}</DialogTitle>
        {formError && <p role="alert" className="text-destructive">{formError}</p>}
        {notice && <p role="status">{notice}</p>}
        {action === 'History' ? <>
          {!history && !formError && <p>Loading history…</p>}
          {history?.map(h => <div key={h.id} className="border-t pt-2 text-sm"><strong>{h.action.replaceAll('_', ' ')}</strong>
            <p>{new Date(h.timestamp).toLocaleString()}</p>{h.reason && <p>{h.reason}</p>}</div>)}
          {history?.length === 0 && <p>No history recorded.</p>}
        </> : <form onSubmit={submit}>
          <fieldset className="grid gap-4" disabled={busy}>
            {action === 'Create dataset' && <>
              <label>Dataset code<Input required name="datasetCode" minLength={3} maxLength={100} pattern={codePattern}/></label>
              <label>Dataset name<Input required name="name" minLength={3} maxLength={255}/></label>
              <label>Source agency<Input required name="sourceAgency" maxLength={100}/></label>
              <label>Reporting year<Input required type="number" min="1900" max="2100" name="reportingYear"/></label>
            </>}
            {(action === 'Create table' || action === 'Edit table') && <>
              {!item && <label>Table code<Input required name="tableCode" maxLength={50} pattern={codePattern}/></label>}
              <label>Table title<Input required name="title" minLength={3} maxLength={500} defaultValue={item?.title}/></label>
              <label>Domain<Input required name="domain" minLength={2} maxLength={100} defaultValue={item?.domain}/></label>
              <label>Unit of measure<Input name="expectedUnit" maxLength={100} defaultValue={item?.expectedUnit ?? ''}/></label>
              <label>One row represents<Input name="rowGrain" maxLength={255} required defaultValue={item?.rowGrain ?? 'BARANGAY'}/></label>
            </>}
            {action === 'Add indicator' && <>
              <label>Indicator code<Input required name="indicatorCode" minLength={2} maxLength={100} pattern={codePattern}/></label>
              <label>Indicator name<Input required name="name" minLength={2} maxLength={255}/></label>
              <label>Unit<Input name="unit" maxLength={100}/></label>
            </>}
            {action === 'Add dimension' && <>
              <label className="grid gap-2">Dictionary
                <select name="dimensionId" value={dimensionId} onChange={e => setDimensionId(e.target.value)} className="rounded-md border bg-background p-2" disabled={!dimensions}>
                  <option value="">{dimensions ? 'Create a new dictionary entry' : 'Loading…'}</option>
                  {dimensions?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </label>
              {!dimensionId && <>
              <p className="text-sm">Choose an existing dimension to bind it, or enter a new code and name to create one first.</p>
              <label>New dimension code<Input name="dimensionCode" required minLength={2} maxLength={100} pattern={codePattern}/></label>
              <label>New dimension name<Input name="name" required minLength={2} maxLength={255}/></label>
              </>}
            </>}
            {action && action in transitions && <label>Reason for this status change<Input required name="reason" minLength={3} maxLength={1000}/></label>}
            {action === 'Withdraw' && <p>Withdrawal is permanent.</p>}
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDialog(undefined)}>Cancel</Button>
              <Button type="submit" disabled={action === 'Add dimension' && !dimensions}>{busy ? 'Saving…' : action === 'Add dimension' && !dimensionId ? 'Create dimension' : item ? 'Confirm' : 'Save'}</Button></div>
          </fieldset>
        </form>}
      </DialogContent>
    </Dialog>
  </div>;
}
