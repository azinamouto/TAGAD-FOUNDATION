import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

test('development startup serves Vite and reports duplicate ports clearly', { timeout: 120000 }, async (t) => {
  const reservation = createServer();
  reservation.listen(0, '0.0.0.0');
  await once(reservation, 'listening');
  const port = (reservation.address() as { port: number }).port;
  await new Promise<void>(resolve => reservation.close(() => resolve()));

  function start() {
    const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: {
        ...process.env,
        NODE_ENV: 'development', PORT: String(port), DEMO_MODE: 'false',
        DATABASE_PROBE_DISABLED: 'true', SENTRY_DSN: '', SERVE_STATIC: '',
        DISABLE_HMR: 'true',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    t.after(async () => {
      if (child.exitCode === null && child.signalCode === null) {
        const exited = once(child, 'exit');
        child.kill();
        await exited;
      }
    });
    return { child, output: () => output };
  }

  const first = start();
  for (let attempt = 0; attempt < 600; attempt++) {
    if (first.output().includes('TAGAD_BACKEND_SERVER_STARTED') || first.child.exitCode !== null) break;
    await delay(100);
  }
  assert.match(first.output(), /VITE_MIDDLEWARE_ATTACHED/);
  assert.match(first.output(), /TAGAD_BACKEND_SERVER_STARTED/);
  assert.doesNotMatch(first.output(), /VITE_MIDDLEWARE_ATTACH_FAILED/);
  const health = await fetch(`http://127.0.0.1:${port}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');
  const html = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(html.status, 200);
  assert.match(await html.text(), /@vite\/client/);

  const duplicate = start();
  const [exitCode] = await once(duplicate.child, 'exit');
  assert.equal(exitCode, 1);
  assert.match(duplicate.output(), /SERVER_PORT_IN_USE/);
  assert.match(duplicate.output(), /Stop the existing server/);
  assert.doesNotMatch(duplicate.output(), /Unhandled 'error' event/);
});
