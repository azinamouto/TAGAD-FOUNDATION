import type { ProvisionalGadService } from '../services/ProvisionalGadService';

type Statistics = Awaited<ReturnType<ProvisionalGadService['statistics']>>;
// Quote every field, preserve line breaks, and neutralize spreadsheet formulas,
// including leading whitespace/control characters. Numbers remain numeric text.
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (typeof value === 'string' && (/^[\s\x00-\x1f]*[=+@\-＝＋＠－]/u.test(text) || /^[\t\r\n]/.test(text))) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function statisticsCsv(stats: Statistics) {
  const header = ['record_type', 'series_id', 'series_code', 'series_name', 'series_source_reference', 'owning_office_id', 'scope_barangay_id', 'period', 'barangay_code', 'barangay_name', 'eligible', 'synthetic', 'male', 'female', 'total', 'source_reference', 'recorded_barangays', 'missing_eligible_barangays', 'eligible_barangays', 'notice', 'male_percentage', 'female_percentage', 'complete_municipal_coverage'];
  const notice = 'Provisional; not official LGU statistics. Totals cover recorded authorized barangays only. Blank counts mean missing, never zero. Coverage refers to available roster evidence, not a complete municipal population.';
  const prefix = [stats.series.id, stats.series.code, stats.series.name, stats.series.sourceReference, stats.scope.owningOfficeId, stats.scope.barangayId, stats.period];
  const suffix = [stats.coverage.recorded, stats.coverage.missing, stats.coverage.eligible, notice];
  const rows = stats.rows.map(row => ['barangay', ...prefix, row.code, row.name, row.eligible, row.isSynthetic, row.male, row.female, row.total, row.sourceReference, ...suffix, row.percentages?.male ?? null, row.percentages?.female ?? null, stats.completeMunicipalCoverage]);
  rows.push(['summary', ...prefix, null, 'Recorded authorized barangays only', null, null, stats.totals?.male ?? null, stats.totals?.female ?? null, stats.totals?.total ?? null, null, ...suffix, stats.percentages?.male ?? null, stats.percentages?.female ?? null, stats.completeMunicipalCoverage]);
  return '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
