import { test, expect } from '@playwright/test';

test('canonical dashboard clears stale results, retries and keeps export selection exact', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const series = { id: 'synthetic-series', code: 'SYNTH-SERIES', name: 'Synthetic aggregate count', owningOfficeId: 'office', sourceReference: 'Synthetic only' };
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'synthetic-token'));
  await page.route('**/api/auth/me', r => r.fulfill({ json: { data: { id: 'fixture', role: 'VIEWER', fullName: 'Synthetic' } } }));
  await page.route('**/api/dashboard/stats?*', r => r.fulfill({ json: { summary: { totalBeneficiaries: 999, totalMale: 999, totalFemale: 0, totalPrograms: 0, totalBudgetAllocated: 0, totalBudgetUsed: 0 }, byBarangay: [], recentBeneficiaries: [] } }));
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: { series: [series], references: [], canWrite: false } } }));
  await page.route('**/api/provisional-gad/periods?*', r => r.fulfill({ json: { data: ['2026', '2025'] } }));
  let fail = false;
  await page.route('**/api/provisional-gad/statistics?*', async r => {
    if (fail) return r.fulfill({ status: 503, json: { error: { message: 'Synthetic storage outage' } } });
    const period = new URL(r.request().url()).searchParams.get('period');
    return r.fulfill({ json: { data: { series, period, rows: [{ barangayId: 'b', name: 'Synthetic A', male: 0, female: 4, total: 4, eligible: true, sourceReference: 'Synthetic' }], totals: { male: 0, female: 4, total: 4 }, missing: 0 } } });
  });
  await page.goto('/dashboard');
  const panel = page.locator('.provisional-statistics');
  await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  await panel.getByLabel('Data source', { exact: true }).selectOption(series.id);
  await panel.getByLabel('Statistics reporting period').fill('2026');
  await expect(panel.getByLabel('Recorded counts summary')).toContainText('0');
  await expect(panel).not.toContainText('999');
  const figure = panel.locator('figure').filter({ hasText: 'Synthetic A' });
  await expect(figure).toContainText('Male0');
  await expect(figure).toContainText('Female4');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  fail = true;
  await panel.getByLabel('Statistics reporting period').fill('2025');
  await expect(panel.getByRole('alert')).toContainText('Synthetic storage outage');
  await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  await expect(panel.getByLabel('Recorded counts summary')).toHaveCount(0);
  fail = false;
  await panel.getByRole('button', { name: 'Retry statistics' }).click();
  await expect(panel.getByLabel('Recorded counts summary')).toContainText('4');
  await page.route('**/api/provisional-gad/export?*', async r => {
    const params = new URL(r.request().url()).searchParams;
    expect(params.get('seriesId')).toBe(series.id); expect(params.get('period')).toBe('2025');
    return r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Synthetic export unavailable' } }) });
  });
  await panel.getByRole('button', { name: 'Export CSV' }).click();
  await expect(panel.getByRole('alert')).toContainText('Synthetic export unavailable');
  await panel.getByLabel('Data source', { exact: true }).selectOption('');
  await expect(panel.getByLabel('Recorded counts summary')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
});
