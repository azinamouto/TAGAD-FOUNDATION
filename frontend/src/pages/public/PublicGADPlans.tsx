import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { publicApi } from '../../api/publicApi';
import { PublicGADPlan, PublicOffice } from '../../types/public.types';
import {
  PortalEmptyState,
  PortalErrorState,
  PortalFieldSearch,
  PortalFieldSelect,
  PortalLoadingState,
  PublicPageHeader,
} from './PublicPortalUI';

export const PublicGADPlans: React.FC = () => {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [expandedPlans, setExpandedPlans] = useState<Record<string, boolean>>({});

  const [plans, setPlans] = useState<PublicGADPlan[]>([]);
  const [offices, setOffices] = useState<PublicOffice[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchOffices = async () => {
      try {
        const offList = await publicApi.getOffices();
        setOffices(Array.isArray(offList) ? offList : []);
      } catch (err) {
        console.error('Failed to load offices list:', err);
      }
    };
    fetchOffices();
  }, []);

  const loadPlans = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await publicApi.getGADPlans({
        year: selectedYear,
        officeId: selectedOfficeId || undefined,
      });
      const safePlans = Array.isArray(res) ? res : [];
      setPlans(safePlans);
      const initialExpanded: Record<string, boolean> = {};
      safePlans.forEach((p) => {
        initialExpanded[p.id] = true;
      });
      setExpandedPlans(initialExpanded);
    } catch (err: any) {
      console.error('Failed to load GAD plans:', err);
      setError(
        err?.response?.data?.error?.message || 'Failed to retrieve approved GAD plans.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, [selectedYear, selectedOfficeId]);

  const toggleExpand = (id: string) => {
    setExpandedPlans((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
      maximumFractionDigits: 0,
    }).format(val);

  const filteredPlans = plans.filter(
    (p) =>
      p.officeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.office.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.items.some(
        (item) =>
          item.activity.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.genderIssue.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.targetGroup.toLowerCase().includes(searchTerm.toLowerCase())
      )
  );

  const handleResetFilters = () => {
    setSelectedYear(currentYear);
    setSelectedOfficeId('');
    setSearchTerm('');
  };

  const resultsLabel = loading
    ? 'Loading…'
    : `${filteredPlans.length} ${filteredPlans.length === 1 ? 'result' : 'results'}`;

  return (
    <div className="gad-pub-container">
      <PublicPageHeader
        kicker="04 / PLANS AND BUDGETS"
        title="Approved plans"
        description="Browse approved Gender and Development plans and budgets by fiscal year and office."
      />

      {/* Report filters */}
      <section className="gad-pub-filter-bar" aria-label="Approved plan filters">
        <div className="gad-pub-filter-row">
          <PortalFieldSelect
            id="plans-year"
            label="Year"
            value={selectedYear}
            onChange={(val) => setSelectedYear(parseInt(val, 10))}
          >
            <option value={2026}>FY 2026</option>
            <option value={2025}>FY 2025</option>
            <option value={2024}>FY 2024</option>
          </PortalFieldSelect>

          <PortalFieldSelect
            id="plans-office"
            label="Office"
            value={selectedOfficeId}
            onChange={setSelectedOfficeId}
          >
            <option value="">All offices</option>
            {offices.map((off) => (
              <option key={off.id} value={off.id}>
                {off.name} ({off.code})
              </option>
            ))}
          </PortalFieldSelect>

          <PortalFieldSearch
            id="plans-search"
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Search plans"
          />
        </div>
      </section>

      {/* Approved plans results */}
      <section className="gad-pub-panel" aria-labelledby="plan-documents-heading">
        <div className="gad-pub-section-head-row">
          <h2 id="plan-documents-heading" className="gad-pub-h3">
            Plan documents
          </h2>
          <span className="gad-pub-pill gad-pub-pill-lavender">{resultsLabel}</span>
        </div>

        <div className="gad-pub-divider" />

        {loading && <PortalLoadingState />}

        {error && !loading && <PortalErrorState onRetry={loadPlans} />}

        {!loading && !error && filteredPlans.length === 0 && (
          <PortalEmptyState
            title="No approved plans found"
            description="No plans match the selected filters. Try another fiscal year or office."
            onReset={handleResetFilters}
          />
        )}

        {!loading && !error && filteredPlans.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {filteredPlans.map((plan) => {
              const isExpanded = expandedPlans[plan.id] !== false;
              return (
                <article
                  key={plan.id}
                  style={{
                    background: '#fbf9ff',
                    border: '1px solid #e3ddf0',
                    borderRadius: 12,
                    padding: 20,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 16,
                  }}
                >
                  <div className="gad-pub-section-head-row">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div className="gad-pub-tags">
                        <span className="gad-pub-pill gad-pub-pill-lavender">
                          FY {plan.fiscalYear}
                        </span>
                        <span className="gad-pub-pill gad-pub-pill-active">
                          {`●  Approved`}
                        </span>
                      </div>
                      <h3 className="gad-pub-h3">
                        {plan.officeName} ({plan.office})
                      </h3>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 16,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <span className="gad-pub-metric-label" style={{ marginRight: 8 }}>
                          GAD budget
                        </span>
                        <span className="gad-pub-funding-amt">
                          {formatCurrency(plan.gadBudget)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpand(plan.id)}
                        className="gad-pub-btn-outline"
                        style={{ padding: '8px 14px', minHeight: 38, fontSize: 13 }}
                      >
                        <span>
                          {isExpanded ? 'Hide' : 'Show'} ({plan.items.length})
                        </span>
                        {isExpanded ? (
                          <ChevronUp size={15} aria-hidden="true" />
                        ) : (
                          <ChevronDown size={15} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="gad-pub-table-wrap">
                      <table className="gad-pub-table">
                        <thead>
                          <tr>
                            <th>Activity</th>
                            <th>Gender issue / mandate</th>
                            <th>Target group</th>
                            <th>Performance indicator</th>
                            <th style={{ textAlign: 'right' }}>Budget</th>
                          </tr>
                        </thead>
                        <tbody>
                          {plan.items.map((item, idx) => (
                            <tr key={item.id || idx}>
                              <td style={{ fontWeight: 700 }}>{item.activity}</td>
                              <td style={{ color: '#5f5875', maxWidth: 280 }}>
                                {item.genderIssue}
                              </td>
                              <td style={{ color: '#5f5875' }}>{item.targetGroup}</td>
                              <td style={{ color: '#5f5875', maxWidth: 260 }}>
                                {item.performanceIndicator}
                              </td>
                              <td
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  whiteSpace: 'nowrap',
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {formatCurrency(item.budget)}
                                {item.fundSource && (
                                  <span
                                    style={{
                                      display: 'block',
                                      fontSize: 12,
                                      fontWeight: 400,
                                      color: '#5f5875',
                                    }}
                                  >
                                    {item.fundSource}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                          {plan.items.length === 0 && (
                            <tr>
                              <td
                                colSpan={5}
                                style={{ textAlign: 'center', color: '#5f5875', padding: 20 }}
                              >
                                No line items registered for this plan.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
