import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { publicApi } from '../../api/publicApi';
import { PublicDashboardData } from '../../types/public.types';
import {
  MetricSummaryCard,
  PortalErrorState,
  PortalLoadingState,
} from './PublicPortalUI';

const HERO_LAYERS = [
  { src: '/portal/hero-backdrop.svg', top: 23.61, left: 26.54, width: 443.72, height: 220 },
  { src: '/portal/hero-ornaments.svg', top: 32.01, left: 12.95, width: 444.06, height: 179 },
  { src: '/portal/hero-left-chair.svg', top: 138.75, left: 43.74, width: 76.5, height: 131.25 },
  { src: '/portal/hero-center-chair.svg', top: 135.76, left: 227.02, width: 80.25, height: 133.25 },
  { src: '/portal/hero-left-resident.svg', top: 38.69, left: 48.75, width: 119.82, height: 240.3 },
  { src: '/portal/hero-center-resident.svg', top: 37.1, left: 177.15, width: 130, height: 240.9 },
  { src: '/portal/hero-wheelchair-frame.svg', top: 117, left: 324.01, width: 126, height: 154 },
  { src: '/portal/hero-right-resident.svg', top: 38.81, left: 320.01, width: 121, height: 216.18 },
  { src: '/portal/hero-wheel-armrest.svg', top: 162.49, left: 376.24, width: 95.5, height: 108.25 },
] as const;

const EXPENDITURE_CATEGORIES = [
  'Client-focused',
  'Organization-focused',
  'Attributed',
] as const;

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
      setError(
        err?.response?.data?.error?.message ||
          'Unable to connect to municipal GAD server. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(selectedYear);
  }, [selectedYear]);

  const formatFullCurrency = (val: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    }).format(val);

  const formatCompactCurrency = (val: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      notation: 'compact',
      minimumFractionDigits: val > 0 ? 1 : 0,
      maximumFractionDigits: 1,
    }).format(val);

  const summary = data?.summary;

  return (
    <div className="gad-pub-container">
      {/* Portal introduction hero */}
      <section className="gad-pub-hero" aria-labelledby="overview-hero-title">
        <div className="gad-pub-hero-copy">
          <p className="gad-pub-hero-eyebrow">{`●  TALIBON, BOHOL  /  RA 9710`}</p>
          <h1 id="overview-hero-title" className="gad-pub-hero-title">
            Gender and Development Transparency Portal
          </h1>
          <p className="gad-pub-hero-desc">
            See how Talibon spends its 5% GAD budget, who benefits, and what it delivers across all
            25 barangays.
          </p>
          <div className="gad-pub-hero-actions">
            <Link to="/public-programs" className="gad-pub-hero-btn-white">
              {`Explore programs  →`}
            </Link>
            <Link to="/public-plans" className="gad-pub-hero-btn-outline">
              View plans
            </Link>
          </div>
        </div>

        <div
          className="gad-pub-hero-art-slot"
          role="img"
          aria-label="Three Talibon residents seated together in conversation, including a community member using a wheelchair."
        >
          <div className="gad-pub-hero-art-frame">
            {HERO_LAYERS.map((layer) => (
              <div
                key={layer.src}
                className="gad-pub-hero-layer"
                style={{ top: `${layer.top}px`, left: `${layer.left}px` }}
              >
                <img
                  src={layer.src}
                  alt=""
                  width={layer.width}
                  height={layer.height}
                  aria-hidden="true"
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Key indicators */}
      <section aria-label="Key indicators" aria-busy={loading} className="gad-pub-metrics-4">
        <MetricSummaryCard
          label="GAD budget"
          value={
            loading
              ? '—'
              : summary && !error
                ? formatCompactCurrency(summary.totalBudgetAllocated)
                : '—'
          }
          title={summary && !error ? formatFullCurrency(summary.totalBudgetAllocated) : undefined}
        />
        <MetricSummaryCard
          label="Utilized"
          value={loading ? '—' : summary && !error ? `${summary.budgetUtilizationRate}%` : '—'}
        />
        <MetricSummaryCard label="Barangays" value="25/25" />
        <MetricSummaryCard
          label="Programs"
          value={
            loading ? '—' : summary && !error ? summary.totalPrograms.toLocaleString() : '—'
          }
        />
      </section>

      {/* Annual summary */}
      <section className="gad-pub-section" aria-labelledby="annual-summary-heading">
        <div className="gad-pub-section-head-row">
          <h2 id="annual-summary-heading" className="gad-pub-h2-lg">
            Annual summary
          </h2>
          <label className="gad-pub-pill gad-pub-pill-lavender" style={{ cursor: 'pointer' }}>
            <span className="sr-only">Fiscal year</span>
            <select
              aria-label="Fiscal year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              style={{
                appearance: 'none',
                WebkitAppearance: 'none',
                background: 'transparent',
                border: 0,
                color: 'inherit',
                font: 'inherit',
                cursor: 'pointer',
                outline: 'none',
              }}
            >
              <option value={2026}>FY 2026</option>
              <option value={2025}>FY 2025</option>
              <option value={2024}>FY 2024</option>
            </select>
          </label>
        </div>

        {loading && <PortalLoadingState standalone />}

        {error && !loading && (
          <PortalErrorState
            standalone
            onRetry={() => fetchDashboardData(selectedYear)}
          />
        )}

        {!loading && !error && (
          <div className="gad-pub-two-col">
            {/* Quarterly budget and utilization */}
            <article className="gad-pub-panel">
              <div className="gad-pub-heading-group">
                <h3 className="gad-pub-h2">Budget vs. utilized</h3>
                <p className="gad-pub-sub">Quarterly comparison</p>
              </div>

              <div className="gad-pub-legend">
                <span className="gad-pub-legend-item">
                  <img
                    src="/portal/swatch-budget.svg"
                    alt=""
                    width={9}
                    height={9}
                    aria-hidden="true"
                  />
                  Budget
                </span>
                <span className="gad-pub-legend-item">
                  <img
                    src="/portal/swatch-utilized.svg"
                    alt=""
                    width={9}
                    height={9}
                    aria-hidden="true"
                  />
                  Utilized
                </span>
              </div>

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

                <div className="gad-pub-plot-status">
                  <p className="gad-pub-plot-status-title">No quarterly data available</p>
                  <p className="gad-pub-plot-status-sub">
                    Quarterly amounts have not been reported.
                  </p>
                </div>

                <div className="gad-pub-plot-axis" aria-hidden="true">
                  <span>Q1</span>
                  <span>Q2</span>
                  <span>Q3</span>
                  <span>Q4</span>
                </div>
              </div>
            </article>

            {/* Where the budget went */}
            <article className="gad-pub-panel">
              <div className="gad-pub-heading-group">
                <h3 className="gad-pub-h2">Where the budget went</h3>
                <p className="gad-pub-sub">GAD budget by expenditure category.</p>
              </div>

              {EXPENDITURE_CATEGORIES.map((category) => (
                <div key={category} className="gad-pub-category-row">
                  <div className="gad-pub-category-head">
                    <span className="gad-pub-category-name">{category}</span>
                    <span className="gad-pub-category-meta">Not reported</span>
                  </div>
                  <div className="gad-pub-track" aria-hidden="true" />
                </div>
              ))}
            </article>
          </div>
        )}
      </section>
    </div>
  );
};
