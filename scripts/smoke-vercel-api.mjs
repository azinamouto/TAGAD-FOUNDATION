import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

Object.assign(process.env, {
  NODE_ENV: 'production', DEMO_MODE: 'false', DATABASE_PROBE_DISABLED: 'true',
  JWT_SECRET: 'local-smoke-access-secret-not-for-deployment',
  JWT_REFRESH_SECRET: 'local-smoke-refresh-secret-not-for-deployment',
  CORS_ORIGINS: 'https://tagad.example',
});
const { default: handler } = await import(pathToFileURL(resolve(process.argv[2] || 'api/index.js')));
assert.equal(typeof handler, 'function');
const server = createServer((req, res) => {
  handler(req, res).catch(error => { console.error(error); res.statusCode = 500; res.end(); });
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.equal((await response.json()).status, 'ok');
  console.log('Production function loaded Express; /api/health: 200 JSON');
} finally {
  server.close();
}
// Existing application cleanup timers outlive the smoke harness.
process.exit(0);
