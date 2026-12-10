export function StatCard({
  label,
  value,
  subtext,
  muted = false,
}: {
  label: string;
  value: string;
  subtext?: string;
  muted?: boolean;
}) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-white p-4">
      <p className="text-xs font-medium text-[var(--muted-foreground)]">{label}</p>
      <p
        className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums ${
          muted ? 'text-[var(--muted-foreground)]' : 'text-[var(--foreground)]'
        }`}
      >
        {value}
      </p>
      {subtext && (
        <p className="mt-1 text-xs text-[var(--muted-foreground)]">{subtext}</p>
      )}
    </div>
  );
}

export function StatSummaryGrid({
  totals,
  recordedCount = 0,
  eligibleCount = 0,
  emptyDashboard = false,
}: {
  totals: { male: number; female: number; total: number } | null;
  recordedCount?: number;
  eligibleCount?: number;
  emptyDashboard?: boolean;
}) {
  const formatCount = (n: number | null | undefined) => {
    if (n != null) return n.toLocaleString();
    return emptyDashboard ? '0' : 'No data';
  };
  const isMuted = totals === null;
  const countSub = emptyDashboard && totals === null ? 'No recorded data' : undefined;
  const coverageSub =
    !emptyDashboard && totals === null ? 'No recorded data' : 'eligible barangays recorded';

  return (
    <div className="stat-breakdown" aria-label="Canonical summary">
      <StatCard label="Male" value={formatCount(totals?.male)} subtext={countSub} muted={isMuted} />
      <StatCard label="Female" value={formatCount(totals?.female)} subtext={countSub} muted={isMuted} />
      <StatCard label="Total" value={formatCount(totals?.total)} subtext={countSub} muted={isMuted} />
      <StatCard
        label="Coverage"
        value={`${recordedCount} of ${eligibleCount}`}
        subtext={coverageSub}
        muted={eligibleCount === 0 || isMuted}
      />
    </div>
  );
}
