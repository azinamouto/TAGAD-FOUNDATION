import { TALIBON_ROSTER } from '../../../backend/server/lib/talibonRoster';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function workspace(page: Page, viewer = false) {
  const writes: string[] = [];
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'test-only'));
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'POST') writes.push(path);
    const source = { id: 'test', name: 'Practice report', code: 'TEST', sourceReference: 'Practice document' };
    const rows = [
      { barangayId: 'a', name: 'Sample A', code: '001', eligible: true, male: 3, female: 1, total: 4 },
      { barangayId: 'b', name: 'Sample B', code: '002', eligible: true, male: 0, female: 0, total: 0 },
      { barangayId: 'c', name: 'Sample C', code: '003', eligible: true, male: null, female: null, total: null },
    ];
    const references = rows.map(barangay => ({ barangayId: barangay.barangayId, barangay }));
    const data = path.endsWith('/auth/me') ? { id: 'test', role: viewer ? 'VIEWER' : 'ADMIN', fullName: 'Test staff' }
      : path.endsWith('/context') ? { series: [source], references, canWrite: !viewer, canManageRoster: !viewer }
      : path.endsWith('/periods') ? ['2026-Q2', '2025']
      : path.endsWith('/statistics') ? { rows, totals: { male: 3, female: 1, total: 4 }, missing: 1, period: '2026-Q2' }
      : path.endsWith('/preview') ? { ...req.postDataJSON(), confirmationToken: 'test', results: [{ rowNumber: 1, row: req.postDataJSON().rows[0], errors: [] }] }
      : path.endsWith('/commit') ? { batchId: 'test', inserted: 1 }
      : [];
    return route.fulfill({ json: { data } });
  });
  await page.goto('/dashboard');
  await page.getByRole('button', { name: '2026-Q2' }).click();
  return writes;
}

for (const width of [320, 1280]) {
  test('switch charts, review a missing report, edit, save and enter another at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    const writes = await workspace(page);
    const chart = page.getByRole('img', { name: 'Male and female comparison chart' });
    const checkWidth = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(chart.locator('.comparison-track')).toHaveCount(4);
    await page.getByRole('button', { name: 'Circles' }).click();
    await expect(chart.locator('svg')).toHaveCount(1);
    await expect(chart.locator('circle').last()).toHaveAttribute('stroke-dasharray', '75 100');
    await expect(chart).toContainText('25.00%');
    await expect(chart.locator('figure').filter({ hasText: 'Sample B' })).not.toContainText('%');
    await expect(chart.locator('figure').filter({ hasText: 'Sample C' })).toContainText('No data');
    await checkWidth();
    await page.getByRole('button', { name: 'Bars' }).click();
    await expect(chart.locator('svg')).toHaveCount(0);
    await page.getByRole('link', { name: 'Add counts for Sample C' }).click();
    const barangay = page.getByLabel('Barangay', { exact: true });
    await expect(barangay).toHaveValue('003');
    await expect(page.getByLabel('Quarter', { exact: true })).toHaveValue('Q2');
    await expect(page.getByLabel('Document title or number')).toHaveValue('Practice document');
    await checkWidth();
    await page.getByLabel('Male count', { exact: true }).fill('0');
    await page.getByLabel('Female count', { exact: true }).fill('5');
    const preview = page.getByRole('button', { name: 'Review counts' });
    await preview.click();
    const review = page.getByLabel('Entry preview');
    await expect(review).toContainText('Sample C (003)');
    await expect(review).toContainText('Total5');
    await checkWidth();
    await page.getByRole('button', { name: 'Edit counts' }).click();
    await expect(barangay).toBeFocused();
    await page.getByLabel('Female count', { exact: true }).fill('8');
    await preview.click();
    await expect(review).toContainText('Total8');
    expect(writes).toEqual(Array(2).fill('/api/provisional-gad/preview'));
    await page.getByRole('button', { name: 'Confirm and save 1 record' }).click();
    await page.getByRole('button', { name: 'Add another barangay' }).click();
    await expect(barangay).toHaveValue('');
    await expect(page.getByLabel('Female count', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Male count', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Quarter', { exact: true })).toHaveValue('Q2');
    await expect(page.getByLabel('Document title or number')).toHaveValue('Practice document');
    expect(writes.filter(path => path.endsWith('/commit'))).toHaveLength(1);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });

  test('Add new opens the correct form without saving at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const writes = await workspace(page);
    const menu = page.getByRole('button', { name: 'Add new', exact: true });
    for (const [action, field] of [['Program', 'Program Title'], ['Planned activity', 'Planned activity'], ['Accomplishment', 'What was completed?']]) {
      await menu.click();
      await page.getByRole('menuitem', { name: action, exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByLabel(field)).toBeEditable();
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      await expect(dialog).toHaveCount(0);
    }
    await menu.click();
    await page.getByRole('menuitem', { name: 'Barangay counts' }).click();
    await expect(page.getByLabel('Quarter', { exact: true })).toHaveValue('Q2');
    expect(writes).toEqual([]);
  });
}

test('viewers have charts without add shortcuts', async ({ page }) => {
  await workspace(page, true);
  await expect(page.getByRole('button', { name: 'Circles' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add new' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Add counts for Sample C' })).toHaveCount(0);
});

