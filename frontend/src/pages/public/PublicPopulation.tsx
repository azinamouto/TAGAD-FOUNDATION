import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { publicApi, type PopulationRelease, type PublicPlace } from '../../api/publicApi';
import { DemographicComparison } from './DemographicComparison';
import { PortalEmptyState, PortalErrorState, PortalFieldSearch, PortalFieldSelect, PortalLoadingState } from './PublicPortalUI';

const formatDate = (value: string) => new Date(value).toLocaleString('en-PH', {
  timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
});

function readablePeriod(period: string) {
  const [year, part] = period.split('-');
  if (!part) return year;
  if (/^Q[1-4]$/.test(part)) return part + ' ' + year;
  if (!/^(0[1-9]|1[0-2])$/.test(part)) return period;
  return new Date(Number(year), Number(part) - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
}

export function PublicPopulation() {
  const [params, setParams] = useSearchParams();
  const [reports, setReports] = useState<PopulationRelease[] | null>(null);
  const [directory, setDirectory] = useState<PublicPlace[]>([]);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setReports(null);
    setFailed(false);
    publicApi.getPopulation(controller.signal)
      .then(data => { if (!controller.signal.aborted) { setReports(data.releases); setDirectory(data.directory); } })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const refresh = () => setRevision(n => n + 1);
    // Initial navigation already fetched the release. Revalidate on back/forward cache restores.
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', restore);
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('pageshow', restore); };
  }, []);

  const selected = params.get('release');
  const report = selected ? reports?.find(r => r.releaseId === selected) : reports?.[0];
  const periodLabel = (item: PopulationRelease) => {
    const samePeriod = reports?.filter(other => other.period === item.period) ?? [];
    const period = readablePeriod(item.period);
    return samePeriod.length > 1 ? `${period} · Report ${samePeriod.length - samePeriod.indexOf(item)}` : period;
  };
  const reported = report?.rows.filter(row => row.male !== null).length ?? 0;
  const partial = reported < 25;

  const rows = report?.rows.filter(row => !code || row.code === code).map(row => ({
    id: row.code, name: row.barangayName, male: row.male, female: row.female,
    total: row.male === null || row.female === null ? null : row.male + row.female,
  })) ?? [];
  const totals = rows.reduce<{ male: number; female: number; total: number } | null>((sum, row) => {
    if (row.total === null || row.male === null || row.female === null) return sum;
    return { male: (sum?.male ?? 0) + row.male, female: (sum?.female ?? 0) + row.female, total: (sum?.total ?? 0) + row.total };
  }, null);
  const refresh = () => setRevision(n => n + 1);
  const matches = directory.filter(place => place.barangayName.toLowerCase().includes(query.trim().toLowerCase()));

  return <section aria-label="Published population counts" className="public-population-view">
    <div className="gad-pub-filter-bar gad-pub-filter-row demo-filters">
      <h2 className="gad-pub-h3">Population by barangay</h2>
      {report && <>
        <PortalFieldSelect id="population-period" label="Reporting period" variant="grow" value={report.releaseId}
          onChange={release => { setCode(''); setParams({ release }); }}>
          {reports.map(item => <option key={item.releaseId} value={item.releaseId}>{periodLabel(item)}</option>)}
        </PortalFieldSelect>
        <PortalFieldSelect id="population-barangay" label="Barangay" variant="grow" value={code} onChange={setCode}>
          <option value="">All 25 barangays</option>
          {report.rows.map(row => <option key={row.code} value={row.code}>{row.barangayName}</option>)}
        </PortalFieldSelect>
      </>}
      <button className="gad-pub-btn-outline" disabled={!reports && !failed} onClick={refresh}>
        <RefreshCw size={16} aria-hidden />Refresh
      </button>
    </div>
    {failed ? <PortalErrorState standalone title="We couldn’t load published reports." onRetry={refresh} /> :
      !reports ? <PortalLoadingState standalone title="Loading published reports" /> :
      !report ? <>
        <PortalEmptyState standalone
          title={selected ? 'This report is no longer available' : 'No population report published yet'}
          description={selected ? 'This link may point to an older report.' : directory.length
            ? 'You can still look up your barangay below.' : 'Check back here for the first published counts.'}
          resetLabel="View latest report"
          onReset={selected && reports.length ? () => { setCode(''); setParams({}); } : undefined} />
        {!reports.length && directory.length > 0 && <section className="gad-pub-panel demo-directory">
          <div className="gad-pub-section-head-row">
            <h3 className="gad-pub-h3">All {directory.length} barangays</h3>
            <PortalFieldSearch id="population-search" label="Find a barangay" placeholder="Search by name" value={query} onChange={setQuery} />
          </div>
          <ul aria-label="Barangay directory">
            {matches.map(place => <li key={place.code}>{place.barangayName}</li>)}
          </ul>
          {!matches.length && <p role="status">No matching barangays.</p>}
        </section>}
      </> : <>
        <div className="demo-coverage">
          <div>
            <p><strong>{partial ? 'Partial report' : 'Talibon'}</strong> · {reported} of 25 barangays reported</p>
            <progress max={25} value={reported} aria-label="Reporting coverage" />
          </div>
          <p>Published {formatDate(report.publishedAt)}</p>
        </div>
        {partial && <p className="demo-explainer">Only reporting barangays count toward this total. “No report” means the counts are missing. A confirmed zero appears as 0.</p>}
        <DemographicComparison key={report.releaseId + ':' + code} rows={rows} totals={totals}
          title={code ? rows[0]?.name : partial ? 'Reporting barangays' : 'Talibon population'} />
      </>}
  </section>;
}
