import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, UsersRound } from 'lucide-react';
import api from '../api/axios';
import { Button } from './ui/button';

type Counts = {
  barangayId: string;
  name: string;
  male: number | null;
  female: number | null;
  total: number | null;
};

export function BarangayGraphs({ rows, childrenOnly = false }: { rows: Counts[]; childrenOnly?: boolean }) {
  const maximum = Math.max(1, ...rows.flatMap(row => [row.male ?? 0, row.female ?? 0]));
  return <div role="img" aria-label="Male and female comparison chart" className="gad-report-chart grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {rows.map(row => <figure key={row.barangayId} className="min-w-0 break-inside-avoid rounded-xl border bg-background p-4">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-2 font-semibold">
        <span className="break-words">{row.name}</span>
        {row.total !== null && <span className="text-sm font-normal text-muted-foreground">Total {row.total.toLocaleString()}</span>}
      </figcaption>
      {row.total === null ? <p className="text-sm text-muted-foreground">No records</p> :
        (['male', 'female'] as const).map(key => <div key={key} className="mt-2 grid grid-cols-[3.6rem_minmax(0,1fr)_auto] items-center gap-2 text-sm">
          <span>{key === 'male' ? childrenOnly ? 'Boys' : 'Male' : childrenOnly ? 'Girls' : 'Female'}</span>
          <div className="h-3 overflow-hidden rounded-sm bg-muted">
            <div className="h-full rounded-sm" style={{ background: key === 'male' ? 'var(--chart-1)' : 'var(--chart-2)', width: ((row[key] ?? 0) / maximum * 100) + '%' }} />
          </div>
          <strong className="tabular-nums">{row[key]?.toLocaleString()}</strong>
        </div>)}
    </figure>)}
  </div>;
}

export function RegistryGraphs() {
  const [open, setOpen] = useState(false);
  const [age, setAge] = useState('under18');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Counts[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setFailed(false);
    setRows(null);
    api.get('/admin/dashboard/barangays', { params: { age }, signal: controller.signal })
      .then(({ data }) => {
        if (!Array.isArray(data.data)) throw new Error('Invalid registry response');
        if (!controller.signal.aborted) setRows(data.data);
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error.response?.status === 404) setUnsupported(true);
        else setFailed(true);
      });
    return () => controller.abort();
  }, [age, open, revision]);
  // Older servers have the registry pages but no age-filtered aggregates.
  if (unsupported) return <section className="analytics-panel">
    <h2>Beneficiary registry</h2>
    <p className="text-muted-foreground">Age filters are unavailable on this server. Registry records are separate from population counts.</p>
    <Link className="analytics-text-link inline-block" to="/beneficiaries">Open registry</Link>
  </section>;
  const visible = rows?.filter(row => row.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <section className="analytics-panel space-y-4 registry-panel">
    <button type="button" className="flex w-full items-center justify-between gap-2 text-left font-semibold" aria-expanded={open}
      onClick={() => { setRows(null); setOpen(!open); }}>
      <span className="flex items-center gap-3"><UsersRound aria-hidden className="shrink-0 text-primary" />Beneficiary registry · {age === 'under18' ? 'Girls and boys' : 'All ages'} by barangay</span>
      <ChevronDown aria-hidden className={open ? 'rotate-180' : ''} />
    </button>
    {open && <>
      <p className="text-sm text-muted-foreground">These are active records from your office across all years. They are separate from population counts.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">Age at entry
          <select className="h-11 rounded-md border bg-background px-3" value={age} onChange={event => { setRows(null); setAge(event.target.value); }}>
            <option value="under18">Under 18</option><option value="all">All ages</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Find a barangay<input type="search" placeholder="Type a barangay name" className="h-11 min-w-0 rounded-md border px-3" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <Button variant="outline" onClick={() => setRevision(n => n + 1)}>Refresh registry</Button>
        <Link className="analytics-text-link py-2" to="/beneficiaries">Open registry</Link>
      </div>
      {failed ? <p role="alert">Registry counts unavailable. Refresh to retry.</p> : !visible ? <p role="status">Loading registry…</p> :
        visible.length === 0 ? <p>{query.trim() ? 'No matching barangays.' : 'No registry records yet.'}</p> :
        visible.every(row => row.total === null) ? <p role="status">No records for {query.trim() || 'these barangays'} in this age group.</p> : <>
          <BarangayGraphs rows={visible} childrenOnly={age === 'under18'} />
          <table className="sr-only"><caption>Registry counts by barangay</caption>
            <thead><tr><th>Barangay</th><th>Male</th><th>Female</th><th>Total</th></tr></thead>
            <tbody>{visible.map(r => <tr key={r.barangayId}><th>{r.name}</th><td>{r.male ?? 'No data'}</td><td>{r.female ?? 'No data'}</td><td>{r.total ?? 'No data'}</td></tr>)}</tbody>
          </table>
        </>}
    </>}
  </section>;
}
