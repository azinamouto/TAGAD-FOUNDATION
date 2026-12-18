import { test, expect, Page } from '@playwright/test';

const series = { id: 'source', code: 'TEST', name: 'Synthetic source', sourceReference: 'Test only' };
async function setup(page: Page, hasSeries = false) {
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'isolated-test-token'));
  // Every API call is isolated from the configured development database.
  await page.route(url => url.pathname.startsWith('/api/'), r => r.fulfill({ json: { data: [] } }));
  await page.route('**/api/auth/me', r => r.fulfill({ json: { data: { id: 'fixture', role: 'ADMIN', fullName: 'Synthetic user' } } }));
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: { series: hasSeries ? [series] : [], references: [], canWrite: true } } }));
  await page.route('**/api/provisional-gad/statistics?*', r => r.fulfill({ json: { data: { period: '2026', rows: [], totals: null, missing: 0 } } }));
  await page.route('**/api/provisional-gad/records?*', r => r.fulfill({ json: { data: { rows: [], availableBarangays: [], pagination: { page: 1, total: 0, totalPages: 0 } } } }));
}

for (const path of ['/dashboard', '/barangay-statistics', '/reports']) {
  test(`empty source context keeps page structure: ${path}`, async ({ page }) => {
    await setup(page); await page.goto(path);
    await expect(page.getByLabel('Data source', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Statistics reporting period')).toBeVisible();
    await expect(page.getByLabel('Male and female comparison chart')).toContainText('No data yet');
    await expect(page.getByRole('region', { name: 'Provisional counts table' })).toContainText('No statistics are available');
    await expect(page.getByRole('columnheader', { name: 'Male', exact: true })).toBeVisible();
    if (path === '/dashboard') await expect(page.getByLabel('Recorded counts summary')).toContainText('No dataNo recorded data');
    else await expect(page.getByLabel('Recorded counts summary')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('empty selected data keeps missing observations and service errors distinct', async ({ page }) => {
  await setup(page, true); await page.goto('/dashboard?seriesId=source&period=2026');
  await expect(page.getByLabel('Recorded counts summary')).toContainText('No data');
  await expect(page.getByLabel('Male and female comparison chart')).toContainText('Missing reports are not zero');
  await page.route('**/api/provisional-gad/statistics?*', r => r.fulfill({ status: 503, json: { error: { message: 'Storage unavailable' } } }));
  await page.getByLabel('Statistics reporting period').fill('2025');
  await expect(page.getByRole('alert')).toContainText('Storage unavailable');
  await expect(page.getByLabel('Recorded counts summary')).toHaveCount(0);
  await expect(page.getByLabel('Male and female comparison chart')).toHaveCount(0);
  await page.route('**/api/provisional-gad/statistics?*', r => r.fulfill({ json: { data: { period: '2025', rows: [{ barangayId: 'b', name: 'Missing barangay', eligible: true, male: null, female: null, total: null, sourceReference: null }], totals: null, missing: 1 } } }));
  await page.getByRole('button', { name: 'Retry statistics' }).click();
  await expect(page.getByRole('row', { name: /Missing barangay/ })).toContainText('No data');
  await expect(page.getByRole('row', { name: /Missing barangay/ })).not.toContainText('0');
});

test('encoding controls and templates exist before the first record', async ({ page }) => {
  await setup(page); await page.goto('/data-encoding');
  const manual = page.getByRole('tab', { name: 'Type counts' });
  const imports = page.getByRole('tab', { name: 'Upload a file' });
  await expect(manual).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Where did these counts come from?')).toBeEditable();
  await expect(page.getByText('Ask an administrator to confirm the barangay list before saving counts.')).toBeVisible();
  await expect(page.getByLabel('Year', { exact: true })).toBeEnabled();
  await expect(page.getByLabel('Male count', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save report & review counts' })).toBeDisabled();
  await manual.press('ArrowRight');
  await expect(imports).toBeFocused();
  await imports.press('Enter');
  await expect(page.getByRole('button', { name: 'Download CSV template' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Download XLSX template' })).toBeEnabled();
  await expect(page.getByLabel('Male count', { exact: true })).toHaveCount(0);
  await expect(page.getByLabel('Upload CSV or XLSX')).toBeDisabled();
});

test('administrator can set up roster, search barangays and preview canonical periods', async ({ page }) => {
  await setup(page, true);
  let ready = false;
  await page.route('**/api/provisional-gad/context', r => r.fulfill({ json: { data: {
    series: [series], canWrite: true, canManageRoster: true,
    references: ready ? [{ barangayId: 'b', isSynthetic: false, barangay: { name: 'Bagacay', code: '0701243001' } }] : [],
  } } }));
  await page.route('**/api/provisional-gad/roster', async r => {
    expect(r.request().postDataJSON()).toEqual({ evidence: 'Approval 123' });
    ready = true; await r.fulfill({ json: { data: { activated: 1, checked: 1 } } });
  });
  await page.route('**/api/provisional-gad/preview', async r => {
    const body = r.request().postDataJSON();
    expect(body.seriesId).toBe('source');
    expect(body.rows[0]).toMatchObject({ barangay_code: '0701243001', period: '2026-Q2', male: '12', female: '13', source_reference: 'Test only' });
    await r.fulfill({ json: { data: { rows: body.rows, results: [{ rowNumber: 1, input: body.rows[0], row: body.rows[0], errors: [] }], confirmationToken: 'preview', sourceFileName: null } } });
  });
  await page.goto('/data-encoding');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Review list' }).click();
  await page.getByLabel('Approval document title or number').fill('Approval 123');
  await page.getByRole('button', { name: 'Save barangay list' }).click();
  await expect(page.getByRole('status')).toContainText('Barangay list confirmed');
  await page.getByLabel('Where did these counts come from?', { exact: true }).selectOption('source');
  await page.getByLabel('Search barangays').fill('Bagacay');
  await page.getByLabel('Barangay', { exact: true }).selectOption('0701243001');
  await page.getByLabel('Period type').selectOption('quarter');
  await page.getByLabel('Year', { exact: true }).selectOption('2026');
  await page.getByLabel('Quarter', { exact: true }).selectOption('Q2');
  await page.getByLabel('Male count', { exact: true }).fill('12');
  await page.getByLabel('Female count', { exact: true }).fill('13');
  await page.getByRole('button', { name: 'Review counts' }).click();
  await expect(page.getByRole('button', { name: 'Confirm and save 1 record' })).toBeEnabled();
});

for (const hasSeries of [false, true]) {
  test(`record management keeps empty table headings with source=${hasSeries}`, async ({ page }) => {
    await setup(page, hasSeries); await page.goto('/barangay-statistics/records' + (hasSeries ? '?seriesId=source' : ''));
    await expect(page.getByRole('region', { name: 'Record filters' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Record table' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Saved on / details' })).toBeVisible();
    await expect(page.getByText(/Missing records are not zero counts/)).toBeVisible();
  });
}

test('503 session verification blocks cached identity and retries once after recovery', async ({ page }) => {
  await setup(page); let calls = 0; let unavailable = true;
  await page.addInitScript(() => localStorage.setItem('tagad_user', JSON.stringify({ id: 'stale', roles: ['ADMIN'] })));
  await page.route('**/api/auth/me', async r => {
    calls++;
    await new Promise(resolve => setTimeout(resolve, 100));
    return r.fulfill(unavailable ? { status: 503, json: { error: { message: 'Authentication temporarily unavailable' } } } : { json: { data: { id: 'verified', role: 'VIEWER' } } });
  });
  await page.goto('/dashboard');
  await expect(page.getByRole('alert')).toContainText('unavailable');
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toHaveCount(0);
  expect(calls).toBe(1);
  unavailable = false;
  await page.getByRole('button', { name: 'Retry verification' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  expect(calls).toBe(2);
});
