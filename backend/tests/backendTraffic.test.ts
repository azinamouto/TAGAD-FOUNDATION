import './testEnvironment';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test, type TestContext } from 'node:test';
import express from 'express';
import { createApp } from '../app';
import { installTrafficLimits } from '../server/middleware/traffic';
import { setDatabaseConnected } from '../server/lib/prisma';
import { clearPublicDashboard, publicDashboard } from '../server/lib/publicDashboardCache';
import { DashboardService } from '../server/services/DashboardService';
import { signAccessToken } from '../server/lib/jwt';

function limits(t: TestContext, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    const original = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (original === undefined) delete process.env[name];
      else process.env[name] = original;
    });
  }
}

async function serve(app: express.Express, run: (url: string) => Promise<void>) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run('http://127.0.0.1:' + (server.address() as any).port + '/api');
  } finally {
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
}

test('mounted API rejects excess traffic before parsing or authentication and keeps probes available', async t => {
  limits(t, {
    RATE_LIMIT_API_MAX: '8', RATE_LIMIT_PUBLIC_MAX: '1',
    RATE_LIMIT_REPORTS_MAX: '1', RATE_LIMIT_REFRESH_MAX: '1',
  });
  await serve(await createApp(), async base => {
    const malformed = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' };
    const limited = async (path: string) => {
      const response = await fetch(base + path, malformed);
      assert.equal(response.status, 429);
      assert.equal((await response.json()).error.code, 'RATE_LIMIT_EXCEEDED');
      assert.ok(Number(response.headers.get('retry-after')) > 0);
      assert.match(response.headers.get('cache-control')!, /no-store/);
    };
    const large = await fetch(base + '/public/feedback', { ...malformed, body: 'x'.repeat(128 * 1024 + 1) });
    assert.equal(large.status, 413);
    assert.equal((await large.json()).error.code, 'PAYLOAD_TOO_LARGE');
    await limited('/public/dashboard');
    assert.equal((await fetch(base + '/reports/gar-excel')).status, 401);
    await limited('/reports/gpb-excel');
    assert.equal((await fetch(base + '/auth/refresh', malformed)).status, 400);
    await limited('/auth/refresh');
    assert.equal((await fetch(base + '/admin/ingestion/preview', malformed)).status, 401);
    assert.equal((await fetch(base + '/programs')).status, 401);
    await limited('/gad-plans');
    assert.equal((await fetch(base + '/health')).status, 200);
    assert.equal((await fetch(base + '/ready')).status, 503);
  });
});

test('authenticated bulk imports retain large bodies and evidence uploads limit text fields', async t => {
  limits(t, { RATE_LIMIT_API_MAX: 'invalid' });
  const token = signAccessToken({ id: 'usr-superadmin-01', email: 'fixture@example.test', role: 'SUPER_ADMIN' });
  const headers = { Authorization: 'Bearer ' + token };
  await serve(await createApp(), async base => {
    const large = {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: ' '.repeat(2 * 1024 * 1024) + '{}',
    };
    // Empty input reaches validation only on the authenticated bulk path.
    const preview = await fetch(base + '/admin/ingestion/preview', large);
    assert.equal(preview.status, 422);
    assert.equal(preview.headers.get('ratelimit-limit'), '600');
    assert.equal((await fetch(base + '/admin/programs', large)).status, 413);
    const body = new FormData();
    body.append('extra', 'x'.repeat(1025));
    const upload = await fetch(base + '/admin/accomplishments/test/mov', { method: 'POST', headers, body });
    assert.equal(upload.status, 413);
    assert.equal((await upload.json()).error.code, 'UPLOAD_LIMIT_EXCEEDED');
    const wrongField = new FormData();
    wrongField.append('unexpected', new Blob(['fixture']), 'fixture.pdf');
    const invalid = await fetch(base + '/admin/accomplishments/test/mov', { method: 'POST', headers, body: wrongField });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, 'LIMIT_UNEXPECTED_FILE');
  });
});

test('heavy routes share capacity, ordinary requests have headroom and disconnected clients release slots', { timeout: 15_000 }, async t => {
  limits(t, {
    RATE_LIMIT_API_MAX: '100', RATE_LIMIT_REPORTS_MAX: '30',
    API_MAX_CONCURRENT: '2', HEAVY_MAX_CONCURRENT: '1',
  });
  const app = express();
  installTrafficLimits(app);
  const closed = Promise.withResolvers<void>();
  app.get('/api/reports/hold', (_req, res) => {
    res.once('close', closed.resolve);
    res.write('open');
  });
  app.get('/api/hold', (_req, res) => res.write('open'));
  app.use('/api', (_req, res) => res.sendStatus(200));
  await serve(app, async base => {
    const held = await fetch(base + '/reports/hold');
    const busy = await fetch(base + '/provisional-gad/export');
    assert.equal(busy.status, 503);
    assert.equal(busy.headers.get('retry-after'), '2');
    assert.equal((await busy.json()).error.code, 'SERVER_BUSY');
    const ordinary = await fetch(base + '/hold');
    assert.equal(ordinary.status, 200);
    assert.equal((await fetch(base + '/programs')).status, 503);
    await held.body!.cancel();
    await closed.promise;
    assert.equal((await fetch(base + '/reports/gar-excel')).status, 200);
    assert.equal((await fetch(base + '/programs')).status, 200);
    await ordinary.body!.cancel();
  });
});

test('public dashboard shares concurrent reads by year, expires, evicts and retries failed loads', async t => {
  setDatabaseConnected(true);
  t.after(() => { clearPublicDashboard(); setDatabaseConnected(false); });
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const load = t.mock.method(DashboardService, 'getPublicDashboardStats', async (year: number) => {
    return { year };
  });
  load.mock.mockImplementationOnce(async () => { throw new Error('Temporary outage'); });
  await assert.rejects(publicDashboard(2030), /Temporary outage/);
  assert.deepEqual(await publicDashboard(2030), { year: 2030 });
  assert.equal(load.mock.callCount(), 2);
  const first = publicDashboard(2026);
  await Promise.all(Array.from({ length: 32 }, () => publicDashboard(2026)));
  assert.equal(load.mock.callCount(), 3);
  assert.deepEqual(await publicDashboard(2027), { year: 2027 });
  await first;
  assert.equal(publicDashboard(2026), first);
  now += 10_000;
  const fresh = publicDashboard(2026);
  assert.notEqual(fresh, first);
  for (let i = 0; i < 16; i++) await publicDashboard(2050 + i);
  assert.notEqual(publicDashboard(2026), fresh);
  const old = publicDashboard(2026);
  clearPublicDashboard();
  assert.notEqual(publicDashboard(2026), old);
  setDatabaseConnected(false);
  load.mock.restore();
  await assert.rejects(publicDashboard(2026), (error: any) => error.statusCode === 503);
});
