import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { TALIBON_ROSTER } from '../../../backend/server/lib/talibonRoster';

const officeName = 'Community Services Office';
const program = {
  title: 'Community workshop', description: 'Workshop materials and training', sector: 'Education',
  office: 'CSO', officeName, fiscalYear: 2026, status: 'ACTIVE', budgetTarget: 20000, budgetActual: 7500,
  actualMale: 2, actualFemale: 3, targetMale: 4, targetFemale: 6,
};
const places = TALIBON_ROSTER.map(({ code, name }, index) => ({
  code, barangayName: name, male: index + 10, female: 25 - index,
}));

test.beforeEach(async ({ page }) => {
  await page.route(url => url.pathname.startsWith('/api/'), route => {
    const url = new URL(route.request().url());
    const endpoints: Record<string, unknown> = {
      dashboard: { summary: { totalBeneficiaries: 0, totalMale: 0, totalFemale: 0, femalePercentage: 0,
        totalPrograms: 0, totalBudgetAllocated: 0, totalBudgetUsed: 0, budgetUtilizationRate: 0 } },
      population: [{ releaseId: 'first', period: '2026-Q1', publishedAt: '2026-05-01T01:00:00Z', rows: places }],
      programs: Array.from({ length: 8 }, (_, i) => ({ ...program, id: String(i), title: program.title + ' ' + (i + 1) })),
      offices: [{ id: 'office', code: 'CSO', officeName }],
      'gad-plans': [{ id: 'plan', office: 'CSO', officeName, fiscalYear: 2026, gadBudget: 40000,
        items: [{ id: 'activity', activity: 'Community event', genderIssue: 'Equal access', targetGroup: 'Youth',
          performanceIndicator: 'Attendance', budget: 40000, fundSource: 'Local funds' }] }],
      accomplishments: [{ id: 'result', fiscalYear: 2026, quarter: null, activityTitle: 'Details withheld pending disclosure review',
        actualMale: 2, actualFemale: 3, totalBeneficiaries: 5, actualBudgetUsed: 7500, office: '', actualOutput: '', outputSummary: '' }],
      barangays: [{ id: 'b', barangayName: 'Bagacay' }],
      demographics: { totals: { totalBeneficiaries: 10, male: 4, female: 6 },
        bySector: [{ sector: 'Youth', count: 5, percentage: 50 }], byBarangay: [{ barangay: 'Bagacay', total: 10, male: 4, female: 6 }] },
      feedback: { message: 'Feedback submitted successfully.' },
    };
    return route.fulfill({ json: { data: endpoints[url.pathname.split('/').pop()!] ?? [] } });
  });
});

test('explore shares, search and sort within a release, and view participants separately', async ({ page }) => {
  await page.goto('/demographics');
  const summary = page.getByLabel('Recorded counts summary');
  await expect(summary).toContainText('Total recorded875');
  await page.screenshot({ path: 'test-results/explore.png', fullPage: true });
  await page.getByRole('button', { name: 'Bagacay' }).click();
  await expect(summary).toContainText('Total recorded35Male10Female25');
  await expect(page.getByText('Female 71.43%')).toBeVisible();
  await expect(page.getByText('4.00% of the people counted in this report live in Bagacay.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByText(/people counted in this report/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Male', exact: true }).click();
  await expect(page.getByRole('row').nth(1)).toContainText('Zamora');
  await page.getByRole('searchbox').fill('Bagacay');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(summary).toContainText('Total recorded875');
  await page.getByRole('link', { name: 'GAD participants' }).click();
  await expect(page.getByLabel('Participant summary')).toContainText('Participants10');
  await page.getByText('Participation by sector').click();
  await expect(page.getByText('Youth')).toBeVisible();
  await expect(summary).toHaveCount(0);
});

test('changing the overview year cancels the pending summary and shows the latest result', async ({ page }) => {
  await page.goto('/');
  const metrics = page.getByLabel('Key indicators');
  await expect(metrics).toHaveAttribute('aria-busy', 'false');
  const delayed = '**/api/public/dashboard?year=2024';
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route(delayed, async route => {
    await pending;
    await route.fulfill({ status: 503, json: {} });
  });
  try {
    const requested = page.waitForRequest(delayed);
    await page.getByLabel('Fiscal year').selectOption('2024');
    const first = await requested;
    const canceled = page.waitForEvent('requestfailed', request => request === first);
    await page.getByLabel('Fiscal year').selectOption('2025');
    await canceled;
    await expect(metrics).toHaveAttribute('aria-busy', 'false');
    await expect(metrics).toContainText('Programs0');
    await expect(page.getByRole('alert')).toHaveCount(0);
  } finally {
    release();
  }
});

