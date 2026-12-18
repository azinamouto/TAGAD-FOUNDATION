import { useEffect, useState } from 'react';
import { Building2, CircleDollarSign, FileCheck2, ListChecks } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import type { PublicOffice } from '../../types/public.types';
import { pesos, PublicDirectory, RecordTitle } from './PublicDirectory';

const loadPlans = (year: number, officeId: string) => publicApi.getGADPlans({ year, officeId: officeId || undefined });

export function PublicGADPlans() {
  const [offices, setOffices] = useState<PublicOffice[]>([]);
  useEffect(() => {
    publicApi.getOffices().then(setOffices).catch(() => setOffices([]));
  }, []);

  return <PublicDirectory title={<>Approved GAD <mark>Plans</mark></>}
    intro="Find each office’s approved activities, who they’re for, and how the GAD budget is allocated."
    heading="Approved plans" prefix="plans" placeholder="Search activities, issues..."
    filterLabel="Office" options={<>
      <option value="">All municipal offices</option>
      {offices.map(o => <option key={o.id} value={o.id}>{o.name} ({o.code})</option>)}
    </>}
    load={loadPlans} searchable={p => [p.office, p.officeName, ...p.items.flatMap(i => [i.activity, i.genderIssue, i.targetGroup])]}
    metrics={rows => [
      { icon: FileCheck2, label: 'Approved plans', value: rows.length },
      { icon: CircleDollarSign, label: 'GAD budget', value: pesos(rows.reduce((sum, p) => sum + p.gadBudget, 0)) },
      { icon: ListChecks, label: 'Planned activities', value: rows.reduce((sum, p) => sum + p.items.length, 0) },
    ]}>
    {p => <>
      <RecordTitle icon={Building2} title={p.officeName === p.office ? p.office : p.officeName + ' (' + p.office + ')'}
        context={<>FY {p.fiscalYear} · {p.items.length} {p.items.length === 1 ? 'activity' : 'activities'}</>}
        highlight={pesos(p.gadBudget)} />
      {!p.items.length && <div className="public-detail">No activities listed for this plan.</div>}
      {p.items.map(item => <div className="public-detail" key={item.id}>
        <h3>{item.activity}</h3>
        <dl>
          <div><dt>Gender issue or mandate</dt><dd>{item.genderIssue}</dd></div>
          <div><dt>Target group</dt><dd>{item.targetGroup}</dd></div>
          <div><dt>Performance indicator</dt><dd>{item.performanceIndicator}</dd></div>
          <div><dt>Budget</dt><dd>{pesos(item.budget)} · {item.fundSource}</dd></div>
        </dl>
      </div>)}
    </>}
  </PublicDirectory>;
}
