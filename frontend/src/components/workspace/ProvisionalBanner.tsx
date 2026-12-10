import { Info } from 'lucide-react';

export function ProvisionalBanner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex items-start gap-3 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] px-4 py-3 text-sm text-[var(--info-text)] ${className}`.trim()}
    >
      <Info className="h-4 w-4 shrink-0 mt-0.5 text-[var(--primary)]" aria-hidden="true" />
      <p className="leading-relaxed">
        <strong className="font-semibold">Provisional data.</strong> Not official population totals or approved LGU statistics, and separate from the beneficiary registry. Missing is never zero.
      </p>
    </div>
  );
}
