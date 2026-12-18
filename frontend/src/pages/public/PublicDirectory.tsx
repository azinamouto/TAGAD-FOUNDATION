import { useState, type ReactNode } from 'react';
import { ChevronDown, SearchX, type LucideIcon } from 'lucide-react';
import { Notice, PublicPage, RequestStatus, SearchField, usePublicData, YearSelect } from './PublicPage';

export const pesos = new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format;

type Metric = { icon: LucideIcon; label: string; value: string | number };

interface DirectoryProps<T> {
  title: ReactNode;
  intro: string;
  heading: string;
  prefix: string;
  filterLabel: string;
  options: ReactNode;
  placeholder: string;
  load: (year: number, filter: string) => Promise<T[]>;
  searchable: (row: T) => (string | null)[];
  metrics: (rows: T[]) => Metric[];
  children: (row: T) => ReactNode;
}

export function PublicDirectory<T extends { id: string }>(props: DirectoryProps<T>) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(6);
  const { data, failed, retry } = usePublicData(props.load, year, filter);
  const query = search.trim().toLowerCase();
  function clearFilters() {
    setFilter('');
    setSearch('');
    setLimit(6);
  }
  const results = data?.filter(row => !query || props.searchable(row).some(field => field?.toLowerCase().includes(query))) ?? [];

  return <PublicPage title={props.title} intro={props.intro}>
    <div className="overview-card public-filters">
      <SearchField label="Search" placeholder={props.placeholder} value={search}
        onChange={value => { setSearch(value); setLimit(6); }} />
      <YearSelect id={props.prefix + '-year'} year={year} onChange={value => { setYear(value); setLimit(6); }} />
      <label>{props.filterLabel}
        <select id={props.prefix + '-' + props.filterLabel.toLowerCase()} value={filter}
          onChange={e => { setFilter(e.target.value); setLimit(6); }}>{props.options}</select>
      </label>
    </div>
    {!data ? <RequestStatus failed={failed} retry={retry} label={props.heading.toLowerCase()} /> :
      !results.length ? <Notice icon={SearchX} title={'No ' + props.heading.toLowerCase() + ' found'}>
        {query || filter ? <>
          <p>Try a different search or clear the filters for {year}.</p>
          <button className="overview-button overview-button-secondary" onClick={clearFilters}>
            Clear filters
          </button>
        </> : <p>There are no public records for {year}. Try another fiscal year.</p>}
      </Notice> : <>
        <section className="public-metrics" aria-label="Summary of matching records">
          {props.metrics(results).map(({ icon: Icon, label, value }) => <div className="overview-card overview-figure" key={label}>
            <div className="overview-figure-label"><span className="overview-icon"><Icon size={17} aria-hidden /></span>{label}</div>
            <div className="overview-number">{value.toLocaleString()}</div>
          </div>)}
        </section>
        <section className="public-records">
          <div className="overview-section-header">
            <h2>{props.heading}</h2>
            <div className="public-results">
              <p role="status">Showing {Math.min(limit, results.length)} of {results.length}</p>
              {(query || filter) && <button onClick={clearFilters}>Clear filters</button>}
            </div>
          </div>
          <div className="overview-card public-list">
            {results.slice(0, limit).map(row => <details className="public-record" key={row.id}>
              {props.children(row)}
            </details>)}
          </div>
          {limit < results.length && <button className="overview-button overview-button-secondary" onClick={() => setLimit(limit + 6)}>
            Show more
          </button>}
        </section>
      </>}
  </PublicPage>;
}

export function RecordTitle({ title, context, highlight, icon: Icon }: {
  title: string; context: ReactNode; highlight: ReactNode; icon: LucideIcon;
}) {
  return <summary>
    <span className="overview-icon"><Icon size={19} aria-hidden /></span>
    <span className="public-record-title"><strong>{title}</strong><span>{context}</span></span>
    <span className="public-highlight">{highlight}</span>
    <ChevronDown size={18} aria-hidden />
  </summary>;
}
