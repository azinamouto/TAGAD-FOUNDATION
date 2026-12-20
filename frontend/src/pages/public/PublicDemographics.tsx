import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpDown } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { publicApi } from '../../api/publicApi';
import type { PublicBarangay } from '../../types/public.types';
import { PublicPopulation } from './PublicPopulation';
import { usePublicData } from './PublicPage';
import {
  MetricSummaryCard,
  PortalErrorState,
  PortalFieldSearch,
  PortalFieldSelect,
  PortalLoadingState,
  PublicPageHeader,
} from './PublicPortalUI';

const SECTOR_ICONS = [
  { icon: '/portal/sector-access.svg', match: /pwd|disab/i },
  { icon: '/portal/sector-heart.svg', match: /4ps|pantawid/i },
  { icon: '/portal/sector-clock.svg', match: /senior/i },
  { icon: '/portal/sector-sun.svg', match: /youth/i },
  { icon: '/portal/sector-leaf.svg', match: /^ip$|indigenous/i },
] as const;

export const PublicDemographics: React.FC = () => {
  const [params] = useSearchParams();
  const participants = params.get('view') === 'programs';
  return (
    <div className="gad-pub-container demo-page">
      <PublicPageHeader
        kicker={participants ? '01 / BENEFICIARY REACH' : '01 / POPULATION'}
        title="Demographics"
        description={participants
          ? 'Explore GAD registrations by year and barangay. These figures are separate from population counts.'
          : 'Compare published male and female population counts across Talibon’s 25 barangays.'}
      />
      <nav aria-label="Demographic views" className="demo-views">
        <Link to="/demographics" aria-current={!participants ? 'page' : undefined}
          className={participants ? 'gad-pub-btn-outline' : 'gad-pub-btn-primary'}>Population</Link>
        <Link to="/demographics?view=programs" aria-current={participants ? 'page' : undefined}
          className={participants ? 'gad-pub-btn-primary' : 'gad-pub-btn-outline'}>GAD participants</Link>
      </nav>
      {participants ? <ProgramRegistry /> : <PublicPopulation />}
    </div>
  );
};

const loadParticipants = (year: number, barangayId: string) =>
  publicApi.getDemographics({ year, barangayId: barangayId || undefined });

