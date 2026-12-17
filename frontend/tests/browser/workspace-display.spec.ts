import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function openDashboard(page: Page, canWrite = true) {
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'test-only'));
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith('/auth/me') ? { id: 'fixture', fullName: 'Test staff', role: canWrite ? 'ADMIN' : 'VIEWER' }
      : path.endsWith('/context') ? { series: [{ id: 'test', code: 'TEST', name: 'Test source' }], references: [], canWrite }
      : path.endsWith('/periods') ? ['2026', '2025']
      : path.endsWith('/statistics') ? {
          period: '2026', missing: 0, totals: { male: 1, female: 2, total: 3 },
          rows: [{ barangayId: 'test', name: 'Test barangay', eligible: true, male: 1, female: 2, total: 3 }]
        }
      : [];
    return route.fulfill({ json: { data } });
  });
  await page.goto('/dashboard?seriesId=test&period=2026');
  await expect(page.getByLabel('Recorded counts summary')).toContainText('3');
}

test('sidebar keeps keyboard labels and display settings across navigation, reload and the phone drawer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openDashboard(page);
  const main = page.getByRole('main');
  const startWidth = await main.evaluate(el => el.clientWidth);
  const size = () => main.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const normal = await size();
  const textButton = page.getByRole('button', { name: 'Larger text' });
  await textButton.click();
  expect(await size()).toBeGreaterThan(normal);
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  expect(await main.evaluate(el => el.clientWidth)).toBeGreaterThan(startWidth);
  const reports = page.getByRole('link', { name: 'Reports', exact: true });
  await reports.focus();
  await expect(reports.locator('span')).toBeVisible();
  await reports.press('Enter');
  await expect(page).toHaveURL(/\/reports$/);
  await page.reload();
  await expect(textButton).toHaveAttribute('aria-pressed', 'true');
  const expand = page.getByRole('button', { name: 'Expand sidebar' });
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(reports.locator('span')).toBeVisible();
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByLabel('Recorded counts summary')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expand.click();
  await textButton.click();
  expect(await size()).toBe(normal);
  await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toHaveAttribute('aria-expanded', 'true');
});

test('summary shows recorded shares and count entry opens with the selected period', async ({ page }) => {
  await openDashboard(page);
  await expect(page.getByText('Male 33.33%', { exact: true })).toBeVisible();
  await expect(page.getByText('Female 66.67%', { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('link', { name: 'Enter counts' }).click();
  await expect(page.getByLabel('Year', { exact: true })).toHaveValue('2026');
  await expect(page.getByLabel('Data source', { exact: true })).toHaveValue('test');
});

test('setup links open the relevant field and never save automatically', async ({ page }) => {
  await openDashboard(page);
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST') writes.push(request.url());
  });
  await page.route('**/api/provisional-gad/context', route => route.fulfill({
    json: { data: { series: [], references: [], canManageRoster: true, canWrite: true } },
  }));
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'Add a data source' }).click();
  await expect(page.getByLabel('Source code')).toBeFocused();
  await page.goto('/dashboard');
  await page.getByRole('link', { name: 'set up the barangay list' }).click();
  await expect(page.getByLabel('Roster approval document or reference')).toBeFocused();
  expect(writes).toEqual([]);
});

test('viewer can review programs and registry without the write shortcut or fabricated registry totals', async ({ page }) => {
  await openDashboard(page, false);
  await expect(page.getByRole('link', { name: 'Enter counts' })).toHaveCount(0);
  const toggle = page.getByRole('button', { name: /Beneficiary registry/ });
  await toggle.click();
  await expect(page.getByText('No registry records yet.')).toBeVisible();
  await page.getByLabel('Age at entry').selectOption('all');
  await expect(toggle).toContainText('All ages');
  await expect(page.getByLabel('Recorded counts summary')).toContainText('3');
  await page.getByRole('link', { name: 'View programs' }).click();
  await expect(page.getByRole('heading', { name: 'Program Monitoring' })).toBeVisible();
});

test('plan and accomplishment forms remain usable on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await openDashboard(page);
  for (const [path, action, field] of [['/gad-plan', 'Add Entry', 'Planned activity'], ['/accomplishments', 'Add Achievement', 'What was completed?']]) {
    await page.goto(path);
    await page.getByRole('button', { name: action }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel(field)).toBeEditable();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientHeight <= innerHeight)).toBe(true);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
  }
});

test('registry import excludes surveys and matches program discovery to the program fields', async ({ page }) => {
  await openDashboard(page);
  let guess = 'HOUSEHOLD_SURVEY';
  const requests: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/admin/ingestion/')) requests.push(path);
  });
  await page.route('**/api/admin/ingestion/discover-schema', route => route.fulfill({
    json: { data: {
      summary: { datasetTypeGuess: guess, readinessScore: 0, recommendations: [] },
      schemaMapping: [], rawHeaders: ['title'], columns: {}, totalRows: 1,
    } },
  }));
  await page.goto('/beneficiaries');
  await page.getByRole('button', { name: 'Import CSV', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).not.toContainText(/household survey/i);
  const choose = async () => {
    await dialog.getByLabel('Upload CSV File').setInputFiles({
      name: 'test.csv', mimeType: 'text/csv', buffer: Buffer.from('title\nTest'),
    });
    await dialog.getByRole('button', { name: /Continue to match columns/ }).click();
  };
  await choose();
  await expect(dialog.getByRole('alert')).toContainText('This file is a household survey');
  await dialog.getByRole('button', { name: 'Remove' }).click();
  guess = 'PROGRAM_MONITORING';
  await choose();
  await expect(dialog.getByText('Match your columns', { exact: true }).first()).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Record type' }).click();
  await expect(page.getByRole('option', { name: /Program Catalog/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('option', { name: /Household Survey/ })).toHaveCount(0);
  expect(requests).toEqual(Array(2).fill('/api/admin/ingestion/discover-schema'));
});


test('a server without registry aggregates offers the registry page and keeps counts separate', async ({ page }) => {
  await openDashboard(page, false);
  await page.route('**/api/admin/dashboard/barangays?*', route => route.fulfill({ status: 404, json: {} }));
  await page.getByRole('button', { name: /Beneficiary registry/ }).click();
  await expect(page.getByText(/Age filters are unavailable/)).toBeVisible();
  await expect(page.getByLabel('Recorded counts summary')).toContainText('3');
  await page.getByRole('link', { name: 'Open registry' }).click();
  await expect(page).toHaveURL(/\/beneficiaries$/);
});