test('program totals follow search and disclosure preserves details', async ({ page }) => {
  await page.goto('/public-programs');
  await expect(page.getByText('Showing 6 of 8')).toBeVisible();
  await page.screenshot({ path: 'test-results/programs.png', fullPage: true });
  await page.getByRole('button', { name: 'Show more' }).click();
  await expect(page.getByText('Showing 8 of 8')).toBeVisible();
  await page.getByRole('searchbox').fill('workshop 7');
  await expect(page.getByLabel('Summary of matching records')).toContainText('₱20,000');
  await expect(page.getByText(program.description)).toBeHidden();
  await page.getByText('Community workshop 7').click();
  await expect(page.getByText(program.description)).toBeVisible();
  await page.getByRole('searchbox').fill('unmatched');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByText('Showing 6 of 8')).toBeVisible();
});

test('plan search finds collapsed activities and reports keep the disclosure notice', async ({ page }) => {
  await page.goto('/public-plans');
  await page.getByRole('searchbox').fill('equal access');
  await expect(page.getByText('Attendance')).toBeHidden();
  await page.locator('summary').filter({ hasText: officeName }).click();
  await expect(page.getByText('Attendance')).toBeVisible();
  await page.goto('/public-accomplishments');
  await expect(page.getByText(/Quarter unassigned/)).toBeVisible();
  await page.getByText('Details withheld pending disclosure review').click();
  await expect(page.getByText('Total participation')).toBeVisible();
});

test('feedback checks trimmed length, preserves a failed draft and clears it on success', async ({ page }) => {
  await page.goto('/feedback');
  await page.getByLabel('Full name').fill('Test Visitor');
  await page.getByLabel('Email address').fill('visitor@example.test');
  const message = page.locator('#feedback-message');
  await message.fill('    short   ');
  const submit = page.getByRole('button', { name: 'Submit message' });
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('10 characters');
  await message.fill('Test message for the office');
  await page.getByLabel('Topic').selectOption('Barangay Suggestion');
  await expect(message).toHaveAttribute('placeholder', /your idea/);
  await expect(message).toHaveValue('Test message for the office');
  await page.route('**/api/public/feedback', route => route.fulfill({ status: 503, json: {} }), { times: 1 });
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('try again');
  await expect(message).toHaveValue('Test message for the office');
  await submit.click();
  await expect(page.getByText('Feedback submitted successfully.')).toBeVisible();
  await expect(message).toHaveValue('');
  await expect(page.getByLabel('Topic')).toHaveValue('Program Inquiry');
});

for (const width of [375, 1280]) test('personnel access appears only at the foot of public pages at ' + width, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const menu = page.getByRole('button', { name: 'Toggle menu' });
  if (width < 960) {
    await menu.click();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await menu.click();
  }
  const login = page.getByRole('contentinfo').getByRole('link', { name: 'Personnel portal' });
  await expect(page.locator('a[href="/login"]')).toHaveCount(1);
  await expect(login).not.toBeInViewport();
  await page.getByRole('navigation', { name: 'Main' }).getByText('Programs').click();
  await expect(page.getByText('Showing 6 of 8')).toBeVisible();
  await page.getByRole('searchbox').fill('unmatched');
  await expect(page.getByText('No programs found')).toBeVisible();
  await expect(login).not.toBeInViewport();
  await login.scrollIntoViewIfNeeded();
  await expect(login).toBeInViewport();
  await login.click();
  await expect(page).toHaveURL(/\/login$/);
});

test('public pages fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  for (const path of ['demographics', 'public-programs', 'public-accomplishments', 'public-plans', 'feedback']) {
    await page.goto('/' + path);
    await expect(page.locator('.public-page h1')).toBeVisible();
    if (path === 'demographics') {
      await page.getByRole('button', { name: 'Circles' }).click();
      expect(await page.locator('.demo-table').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    } else if (path !== 'feedback') {
      await page.locator('summary').first().click();
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: 'test-results/mobile-' + path + '.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('public content has no serious accessibility violations', async ({ page }) => {
  test.setTimeout(60000);
  const problems = [];
  for (const path of ['demographics', 'demographics?view=programs', 'public-programs', 'public-accomplishments', 'public-plans', 'feedback']) {
    await page.goto('/' + path);
    await expect(page.locator('main table, main summary, main form').first()).toBeVisible();
    const result = await new AxeBuilder({ page }).include('main').analyze();
    for (const issue of result.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')) {
      problems.push({ path, rule: issue.id, example: issue.nodes[0].failureSummary, target: issue.nodes[0].target });
    }
  }
  expect(problems).toEqual([]);
});
