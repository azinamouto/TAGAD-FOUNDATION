import { BriefcaseBusiness, CircleDollarSign, ChartPie } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { pesos, PublicDirectory, RecordTitle } from './PublicDirectory';

const loadPrograms = (year: number, sector: string) => publicApi.getPrograms({ year, sector: sector || undefined });

export function PublicPrograms() {
  return <PublicDirectory title={<>Municipal GAD <mark>Programs</mark></>}
    intro="Explore Talibon’s programs, the offices behind them, and how spending and participation compare with targets."
    heading="Programs" prefix="programs" placeholder="Search programs or office..."
    filterLabel="Sector" options={<>
      <option value="">All sectors</option>
      <option value="Health">Health &amp; Nutrition</option>
      <option value="Social Protection">Social Protection</option>
      <option value="Agriculture">Agriculture &amp; Fisheries</option>
      <option value="Education">Education &amp; Youth</option>
      <option value="Infrastructure">Infrastructure &amp; Sanitation</option>
      <option value="Governance">Governance &amp; Gender Mainstreaming</option>
    </>}
    load={loadPrograms} searchable={p => [p.title, p.description, p.office, p.officeName]}
    metrics={rows => [
      { icon: BriefcaseBusiness, label: 'Programs', value: rows.length },
      { icon: CircleDollarSign, label: 'Allocated budget', value: pesos(rows.reduce((sum, p) => sum + p.budgetTarget, 0)) },
      { icon: ChartPie, label: 'Amount spent', value: pesos(rows.reduce((sum, p) => sum + p.budgetActual, 0)) },
    ]}>
    {p => {
      const percent = p.budgetTarget > 0 ? 100 * p.budgetActual / p.budgetTarget : null;
      return <>
        <RecordTitle icon={BriefcaseBusiness} title={p.title}
          context={[p.officeName || p.office, p.sector, 'FY ' + p.fiscalYear].filter(Boolean).join(' · ')}
          highlight={<span className="public-badge">{p.status.toLowerCase()}</span>} />
        <div className="public-detail">
          {p.description && <p>{p.description}</p>}
          <dl>
            <div><dt>Allocated</dt><dd>{pesos(p.budgetTarget)}</dd></div>
            <div><dt>Spent</dt><dd>{pesos(p.budgetActual)} {percent !== null && '(' + percent.toFixed(1) + '%)'}</dd></div>
            <div><dt>Female participants / target</dt><dd>{p.actualFemale.toLocaleString()} / {p.targetFemale.toLocaleString()}</dd></div>
            <div><dt>Male participants / target</dt><dd>{p.actualMale.toLocaleString()} / {p.targetMale.toLocaleString()}</dd></div>
          </dl>
        </div>
      </>;
    }}
  </PublicDirectory>;
}
