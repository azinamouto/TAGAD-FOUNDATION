import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium, expect } from '@playwright/test';
import ExcelJS from 'exceljs';
import { parseCsv } from '../../backend/server/lib/csvParser.ts';

// Real API/authentication/PostgreSQL only; no request interception.
export async function qualifyCanonicalGadBrowser(apiBase, token, seriesId) {
  if (process.env.GAD_ISOLATED_QUALIFICATION !== '1' || new URL(apiBase).hostname !== '127.0.0.1') throw new Error('Disposable loopback harness required');
  // Keep isolated optimized dependencies inside node_modules so the React
  // plugin does not re-transform the generated vendor bundle as application code.
  const cacheParent = fileURLToPath(new URL('../node_modules/', import.meta.url));
  const cacheDir = mkdtempSync(join(cacheParent, '.vite-r21-'));
  const vite = await createServer({ cacheDir, configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api') },
    server: { host: '127.0.0.1', port: 0, proxy: { '/api': { target: apiBase, changeOrigin: true } } } });
  let browser;
  try {
    await vite.listen();
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(30000);
    page.setDefaultNavigationTimeout(120000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(value => localStorage.setItem('tagad_token', value), token);
    const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
    await page.goto(base + '/barangay-statistics');
    await page.getByLabel('Source series', { exact: true }).selectOption(seriesId);
    for (const [mode, period] of [['manual', '2042'], ['csv', '2043'], ['xlsx', '2044']]) {
      if (mode === 'manual') {
        await page.getByLabel('Barangay', { exact: true }).selectOption('SYNTH-1');
        await page.getByLabel('Entry reporting period').fill(period);
        await page.getByLabel('Male count', { exact: true }).fill('12');
        await page.getByLabel('Female count', { exact: true }).fill('13');
        await page.getByLabel('Source/reference', { exact: true }).fill('Synthetic real browser');
        await page.getByRole('button', { name: 'Preview manual entry' }).click();
      } else {
        let buffer = Buffer.from('barangay_code,period,male,female,source_reference\r\nSYNTH-1,' + period + ',12,13,Synthetic real browser');
        if (mode === 'xlsx') {
          const book = new ExcelJS.Workbook(); const sheet = book.addWorksheet('Synthetic');
          sheet.addRow(['barangay_code', 'period', 'male', 'female', 'source_reference']);
          sheet.addRow(['SYNTH-1', period, 12, 13, 'Synthetic real browser']);
          buffer = Buffer.from(await book.xlsx.writeBuffer());
        }
        await page.getByLabel('Upload CSV or XLSX').setInputFiles({ name: 'synthetic.' + mode, mimeType: mode === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer });
      }
      await page.getByRole('button', { name: 'Confirm and save 1 record(s)', exact: true }).click();
      await expect(page.getByText('Saved 1 provisional record(s).')).toBeVisible();
      await expect(page.getByLabel('Statistics reporting period')).toHaveValue(period);
      await expect(page.getByRole('row', { name: /Synthetic fixture 1/ })).toContainText('25');
      // Navigation automatically retains the explicitly selected source/period and reads committed rows.
      await page.goto(base + '/dashboard');
      const canonical = page.locator('.provisional-statistics');
      await expect(canonical.getByRole('row', { name: /Synthetic fixture 1/ })).toContainText('12');
      await expect(canonical.getByRole('row', { name: /Synthetic fixture 1/ })).toContainText('13');
      await expect(canonical.getByLabel('Canonical summary')).toContainText('25');
      await expect(canonical.getByRole('row', { name: /Synthetic fixture 2/ })).toContainText('No data');
      await expect(canonical.getByText(/Incomplete coverage:/)).toBeVisible();
      const chart = canonical.getByRole('img', { name: 'Male and female comparison chart' });
      await expect(chart).toBeVisible();
      await expect(chart.locator('.recharts-bar-rectangle')).toHaveCount(2);
      // Hover rendered bars: tooltip values must match table and summary.
      await chart.locator('.recharts-bar-rectangle').first().hover();
      await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('12');
      await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('13');
      const downloadPromise = page.waitForEvent('download');
      await canonical.getByRole('button', { name: 'Export CSV' }).click();
      const download = await downloadPromise;
      assert.equal(download.suggestedFilename(), `gad-provisional-SYNTH-SERIES-${period}.csv`);
      const csv = readFileSync(await download.path(), 'utf8');
      assert.ok(csv.includes('"12","13","25","Synthetic real browser"'));
      assert.ok(csv.includes('"summary"')); assert.ok(csv.includes('"SYNTH-2","Synthetic fixture 2","true","true","","",""'));
      console.log(`BROWSER PASS ${mode}: save, automatic period refresh, dashboard, chart tooltip, table and CSV = 12/13/25`);
      if (mode !== 'xlsx') await page.goto(base + '/barangay-statistics');
    }
    const output = fileURLToPath(new URL('../test-results/r21/', import.meta.url)); mkdirSync(output, { recursive: true });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: join(output, 'dashboard-desktop.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole('heading', { name: 'Canonical GAD-SDD counts' })).toBeVisible();
    await page.screenshot({ path: join(output, 'dashboard-mobile.png'), fullPage: true });
    // Recharts recalculates SVG width asynchronously through ResizeObserver.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.reload(); await expect(page.getByLabel('Canonical summary')).toContainText('25');
    // R2.2 uses the same live service and database as the intake checks above.
    const canonical = page.locator('.provisional-statistics');
    await canonical.getByLabel('Statistics reporting period').fill('2045');
    await expect(canonical.getByLabel('Canonical summary')).toHaveText(/Male5Female6Total11/i);
    const first = canonical.getByRole('checkbox', { name: 'Synthetic fixture 1 (SYNTH-1)', exact: true });
    const second = canonical.getByRole('checkbox', { name: 'Synthetic fixture 2 (SYNTH-2)', exact: true });
    for (const [mode, codes, total] of [
      ['all', ['SYNTH-1', 'SYNTH-2'], 11], ['single', ['SYNTH-1'], 11],
      ['zero', ['SYNTH-2'], 0], ['empty', [], null], ['multiple', ['SYNTH-1', 'SYNTH-2'], 11],
    ]) {
      if (mode !== 'all') {
        await canonical.getByRole('button', { name: 'Clear Selection', exact: true }).click();
        if (codes.includes('SYNTH-1')) await first.check();
        if (codes.includes('SYNTH-2')) await second.check();
      }
      const expectedSummary = total === null ? /MaleNo dataFemaleNo dataTotalNo data/i : total === 0 ? /Male0Female0Total0/i : /Male5Female6Total11/i;
      await expect(canonical.getByLabel('Canonical summary')).toHaveText(expectedSummary);
      const table = canonical.getByRole('region', { name: 'Provisional counts table' });
      await expect(table.getByRole('row')).toHaveCount(codes.length + 1);
      const chart = canonical.getByRole('img', { name: 'Male and female comparison chart' });
      if (total === null) await expect(chart).toHaveCount(0);
      else await expect(chart).toBeVisible();
      if (total === 11) {
        await chart.locator('.recharts-bar-rectangle').first().hover();
        await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('5');
        await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('6');
      }
      const downloading = page.waitForEvent('download');
      await canonical.getByRole('button', { name: 'Export CSV', exact: true }).click();
      const download = await downloading;
      const csv = parseCsv(readFileSync(await download.path(), 'utf8')).rawRecords;
      assert.deepEqual(csv.filter(r => r.record_type === 'barangay').map(r => r.barangay_code).sort(), [...codes].sort());
      assert.equal(csv.at(-1).total, total === null ? '' : String(total));
      for (const row of csv.filter(r => r.record_type === 'barangay')) {
        await expect(table.getByRole('row', { name: new RegExp(row.barangay_name) }).locator('td.numeric')).toHaveText([row.male, row.female, row.total]);
      }
      console.log(`BROWSER PASS R2.2 ${mode}: selected table rows, chart, summary and downloaded CSV agree`);
    }
    await canonical.getByRole('button', { name: 'Select All', exact: true }).click();
    const clusterOutput = fileURLToPath(new URL('../test-results/r22-real/', import.meta.url)); mkdirSync(clusterOutput, { recursive: true });
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: join(clusterOutput, `cluster-${width}.png`), fullPage: true });
    }
    console.log('BROWSER PASS R2.2 live cluster layouts at 320/390/768/1024/1440 pixels');
    assert.deepEqual(errors, []);
    console.log('BROWSER PASS reload, responsive 390/1280 layouts and no runtime errors');
  } finally {
    await browser?.close(); await vite.close();
    if (dirname(cacheDir) !== resolve(cacheParent) || !cacheDir.startsWith(join(cacheParent, '.vite-r21-'))) throw new Error('Unsafe cleanup path');
    rmSync(cacheDir, { recursive: true, force: true });
  }
}
