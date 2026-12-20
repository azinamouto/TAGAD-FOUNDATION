import React, { useEffect, useState } from 'react';
import { publicApi } from '../../api/publicApi';
import { PublicAccomplishment } from '../../types/public.types';
import {
  PortalEmptyState,
  PortalErrorState,
  PortalFieldSearch,
  PortalFieldSelect,
  PortalLoadingState,
  PublicPageHeader,
} from './PublicPortalUI';

export const PublicAccomplishments: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedQuarter, setSelectedQuarter] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [accomplishments, setAccomplishments] = useState<PublicAccomplishment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadAccomplishments = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await publicApi.getAccomplishments({
        year: selectedYear,
        quarter: selectedQuarter ? parseInt(selectedQuarter, 10) : undefined,
      });
      setAccomplishments(Array.isArray(res) ? res : []);
    } catch (err: any) {
      console.error('Failed to load accomplishments:', err);
      setError(
        err?.response?.data?.error?.message || 'Failed to retrieve GAD accomplishments.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAccomplishments();
  }, [selectedYear, selectedQuarter]);

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    }).format(val);

  const filteredAccomplishments = accomplishments.filter(
    (a) =>
      a.activityTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.actualOutput.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.outputSummary && a.outputSummary.toLowerCase().includes(searchTerm.toLowerCase())) ||
      a.office.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleResetFilters = () => {
    setSelectedYear(currentYear);
    setSelectedQuarter('');
    setSearchTerm('');
  };

  const resultsLabel = loading
    ? 'Loading…'
    : `${filteredAccomplishments.length} ${
        filteredAccomplishments.length === 1 ? 'result' : 'results'
      }`;

  return (
    <div className="gad-pub-container">
      <PublicPageHeader
        kicker="03 / DELIVERY AND REPORTING"
        title="Accomplishments"
        description="Find published progress reports on how Talibon delivers its GAD initiatives."
      />

      {/* Report filters */}
      <section className="gad-pub-filter-bar" aria-label="Accomplishment filters">
        <div className="gad-pub-filter-row">
          <PortalFieldSelect
            id="accomp-year"
            label="Year"
            value={selectedYear}
            onChange={(val) => setSelectedYear(parseInt(val, 10))}
          >
            <option value={2026}>FY 2026</option>
            <option value={2025}>FY 2025</option>
            <option value={2024}>FY 2024</option>
          </PortalFieldSelect>

          <PortalFieldSelect
            id="accomp-quarter"
            label="Quarter"
            value={selectedQuarter}
            onChange={setSelectedQuarter}
          >
            <option value="">All quarters</option>
            <option value="1">Q1 (Jan – Mar)</option>
            <option value="2">Q2 (Apr – Jun)</option>
            <option value="3">Q3 (Jul – Sep)</option>
            <option value="4">Q4 (Oct – Dec)</option>
          </PortalFieldSelect>

          <PortalFieldSearch
            id="accomp-search"
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search reports"
          />
        </div>
      </section>

      {/* Accomplishment report results */}
      <section className="gad-pub-panel" aria-labelledby="accomplishment-reports-heading">
        <div className="gad-pub-section-head-row">
          <h2 id="accomplishment-reports-heading" className="gad-pub-h3">
            Reports
          </h2>
          <span className="gad-pub-pill gad-pub-pill-lavender">{resultsLabel}</span>
        </div>

        <div className="gad-pub-divider" />

        {loading && <PortalLoadingState />}

        {error && !loading && <PortalErrorState onRetry={loadAccomplishments} />}

        {!loading && !error && filteredAccomplishments.length === 0 && (
          <PortalEmptyState
            title="No accomplishment reports found"
            description="No reports match the selected filters. Try another year or quarter."
            onReset={handleResetFilters}
          />
        )}

        {!loading && !error && filteredAccomplishments.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {filteredAccomplishments.map((item) => (
              <article
                key={item.id}
                style={{
                  background: '#fbf9ff',
                  border: '1px solid #e3ddf0',
                  borderRadius: 12,
                  padding: 20,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                }}
              >
                <div className="gad-pub-section-head-row">
                  <div className="gad-pub-tags">
                    <span className="gad-pub-pill gad-pub-pill-lavender">
                      Q{item.quarter} FY {item.fiscalYear}
                    </span>
                    <span
                      className="gad-pub-pill gad-pub-pill-neutral"
                      style={{ background: '#ffffff', border: '1px solid #e3ddf0' }}
                    >
                      {item.office}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="gad-pub-metric-label" style={{ marginRight: 8 }}>
                      Expended
                    </span>
                    <span className="gad-pub-funding-amt">
                      {formatCurrency(item.actualBudgetUsed)}
                    </span>
                  </div>
                </div>

                <div className="gad-pub-heading-group">
                  <h3 className="gad-pub-h3">{item.activityTitle}</h3>
                  <p className="gad-pub-sub" style={{ color: '#1c1033' }}>
                    {item.actualOutput}
                  </p>
                  {item.outputSummary && (
                    <p className="gad-pub-sub">{item.outputSummary}</p>
                  )}
                </div>

                <div className="gad-pub-divider" />

                <div className="gad-pub-legend">
                  <span className="gad-pub-legend-item">
                    Total served:{' '}
                    <strong style={{ color: '#1c1033' }}>
                      {item.totalBeneficiaries.toLocaleString()}
                    </strong>
                  </span>
                  <span className="gad-pub-legend-item">
                    <img
                      src="/portal/swatch-female.svg"
                      alt=""
                      width={9}
                      height={9}
                      aria-hidden="true"
                    />
                    Female:{' '}
                    <strong style={{ color: '#1c1033' }}>
                      {item.actualFemale.toLocaleString()}
                    </strong>
                  </span>
                  <span className="gad-pub-legend-item">
                    <img
                      src="/portal/swatch-male.svg"
                      alt=""
                      width={9}
                      height={9}
                      aria-hidden="true"
                    />
                    Male:{' '}
                    <strong style={{ color: '#1c1033' }}>
                      {item.actualMale.toLocaleString()}
                    </strong>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
