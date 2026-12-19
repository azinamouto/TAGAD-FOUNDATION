import { DashboardService } from '../services/DashboardService';
import { isDatabaseConnected } from './prisma';

const maxYears = 16;
const ttlMs = 10_000;
type Entry = {
  result: ReturnType<typeof DashboardService.getPublicDashboardStats>;
  expiresAt: number;
};
const entries = new Map<number, Entry>();

export function clearPublicDashboard() {
  entries.clear();
}

// Only this public aggregate is shared. Each response still passes through the
// public PII sanitizer. Never reuse a previous result during a known outage.
export function publicDashboard(year?: number) {
  const fiscalYear = year || new Date().getFullYear();
  if (!isDatabaseConnected()) {
    entries.clear();
    return DashboardService.getPublicDashboardStats(fiscalYear);
  }
  const cached = entries.get(fiscalYear);
  if (cached && cached.expiresAt > Date.now()) return cached.result;
  entries.delete(fiscalYear);
  if (entries.size >= maxYears) entries.delete(entries.keys().next().value);

  // Store the pending read too. A late completion cannot reinsert an
  // invalidated entry or delete a newer read for the same year.
  const result = DashboardService.getPublicDashboardStats(fiscalYear);
  const entry = { result, expiresAt: Date.now() + ttlMs };
  entries.set(fiscalYear, entry);
  result.catch(() => {
    if (entries.get(fiscalYear) === entry) entries.delete(fiscalYear);
  });
  return result;
}
