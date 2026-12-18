import assert from 'node:assert/strict';
import express from 'express';
import bcrypt from 'bcryptjs';
import prisma, { testDatabaseConnection, stopDatabaseConnectionMonitor, isDatabaseConnected } from '../server/lib/prisma';
import authRoutes from '../server/routes/auth';
import provisionalRoutes from '../server/routes/provisionalGad';
import { TokenRevocationService as Store } from '../server/services/TokenRevocationService';

const url = new URL(process.env.DATABASE_URL || '');
assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.pathname, '/tagad_bug001');
const app = express(); app.use(express.json());
app.use('/api/auth', authRoutes); app.use('/api/provisional-gad', provisionalRoutes);
app.get('/api/ready', (_req, res) => res.sendStatus(isDatabaseConnected() && Store.isReady() ? 200 : 503));
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${(server.address() as any).port}`;
let token = '';
async function request(path: string, body?: unknown, bearer = token) {
  return fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
try {
  assert.equal(await testDatabaseConnection(), true); await Store.hydrateFromDatabase();
  assert.equal((await request('/api/ready')).status, 200);
  const office = await prisma.office.create({ data: { code: 'BUG001', name: 'Synthetic office' } });
  const password = 'Synthetic-local-only-001!';
  const user = await prisma.user.create({ data: { email: 'bug001@synthetic.invalid', fullName: 'Synthetic encoder', role: 'ENCODER', officeId: office.id, passwordHash: await bcrypt.hash(password, 4) } });
  const login = await request('/api/auth/login', { email: user.email, password }); assert.equal(login.status, 200);
  token = (await login.json()).data.accessToken;
  let me = await request('/api/auth/me'); assert.equal(me.status, 200);
  const identity = (await me.json()).data; assert.equal(identity.id, user.id); assert.equal(identity.role, 'ENCODER'); assert.equal(identity.officeId, office.id);
  console.log('PASS real login and /me preserve authorized identity and office scope');
  const context = await request('/api/provisional-gad/context'); assert.equal(context.status, 200);
  const empty = (await context.json()).data; assert.deepEqual(empty.series, []); assert.deepEqual(empty.references, []);
  console.log('PASS empty GAD context returns 200, not authentication failure');
  // Remove only the isolated fixture table temporarily to reproduce P2021.
  await prisma.$executeRawUnsafe('ALTER TABLE tagad_revoked_tokens RENAME TO bug001_revocations_offline');
  try {
    me = await request('/api/auth/me'); assert.equal(me.status, 503);
    assert.equal((await me.json()).error.code, 'REVOCATION_STORE_UNAVAILABLE');
  } finally { await prisma.$executeRawUnsafe('ALTER TABLE bug001_revocations_offline RENAME TO tagad_revoked_tokens'); }
  assert.equal((await request('/api/auth/me')).status, 200);
  assert.equal((await request('/api/auth/me', undefined, 'invalid')).status, 401);
  const logout = await request('/api/auth/logout', {}); assert.equal(logout.status, 200);
  assert.equal((await request('/api/auth/me')).status, 401);
  console.log('PASS missing revocation store produces 503; recovery accepts same session; invalid and revoked sessions remain 401');
} finally {
  await new Promise<void>(resolve => server.close(() => resolve()));
  stopDatabaseConnectionMonitor(); Store.resetInMemoryTestState(); await prisma.$disconnect();
}
