// Focused BUG-001 qualification. Remote database URLs are never used.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const bin = process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '/usr/lib/postgresql/17/bin');
const scratch = mkdtempSync(join(root, '.bug001-'));
const data = join(scratch, 'data');
const socket = net.createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
const env = { ...process.env, NODE_ENV: 'test', DEMO_MODE: 'false', DATABASE_PROBE_DISABLED: 'true',
  DATABASE_URL: `postgresql://postgres@127.0.0.1:${port}/tagad_bug001`, DIRECT_URL: `postgresql://postgres@127.0.0.1:${port}/tagad_bug001`,
  JWT_SECRET: 'bug001-isolated-access-secret', JWT_REFRESH_SECRET: 'bug001-isolated-refresh-secret' };
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: 'utf8', windowsHide: true, stdio: command.endsWith('pg_ctl') ? 'ignore' : 'pipe' });
  if (result.status !== 0 || result.error) throw new Error(result.stderr || result.error?.message || 'Qualification command failed');
  return result.stdout;
}
let started = false;
try {
  run(join(bin, 'initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--no-locale']);
  run(join(bin, 'pg_ctl'), ['-D', data, '-l', join(scratch, 'postgres.log'), '-o', `-p ${port} -h 127.0.0.1`, '-w', 'start']); started = true;
  run(join(bin, 'createdb'), ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', 'tagad_bug001']);
  for (const file of ['scripts/qualification-platform.sql', ...readdirSync(join(root, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort().map(f => 'supabase/migrations/' + f)]) {
    run(join(bin, 'psql'), ['-X', '-h', '127.0.0.1', '-p', String(port), '-U', 'postgres', '-d', 'tagad_bug001', '-v', 'ON_ERROR_STOP=1', '-f', file]);
  }
  console.log('PASS isolated migration replay');
  console.log(run(process.execPath, ['--import', 'tsx', 'scripts/qualify-auth-session.ts']));
} finally {
  if (started) run(join(bin, 'pg_ctl'), ['-D', data, '-m', 'fast', '-w', 'stop']);
  if (dirname(resolve(scratch)) !== root || !scratch.startsWith(join(root, '.bug001-'))) throw new Error('Unsafe cleanup path');
  rmSync(scratch, { recursive: true, force: true });
}
