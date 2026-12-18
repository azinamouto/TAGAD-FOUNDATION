import { test, expect, Page } from '@playwright/test';

async function session(page: Page, role = 'ADMIN') {
  await page.addInitScript(() => localStorage.setItem('tagad_token', 'fixture-token'));
  await page.route(/^https?:\/\/[^/]+\/api\//, route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/provisional-gad/context', route => route.fulfill({ json: { data: { series: [], references: [], canWrite: false } } }));
  await page.route('**/api/auth/me', route => route.fulfill({ json: { data: { id: 'fixture', role, fullName: 'Synthetic User', email: 'fixture@example.test' } } }));
  await page.route('**/api/dashboard/stats?*', route => route.fulfill({ json: {
    summary: { totalBeneficiaries: 0, totalMale: 0, totalFemale: 0, totalPrograms: 0, totalBudgetAllocated: 0, totalBudgetUsed: 0 },
    byBarangay: [], recentBeneficiaries: [],
  } }));
}

for (const width of [390, 1280]) {
  test(`workspace navigation at ${width}px preserves active workflows`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await session(page);
    await page.goto('/dashboard');
    if (width < 1024) await page.getByRole('button', { name: 'Open navigation' }).click();
    const nav = page.getByRole('navigation', { name: 'GAD workspace' });
    const links = [
      ['Dashboard', '/dashboard'], ['Beneficiary Registry', '/beneficiaries'],
      ['Add counts', '/data-encoding'], ['Programs', '/programs'],
      ['GAD Plans', '/gad-plan'], ['Accomplishments', '/accomplishments'],
      ['Reports', '/reports'], ['User accounts', '/users'],
      ['Barangay Statistics', '/barangay-statistics'], ['Saved records', '/barangay-statistics/records'],
      ['Datasets', '/datasets'], ['Table Builder', '/table-builder'],
    ];
    await expect(nav.getByRole('link')).toHaveCount(links.length);
    for (const [label, path] of links) {
      if (width < 1024 && !await page.getByRole('dialog').isVisible()) await page.getByRole('button', { name: 'Open navigation' }).click();
      await nav.getByRole('link', { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(path + '$'));
      await expect(page.locator('.workspace-heading .font-semibold')).toHaveText(label === 'Programs' ? 'Programs and Services' : label === 'GAD Plans' ? 'GAD Plans and Budgets' : label);
      if (width < 1024) await expect(page.getByRole('dialog')).not.toBeVisible();
      await expect(page.getByRole('main')).not.toContainText('Page Not Found');
    }
    await expect(page.getByRole('heading', { name: 'Table Builder', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const authenticated of [false, true]) {
  test(`retired generic tools are unavailable for ${authenticated ? 'authenticated' : 'anonymous'} visitors`, async ({ page }) => {
    if (authenticated) await session(page);
    const requests: string[] = [];
    page.on('request', request => {
      if (/\/api\/.*(statistical|table-builder|datasets)/.test(request.url())) requests.push(request.url());
    });
    for (const prefix of ['', '/admin']) {
      for (const path of ['/statistical-catalog', '/statistical-data', '/statistical-data/fixture', '/table-builder/fixture']) {
        await page.goto(`${prefix}${path}?datasetId=fixture#details`);
        await expect(page.getByRole('heading', { name: 'Page Not Found', exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Go to Dashboard' })).toBeVisible();
      }
    }
    expect(requests).toEqual([]);
  });
}

test('viewer retains workspace access without administration and cannot open users', async ({ page }) => {
  await session(page, 'VIEWER');
  await page.goto('/dashboard');
  await expect(page.getByRole('navigation', { name: 'GAD workspace' }).getByRole('link', { name: /User accounts|Table Builder|Datasets/ })).toHaveCount(0);
  for (const path of ['/users', '/datasets', '/table-builder', '/admin/datasets', '/admin/table-builder']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Access Restricted' })).toBeVisible();
  }
});

test('anonymous GAD workspace and administration remain protected', async ({ page }) => {
  await page.route(/^https?:\/\/[^/]+\/api\//, route => route.fulfill({ status: 401, json: {} }));
  for (const path of ['/dashboard', '/data-encoding', '/beneficiaries', '/programs', '/gad-plan', '/accomplishments', '/reports', '/users', '/admin/users', '/datasets', '/table-builder']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Personnel Sign In' })).toBeVisible();
  }
});

test('reports disclose template and registry limits and dashboard outage shows no statistics', async ({ page }) => {
  await session(page);
  await page.goto('/legacy/reports');
  await expect(page.getByText('Download working exports; official template acceptance is pending.')).toBeVisible();
  await expect(page.getByText(/Up to 100 accessible registry records across all years/)).toBeVisible();
  await page.route('**/api/dashboard/stats?*', route => route.fulfill({ status: 503, json: { error: { message: 'Unavailable' } } }));
  await page.goto('/legacy/dashboard');
  await expect(page.getByText('Failed to load analytics')).toBeVisible();
  await expect(page.getByText('Registered Records', { exact: true })).toHaveCount(0);
});

test('review: incomplete successful dashboard payload is unavailable, not measured zero', async ({ page }) => {
  await session(page);
  await page.route('**/api/dashboard/stats?*', route => route.fulfill({ json: { summary: {} } }));
  await page.goto('/legacy/dashboard');
  await expect(page.getByText('Failed to load analytics')).toBeVisible();
  await expect(page.getByText('Registered Records', { exact: true })).toHaveCount(0);
});


test('report outage does not download a fabricated export', async ({ page }) => {
  await session(page);
  await page.route('**/api/reports/**', route => route.fulfill({ status: 503, json: { error: { message: 'Unavailable' } } }));
  let downloads = 0;
  page.on('download', () => { downloads++; });
  await page.goto('/legacy/reports');
  await page.getByRole('button', { name: /Download/ }).first().click();
  await expect(page.getByText('Failed to generate report')).toBeVisible();
  expect(downloads).toBe(0);
});


test('GAD registry aliases retain beneficiary CSV intake after generic grid retirement', async ({ page }) => {
  await session(page);
  await page.route('**/api/beneficiaries?*', route => route.fulfill({ json: { data: [], pagination: { total: 0, page: 1, totalPages: 0 } } }));
  for (const path of ['/data-encoding', '/admin/data-encoding']) {
    await page.goto(path);
    await expect(page.getByText('Your account has read-only access.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import CSV' })).toHaveCount(0);
  }
  for (const path of ['/beneficiaries', '/admin/beneficiaries']) {
    await page.goto(path);
    await page.getByRole('button', { name: 'Import CSV', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Upload CSV Dataset', exact: true })).toBeVisible();
    await expect(page.getByLabel('Upload CSV File')).toBeAttached();
  }
});
