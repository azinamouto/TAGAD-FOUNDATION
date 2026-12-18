import { useEffect, useState, type ReactNode } from 'react';
import { CircleAlert, Search, type LucideIcon } from 'lucide-react';
import './overview.css';
import './public.css';

export function PublicPage({ title, intro, actions, children }: {
  title: ReactNode; intro: string; actions?: ReactNode; children: ReactNode;
}) {
  return <div className="tagad-overview public-page">
    <section className="overview-hero" aria-labelledby="public-title">
      <div className="overview-hero-photo" aria-hidden />
      <div className="overview-hero-overlay" aria-hidden />
      <div className="overview-container overview-hero-grid">
        <div className="overview-hero-copy">
          <p className="overview-eyebrow"><span aria-hidden />GAD Transparency Portal · Talibon, Bohol</p>
          <h1 id="public-title">{title}</h1>
          <p className="overview-intro">{intro}</p>
          {actions}
        </div>
        <img className="overview-community" src="/overview-community.svg" width="600" height="350" alt="" />
      </div>
    </section>
    <div className="overview-container public-content">{children}</div>
  </div>;
}

export function YearSelect({ id, year, onChange }: { id: string; year: number; onChange: (year: number) => void }) {
  return <label>Fiscal year
    <select id={id} value={year} onChange={e => onChange(Number(e.target.value))}>
      {Array.from({ length: new Date().getFullYear() - 2023 }, (_, i) => new Date().getFullYear() - i)
        .map(value => <option key={value}>{value}</option>)}
    </select>
  </label>;
}

export function SearchField({ label, placeholder, value, onChange }: {
  label: string; placeholder: string; value: string; onChange: (value: string) => void;
}) {
  return <label className="public-search">{label}
    <span><Search size={16} aria-hidden />
      <input type="search" placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />
    </span>
  </label>;
}

export function Notice({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return <div className="overview-card public-notice" role="status">
    <span className="overview-icon"><Icon size={23} aria-hidden /></span>
    <h3>{title}</h3>{children}
  </div>;
}

export function RequestStatus({ failed, retry, label }: { failed: boolean; retry: () => void; label: string }) {
  return failed ? <div className="overview-error" role="alert">
    <span className="overview-error-icon"><CircleAlert size={21} aria-hidden /></span>
    <div><h3>We couldn’t load {label}.</h3><p>Check your connection and try again.</p></div>
    <button onClick={retry} className="overview-button overview-button-secondary">Retry</button>
  </div> : <div className="overview-card overview-loading-card" role="status">
    <span className="overview-sr-only">Loading {label}…</span>
    <div className="overview-skeleton overview-skeleton-title" /><div className="overview-skeleton overview-skeleton-chart" />
  </div>;
}

// Ignore late responses when visitors change the year or filter in quick succession.
export function usePublicData<T>(load: (year: number, filter: string) => Promise<T>, year: number, filter: string) {
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setData(null);
    setFailed(false);
    load(year, filter).then(result => {
      if (current) setData(result);
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [load, year, filter, revision]);
  return { data, failed, retry: () => setRevision(n => n + 1) };
}
