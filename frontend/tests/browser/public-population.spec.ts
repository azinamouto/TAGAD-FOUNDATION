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
    const meta = path === '/api/public/population' ? { barangays: report.rows.map(({ code, barangayName }) => ({ code, barangayName })) } : undefined;
    return route.fulfill({ json: { data, meta } });
  });
  return requests;
}

test('population renders without waiting for external fonts or loading the participant chart', async ({ page }) => {
  const requests = await visitor(page);
  const scripts: string[] = [];
  page.on('request', request => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('https://fonts.googleapis.com/**', async route => {
    await pending;
    await route.abort();
  });
  try {
    await page.goto('/demographics', { waitUntil: 'commit' });
    await expect(page.getByText('No population report published yet')).toBeVisible();
    expect(scripts.some(path => /ParticipantChart|BarChart|recharts/i.test(path))).toBe(false);
  } finally {
    release();
  }
  await page.waitForLoadState('load');
  const before = requests.length;
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(requests).toHaveLength(before);
  const refreshed = page.waitForRequest('**/api/public/population');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await refreshed;
});

test('unpublished population shows an explanation, never participant totals or provisional requests', async ({ page }) => {
  const requests = await visitor(page);
  await page.goto('/demographics');
  await expect(page.getByText('No population report published yet')).toBeVisible();
  await expect(page.getByLabel('Recorded counts summary')).toHaveCount(0);
  await expect(page.getByLabel('Barangay directory').getByRole('listitem')).toHaveCount(25);
  expect(requests).not.toContain('/api/public/demographics');
  await page.getByRole('link', { name: 'GAD participants' }).click();
  await expect(page.getByRole('main')).toContainText('999');
  await page.getByRole('link', { name: 'Population', exact: true }).click();
  await expect(page.getByRole('main')).not.toContainText('999');
  expect(requests.some(path => path.includes('provisional-gad'))).toBe(false);
});

test('direct population links select one published report without loading the registry', async ({ page }) => {
  const requests = await visitor(page);
  const earlier = { ...report, releaseId: 'earlier', period: '2025',
    rows: report.rows.map(row => ({ ...row, male: 0, female: 0 })) };
  await page.route('**/api/public/population', route => route.fulfill({ json: { data: [report, earlier] } }));
  await page.goto('/demographics?release=earlier');
  await expect(page.getByRole('link', { name: 'Population', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByLabel('Reporting period')).toHaveValue('earlier');
  await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded0Male0Female0');
  expect(requests).not.toContain('/api/public/demographics');
  expect(requests).not.toContain('/api/public/barangays');
});

test('participant directory search can recover from no matches without loading population', async ({ page }) => {
  const requests = await visitor(page);
  await page.route('**/api/public/demographics?*', route => route.fulfill({ json: { data: {
    totals: { totalBeneficiaries: 10, male: 4, female: 6 }, bySector: [{ sector: 'Education', count: 10 }],
    byBarangay: [{ barangay: 'Bagacay', total: 10, male: 4, female: 6 }],
  } } }));
  await page.goto('/demographics?view=programs');
  await expect(page.locator('.recharts-wrapper')).toBeVisible();
  await page.getByText('Participation by sector').click();
  await expect(page.getByRole('article').filter({ hasText: 'Education' })).toContainText('10');
  const search = page.getByRole('searchbox');
  await search.fill('unmatched');
  await expect(page.getByText('No matching barangays.')).toBeVisible();
  await expect(page.getByLabel('Participant summary')).toContainText('Participants10');
  await search.clear();
  await expect(page.getByRole('row', { name: /Bagacay/ })).toBeVisible();
  expect(requests).not.toContain('/api/public/population');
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
  const summary = page.getByLabel('Recorded counts summary');
  await summary.scrollIntoViewIfNeeded();
  await expect(summary).toBeInViewport();
  const header = await page.getByRole('banner').boundingBox();
  expect((await summary.boundingBox())!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  await page.screenshot({ path: 'test-results/public-counts-' + width + '.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('partial reports show all 25 places, count confirmed zeros and leave unreported counts blank', async ({ page }) => {
  await visitor(page);
  const partial = { ...report, rows: report.rows.map((row, i) =>
    i === 2 ? { ...row, male: 6, female: 2 } : i === 1 ? row : { ...row, male: null, female: null }) };
  await page.route('**/api/public/population', route => route.fulfill({ json: { data: [partial] } }));
  await page.goto('/demographics');
  await expect(page.getByText(/Partial report · 2 of 25 barangays reported/)).toBeVisible();
  await expect(page.locator('figure')).toHaveCount(25);
  await expect(page.locator('figure').filter({ hasText: 'No report' })).toHaveCount(23);
  await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded8Male6Female2');
  await expect(page.getByText('Male 75.00%', { exact: true })).toBeVisible();
  await expect(page.getByRole('row', { name: /Bagacay/ })).toContainText('No report');
  await page.getByLabel('Barangay', { exact: true }).selectOption('0701243001');
  await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recordedNo data');
  await expect(page.getByText(/Percentages are unavailable/)).toHaveCount(0);
  await page.getByLabel('Barangay', { exact: true }).selectOption('0701243002');
  await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded0Male0Female0');
  await expect(page.getByText(/Percentages are unavailable/)).toBeVisible();
});
