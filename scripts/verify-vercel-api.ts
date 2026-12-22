import assert from 'node:assert/strict';
import { createServer, Server } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';

process.env.NODE_ENV = 'production';
process.env.DEMO_MODE = 'false';
process.env.DATABASE_PROBE_DISABLED = 'true';
process.env.JWT_SECRET = 'local-smoke-access-secret-not-for-deployment';
process.env.JWT_REFRESH_SECRET = 'local-smoke-refresh-secret-not-for-deployment';
process.env.CORS_ORIGINS = 'https://tagad.example';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
for (const path of ['/api', '/api/public/dashboard', '/api/unknown']) {
  assert.ok(new RegExp(`^${config.routes[0].src}$`).test(path));
}
assert.equal(config.routes[0].dest, '/api/index');
assert.equal(config.routes[1].handle, 'filesystem');
assert.equal(config.routes[2].dest, '/index.html');

const assets = new URL('../frontend/dist/assets/', import.meta.url);
for (const file of readdirSync(assets).filter(name => name.endsWith('.js'))) {
  const script = readFileSync(new URL(file, assets), 'utf8');
  if (/react(?:-dom-client|-jsx(?:-dev)?-runtime)?\.development\.js/.test(script)) {
    throw new Error('Development React found in production asset ' + file);
  }
}

const listen = Server.prototype.listen;
Server.prototype.listen = (() => { throw new Error('Function must not start a listener'); }) as typeof listen;
const { default: handler } = await import('../api/index.js');
const backendRequire = createRequire(new URL('../backend/dist/vercel.mjs', import.meta.url));
const server = createServer((req, res) => {
  handler(req, res).catch(error => { console.error(error); res.statusCode = 500; res.end(); });
});
// Only this test harness opens a socket; initialization remains guarded above.
await new Promise<void>(resolve => listen.call(server, 0, '127.0.0.1', resolve));
const address = server.address() as { port: number };
try {
  const base = `http://127.0.0.1:${address.port}`;
  const cases: [string, number][] = [
    ['/api/health', 200], ['/api/ready', 503],
    ...['dashboard', 'demographics', 'barangays', 'programs', 'accomplishments'].map(p => [`/api/public/${p}`, 503] as [string, number]),
    ['/api', 404], ['/api/unknown', 404], ['/api/admin/beneficiaries', 401],
  ];
  await Promise.all(cases.map(async ([path, status]) => {
    const response = await fetch(base + path, { headers: { Origin: 'https://tagad.example' } });
    assert.equal(response.status, status, path);
    assert.match(response.headers.get('content-type') || '', /application\/json/);
    await response.json();
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    console.log(`${path}: ${status} JSON`);
  }));
  for (const name of ['exceljs', 'pdfkit']) {
    assert.ok(!backendRequire.cache[backendRequire.resolve(name)], name + ' loaded on ordinary API requests');
  }
} finally {
  server.close();
  Server.prototype.listen = listen;
}
// Existing JWT cleanup timers outlive the harness.
process.exit(0);
