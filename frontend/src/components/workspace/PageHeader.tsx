import React from 'react';

export function PageHeader({
  title,
  description,
  actions,
  className = '',
}: {
  title: string;
  description: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={`dashboard-intro ${className}`.trim()}>
      <div className="min-w-0">
        <h1>{title}</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">{description}</p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </header>
  );
}
