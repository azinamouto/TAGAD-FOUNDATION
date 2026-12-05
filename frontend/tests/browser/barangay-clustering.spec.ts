import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const series = { id: '10000000-0000-4000-8000-000000000010', code: 'TEST', name: 'Synthetic counts', sourceReference: 'Test source', owningOfficeId: 'office' };
const second = { ...series, id: '10000000-0000-4000-8000-000000000011', code: 'SECOND' };
const rows = [
  { barangayId: '10000000-0000-4000-8000-000000000001', code: 'A', name: 'Synthetic Alpha', eligible: true, male: 3, female: 4, total: 7 },
  { barangayId: '10000000-0000-4000-8000-000000000002', code: 'B', name: 'Synthetic Beta', eligible: true, male: 10, female: 20, total: 30 },
  { barangayId: '10000000-0000-4000-8000-000000000003', code: 'Z', name: 'Synthetic Zero', eligible: true, male: 0, female: 0, total: 0 },
  { barangayId: '10000000-0000-4000-8000-000000000004', code: 'M', name: 'Synthetic Missing', eligible: true, male: null, female: null, total: null },
];
async function setup(page: Page) {
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'synthetic-token'));
  await page.route('**/api/auth/me', r => r.fulfill({ json: { data: { id: 'fixture', role: 'VIEWER', fullName: 'Synthetic' } } }));
  await page.route('**/api/dashboard/stats?*', r => r.fulfill({ json: { summary: { totalBeneficiaries: 0, totalMale: 0, totalFemale: 0, totalPrograms: 0, totalBudgetAllocated: 0, totalBudgetUsed: 0 }, byBarangay: [], recentBeneficiaries: [] } }));
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: { series: [series, second], references: [], canWrite: false } } }));
  await page.route('**/api/provisional-gad/periods?*', r => r.fulfill({ json: { data: ['2026', '2026-Q1'] } }));
  const requests: URLSearchParams[] = [];
  await page.route('**/api/provisional-gad/statistics?*', r => {
    const params = new URL(r.request().url()).searchParams; requests.push(params);
    const selection = params.has('barangayIds') ? JSON.parse(params.get('barangayIds')!) : null;
    const selected = rows.filter(row => selection === null || selection.includes(row.barangayId));
    const exact = params.get('period') === '2026' && params.get('seriesId') === series.id;
    const data = selected.map(row => exact ? row : { ...row, male: null, female: null, total: null });
    const recorded = data.filter(row => row.total !== null);
    const totals = recorded.length ? { male: recorded.reduce((n, r) => n + r.male!, 0), female: recorded.reduce((n, r) => n + r.female!, 0), total: recorded.reduce((n, r) => n + r.total!, 0) } : null;
    return r.fulfill({ json: { data: { series, period: params.get('period'), rows: data, availableBarangays: rows, totals, missing: data.length - recorded.length, coverage: { eligible: data.length, recorded: recorded.length, recordedEligible: recorded.length, inactiveRecorded: 0 } } } });
  });
  await page.goto('/dashboard');
  const panel = page.locator('.provisional-statistics');
  await panel.getByLabel('Data source', { exact: true }).selectOption(series.id);
  await panel.getByLabel('Statistics reporting period').fill('2026');
  await expect(panel.getByLabel('Recorded counts summary')).toContainText('37');
  await panel.locator('.barangay-picker > summary').click();
  return { panel, requests };
}

test('all, single, multiple, empty, zero and missing selections synchronize cards, chart, table and export parameters', async ({ page }) => {
  const { panel } = await setup(page);
  const summary = panel.getByLabel('Recorded counts summary');
  const table = panel.getByRole('region', { name: 'Provisional counts table' });
  await expect(panel.getByText('3 of 4 eligible barangays recorded', { exact: false })).toBeVisible();
  await panel.getByRole('button', { name: 'Clear Selection', exact: true }).click();
  await expect(summary).toHaveText(/Total recordedNo dataMaleNo dataFemaleNo data/i);
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(panel.getByRole('img', { name: 'Male and female comparison chart' })).toHaveCount(0);
  await panel.getByRole('checkbox', { name: 'Synthetic Zero (Z)', exact: true }).check();
  await expect(summary).toHaveText(/Total recorded0Male0Female0/i);
  await expect(table.getByRole('row', { name: /Synthetic Zero/ }).locator('td.numeric')).toHaveText(['0', '0', '0']);
  await panel.getByRole('checkbox', { name: 'Synthetic Zero (Z)', exact: true }).uncheck();
  await panel.getByRole('checkbox', { name: 'Synthetic Missing (M)', exact: true }).check();
  await expect(summary).toHaveText(/Total recordedNo dataMaleNo dataFemaleNo data/i);
  await expect(panel.getByText('0 of 1 eligible barangays recorded', { exact: false })).toBeVisible();
  await panel.getByRole('checkbox', { name: 'Synthetic Alpha (A)', exact: true }).check();
  await expect(summary).toHaveText(/Total recorded7Male3Female4/i);
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(panel.getByText('1 of 2 eligible barangays recorded', { exact: false })).toBeVisible();
  const chart = panel.getByRole('img', { name: 'Male and female comparison chart' });
  await expect(chart.locator('.recharts-bar-rectangle')).toHaveCount(2);
  await chart.locator('.recharts-bar-rectangle').first().hover();
  await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('3');
  await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('4');
  await page.route('**/api/provisional-gad/export?*', r => {
    const params = new URL(r.request().url()).searchParams;
    expect(params.get('seriesId')).toBe(series.id); expect(params.get('period')).toBe('2026');
    expect(JSON.parse(params.get('barangayIds')!).sort()).toEqual([rows[0].barangayId, rows[3].barangayId].sort());
    return r.fulfill({ contentType: 'text/csv', body: 'synthetic selected export' });
  });
  const download = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Export CSV', exact: true }).click(); await download;
  await panel.getByRole('button', { name: 'Select All', exact: true }).click();
  await expect(summary).toContainText('37'); await expect(table.getByRole('row')).toHaveCount(5);
});

