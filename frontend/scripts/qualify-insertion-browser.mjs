import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createServer, preview } from 'vite';
import { chromium, expect } from '@playwright/test';

// Called only by the disposable PostgreSQL harness; no intercepted API responses.
export async function qualifyInsertionBrowser(apiBase, credentials, office, barangay, admin = false) {
  if (new URL(apiBase).hostname !== '127.0.0.1') throw new Error('Loopback qualification API required');
  // This harness overrides Vite's API define. Never share its optimized-dependency
  // cache with the ordinary dev server or the intercepted Playwright suite.
  const cacheDir = mkdtempSync(join(tmpdir(), 'tagad-browser-qualification-'));
  const compiled = process.env.RECOVERY_STATIC === '1';
  const vite = compiled ? await preview({
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: apiBase, changeOrigin: true } } },
  }) : await createServer({
    cacheDir,
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: apiBase, changeOrigin: true } } },
  });
  let browser;
  try {
    if (!compiled) await vite.listen();
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(30_000);
    page.setDefaultNavigationTimeout(90_000);
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/login`);
    await page.getByLabel('Email Address').fill(credentials.email);
    await page.getByLabel('Password', { exact: true }).fill(credentials.password);
    const loginResponse = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    const login = await loginResponse;
    assert.equal(login.status(), 200);
    await expect(page).toHaveURL(/\/dashboard$/);
    if (admin) {
      const { qualifyAdmin } = await import('./qualify-admin.mjs');
      return await qualifyAdmin(page, office, barangay);
    }
    const token = (await login.json()).data.token;
    assert.equal(await page.evaluate(() => localStorage.getItem('tagad_token')), token);
    console.log('BROWSER PASS interactive login with real persisted account');
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/programs`);
    await page.getByRole('button', { name: 'New Program', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('#title').fill('Synthetic real browser recovery');
    await dialog.locator('#office').fill(office);
    await dialog.getByRole('combobox', { name: 'Sector', exact: true }).click();
    await page.getByRole('option', { name: 'Women', exact: true }).click();
    await dialog.locator('#budget').fill('321.45');
    const year = new Date().getFullYear();
    await dialog.locator('#year').fill(String(year));
    const saved = page.waitForResponse(r => r.url().endsWith('/api/programs') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Save Program', exact: true }).click();
    const response = await saved;
    assert.equal(response.status(), 201, await response.text());
    const record = (await response.json()).data;
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('table')).toContainText('Synthetic real browser recovery');
    console.log('BROWSER PASS program form save and table refresh');
    await page.reload();
    await expect(page.getByRole('table')).toContainText('Synthetic real browser recovery');
    const readStats = async () => {
      const response = await page.request.get(apiBase + '/api/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } });
      assert.equal(response.status(), 200);
      return (await response.json()).summary;
    };
    const before = await readStats();
    assert.equal(before.totalPrograms, 1);
    assert.equal(before.totalBudgetAllocated, 321.45);
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/beneficiaries`);
    console.log('BROWSER registry form opened');
    await page.getByRole('button', { name: 'Add Beneficiary', exact: true }).click();
    await dialog.locator('#firstName').fill('SyntheticBrowser');
    await dialog.locator('#lastName').fill('Persistence');
    await dialog.locator('#age').fill('31');
    for (const [label, value] of [['Sex', 'FEMALE'], ['Barangay', barangay], ['Sector', 'Women']]) {
      await dialog.getByRole('combobox', { name: label, exact: true }).click();
      await page.getByRole('option', { name: value, exact: true }).click();
    }
    await dialog.locator('#office').fill(office);
    const beneficiarySaved = page.waitForResponse(r => r.url().endsWith('/api/beneficiaries') && r.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Save Record', exact: true }).click();
    const beneficiaryResponse = await beneficiarySaved;
    assert.equal(beneficiaryResponse.status(), 201, await beneficiaryResponse.text());
    const beneficiaryRecord = (await beneficiaryResponse.json()).data;
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('table')).toContainText('SyntheticBrowser');
    await page.reload();
    await expect(page.getByRole('table')).toContainText('SyntheticBrowser');
    await page.getByRole('textbox', { name: 'Search registry by name' }).fill('SyntheticBrowser');
    await expect(page.getByRole('table').locator('tbody tr')).toHaveCount(1);
    const after = await readStats();
    assert.equal(after.totalBeneficiaries, before.totalBeneficiaries + 1);
    assert.equal(after.totalFemale, before.totalFemale + 1);
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/legacy/dashboard`);
    await expect(page.locator('article').filter({ hasText: 'Registered Records' }).locator('.stat-value')).toHaveText(`${after.totalBeneficiaries}records`);
    await expect(page.getByRole('table').filter({ hasText: 'SyntheticBrowser' })).toContainText('Persistence');
    await page.getByLabel('Registry barangay', { exact: true }).selectOption(barangay);
    await expect(page.locator('#barangay-table tbody tr')).toHaveCount(1);
    await expect(page.locator('#barangay-table tbody tr')).toContainText(barangay);
    await expect(page.locator('#barangay-table tbody tr td').last()).toHaveText(String(after.totalBeneficiaries));
    await page.getByLabel('Registry barangay', { exact: true }).selectOption('');
    const programCard = page.locator('article').filter({ hasText: 'Programs and budget' }).locator('.stat-value');
    await expect(programCard).toHaveText('1programs');
    await page.getByLabel('Reporting year', { exact: true }).selectOption(String(year - 1));
    await expect(programCard).toHaveText('0programs');
    await expect(page.locator('article').filter({ hasText: 'Registered Records' }).locator('.stat-value')).toHaveText(`${after.totalBeneficiaries}records`);
    await page.getByLabel('Reporting year', { exact: true }).selectOption(String(year));
    await expect(programCard).toHaveText('1programs');
    console.log('BROWSER PASS beneficiary save/reload/search; dashboard count delta, barangay table and year filters');
    await page.getByRole('button', { name: 'Account menu' }).click();
    const logoutResponse = page.waitForResponse(r => r.url().endsWith('/api/auth/logout'));
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    assert.equal((await logoutResponse).status(), 200);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('tagad_token'))).toBeNull();
    const revoked = await page.request.get(apiBase + '/api/dashboard/stats', { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(revoked.status(), 401);
    console.log('BROWSER PASS sign out clears browser session and server rejects revoked token');
    return { programId: record.id, beneficiaryId: beneficiaryRecord.id };
  } finally {
    await browser?.close();
    if (compiled) vite.httpServer.close(); else await vite.close();
    if (dirname(cacheDir) !== tmpdir() || !cacheDir.startsWith(join(tmpdir(), 'tagad-browser-qualification-'))) throw new Error('Unsafe browser cache cleanup path');
    rmSync(cacheDir, { recursive: true, force: true });
  }
}
