import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from 'recharts';
import { CircleDollarSign, ChartPie, MapPin, Users, Scale, CircleAlert } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { PublicDashboardData } from '../../types/public.types';
import './overview.css';

export const LandingPage: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [data, setData] = useState<PublicDashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardData = async (year: number) => {
    try {
      setLoading(true);
      setError(null);
      const res = await publicApi.getDashboard(year);
      setData(res);
    } catch (err: any) {
      console.error('Failed to load public dashboard:', err);
      setError(err?.response?.data?.error?.message || 'Unable to connect to municipal GAD server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(selectedYear);
  }, [selectedYear]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const summary = data?.summary;
  const bySector = data?.bySector || [];
  const byBarangay = data?.byBarangay || [];

  const topBarangays = [...byBarangay]
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  const sexDistribution = summary
    ? [
        { name: 'Female', value: summary.totalFemale, color: '#6d28d9' },
        { name: 'Male', value: summary.totalMale, color: '#c4b5fd' },
      ]
    : [];

  return (
    <div className="tagad-overview">
      <section className="overview-hero" aria-labelledby="overview-title">
        <div className="overview-hero-photo" aria-hidden="true" />
        <div className="overview-hero-overlay" aria-hidden="true" />
        <div className="overview-container overview-hero-grid">
          <div className="overview-hero-copy">
            <p className="overview-eyebrow"><span aria-hidden="true" />Republic Act No. 9710 &middot; Talibon, Bohol</p>
            <h1 id="overview-title">Gender and<br />Development<br /><mark>Transparency</mark> Portal</h1>
            <p className="overview-intro">See how Talibon spends its 5% GAD budget, who benefits, and what it delivers across all 25 barangays.</p>
            <div className="overview-actions">
              <Link to="/demographics" className="overview-button overview-button-white">View demographics</Link>
              <Link to="/public-programs" className="overview-button overview-button-outline">Browse programs</Link>
              <Link to="/public-accomplishments" className="overview-text-link">Accomplishments <span aria-hidden="true">&rarr;</span></Link>
            </div>
          </div>
          <img className="overview-community" src="/overview-community.svg" width="600" height="350" alt="Four community members in conversation: two facing each other on folding chairs and two sharing drinks at a small table, with a plant between the groups." />
        </div>
      </section>

      <div className="overview-container">
        <section className="overview-figures" aria-label="Key figures" aria-busy={loading}>
          {[
            { label: 'GAD budget', Icon: CircleDollarSign, value: summary ? new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', notation: 'compact', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(summary.totalBudgetAllocated) : '\u2014', caption: '5% of municipal budget' },
            { label: 'Utilized', Icon: ChartPie, value: summary ? `${summary.budgetUtilizationRate}%` : '\u2014', caption: 'Of allocated budget' },
            { label: 'Barangays', Icon: MapPin, value: '25 / 25', caption: 'Mainland and island' },
            { label: 'Programs', Icon: Users, value: summary ? summary.totalPrograms.toLocaleString() : '\u2014', caption: 'Recorded this year' },
          ].map(({ label, Icon, value, caption }) => (
            <article className="overview-card overview-figure" key={label}>
              <div className="overview-figure-label"><span className="overview-icon"><Icon aria-hidden="true" size={17} strokeWidth={1.7} /></span>{label}</div>
              {loading && label !== 'Barangays' ? <span className="overview-skeleton overview-number-skeleton" aria-label="Loading" /> : <div className="overview-number" title={label === 'GAD budget' && summary ? formatCurrency(summary.totalBudgetAllocated) : undefined}>{!loading && error && label !== 'Barangays' ? '\u2014' : value}</div>}
              <p>{caption}</p>
            </article>
          ))}
        </section>

        <section className="overview-performance" aria-labelledby="performance-title">
          <div className="overview-section-header">
            <div><h2 id="performance-title">Annual performance summary</h2><p>Aggregated results and expenditures for the fiscal period.</p></div>
            <div className="overview-year"><label htmlFor="year-select">Fiscal year</label>
              <select id="year-select" value={selectedYear} onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}>
                <option value={2026}>2026</option><option value={2025}>2025</option><option value={2024}>2024</option>
              </select>
            </div>
          </div>

          {loading && <div className="overview-chart-grid" role="status" aria-label="Loading dashboard data"><span className="overview-sr-only">Loading dashboard data...</span>{[0, 1].map(i => <div className="overview-card overview-loading-card" key={i}><div className="overview-skeleton overview-skeleton-title" /><div className="overview-skeleton overview-skeleton-chart" /></div>)}</div>}

          {error && !loading && <div className="overview-error" role="alert">
            <span className="overview-error-icon"><CircleAlert size={21} aria-hidden="true" /></span>
            <div><h3>Couldn't load dashboard data</h3><p>Check your connection, then try again.</p></div>
            <button type="button" onClick={() => fetchDashboardData(selectedYear)} className="overview-button overview-button-secondary">Retry</button>
          </div>}

          {!loading && !error && summary && <>
            <div className="overview-chart-grid">
              <article className="overview-card overview-chart-card">
                <div className="overview-chart-heading"><h3>Budget vs. utilized by quarter</h3><div className="overview-legend"><span><i style={{ background: '#ddd6fe' }} />Allocated</span><span><i style={{ background: '#6d28d9' }} />Utilized</span></div></div>
                <div className="overview-quarter-empty"><p>Quarterly breakdown is not available.</p><div aria-hidden="true">{['Q1', 'Q2', 'Q3', 'Q4'].map(q => <span key={q}>{q}</span>)}</div></div>
                <dl className="overview-annual-totals"><div><dt>Annual allocated</dt><dd>{formatCurrency(summary.totalBudgetAllocated)}</dd></div><div><dt>Annual utilized</dt><dd>{formatCurrency(summary.totalBudgetUsed)}</dd></div></dl>
              </article>
              <article className="overview-card overview-chart-card">
                <h3>Where the budget went</h3>
                <div className="overview-budget-categories">{['Client-focused', 'Organization-focused', 'Attributed programs'].map((label, i) => <div key={label}><div className="overview-category-label"><span>{label}</span><strong aria-label="Percentage unavailable">&mdash;</strong></div><div className={`overview-progress overview-progress-${i}`} aria-hidden="true" /></div>)}</div>
                <p className="overview-data-note">Spending by category is not available.</p>
              </article>
            </div>

            <div className="overview-chart-grid overview-reach-grid">
              <article className="overview-card overview-chart-card">
                <h3>Sex-disaggregated distribution</h3><p className="overview-data-note">{summary.totalBeneficiaries.toLocaleString()} constituents reached</p>
                <div className="overview-participant-chart">{summary.totalBeneficiaries > 0 ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={sexDistribution} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={3}>{sexDistribution.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}</Pie><Tooltip formatter={(value: any) => [`${Number(value).toLocaleString()} citizens`, 'Participants']} /></PieChart></ResponsiveContainer> : <p>No participant data recorded for {selectedYear}</p>}</div>
                <div className="overview-participant-totals"><span>Female <strong>{summary.totalFemale.toLocaleString()} ({summary.femalePercentage.toFixed(1)}%)</strong></span><span>Male <strong>{summary.totalMale.toLocaleString()} ({(100 - summary.femalePercentage).toFixed(1)}%)</strong></span></div>
              </article>
              <article className="overview-card overview-chart-card">
                <div className="overview-chart-heading"><h3>Barangay reach (top 8)</h3><Link to="/demographics?view=programs">View all 25 &rarr;</Link></div><p className="overview-data-note">Constituents served across municipal barangays</p>
                <div className="overview-barangay-chart">{topBarangays.length > 0 ? <ResponsiveContainer width="100%" height="100%"><BarChart data={topBarangays} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}><XAxis dataKey="barangay" tick={{ fontSize: 11, fill: '#57496e' }} interval={0} angle={-20} textAnchor="end" /><YAxis tick={{ fontSize: 11, fill: '#57496e' }} /><Tooltip contentStyle={{ backgroundColor: '#fff', borderColor: '#e9e5f7', borderRadius: '8px', color: '#1f1235', fontSize: '12px' }} /><Bar dataKey="female" name="Female" fill="#6d28d9" stackId="a" /><Bar dataKey="male" name="Male" fill="#c4b5fd" stackId="a" /></BarChart></ResponsiveContainer> : <p>No barangay data available for {selectedYear}</p>}</div>
                <div className="overview-legend"><span><i style={{ background: '#6d28d9' }} />Female</span><span><i style={{ background: '#c4b5fd' }} />Male</span></div>
              </article>
            </div>
            <article className="overview-card overview-sector-card"><h3>Sectoral classification</h3><p className="overview-data-note">Target priority and vulnerable groups reached by GAD initiatives</p><div className="overview-sectors">{bySector.length > 0 ? bySector.map(sec => <div key={sec.sector}><p>{sec.sector}</p><strong>{sec.count.toLocaleString()}</strong></div>) : <p>No sectoral records found.</p>}</div></article>
          </>}
        </section>
      </div>

      <section className="overview-framework" aria-labelledby="framework-title"><div className="overview-container">
        <div className="overview-section-header"><div><h2 id="framework-title">Statutory framework</h2><p>The mandates behind gender-responsive governance in Talibon.</p></div></div>
        <div className="overview-framework-grid">
          {[
            { Icon: CircleDollarSign, title: '5% GAD allocation', body: 'Local governments set aside at least five percent of the annual budget for the GAD plan.' },
            { Icon: Scale, title: 'Disaggregated reporting', body: 'Program records use sex-disaggregated indicators to show equitable impact.' },
            { Icon: MapPin, title: 'All 25 barangays', body: 'Coverage reaches every mainland and island barangay in Talibon.' },
          ].map(({ Icon, title, body }) => <article className="overview-card" key={title}><span className="overview-icon"><Icon size={19} strokeWidth={1.7} aria-hidden="true" /></span><h3>{title}</h3><p>{body}</p></article>)}
        </div>
      </div></section>
    </div>
  );
};
