// End-to-end verification of the built serverless entry point. Launched only
// by the migration runner with a fresh loopback database, never a configured URL.
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import ExcelJS from 'exceljs';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL;
if (process.env.GAD_ISOLATED_QUALIFICATION !== '1' || url !== process.env.DIRECT_URL ||
    !/^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/tagad_provisional_test$/.test(url || '')) {
  throw new Error('Run the disposable PostgreSQL qualification runner.');
}
const random = () => randomBytes(32).toString('hex');
Object.assign(process.env, {
  NODE_ENV: 'production', DEMO_MODE: 'false', DATABASE_PROBE_DISABLED: 'false',
  JWT_SECRET: random(), JWT_REFRESH_SECRET: random(), VERCEL: '1',
  VERCEL_URL: 'tagad-test.vercel.app', CORS_ORIGINS: '', SENTRY_DSN: '',
});
const prisma = new PrismaClient();
const password = random();
const office = await prisma.office.create({ data: { code: 'TEST', name: 'Test office' } });
const email = 'admin@synthetic.invalid';
const admin = await prisma.user.create({ data: {
  email, fullName: 'Test administrator', passwordHash: await bcrypt.hash(password, 10),
  role: 'ADMIN', officeId: office.id,
} });

// Load independent copies of the bundled server. The second has no access to
// in-memory state created by the first, like a cold start between two requests.
const { default: first } = await import('../../api/index.js');
const { default: second } = await import('../dist/vercel.mjs?cold-start');
const dist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
const app = express();
app.use((req, res, next) => {
  if (!req.url.startsWith('/api/')) return next();
  const handler = req.url.startsWith('/api/provisional-gad/commit') ? second : first;
  handler(req, res).catch(next);
});
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile('index.html', { root: dist }));
const server = createServer(app);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
// Allow only the temporary browser origin alongside the simulated Vercel hostname.
process.env.CORS_ORIGINS = base;
const origin = 'https://' + process.env.VERCEL_URL;
let token;
async function request(path, body, status = 200, method = body ? 'POST' : 'GET') {
  const headers = { Origin: origin };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(base + '/api' + path, { method, headers, body });
  assert.equal(response.headers.get('access-control-allow-origin'), origin, path);
  assert.match(response.headers.get('content-type') || '', /application\/json/, path);
  const json = await response.json();
  assert.equal(response.status, status, method + ' ' + path + ' ' + JSON.stringify(json.error));
  if (token) assert.match(response.headers.get('cache-control') || '', /no-store/, path);
  return json.data ?? json;
}
try {
  assert.equal((await request('/ready')).status, 'ready');
  const root = '/provisional-gad';
  await request(root + '/context', undefined, 401);
  for (const path of ['dashboard', 'demographics', 'programs', 'accomplishments', 'gad-plans', 'barangays', 'offices']) {
    await request('/public/' + path);
  }
  const preflight = await fetch(base + '/api' + root + '/preview', {
    method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Authorization,Content-Type' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  assert.match(preflight.headers.get('access-control-allow-methods'), /POST/);
  const login = await request('/auth/login', { email, password });
  token = login.accessToken ?? login.token;
  assert.ok(token);
  assert.equal((await request('/auth/me')).id, admin.id);
  console.log('PASS readiness, public data and authenticated session');
  await request(root + '/roster', { evidence: 'Disposable test reference only' });
  const context = await request(root + '/context');
  assert.equal(context.references.length, 25);
  const { id: seriesId } = await request(root + '/series', {
    code: 'TEST', name: 'Test source', sourceReference: 'Disposable test',
  });
  const row = { barangay_code: context.references[0].barangay.code, period: '2098', male: 4, female: 6, source_reference: 'Test' };
  const preview = await request(root + '/preview', { seriesId, rows: [row] });
  assert.ok(preview.confirmationToken);
  const commit = { ...preview, seriesId, confirmed: true };
  await request(root + '/commit', { ...commit, rows: [{ ...row, male: 123 }] }, 422);
  assert.equal((await request(root + '/commit', commit)).inserted, 1);
  await request(root + '/commit', commit, 409);
  const query = '?seriesId=' + seriesId + '&period=2098';
  const stats = await request(root + '/statistics' + query);
  assert.deepEqual(stats.totals, { male: 4, female: 6, total: 10 });
  assert.equal(stats.missing, 24);
  assert.equal((await request(root + '/records' + query)).rows.length, 1);
  const file = new FormData();
  file.set('seriesId', seriesId);
  file.set('file', new Blob(['barangay_code,period,male,female,source_reference\n' + row.barangay_code + ',2097,0,0,Test'], { type: 'text/csv' }), 'counts.csv');
  const upload = await request(root + '/preview', file);
  assert.equal((await request(root + '/commit', { ...upload, seriesId, confirmed: true })).inserted, 1);
  const zero = await request(root + '/statistics?seriesId=' + seriesId + '&period=2097');
  assert.equal(zero.totals.total, 0);
  assert.equal(zero.missing, 24);
  const csv = await fetch(base + '/api' + root + '/export' + query, { headers: { Authorization: 'Bearer ' + token } });
  assert.equal(csv.status, 200);
  assert.ok((await csv.text()).includes(',"4","6","10",'), 'CSV count columns');
  console.log('PASS cross-instance manual and CSV entry, tamper rejection, duplicate, zeros, missing and readback');
  const year = new Date().getFullYear();
  const program = await request('/programs', { title: 'Test program', sector: 'GAD', office: office.code, year, budget: 500, targetMale: 12, targetFemale: 13 }, 201);
  assert.ok((await request('/programs')).some(p => p.id === program.id));
  await request('/programs/' + program.id, { title: 'Updated program' }, 200, 'PUT');
  assert.ok((await request('/programs')).some(p => p.id === program.id && p.title === 'Updated program'));
  console.log('PASS program insert, update and list');
  const draft = await request('/programs', { title: 'Private draft', sector: 'GAD', office: office.code, year, status: 'DRAFT' }, 201);
  const published = await request('/public/programs?year=' + year);
  assert.ok(published.some(p => p.id === program.id));
  assert.ok(!published.some(p => p.id === draft.id));
  const form = {
    year, office: office.code, programId: program.id, activity: 'Synthetic training', genderIssue: 'Test case',
    gadResult: 'Training completed', targetGroup: 'Test group', performanceIndicator: 'Attendance',
    timeline: String(year), responsibleOffice: office.code, budget: 100, fundSource: 'Test fund',
  };
  await request('/gad-plans', { ...form, budget: -1 }, 422);
  const item = await request('/gad-plans', form, 201);
  const plan = await request('/gad-plans/' + item.planId);
  assert.equal(plan.totalBudget, 0);
  assert.equal(plan.createdBy.passwordHash, undefined);
  assert.ok((await request('/gad-plans?year=' + year)).some(p => p.id === item.id));
  const output = { gadPlanId: item.id, fiscalYear: year, actualOutput: 'Test output',
    actualBeneficiaryMale: 2, actualBeneficiaryFemale: 3, actualBudgetUsed: 90 };
  await request('/accomplishments', output, 422);
  await request('/admin/gad-plans/' + item.planId, { totalBudget: 2000 }, 200, 'PUT');
  await request('/gad-plans/' + item.id + '/submit', {});
  await request('/gad-plans/' + item.id + '/approve', {});
  const saved = await request('/accomplishments', output, 201);
  assert.equal(saved.quarter, null);
  assert.ok((await request('/accomplishments')).some(a => a.id === saved.id && a.actualBeneficiaryFemale === 3));
  const registry = await request('/admin/dashboard/barangays?age=under18');
  assert.ok(registry.length >= 25 && registry.every(r => r.total === null));
  assert.equal((await request(root + '/statistics' + query)).totals.total, 10);
  console.log('PASS budget, plan review, public filtering, accomplishments and registry separation');
  const encoder = await request('/users', {
    name: 'Test encoder', role: 'ENCODER', email: 'encoder@synthetic.invalid', password: random(), office: office.code,
  }, 201);
  assert.ok((await request('/users')).some(u => u.id === encoder.id && u.officeId === office.id));
  await request('/users/' + encoder.id, { isActive: false }, 200, 'PUT');
  const record = await request('/beneficiaries', {
    firstName: 'Synthetic', lastName: 'Record', age: 15, sex: 'MALE',
    barangay: context.references[0].barangay.name, office: office.code, sector: 'Test',
  }, 201);
  assert.ok((await request('/beneficiaries')).some(b => b.id === record.id));
  assert.ok((await request('/admin/dashboard/barangays?age=under18')).some(r => r.total === 1));
  await request('/beneficiaries/' + record.id, undefined, 200, 'DELETE');
  assert.equal((await request('/beneficiaries')).length, 0);
  console.log('PASS user creation, office assignment, deactivation and beneficiary create/read/archive');
  for (const report of ['gpb', 'gar']) {
    const res = await fetch(base + '/api/reports/' + report + '-excel?year=' + year, {
      headers: { Authorization: 'Bearer ' + token },
    });
    assert.equal(res.status, 200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await res.arrayBuffer());
    const cells = workbook.worksheets[0].getSheetValues().flat();
    assert.ok(cells.includes(form.activity), report + ' activity');
    if (report === 'gar') assert.ok(cells.includes(output.actualOutput));
  }
  console.log('PASS CSV and GPB/GAR Excel content');
  if (process.env.CHECK_BROWSER === '1') {
    const draftYear = year === 2025 ? 2026 : 2025;
    const budgetItem = await request('/gad-plans', { ...form, year: draftYear, programId: null }, 201);
    const rows = context.references.map(({ barangay }, i) => ({
      ...row, barangay_code: barangay.code, period: '2096', male: i, female: i * 2,
    }));
    const complete = await request(root + '/preview', { seriesId, rows });
    assert.equal((await request(root + '/commit', { ...complete, seriesId, confirmed: true })).inserted, 25);
    const publisher = await prisma.user.create({ data: {
      email: 'publisher@synthetic.invalid', fullName: 'Test publisher', passwordHash: await bcrypt.hash(password, 10),
      role: 'SUPER_ADMIN', officeId: office.id,
    } });
    const session = await request('/auth/login', { email: publisher.email, password });
    const { verifyRender } = await import('../../frontend/scripts/verify-render.mjs');
    await verifyRender(base, token, seriesId, draftYear, session.accessToken ?? session.token);
    assert.equal((await request('/gad-plans/' + budgetItem.planId)).totalBudget, 2100);
  }
  await request('/auth/logout', {});
  await request('/auth/me', undefined, 401);
  console.log('PASS logout and revocation');
} finally {
  server.close();
  await prisma.$disconnect();
}
// Bundled session cleanup timers otherwise keep this one-shot test alive.
process.exit(0);
