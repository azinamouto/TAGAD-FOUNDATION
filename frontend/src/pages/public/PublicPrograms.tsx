import React, { useEffect, useMemo, useState } from 'react';
import { publicApi } from '../../api/publicApi';
import { PublicProgram } from '../../types/public.types';
import {
  MetricSummaryCard,
  PortalEmptyState,
  PortalErrorState,
  PortalFieldSearch,
  PortalFieldSelect,
  PortalLoadingState,
  PublicPageHeader,
} from './PublicPortalUI';

const BASE_SECTORS = [
  { value: 'PWD', label: 'PWD' },
  { value: 'Health', label: 'Health & Nutrition' },
  { value: 'Social Protection', label: 'Social Protection' },
  { value: 'Agriculture', label: 'Agriculture & Fisheries' },
  { value: 'Education', label: 'Education & Youth' },
  { value: 'Infrastructure', label: 'Infrastructure & Sanitation' },
  { value: 'Governance', label: 'Governance & Gender Mainstreaming' },
];

export const PublicPrograms: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedSector, setSelectedSector] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [programs, setPrograms] = useState<PublicProgram[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadPrograms = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await publicApi.getPrograms({
        year: selectedYear,
        sector: selectedSector || undefined,
      });
      setPrograms(Array.isArray(res) ? res : []);
    } catch (err: any) {
      console.error('Failed to load public programs:', err);
      setError(
        err?.response?.data?.error?.message || 'Failed to retrieve public GAD programs.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPrograms();
  }, [selectedYear, selectedSector]);

  const sectorOptions = useMemo(() => {
    const map = new Map<string, string>();
    BASE_SECTORS.forEach((s) => map.set(s.value, s.label));
    programs.forEach((p) => {
      if (p.sector && !map.has(p.sector)) {
        map.set(p.sector, p.sector);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [programs]);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    }).format(val);

  const filteredPrograms = programs.filter(
    (p) =>
      p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
      p.office.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.officeName && p.officeName.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const totalAllocated = filteredPrograms.reduce(
    (acc, curr) => acc + (curr.budgetTarget || 0),
    0
  );
  const totalExpended = filteredPrograms.reduce(
    (acc, curr) => acc + (curr.budgetActual || 0),
    0
  );

  const handleResetFilters = () => {
    setSelectedYear(currentYear);
    setSelectedSector('');
    setSearchTerm('');
  };

  return (
    <div className="gad-pub-container">
      <PublicPageHeader
        kicker="02 / GAD INITIATIVES"
        title="Programs"
        description="See what Talibon funds and track spending and beneficiary targets for each initiative."
      />

      {/* Report filters */}
      <section className="gad-pub-filter-bar" aria-label="Program filters">
        <div className="gad-pub-filter-row">
          <PortalFieldSelect
            id="programs-year"
            label="Year"
            value={selectedYear}
            onChange={(val) => setSelectedYear(parseInt(val, 10))}
          >
            <option value={2026}>FY 2026</option>
            <option value={2025}>FY 2025</option>
            <option value={2024}>FY 2024</option>
          </PortalFieldSelect>

          <PortalFieldSelect
            id="programs-sector"
            label="Sector"
            value={selectedSector}
            onChange={setSelectedSector}
          >
            <option value="">All sectors</option>
            {sectorOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </PortalFieldSelect>

          <PortalFieldSearch
            id="programs-search"
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search programs"
          />
        </div>
      </section>

      {/* Key indicators */}
      <section aria-label="Program key indicators" className="gad-pub-metrics-3">
        <MetricSummaryCard
          label="Initiatives"
          value={loading ? '—' : error ? '—' : filteredPrograms.length.toLocaleString()}
        />
        <MetricSummaryCard
          label="Allocated"
          value={loading ? '—' : error ? '—' : formatCurrency(totalAllocated)}
        />
        <MetricSummaryCard
          label="Spent"
          value={loading ? '—' : error ? '—' : formatCurrency(totalExpended)}
        />
      </section>

      {/* GAD initiatives heading & list */}
      <section className="gad-pub-section" aria-labelledby="gad-initiatives-heading">
        <div className="gad-pub-heading-group">
          <h2 id="gad-initiatives-heading" className="gad-pub-h2">
            GAD initiatives
          </h2>
          <p className="gad-pub-sub">
            {loading
              ? `Loading initiatives for FY ${selectedYear}`
              : `${filteredPrograms.length} ${
                  filteredPrograms.length === 1 ? 'initiative' : 'initiatives'
                } for FY ${selectedYear}`}
          </p>
        </div>

        {loading && <PortalLoadingState standalone />}

        {error && !loading && <PortalErrorState standalone onRetry={loadPrograms} />}

        {!loading && !error && filteredPrograms.length === 0 && (
          <PortalEmptyState
            standalone
            title="No programs found"
            description="No initiatives match the selected filters. Try another fiscal year or sector."
            onReset={handleResetFilters}
          />
        )}

        {!loading &&
          !error &&
          filteredPrograms.map((prog) => {
            const budgetPct =
              prog.budgetTarget > 0
                ? Math.min(100, Math.round((prog.budgetActual / prog.budgetTarget) * 100))
                : 0;
            const femalePct =
              prog.targetFemale > 0
                ? Math.min(100, Math.round((prog.actualFemale / prog.targetFemale) * 100))
                : 0;
            const malePct =
              prog.targetMale > 0
                ? Math.min(100, Math.round((prog.actualMale / prog.targetMale) * 100))
                : 0;
            const isActive = prog.status === 'ACTIVE';

            return (
              <article key={prog.id} className="gad-pub-program-card">
                <div className="gad-pub-tags">
                  <span className="gad-pub-pill gad-pub-pill-lavender">{prog.sector}</span>
                  <span className="gad-pub-pill gad-pub-pill-neutral">
                    FY {prog.fiscalYear}
                  </span>
                  <span
                    className={`gad-pub-pill ${
                      isActive ? 'gad-pub-pill-active' : 'gad-pub-pill-neutral'
                    }`}
                  >
                    {isActive ? `●  Active` : `●  Completed`}
                  </span>
                </div>

                <div className="gad-pub-heading-group">
                  <h3 className="gad-pub-h2">{prog.title}</h3>
                  <p className="gad-pub-sub">
                    {prog.description || 'Financial and beneficiary progress'}
                  </p>
                </div>

                <div className="gad-pub-divider" />

                <div className="gad-pub-program-split">
                  {/* Funding */}
                  <div className="gad-pub-program-col">
                    <p className="gad-pub-col-title">Funding</p>
                    <div className="gad-pub-funding-pair">
                      <div>
                        <p className="gad-pub-metric-label">Allocated</p>
                        <p className="gad-pub-funding-amt">
                          {formatCurrency(prog.budgetTarget)}
                        </p>
                      </div>
                      <div>
                        <p className="gad-pub-metric-label">Expended</p>
                        <p className="gad-pub-funding-amt">
                          {formatCurrency(prog.budgetActual)}
                        </p>
                      </div>
                    </div>
                    <div className="gad-pub-track" aria-hidden="true">
                      <div
                        className="gad-pub-track-fill"
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                    <p
                      style={{
                        fontWeight: 700,
                        fontSize: 13,
                        lineHeight: '18px',
                        color: '#5f5875',
                      }}
                    >
                      {budgetPct}% of allocation spent
                    </p>
                  </div>

                  {/* Beneficiary targets */}
                  <div className="gad-pub-program-col">
                    <p className="gad-pub-col-title">Beneficiary targets</p>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div className="gad-pub-category-head">
                        <span className="gad-pub-legend-item">
                          <img
                            src="/portal/swatch-female.svg"
                            alt=""
                            width={9}
                            height={9}
                            aria-hidden="true"
                          />
                          Female reach
                        </span>
                        <span
                          className="gad-pub-category-name"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {prog.actualFemale.toLocaleString()} /{' '}
                          {prog.targetFemale.toLocaleString()}
                        </span>
                      </div>
                      <div className="gad-pub-track" aria-hidden="true">
                        <div
                          className="gad-pub-track-fill"
                          style={{ width: `${femalePct}%`, background: '#d92d63' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <div className="gad-pub-category-head">
                        <span className="gad-pub-legend-item">
                          <img
                            src="/portal/swatch-male.svg"
                            alt=""
                            width={9}
                            height={9}
                            aria-hidden="true"
                          />
                          Male reach
                        </span>
                        <span
                          className="gad-pub-category-name"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {prog.actualMale.toLocaleString()} /{' '}
                          {prog.targetMale.toLocaleString()}
                        </span>
                      </div>
                      <div className="gad-pub-track" aria-hidden="true">
                        <div
                          className="gad-pub-track-fill"
                          style={{ width: `${malePct}%`, background: '#2563eb' }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
      </section>
    </div>
  );
};