test('search and native keyboard controls retain hidden selections; source and exact period reset selection', async ({ page }) => {
  const { panel, requests } = await setup(page);
  const search = panel.getByRole('searchbox', { name: 'Search barangays' });
  await search.fill('alpha'); await expect(panel.getByRole('checkbox')).toHaveCount(1);
  await expect(panel.getByText('All authorized barangays · 4 selected', { exact: true })).toBeVisible();
  await search.press('Tab'); await expect(panel.getByRole('button', { name: 'Select All', exact: true })).toBeFocused();
  await page.keyboard.press('Tab'); await expect(panel.getByRole('button', { name: 'Clear Selection', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab'); await expect(panel.getByRole('button', { name: 'Add search results to selection' })).toBeFocused();
  await page.keyboard.press('Tab'); await expect(panel.getByRole('checkbox')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(panel.getByRole('checkbox')).toBeChecked();
  await expect(panel.getByLabel('Recorded counts summary')).toContainText('7');
  await search.fill('no match'); await expect(panel.getByText('No barangays match your search.')).toBeVisible();
  await expect(panel.getByText('Single-barangay view · 1 selected', { exact: true })).toBeVisible();
  await search.fill(''); await expect(panel.getByRole('checkbox')).toHaveCount(4);
  await panel.getByLabel('Statistics reporting period').fill('2026-Q1');
  await expect(panel.getByLabel('Recorded counts summary')).toHaveText(/Total recordedNo dataMaleNo dataFemaleNo data/i);
  await panel.locator('.barangay-picker > summary').click();
  await expect(panel.getByRole('checkbox', { checked: true })).toHaveCount(4);
  expect(requests.at(-1)!.get('period')).toBe('2026-Q1'); expect(requests.at(-1)!.has('barangayIds')).toBe(false);
  await panel.getByLabel('Data source', { exact: true }).selectOption(second.id);
  await expect.poll(() => requests.at(-1)!.get('seriesId')).toBe(second.id);
  await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeEnabled();
  await expect(panel.getByLabel('Statistics reporting period')).toHaveValue('2026-Q1');
});

test('selection changes discard stale responses, disable exports while loading and recover from authorization rejection', async ({ page }) => {
  const { panel } = await setup(page);
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let started!: () => void;
  const pending = new Promise<void>(resolve => { started = resolve; });
  let rejectSelection!: () => void;
  const rejection = new Promise<void>(resolve => { rejectSelection = resolve; });
  let completed!: () => void;
  const staleCompleted = new Promise<void>(resolve => { completed = resolve; });
  await page.route('**/api/provisional-gad/statistics?*', async r => {
    const ids = new URL(r.request().url()).searchParams.get('barangayIds');
    if (ids === '[]') {
      started(); await held;
      try { await r.fulfill({ json: { data: { rows: [], totals: { male: 999, female: 999, total: 1998 }, period: '2026', missing: 0 } } }); }
      finally { completed(); }
      return;
    }
    if (ids) {
      await rejection;
      return r.fulfill({ status: 403, json: { error: { message: 'One or more selected barangays are unavailable in your authorized source and period.' } } });
    }
    return r.fallback();
  });
  await panel.getByRole('button', { name: 'Clear Selection', exact: true }).click(); await pending;
  await expect(panel.getByLabel('Recorded counts summary')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  await panel.getByRole('checkbox', { name: 'Synthetic Alpha (A)', exact: true }).check();
  rejectSelection();
  await expect(panel.getByRole('alert')).toContainText('unavailable');
  await expect(panel.getByRole('checkbox')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Select All', exact: true }).click();
  await expect(panel.getByLabel('Recorded counts summary')).toContainText('37');
  release(); await staleCompleted;
  await expect(panel.getByLabel('Recorded counts summary')).not.toContainText('1998');
});

for (const width of [320, 390, 768, 1024, 1440]) test(`cluster selection is accessible and contained at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  const { panel } = await setup(page);
  await panel.getByRole('checkbox', { name: 'Synthetic Beta (B)', exact: true }).uncheck();
  await expect(panel.getByLabel('Recorded counts summary')).toContainText('7');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const accessibility = await new AxeBuilder({ page }).include('.provisional-statistics').analyze();
  expect(accessibility.violations).toEqual([]);
  await page.screenshot({ path: `test-results/r22/cluster-${width}.png`, fullPage: true });
});
