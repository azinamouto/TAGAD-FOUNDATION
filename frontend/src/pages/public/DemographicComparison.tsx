import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChartBar, ChartPie, Search } from 'lucide-react';
import './demographics.css';

type Counts = { male: number | null; female: number | null; total: number | null };
export type ComparisonRow = Counts & { id: string; name: string };
type SortKey = 'name' | 'male' | 'female' | 'total';
const format = (n: number | null) => n === null ? 'No data' : n.toLocaleString();
const share = (value: number, total: number) => (value / total * 100).toFixed(2) + '%';

function Distribution({ counts, title, registry, reset, overall }: {
  counts: Counts | null; title: string; registry: boolean; reset?: () => void; overall: number | null;
}) {
  const { male, female, total } = counts ?? { male: null, female: null, total: null };
  const hasShare = total !== null && total > 0;
  return <section className="overview-card demo-distribution" aria-live="polite">
    <div className="overview-chart-heading">
      <h3>{title}</h3>
      {reset && <button className="demo-reset" onClick={reset}>Clear selection</button>}
    </div>
    <dl aria-label={registry ? 'Participant summary' : 'Recorded counts summary'} className="demo-summary">
      <div className={hasShare ? 'demo-total' : 'demo-total demo-no-share'}
        style={hasShare ? { background: `conic-gradient(var(--female) ${female / total * 100}%, var(--male) 0)` } : undefined}>
        <dt>{registry ? 'Participants' : 'Total recorded'}</dt><dd>{format(total)}</dd>
      </div>
      <div><dt><i className="demo-male" />Male</dt><dd>{format(male)}</dd></div>
      <div><dt><i className="demo-female" />Female</dt><dd>{format(female)}</dd></div>
    </dl>
    {hasShare ? <div className="demo-shares">
      <span>Male {share(male, total)}</span><span>Female {share(female, total)}</span>
    </div> : <p className="overview-data-note">{total === 0
      ? 'Percentages are unavailable because the recorded total is zero.'
      : 'No counts published for this barangay yet.'}</p>}
    {reset && hasShare && overall > 0 && <p className="demo-context">
      <strong>{share(total, overall)}</strong> of {registry ? 'the participants in this view are from' : 'the people counted in this report live in'} {title}.
    </p>}
  </section>;
}

export function DemographicComparison({ rows, totals, title, registry = false }: {
  rows: ComparisonRow[]; totals: Counts | null; title: string; registry?: boolean;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const preference = registry ? 'tagad:registry-chart' : 'tagad:counts-chart';
  const [circles, setCircles] = useState(() => {
    try { return sessionStorage.getItem(preference) === 'circles'; } catch { return false; }
  });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({ key: 'total', ascending: false });
  const focus = rows.find(row => row.id === selected);
  const maximum = Math.max(1, ...rows.flatMap(row => [row.male ?? 0, row.female ?? 0]));
  const visible = rows.filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const key = sort.key;
      if (key !== 'name' && (a.total === null || b.total === null)) return Number(a.total === null) - Number(b.total === null);
      const difference = key === 'name' ? a.name.localeCompare(b.name) : a[key] - b[key];
      return sort.ascending ? difference : -difference;
    });

  function switchChart(next: boolean) {
    setCircles(next);
    try { sessionStorage.setItem(preference, next ? 'circles' : 'bars'); } catch { /* Storage is optional. */ }
  }

  return <div className="demo-grid" ref={grid}>
    <Distribution counts={focus ?? totals} title={focus?.name ?? title} registry={registry} overall={totals?.total ?? null}
      reset={focus ? () => setSelected('') : undefined} />
    <section className="overview-card demo-comparison" aria-label="Compare barangays">
      <div className="overview-chart-heading">
        <h3>{rows.length === 1 ? 'Barangay breakdown' : 'Compare barangays'}</h3>
        <div className="demo-switch" role="group" aria-label="Chart style">
          <button aria-pressed={!circles} onClick={() => switchChart(false)}><ChartBar size={16} aria-hidden />Bars</button>
          <button aria-pressed={circles} onClick={() => switchChart(true)}><ChartPie size={16} aria-hidden />Circles</button>
        </div>
      </div>
      {rows.length > 1 && <div className="demo-tools">
        <span className="public-search"><Search size={16} aria-hidden />
          <input type="search" aria-label="Find a barangay" placeholder="Find a barangay" value={query}
            onChange={e => { setQuery(e.target.value); setSelected(''); }} />
        </span>
        <p className="overview-data-note">{query ? `${visible.length} of ${rows.length} barangays` : 'Choose a barangay to see its breakdown.'}</p>
      </div>}
      <div className="demo-table" tabIndex={0} role="region" aria-label={registry ? 'Participant table' : 'Population table'}>
        <table>
          <caption className="overview-sr-only">{registry ? 'GAD participants' : 'Published counts'} by barangay</caption>
          <thead><tr>
            {(['name', 'female', 'male', 'total'] as const).map(key => {
              const Icon = sort.key !== key ? ArrowUpDown : sort.ascending ? ArrowUp : ArrowDown;
              return <th scope="col" key={key} aria-sort={sort.key === key ? sort.ascending ? 'ascending' : 'descending' : undefined}>
                <button onClick={() => setSort({ key, ascending: sort.key === key ? !sort.ascending : key === 'name' })}>
                  {key === 'name' ? 'Barangay' : key === 'female' ? 'Female' : key === 'male' ? 'Male' : 'Total'}
                  <Icon size={13} aria-hidden />
                </button>
              </th>;
            })}
            <th scope="col">{circles ? 'Shares' : 'Counts'}</th>
          </tr></thead>
          <tbody>
            {visible.map(row => <tr key={row.id} className={focus === row ? 'demo-selected' : undefined}>
              <th scope="row">{rows.length === 1 ? row.name :
                <button onClick={() => {
                  setSelected(focus === row ? '' : row.id);
                  if (grid.current && grid.current.getBoundingClientRect().top < 65) grid.current.scrollIntoView();
                }} aria-pressed={focus === row}>
                  {row.name}
                </button>}</th>
              {row.total === null ? <td colSpan={4}><figure className="demo-missing">No report</figure></td> : <>
                {(['female', 'male'] as const).map(key => <td key={key}>
                  <i className={'demo-' + key} />{format(row[key])}
                  {circles && row.total > 0 && <small>{share(row[key], row.total)}</small>}
                </td>)}
                <td><strong>{format(row.total)}</strong></td>
                <td><figure aria-hidden>
                  {circles ? row.total > 0 && <span className="share-ring"
                    style={{ background: `conic-gradient(var(--female) ${row.female / row.total * 100}%, var(--male) 0)` }} />
                    : (['female', 'male'] as const).map(key => <span className="demo-track" key={key}>
                      <span className={'demo-' + key} style={{ width: (row[key] / maximum * 100) + '%' }} />
                    </span>)}
                </figure></td>
              </>}
            </tr>)}
          </tbody>
        </table>
        {!visible.length && <p role="status">{query ? 'No matching barangays.' : 'No barangay breakdown available.'}</p>}
      </div>
    </section>
  </div>;
}
