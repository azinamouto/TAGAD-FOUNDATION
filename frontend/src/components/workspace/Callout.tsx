import React from 'react';
import { AlertCircle, Info } from 'lucide-react';

export function Callout({
  variant = 'info',
  role,
  children,
  action,
  className = '',
}: {
  variant?: 'info' | 'warning' | 'error';
  role?: 'status' | 'alert';
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const styles =
    variant === 'warning'
      ? 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning-text)]'
      : variant === 'error'
        ? 'border-red-200 bg-red-50 text-red-900'
        : 'border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]';

  const Icon = variant === 'error' ? AlertCircle : Info;
  const iconColor =
    variant === 'warning'
      ? 'text-[#8a5d10]'
      : variant === 'error'
        ? 'text-red-700'
        : 'text-[var(--primary)]';

  return (
    <div
      role={role}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${styles} ${className}`.trim()}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} aria-hidden="true" />
        <div className="min-w-0 leading-relaxed">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
