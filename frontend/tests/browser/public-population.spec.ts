import { expect, test, type Page } from '@playwright/test';
import { TALIBON_ROSTER } from '../../../backend/server/lib/talibonRoster';

const report = {
  releaseId: 'published', period: '2026-Q1', publishedAt: '2026-05-01T01:00:00Z',
  rows: TALIBON_ROSTER.map(({ code, name }, index) => ({
    code, barangayName: name, male: index === 0 ? 20 : 0, female: index === 0 ? 30 : 0,
  })),
};

async function visitor(page: Page) {
  const requests: string[] = [];
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    const data = path === '/api/public/demographics'
      ? { totals: { totalBeneficiaries: 999, male: 999, female: 0, malePercentage: 100, femalePercentage: 0 }, byBarangay: [], bySector: [] }
      : [];
    return route.fulfill({ json: { data } });
  });
  return requests;
}

test('unpublished population shows an explanation, never participant totals or provisional requests', async ({ page }) => {
  const requests = await visitor(page);
  await page.goto('/demographics');
  await expect(page.getByText('No population report published yet')).toBeVisible();
  await expect(page.getByLabel('Recorded counts summary')).toHaveCount(0);
  expect(requests).not.toContain('/api/public/demographics');
  await page.getByRole('link', { name: 'GAD participants' }).click();
  await expect(page.getByRole('main')).toContainText('999');
  await page.getByRole('link', { name: 'Population', exact: true }).click();
  await expect(page.getByRole('main')).not.toContainText('999');
  expect(requests.some(path => path.includes('provisional-gad'))).toBe(false);
});

test('public reports stay separate, preserve confirmed zeros and clear withdrawn or invalid data', async ({ page }) => {
  await visitor(page);
  let reports = [report, { ...report, period: '2025', releaseId: 'older', rows: report.rows.map(r => ({ ...r, male: 0, female: 0 })) }];
  await page.route('**/api/public/population', r => r.fulfill({ json: { data: reports } }));
  await page.goto('/demographics');
  const summary = page.getByLabel('Recorded counts summary');
  await expect(summary).toContainText('Total recorded50Male20Female30');
  await expect(page.getByText('Male 40.00%', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Circles' }).click();
  await expect(page.locator('.share-ring')).toHaveCount(1);
  await page.getByLabel('Reporting period').selectOption('older');
  await expect(summary).toContainText('Total recorded0Male0Female0');
  await expect(page.locator('.share-ring')).toHaveCount(0);
  reports = [report];
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByText('This report is no longer available')).toBeVisible();
  await expect(summary).toHaveCount(0);
  await page.getByRole('button', { name: 'View latest report' }).click();
  await expect(summary).toContainText('Total recorded50');
  reports = [{ ...report, rows: report.rows.slice(1) }];
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('alert')).toContainText('couldn’t load');
  await expect(summary).toHaveCount(0);
});

for (const width of [320, 1280]) test('public population layout at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await visitor(page);
  await page.route('**/api/public/population', r => r.fulfill({ json: { data: [report] } }));
  await page.goto('/demographics');
  await expect(page.getByLabel('Recorded counts summary')).toBeVisible();
  await page.getByRole('button', { name: 'Circles' }).click();
  await page.getByLabel('Barangay', { exact: true }).selectOption('0701243001');
  await expect(page.locator('figure')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/public-counts-' + width + '.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