function ProgramRegistry() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedBarangayId, setSelectedBarangayId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [sortField, setSortField] = useState<'total' | 'female' | 'male' | 'barangay'>('total');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [barangays, setBarangays] = useState<PublicBarangay[]>([]);
  const { data, failed, retry } = usePublicData(loadParticipants, selectedYear, selectedBarangayId);

  useEffect(() => {
    const fetchBarangays = async () => {
      try {
        const brgyList = await publicApi.getBarangays();
        setBarangays(Array.isArray(brgyList) ? brgyList : []);
      } catch (err) {
        console.error('Failed to load barangays list:', err);
        setBarangays([]);
      }
    };
    fetchBarangays();
  }, []);

  const totals = data?.totals || null;
  const bySector = Array.isArray(data?.bySector) ? data.bySector : [];
  const rawBarangays = Array.isArray(data?.byBarangay) ? data.byBarangay : [];

  const filteredBarangays = rawBarangays
    .filter((b) => (b?.barangay || '').toLowerCase().includes((searchTerm || '').toLowerCase()))
    .sort((a, b) => {
      let comparison = 0;
      if (sortField === 'barangay') {
        comparison = (a?.barangay || '').localeCompare(b?.barangay || '');
      } else {
        comparison = ((a && a[sortField]) || 0) - ((b && b[sortField]) || 0);
      }
      return sortOrder === 'desc' ? -comparison : comparison;
    });

  const toggleSort = (field: 'total' | 'female' | 'male' | 'barangay') => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const hasReachData = rawBarangays.some((b) => b.total > 0);

  return (
    <>
      {/* Report filters */}
      <section className="gad-pub-filter-bar" aria-label="Demographic filters">
        <div className="gad-pub-filter-row">
          <PortalFieldSelect
            id="demographics-year"
            label="Year"
            value={selectedYear}
            onChange={(val) => setSelectedYear(parseInt(val, 10))}
            variant="grow"
          >
            {Array.from({ length: currentYear - 2023 }, (_, i) => currentYear - i).map(year =>
              <option key={year} value={year}>{year}</option>
            )}
          </PortalFieldSelect>

          <PortalFieldSelect
            id="demographics-barangay"
            label="Barangay"
            value={selectedBarangayId}
            onChange={setSelectedBarangayId}
            variant="grow"
          >
            <option value="">All barangays</option>
            {barangays.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </PortalFieldSelect>
        </div>
      </section>

      {!data && !failed && <PortalLoadingState standalone />}

      {failed && <PortalErrorState standalone onRetry={retry} />}

      {data && (
        <>
          {/* Key indicators */}
          <section aria-label="Participant summary" className="gad-pub-metrics-3">
            <MetricSummaryCard
              label="Participants"
              value={(totals?.totalBeneficiaries ?? 0).toLocaleString()}
            />
            <MetricSummaryCard
              label="Female reach"
              value={(totals?.female ?? 0).toLocaleString()}
            />
            <MetricSummaryCard
              label="Male reach"
              value={(totals?.male ?? 0).toLocaleString()}
            />
          </section>

          {bySector.length > 0 && <details className="demo-sectors">
            <summary className="gad-pub-h3">Participation by sector</summary>
            <div className="gad-pub-sectors-grid">
              {bySector.map(({ sector, count }) => (
                <article key={sector} className="gad-pub-sector-card">
                  <div className="gad-pub-icon-box-36" aria-hidden="true">
                    <img src={SECTOR_ICONS.find(item => item.match.test(sector))?.icon ?? '/portal/sector-users.svg'}
                      alt="" width={18} height={18} />
                  </div>
                  <p className="gad-pub-sector-name">{sector}</p>
                  <p className="gad-pub-sector-value">{count.toLocaleString()}</p>
                </article>
              ))}
            </div>
          </details>}

          {/* Reach by barangay */}
          <section className="gad-pub-panel" aria-labelledby="reach-by-barangay-heading">
            <div className="gad-pub-heading-group">
              <h2 id="reach-by-barangay-heading" className="gad-pub-h2">
                Reach by barangay
              </h2>
              <p className="gad-pub-sub">Female and male participants registered in {selectedYear}.</p>
            </div>

            <div className="gad-pub-legend">
              <span className="gad-pub-legend-item">
                <img
                  src="/portal/swatch-female.svg"
                  alt=""
                  width={9}
                  height={9}
                  aria-hidden="true"
                />
                Female
              </span>
              <span className="gad-pub-legend-item">
                <img
                  src="/portal/swatch-male.svg"
                  alt=""
                  width={9}
                  height={9}
                  aria-hidden="true"
                />
                Male
              </span>
            </div>

            {hasReachData ? (
              <>
                <div
                  style={{
                    height: 300,
                    width: '100%',
                    background: '#fbf9ff',
                    border: '1px solid #e3ddf0',
                    borderRadius: 10,
                    padding: '16px 12px 8px',
                  }}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={filteredBarangays}
                      margin={{ top: 10, right: 12, left: -12, bottom: 44 }}
                    >
                      <XAxis
                        dataKey="barangay"
                        tick={{ fontSize: 11, fill: '#5f5875', fontWeight: 700 }}
                        interval={0}
                        angle={-35}
                        textAnchor="end"
                      />
                      <YAxis tick={{ fontSize: 11, fill: '#5f5875' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#ffffff',
                          borderColor: '#e3ddf0',
                          borderRadius: '10px',
                          color: '#1c1033',
                          fontSize: '13px',
                        }}
                      />
                      <Bar dataKey="female" name="Female" fill="#d92d63" stackId="a" />
                      <Bar
                        dataKey="male"
                        name="Male"
                        fill="#2563eb"
                        stackId="a"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Preserved searchable & sortable directory when reach data is present */}
                <div className="gad-pub-section" style={{ paddingTop: 8 }}>
                  <div className="gad-pub-section-head-row">
                    <div>
                      <h3 className="gad-pub-h3">Barangay directory</h3>
                      <p className="gad-pub-sub">
                        Showing {filteredBarangays.length} of {rawBarangays.length} barangays
                      </p>
                    </div>
                    <div style={{ width: 280, maxWidth: '100%' }}>
                      <PortalFieldSearch
                        id="demographics-barangay-search"
                        label="Filter barangay"
                        value={searchTerm}
                        onChange={setSearchTerm}
                        placeholder="Search barangay"
                      />
                    </div>
                  </div>

                  <div className="gad-pub-table-wrap">
                    <table className="gad-pub-table">
                      <thead>
                        <tr>
                          <th>
                            <button
                              type="button"
                              onClick={() => toggleSort('barangay')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'none',
                                border: 0,
                                font: 'inherit',
                                color: 'inherit',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <span>Barangay</span>
                              <ArrowUpDown size={13} aria-hidden="true" />
                            </button>
                          </th>
                          <th style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => toggleSort('female')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'none',
                                border: 0,
                                font: 'inherit',
                                color: 'inherit',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <span>Female</span>
                              <ArrowUpDown size={13} aria-hidden="true" />
                            </button>
                          </th>
                          <th style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => toggleSort('male')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'none',
                                border: 0,
                                font: 'inherit',
                                color: 'inherit',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <span>Male</span>
                              <ArrowUpDown size={13} aria-hidden="true" />
                            </button>
                          </th>
                          <th style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => toggleSort('total')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'none',
                                border: 0,
                                font: 'inherit',
                                color: 'inherit',
                                cursor: 'pointer',
                                padding: 0,
                              }}
                            >
                              <span>Total</span>
                              <ArrowUpDown size={13} aria-hidden="true" />
                            </button>
                          </th>
                          <th style={{ textAlign: 'right' }}>Female %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBarangays.map((b) => {
                          const ratio = b.total > 0 ? (b.female / b.total) * 100 : 0;
                          return (
                            <tr key={b.barangay}>
                              <td style={{ fontWeight: 700 }}>{b.barangay}</td>
                              <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                                {b.female.toLocaleString()}
                              </td>
                              <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                                {b.male.toLocaleString()}
                              </td>
                              <td
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {b.total.toLocaleString()}
                              </td>
                              <td
                                style={{
                                  textAlign: 'right',
                                  color: '#5f5875',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {b.total > 0 ? ratio.toFixed(1) + '%' : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {!filteredBarangays.length && <p role="status">No matching barangays.</p>}
                </div>
              </>
            ) : (
              <div className="gad-pub-empty-plot">
                <div className="gad-pub-plot-grid" aria-hidden="true">
                  <div className="gad-pub-plot-line" />
                  <div className="gad-pub-plot-space" />
                  <div className="gad-pub-plot-line" />
                  <div className="gad-pub-plot-space" />
                  <div className="gad-pub-plot-line" />
                  <div className="gad-pub-plot-space" />
                  <div className="gad-pub-plot-line" />
                </div>

                <div className="gad-pub-plot-status" style={{ width: 430 }}>
                  <p className="gad-pub-plot-status-title">No reach data available</p>
                  <p className="gad-pub-plot-status-sub">
                    No reach records match these filters.
                  </p>
                </div>

                <div className="gad-pub-plot-axis" aria-hidden="true">
                  <span>Barangay 1</span>
                  <span>…</span>
                  <span>Barangay 25</span>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}
