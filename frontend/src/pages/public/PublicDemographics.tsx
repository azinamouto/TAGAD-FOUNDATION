import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardList, RefreshCw, UsersRound } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import type { PublicBarangay } from '../../types/public.types';
import { DemographicComparison } from './DemographicComparison';
import { PublicPopulation } from './PublicPopulation';
import { Notice, PublicPage, RequestStatus, usePublicData, YearSelect } from './PublicPage';

export function PublicDemographics() {
  const [params] = useSearchParams();
  const registry = params.get('view') === 'programs';
  return <PublicPage title={<mark>Demographics</mark>} intro={registry
    ? 'See how many people registered for GAD programs each year. These figures are separate from population counts.'
    : 'How many people live in your barangay? Explore the latest published counts or choose an earlier report.'}
    actions={<nav aria-label="Demographic views" className="overview-actions">
      {([['Population', '/demographics', UsersRound], ['GAD participants', '/demographics?view=programs', ClipboardList]] as const)
        .map(([label, path, Icon], i) => <Link key={path} to={path} aria-current={Number(registry) === i ? 'page' : undefined}
          className={'overview-button ' + (Number(registry) === i ? 'overview-button-white' : 'overview-button-outline')}>
          <Icon aria-hidden size={17} />{label}
        </Link>)}
    </nav>}>
    {registry ? <ProgramRegistry /> : <PublicPopulation />}
  </PublicPage>;
}

const loadParticipants = (year: number, barangayId: string) =>
  publicApi.getDemographics({ year, barangayId: barangayId || undefined });

function ProgramRegistry() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [id, setId] = useState('');
  const [barangays, setBarangays] = useState<PublicBarangay[]>([]);
  const { data, failed, retry } = usePublicData(loadParticipants, year, id);
  useEffect(() => {
    publicApi.getBarangays().then(setBarangays).catch(() => setBarangays([]));
  }, []);
  const totals = data?.totals;
  const selected = barangays.find(b => b.id === id);

  return <>
    <div className="overview-card public-filters">
      <h2>GAD participants</h2>
      <YearSelect id="demographics-year" label="Year registered" year={year} onChange={setYear} />
      <label>Barangay
        <select id="demographics-barangay" value={id} onChange={e => setId(e.target.value)}>
          <option value="">All barangays</option>
          {barangays.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <button className="overview-button overview-button-secondary" onClick={retry} disabled={!data && !failed}>
        <RefreshCw size={16} aria-hidden />Refresh
      </button>
    </div>
    {!data ? <RequestStatus failed={failed} retry={retry} label="GAD participants" /> :
      !totals?.totalBeneficiaries ? <Notice icon={UsersRound} title="No GAD participants registered for this selection." /> : <>
        <DemographicComparison registry title={selected?.name ?? 'Registered participants'}
          totals={{ male: totals.male, female: totals.female, total: totals.totalBeneficiaries }}
          rows={data.byBarangay.filter(row => !id || row.total > 0)
            .map((row, index) => ({ ...row, name: row.barangay, id: String(index) }))} />
        {!!data.bySector.length && <details className="overview-card demo-sectors">
          <summary>Participation by sector</summary>
          <div className="overview-sectors">
            {data.bySector.map(s => <div key={s.sector}>
              <p>{s.sector}</p><strong>{s.count.toLocaleString()}</strong> {s.percentage?.toFixed(1)}{s.percentage != null && '%'}
            </div>)}
          </div>
        </details>}
      </>}
  </>;
}