test('the entry dropdown shows the 25 Talibon names and codes before setup without allowing counts', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  const writes = await workspace(page);
  const pendingBarangays = TALIBON_ROSTER.map(({ name, code }) => ({ name, code }));
  const series = [{ id: 'test', name: 'Practice report', code: 'TEST', sourceReference: 'Practice document' }];
  let active = false;
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: {
    canManageRoster: true, canWrite: true, series,
    references: active ? [{ barangayId: 'one', barangay: pendingBarangays[0] }] : [],
    pendingBarangays: active ? pendingBarangays.slice(1) : pendingBarangays,
  } } }));
  await page.goto('/data-encoding');
  const dropdown = page.getByLabel('Barangay', { exact: true });
  await expect(dropdown.locator('option')).toHaveCount(26);
  await expect(dropdown.locator('optgroup[label="Needs setup"] option')).toHaveCount(25);
  await expect(dropdown.locator('option').last()).toHaveText('Zamora (0701243038)');
  await page.getByLabel('Search barangays').fill('nino');
  await page.getByRole('button', { name: /Santo Niño/ }).click();
  await expect(dropdown).toHaveValue('0701243033');
  await expect(page.getByRole('button', { name: 'Review counts' })).toBeDisabled();
  await expect(page.getByText(/Santo Niño · 0701243033/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  active = true;
  await page.reload();
  await page.getByLabel('Search barangays').fill('0701243001');
  await expect(dropdown.locator('option')).toHaveCount(2);
  await dropdown.selectOption('0701243001');
  await expect(page.getByRole('button', { name: 'Review counts' })).toBeEnabled();
  await dropdown.selectOption('0701243038');
  await expect(page.getByRole('button', { name: 'Review counts' })).toBeDisabled();
  expect(writes).toEqual([]);
});

test('an older plan response cannot replace the chosen fiscal year', async ({ page }) => {
  await workspace(page);
  let release!: () => void;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  let finish!: () => void;
  const complete = new Promise<void>(resolve => { finish = resolve; });
  const year = new Date().getFullYear() === 2025 ? '2026' : '2025';
  await page.route('**/api/gad-plans?year=*', async r => {
    const chosen = new URL(r.request().url()).searchParams.get('year') === year;
    if (!chosen) await delayed;
    try {
      await r.fulfill({ json: {
        data: [{ id: 'activity', planId: 'plan', activity: chosen ? 'Selected activity' : 'Old activity', status: chosen ? 'DRAFT' : 'APPROVED' }],
        meta: { plans: [{ id: 'plan', totalBudget: 0 }] },
      } });
    } finally { if (!chosen) finish(); }
  });
  const started = page.waitForRequest('**/api/gad-plans?year=*');
  await page.goto('/gad-plan');
  await started;
  await page.getByLabel('Fiscal Year').selectOption(year);
  await expect(page.getByText('Selected activity')).toBeVisible();
  release();
  await complete;
  await expect(page.getByRole('button', { name: 'Set annual budget' })).toBeVisible();
  await expect(page.getByText('Old activity')).toHaveCount(0);
});

test('first entry needs one report title, keeps the draft on retry and saves counts only on confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const writes = await workspace(page);
  const references = [{ barangayId: 'one', barangay: { name: 'Bagacay', code: '0701243001' } }];
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: {
    series: [], references, canWrite: true, canManageRoster: true,
  } } }));
  let created = 0;
  let attempts = 0;
  await page.route('**/api/provisional-gad/series', r => {
    created++;
    const body = r.request().postDataJSON();
    expect(body).toEqual({ code: expect.stringMatching(/^REPORT-[A-F0-9]{16}$/), name: 'Practice report', sourceReference: 'Practice report' });
    return r.fulfill({ json: { data: { ...body, id: 'first' } } });
  });
  await page.route('**/api/provisional-gad/preview', r => {
    attempts++;
    const { seriesId, rows } = r.request().postDataJSON();
    expect(seriesId).toBe('first');
    expect(rows[0]).toMatchObject({ barangay_code: '0701243001', source_reference: 'Practice report', male: '12', female: '0' });
    if (attempts === 1) return r.fulfill({ status: 503, json: { error: { message: 'Try again' } } });
    return r.fallback();
  });
  await page.goto('/data-encoding');
  const title = page.getByLabel('Where did these counts come from?');
  await expect(title).toBeEditable();
  await expect(page.getByRole('main')).not.toContainText(/roster|source code|add source|approval document|review list/i);
  await title.fill('Practice report');
  const save = page.getByRole('button', { name: 'Save report & review counts' });
  await save.click();
  await expect(page.getByLabel('Barangay', { exact: true })).toBeFocused();
  expect(created).toBe(0);
  await page.getByLabel('Barangay', { exact: true }).selectOption('0701243001');
  await page.getByLabel('Male count', { exact: true }).fill('12');
  await page.getByLabel('Female count', { exact: true }).fill('0');
  await save.click();
  await expect(page.getByRole('alert')).toContainText('Try again');
  await expect(title).toHaveValue('first');
  await page.getByRole('button', { name: 'Review counts' }).click();
  await expect(page.getByLabel('Entry preview')).toContainText('Practice report');
  expect(created).toBe(1);
  expect(writes.some(path => path.endsWith('/commit'))).toBe(false);
  await page.getByRole('button', { name: 'Confirm and save 1 record' }).click();
  await page.getByRole('button', { name: 'Add another barangay' }).click();
  await expect(title).toHaveValue('first');
  expect(writes.filter(path => path.endsWith('/commit'))).toHaveLength(1);
});
