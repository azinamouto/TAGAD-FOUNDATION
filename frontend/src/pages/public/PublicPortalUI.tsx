import React from 'react';

export const PublicPageHeader: React.FC<{
  kicker: string;
  title: string;
  description: string;
}> = ({ kicker, title, description }) => (
  <header className="gad-pub-intro">
    <div className="gad-pub-section-label">
      <span className="gad-pub-section-marker" aria-hidden="true" />
      <p className="gad-pub-section-kicker">{kicker}</p>
    </div>
    <h1 className="gad-pub-page-title">{title}</h1>
    <p className="gad-pub-page-desc">{description}</p>
  </header>
);

export const MetricSummaryCard: React.FC<{
  label: string;
  value: string;
  title?: string;
}> = ({ label, value, title }) => (
  <article className="gad-pub-metric-card">
    <p className="gad-pub-metric-label">{label}</p>
    <p className="gad-pub-metric-value" title={title}>
      {value}
    </p>
  </article>
);

export const PortalFieldSelect: React.FC<{
  id: string;
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  children: React.ReactNode;
  variant?: 'fixed' | 'grow';
  isPlaceholder?: boolean;
}> = ({ id, label, value, onChange, children, variant = 'fixed', isPlaceholder = false }) => (
  <div className={`gad-pub-field ${variant === 'grow' ? 'gad-pub-field-grow' : 'gad-pub-field-fixed'}`}>
    <label htmlFor={id} className="gad-pub-label">
      {label}
    </label>
    <div className="gad-pub-select-wrap">
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`gad-pub-select ${isPlaceholder ? 'gad-pub-select-placeholder' : ''}`}
      >
        {children}
      </select>
      <img
        src="/portal/chevron.svg"
        alt=""
        width={16}
        height={16}
        aria-hidden="true"
        className="gad-pub-select-chevron"
      />
    </div>
  </div>
);

export const PortalFieldSearch: React.FC<{
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}> = ({ id, label = 'Search', value, onChange, placeholder }) => (
  <div className="gad-pub-field gad-pub-field-grow">
    <label htmlFor={id} className="gad-pub-label">
      {label}
    </label>
    <div className="gad-pub-search-wrap">
      <img
        src="/portal/search.svg"
        alt=""
        width={17}
        height={17}
        aria-hidden="true"
        className="gad-pub-search-icon"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="gad-pub-input gad-pub-input-search"
      />
    </div>
  </div>
);

export const PortalLoadingState: React.FC<{
  title?: string;
  description?: string;
  standalone?: boolean;
}> = ({
  title = 'Loading records',
  description = 'Please wait while the portal retrieves the latest records.',
  standalone = false,
}) => (
  <div
    role="status"
    aria-live="polite"
    className={`gad-pub-state-box ${standalone ? 'gad-pub-state-card' : ''}`}
  >
    <div className="gad-pub-icon-box-48" aria-hidden="true">
      <img src="/portal/loading.svg" alt="" width={24} height={24} className="gad-pub-spin" />
    </div>
    <h3 className="gad-pub-h3">{title}</h3>
    <p className="gad-pub-state-desc">{description}</p>
    <div className="gad-pub-skeleton-stack" aria-hidden="true">
      <div className="gad-pub-track" />
      <div className="gad-pub-track" />
    </div>
  </div>
);

export const PortalEmptyState: React.FC<{
  title?: string;
  description?: string;
  onReset?: () => void;
  resetLabel?: string;
  standalone?: boolean;
}> = ({
  title = 'No records found',
  description = 'Try changing your filters or resetting them to start again.',
  onReset,
  resetLabel = 'Reset filters',
  standalone = false,
}) => (
  <div className={`gad-pub-state-box ${standalone ? 'gad-pub-state-card' : ''}`}>
    <div className="gad-pub-icon-box-48" aria-hidden="true">
      <img src="/portal/file.svg" alt="" width={24} height={24} />
    </div>
    <h3 className="gad-pub-h3">{title}</h3>
    <p className="gad-pub-state-desc">{description}</p>
    {onReset && (
      <button type="button" onClick={onReset} className="gad-pub-btn-outline">
        {resetLabel}
      </button>
    )}
  </div>
);

export const PortalErrorState: React.FC<{
  title?: string;
  description?: string;
  onRetry: () => void;
  retryLabel?: string;
  standalone?: boolean;
}> = ({
  title = 'Couldn’t load records',
  description = 'Your filters are still applied. Try again to reload the records.',
  onRetry,
  retryLabel = 'Try again',
  standalone = false,
}) => (
  <div role="alert" className={`gad-pub-state-box ${standalone ? 'gad-pub-state-card' : ''}`}>
    <div className="gad-pub-icon-box-48 gad-pub-icon-box-48-error" aria-hidden="true">
      <img src="/portal/error.svg" alt="" width={24} height={24} />
    </div>
    <h3 className="gad-pub-h3">{title}</h3>
    <p className="gad-pub-state-desc">{description}</p>
    <button type="button" onClick={onRetry} className="gad-pub-btn-primary">
      {retryLabel}
    </button>
  </div>
);
