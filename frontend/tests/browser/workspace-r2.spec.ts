import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Intercepted synthetic fixtures only; no live government records or writes.
const source = { id: 'fixture-source', code: 'TEST', name: 'Synthetic source', sourceReference: 'Test document' };
async function setup(page: Page) {
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'synthetic-token'));
  await page.route('**/api/auth/me', r => r.fulfill({ json: { data: { id: 'fixture', role: 'ADMIN', fullName: 'Test staff' } } }));
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: { series: [source], canWrite: true, references: [{ barangayId: 'b1', isSynthetic: true, barangay: { code: 'TEST-1', name: 'Synthetic A' } }] } } }));
  await page.route('**/api/provisional-gad/periods?*', r => r.fulfill({ json: { data: ['2026'] } }));
  await page.route('**/api/provisional-gad/statistics?*', r => r.fulfill({ json: { data: { period: '2026', totals: null, missing: 1, rows: [{ barangayId: 'b1', name: 'Synthetic A', eligible: true, male: null, female: null, total: null }] } } }));
  await page.route('**/api/provisional-gad/records?*', r => r.fulfill({ json: { data: { rows: [], availableBarangays: [], pagination: { page: 1, total: 0, totalPages: 0 } } } }));
  await page.route('**/api/users', r => r.fulfill({ json: { data: [{ id: 'u1', fullName: 'Test encoder', role: 'ENCODER', office: 'TEST', email: 'fixture@example.test', isActive: true }] } }));
}

for (const width of [320, 768, 1440]) test(`six workspace pages remain contained and accessible at ${width}px`, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width, height: 900 }); await setup(page);
  for (const path of ['/dashboard', '/barangay-statistics', '/data-encoding', '/barangay-statistics/records', '/reports', '/users']) {
    await page.goto(path + (path === '/users' ? '' : '?seriesId=fixture-source&period=2026'));
    await expect(page.locator('main h1')).toBeVisible();
    if (['/dashboard', '/barangay-statistics', '/reports'].includes(path)) {
      const summary = page.getByLabel('Recorded counts summary');
      await expect(summary).toContainText('No data');
      await expect(summary).not.toContainText('0');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
    if (path === '/reports') {
      await page.emulateMedia({ media: 'print' });
      await expect(page.getByRole('button', { name: 'Print report' })).toBeHidden();
      await expect(page.getByRole('region', { name: 'Report scope' })).toBeVisible();
      await page.emulateMedia({ media: 'screen' });
    }
    await page.screenshot({ path: `test-results/r2/${path.replaceAll('/', '-')}-${width}.png`, fullPage: true });
  }
});

test('encoding rejects unsupported files before preview and record filters reset', async ({ page }) => {
  await setup(page); await page.goto('/data-encoding?seriesId=fixture-source');
  await page.getByRole('tab', { name: 'CSV/Excel Import' }).click();
  await page.getByLabel('Upload CSV or XLSX').setInputFiles({ name: 'fixture.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture') });
  await expect(page.getByRole('alert')).toContainText('CSV or XLSX');
  await expect(page.getByRole('button', { name: 'Preview import' })).toBeDisabled();
  await page.goto('/barangay-statistics/records?seriesId=fixture-source&period=2026&batchId=test-batch');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.getByLabel('Reporting period')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Clear batch filter' })).toHaveCount(0);
});
