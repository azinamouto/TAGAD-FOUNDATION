import { chromium, expect } from '@playwright/test';

export async function verifyRender(base, token, seriesId, draftYear) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error('Loopback only');
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', res => {
      if (res.url().includes('/api/') && res.status() >= 400) errors.push(res.status() + ' ' + new URL(res.url()).pathname);
    });
    await page.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
    await page.addInitScript(({ base, token }) => {
      if (location.origin === base) localStorage.setItem('tagad_token', token);
    }, { base, token });
    await page.goto(base + '/dashboard?seriesId=' + seriesId + '&period=2098');
    await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded10Male4Female6');
    await expect(page.getByText('Male 40.00%', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded10');
    await page.getByRole('link', { name: 'View programs' }).click();
    await expect(page.getByText('Updated program', { exact: true }).first()).toBeVisible();
    await page.goto(base + '/data-encoding?seriesId=' + seriesId + '&period=2025');
    await page.getByLabel('Barangay', { exact: true }).selectOption({ index: 1 });
    await page.getByLabel('Male count', { exact: true }).fill('3');
    await page.getByLabel('Female count', { exact: true }).fill('5');
    await page.getByLabel('Source/reference', { exact: true }).fill('Disposable browser test');
    await page.getByRole('button', { name: 'Preview manual entry' }).click();
    await page.getByRole('button', { name: 'Confirm and save 1 record' }).click({ timeout: 10000 });
    await page.getByRole('link', { name: 'View saved counts' }).click({ timeout: 10000 });
    await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded8Male3Female5');
    await page.reload();
    await expect(page.getByLabel('Recorded counts summary')).toContainText('Total recorded8Male3Female5');
    await page.goto(base + '/gad-plan');
    await page.getByLabel('Fiscal Year').selectOption(String(draftYear));
    await page.getByRole('button', { name: 'Set annual budget' }).click({ timeout: 10000 });
    await page.getByRole('spinbutton', { name: /Annual budget/ }).fill('2100');
    await page.getByRole('button', { name: 'Save annual budget' }).click();
    await expect(page.getByRole('button', { name: 'Edit annual budget' })).toBeVisible();
    expect(errors).toEqual([]);
    console.log('PASS production browser render after reload and navigation with real HTTP');
  } finally {
    await browser.close();
  }
}
