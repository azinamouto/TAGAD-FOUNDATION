import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CircleCheck, FileClock, RefreshCw } from 'lucide-react';
import { publicApi, type PopulationRelease } from '../../api/publicApi';
import { BarangayGraphs } from '../../components/BarangayGraphs';
import { CountSummary } from '../../components/EmptyStatistics';
import { Button } from '../../components/ui/button';

const formatDate = (value: string) => new Date(value).toLocaleString('en-PH', {
  timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
});

export function PublicPopulation() {
  const [params, setParams] = useSearchParams();
  const [reports, setReports] = useState<PopulationRelease[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setReports(null);
    setFailed(false);
    publicApi.getPopulation(controller.signal)
      .then(data => { if (!controller.signal.aborted) setReports(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const refresh = () => setRevision(n => n + 1);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('pageshow', refresh); };
  }, []);

  const selected = params.get('release');
  const report = selected ? reports?.find(r => r.releaseId === selected) : reports?.[0];
  const periodLabel = (item: PopulationRelease) => {
    const samePeriod = reports?.filter(other => other.period === item.period) ?? [];
    return samePeriod.length > 1 ? `${item.period} · Report ${samePeriod.length - samePeriod.indexOf(item)}` : item.period;
  };
  const rows = report?.rows.filter(row => !code || row.code === code).map(row => ({
    barangayId: row.code, name: row.barangayName, male: row.male, female: row.female, total: row.male + row.female,
  })) ?? [];
  const totals = rows.reduce((sum, row) => ({
    male: sum.male + row.male, female: sum.female + row.female, total: sum.total + row.total,
  }), { male: 0, female: 0, total: 0 });

  return <section className="analytics-panel counts-panel public-population" aria-label="Published population counts">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>Population by barangay</h2>
      <Button variant="outline" disabled={!reports && !failed} onClick={() => setRevision(n => n + 1)}>
        <RefreshCw aria-hidden />Refresh
      </Button>
    </div>
    {failed ? <p role="alert">We couldn’t load published reports. Please refresh to try again.</p>
      : !reports ? <p role="status">Loading published reports…</p>
      : !report ? <div className="grid justify-items-center gap-3 rounded-xl bg-muted px-4 py-12 text-center" role="status">
        <FileClock className="size-10 text-primary" aria-hidden />
        <h3 className="text-xl font-semibold">{selected ? 'This report is no longer available' : 'No population report published yet'}</h3>
        <p className="max-w-md text-muted-foreground">Counts appear here after all 25 barangays have reported for the same period and the report is approved for public release.</p>
        {selected && !!reports.length && <Button onClick={() => { setCode(''); setParams({}); }}>View latest report</Button>}
      </div> : <>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 font-medium">Reporting period
            <select className="h-11 w-full min-w-0 rounded-lg border bg-card px-3 font-normal" aria-label="Reporting period" value={report.releaseId}
              onChange={e => { setCode(''); setParams({ release: e.target.value }); }}>
              {reports.map(item => <option key={item.releaseId} value={item.releaseId}>
                {periodLabel(item)}
              </option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1 font-medium">Barangay
            <select className="h-11 w-full min-w-0 rounded-lg border bg-card px-3 font-normal" aria-label="Barangay" value={code} onChange={e => setCode(e.target.value)}>
              <option value="">All 25 barangays</option>
              {report.rows.map(row => <option key={row.code} value={row.code}>{row.barangayName}</option>)}
            </select>
          </label>
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleCheck className="size-5 shrink-0 text-emerald-700" aria-hidden />
          {code ? rows[0]?.name : 'Talibon'} · 25 of 25 barangays reported · Published {formatDate(report.publishedAt)}
        </p>
        {rows.length > 0 ? <>
          <CountSummary totals={totals} />
          <BarangayGraphs rows={rows} />
          <div className="table-scroll" role="region" aria-label="Population table" tabIndex={0}>
            <table className="analytics-table"><caption>Population counts for {report.period}</caption>
              <thead><tr>{['Barangay', 'Male', 'Female', 'Total'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{rows.map(row => <tr key={row.barangayId}><th scope="row">{row.name}</th>
                <td>{row.male.toLocaleString()}</td><td>{row.female.toLocaleString()}</td><td>{row.total.toLocaleString()}</td></tr>)}</tbody>
            </table>
          </div>
        </> : <p role="status">Choose a barangay in this report.</p>}
      </>}
  </section>;
}
