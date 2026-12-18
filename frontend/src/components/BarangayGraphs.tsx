import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChartBar, ChartPie, ChevronDown, UsersRound } from 'lucide-react';
import api from '../api/axios';
import { Button } from './ui/button';

type Counts = {
  barangayId: string;
  name: string;
  male: number | null;
  female: number | null;
  total: number | null;
};

type ChartStyle = 'bars' | 'circles';

export function BarangayGraphs({ rows, childrenOnly = false, registry = false, publicView = false }: {
  rows: Counts[]; childrenOnly?: boolean; registry?: boolean; publicView?: boolean;
}) {
  const preference = registry ? 'tagad:registry-chart' : 'tagad:counts-chart';
  const [style, setStyle] = useState<ChartStyle>(() => {
    try { return sessionStorage.getItem(preference) === 'circles' ? 'circles' : 'bars'; }
    catch { return 'bars'; }
  });
  function chooseStyle(next: ChartStyle) {
    setStyle(next);
    try { sessionStorage.setItem(preference, next); } catch { /* The chart still works without storage. */ }
  }
  const maximum = Math.max(1, ...rows.flatMap(row => [row.male ?? 0, row.female ?? 0]));
  const title = registry ? 'Registry by barangay' : 'Compare barangays';
  return <section className="gad-report-chart comparison" aria-label={title}>
    <div className="comparison-header">
      <h3>{title}</h3>
      <div role="group" aria-label="Chart style" className="chart-switch">
        {([['bars', 'Bars', ChartBar], ['circles', 'Circles', ChartPie]] as const).map(([type, label, Icon]) =>
          <button type="button" key={type} onClick={() => chooseStyle(type)} aria-pressed={style === type}>
            <Icon size={18} aria-hidden />{label}
          </button>)}
      </div>
    </div>
    <div role="img" aria-label="Male and female comparison chart" className="comparison-grid">
      {rows.map(row => {
        const shares = row.total && row.total > 0 && row.male !== null && row.female !== null
          ? { male: row.male / row.total * 100, female: row.female / row.total * 100 } : null;
        return <figure key={row.barangayId}>
          <figcaption>
            <span>{row.name}</span>
            {row.total !== null && <span>Total {row.total.toLocaleString()}</span>}
          </figcaption>
          {row.total === null ? <div className="text-sm text-muted-foreground">
            {publicView ? 'No report' : registry ? 'No records' : 'No data'}
            {publicView && style === 'bars' && <div className="comparison-track mt-2" aria-hidden />}
          </div> :
          <div className="comparison-body">
            {style === 'circles' && shares && <svg aria-hidden viewBox="0 0 40 40" className="share-ring">
              <circle cx="20" cy="20" r="16" stroke="var(--chart-2)" />
              <circle cx="20" cy="20" r="16" stroke="var(--chart-1)" pathLength="100" transform="rotate(-90 20 20)"
                strokeDasharray={`${shares.male} 100`} />
            </svg>}
            <div className="min-w-0 flex-1 space-y-2">
              {(['male', 'female'] as const).map(key => {
                const color = key === 'male' ? 'var(--chart-1)' : 'var(--chart-2)';
                const label = key === 'male' ? childrenOnly ? 'Boys' : 'Male' : childrenOnly ? 'Girls' : 'Female';
                const value = row[key];
                return <div key={key} className="comparison-line">
                  <span><i style={{ background: color }} />{label}</span>
                  {style === 'bars' && value !== null && <span className="comparison-track">
                    <span style={{ background: color, width: (value / maximum * 100) + '%' }} />
                  </span>}
                  <strong>{value?.toLocaleString() ?? 'No data'}</strong>
                  {shares && <span className="share-value">{shares[key].toFixed(2)}%</span>}
                </div>;
              })}
            </div>
          </div>}
        </figure>;
      })}
    </div>
  </section>;
}

export function RegistryGraphs() {
  const [open, setOpen] = useState(false);
  const [age, setAge] = useState('under18');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Counts[] | null>(null);
  const [failed, setFailed] = useState(false);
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
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [age, open, revision]);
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
          <BarangayGraphs registry rows={visible} childrenOnly={age === 'under18'} />
          <table className="sr-only"><caption>Registry counts by barangay</caption>
            <thead><tr><th>Barangay</th><th>Male</th><th>Female</th><th>Total</th></tr></thead>
            <tbody>{visible.map(r => <tr key={r.barangayId}><th>{r.name}</th><td>{r.male ?? 'No data'}</td><td>{r.female ?? 'No data'}</td><td>{r.total ?? 'No data'}</td></tr>)}</tbody>
          </table>
        </>}
    </>}
  </section>;
}
