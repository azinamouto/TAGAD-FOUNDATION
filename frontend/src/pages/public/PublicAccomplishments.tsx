import { ChartPie, ClipboardCheck, Users } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { pesos, PublicDirectory, RecordTitle } from './PublicDirectory';

const loadReports = (year: number, quarter: string) =>
  publicApi.getAccomplishments({ year, quarter: quarter ? Number(quarter) : undefined });

export function PublicAccomplishments() {
  return <PublicDirectory title={<>GAD <mark>Accomplishments</mark></>}
    intro="See what municipal offices delivered each quarter, how much they spent, and how many people took part."
    heading="Accomplishment reports" prefix="accomp" placeholder="Search output or office..."
    filterLabel="Quarter" options={<>
      <option value="">All quarters</option>
      <option value="1">Q1 (Jan – Mar)</option>
      <option value="2">Q2 (Apr – Jun)</option>
      <option value="3">Q3 (Jul – Sep)</option>
      <option value="4">Q4 (Oct – Dec)</option>
    </>}
    load={loadReports} searchable={a => [a.activityTitle, a.actualOutput, a.outputSummary, a.office]}
    metrics={rows => [
      { icon: ClipboardCheck, label: 'Reports', value: rows.length },
      { icon: ChartPie, label: 'Amount spent', value: pesos(rows.reduce((sum, a) => sum + a.actualBudgetUsed, 0)) },
      { icon: Users, label: 'Reported participation', value: rows.reduce((sum, a) => sum + a.totalBeneficiaries, 0) },
    ]}>
    {a => <>
      <RecordTitle icon={ClipboardCheck} title={a.activityTitle}
        context={[a.quarter ? 'Q' + a.quarter : 'Quarter unassigned', 'FY ' + a.fiscalYear, a.office].filter(Boolean).join(' · ')}
        highlight={pesos(a.actualBudgetUsed) + ' spent'} />
      <div className="public-detail">
        {a.actualOutput && <p>{a.actualOutput}</p>}
        {a.outputSummary && <p>{a.outputSummary}</p>}
        <dl>
          <div><dt>Total participation</dt><dd>{a.totalBeneficiaries.toLocaleString()}</dd></div>
          <div><dt>Female</dt><dd>{a.actualFemale.toLocaleString()}</dd></div>
          <div><dt>Male</dt><dd>{a.actualMale.toLocaleString()}</dd></div>
        </dl>
      </div>
    </>}
  </PublicDirectory>;
}
