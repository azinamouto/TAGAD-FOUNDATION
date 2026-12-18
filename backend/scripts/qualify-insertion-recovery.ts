import assert from 'node:assert/strict';
import express from 'express';
import prisma, { testDatabaseConnection } from '../server/lib/prisma';
import { signAccessToken } from '../server/lib/jwt';
import adminRoutes from '../server/routes/admin';
import beneficiaries from '../server/routes/beneficiaries';
import programs from '../server/routes/programs';
import plans from '../server/routes/gadPlans';
import accomplishments from '../server/routes/accomplishments';
import users from '../server/routes/users';
import auth from '../server/routes/auth';
import dashboard from '../server/routes/dashboard';
import publicRoutes from '../server/routes/public';
import reports from '../server/routes/reports';
import provisional from '../server/routes/provisionalGad';
import ExcelJS from 'exceljs';

const url = new URL(process.env.DATABASE_URL || '');
if (url.hostname !== '127.0.0.1' || url.pathname !== '/tagad_qualification') throw new Error('Disposable qualification database required');
await testDatabaseConnection();
const office = await prisma.office.create({ data: { code: 'RECOVERY-SYNTH', name: 'Synthetic recovery office' } });
const barangay = await prisma.barangay.create({ data: { code: 'RECOVERY-SYNTH', name: 'Synthetic recovery barangay' } });
const actor = await prisma.user.create({ data: { email: 'recovery-admin@synthetic.invalid', fullName: 'Synthetic administrator', passwordHash: 'not-a-login', role: 'SUPER_ADMIN', officeId: office.id } });
const encoder = await prisma.user.create({ data: { email: 'recovery-encoder@synthetic.invalid', fullName: 'Synthetic encoder', passwordHash: 'not-a-login', role: 'ENCODER', officeId: office.id } });
const viewer = await prisma.user.create({ data: { email: 'recovery-viewer@synthetic.invalid', fullName: 'Synthetic viewer', passwordHash: 'not-a-login', role: 'VIEWER' } });
const app = express(); app.use(express.json());
app.use('/api/admin', adminRoutes);
app.use('/api/auth', auth);
app.use('/api/provisional-gad', provisional);
app.use('/api/dashboard', dashboard);
app.use('/api/public', publicRoutes);
app.use('/api/reports', reports);
for (const [name, router] of Object.entries({ beneficiaries, programs, 'gad-plans': plans, accomplishments, users })) app.use('/api/' + name, router);
const server = app.listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${(server.address() as any).port}`;
let passed = 0; let failed = 0;
async function request(path: string, body?: any, user: any = actor) {
  const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${signAccessToken(user)}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}
async function check(name: string, run: () => Promise<void>) {
  try { await run(); passed++; console.log('RECOVERY PASS ' + name); }
  catch (error: any) { failed++; console.error('RECOVERY FAIL ' + name + ': ' + error.message); }
}
async function created(path: string, body: any) {
  const result = await request(path, body);
  assert.equal(result.status, 201, JSON.stringify(result.body));
  return result.body.data;
}
const beneficiary = { firstName: 'Synthetic', lastName: 'Recovery', sex: 'FEMALE', age: 30, sector: 'Synthetic', barangayId: barangay.id, officeId: office.id };
const program = { title: 'Synthetic recovery program', sector: 'Synthetic', fiscalYear: 2092, officeId: office.id, budgetTarget: 123.45 };
let programId: string; let itemId: string;
try {
  await check('public barangay labels survive privacy middleware without person-name fields', async () => {
    const result = await request('/api/public/barangays', undefined, null);
    assert.equal(result.status, 200);
    const reference = result.body.data.find((row: any) => row.id === barangay.id);
    assert.equal(reference.barangayName, barangay.name);
    assert.equal(reference.name, undefined);
    assert.deepEqual(Object.keys(reference).sort(), ['barangayName', 'code', 'id'].sort());
  });
  await check('beneficiary create/readback and audit', async () => {
    const record = await created('/api/beneficiaries', beneficiary);
    assert.equal((await request('/api/beneficiaries/' + record.id)).body.data.officeId, office.id);
    assert.equal((await prisma.beneficiary.findUniqueOrThrow({ where: { id: record.id } })).barangayId, barangay.id);
    assert.equal(await prisma.auditLog.count({ where: { entityId: record.id, action: 'BENEFICIARY_CREATED' } }), 1);
  });
  await check('program create/readback and decimal integrity', async () => {
    const record = await created('/api/admin/programs', program); programId = record.id;
    assert.equal((await request('/api/programs/' + record.id)).body.data.officeId, office.id);
    assert.equal(Number((await prisma.program.findUniqueOrThrow({ where: { id: record.id } })).budgetTarget), 123.45);
  });
  await check('legacy GAD item create/readback', async () => {
    const record = await created('/api/gad-plans', { year: 2092, office: office.code, genderIssue: 'Synthetic issue', gadResult: 'Synthetic objective', activity: 'Synthetic activity', performanceIndicator: 'Synthetic indicator', targetGroup: 'Synthetic group', timeline: '2092', responsibleOffice: office.code, totalBudget: 200, budget: 12.34 }); itemId = record.id;
    assert.equal((await request('/api/gad-plans/' + record.id)).status, 200);
    assert.equal(Number((await prisma.gADPlanItem.findUniqueOrThrow({ where: { id: record.id } })).budget), 12.34);
  });
  await check('canonical accomplishment preserves plan item relation', async () => {
    assert.ok(itemId);
    const input = { fiscalYear: 2092, gadPlanItemId: itemId, actualOutput: 'Synthetic output', actualMale: 2, actualFemale: 3 };
    assert.equal((await request('/api/admin/accomplishments', input)).status, 422);
    assert.equal((await request('/api/gad-plans/' + itemId + '/submit', {})).status, 200);
    assert.equal((await request('/api/gad-plans/' + itemId + '/approve', {})).status, 200);
    const record = await created('/api/admin/accomplishments', input);
    assert.equal((await prisma.gADAccomplishment.findUniqueOrThrow({ where: { id: record.id } })).gadPlanItemId, itemId);
    assert.ok((await request('/api/accomplishments')).body.data.some((row: any) => row.id === record.id));
  });
  await check('canonical plan preserves nested items and budget', async () => {
    const record = await created('/api/admin/gad-plans', { officeId: office.id, fiscalYear: 2091, totalBudget: 1000, gadBudget: 80, items: [{ genderIssue: 'Synthetic nested issue', gadResult: 'Synthetic result', activity: 'Synthetic nested activity', performanceIndicator: 'Synthetic indicator', targetGroup: 'Synthetic group', timeline: '2091', responsibleOffice: office.code, budget: 80 }] });
    const plan = await prisma.gADPlan.findFirstOrThrow({ where: { officeId: office.id, fiscalYear: 2091 }, include: { items: true } });
    assert.equal(Number(plan.gadBudget), 80); assert.equal(plan.items.length, 1); assert.equal(plan.items[0].activity, 'Synthetic nested activity');
    const detail = await request('/api/admin/gad-plans/' + plan.id);
    assert.equal(detail.status, 200);
    assert.ok(!JSON.stringify(detail.body).includes('passwordHash'));
    assert.equal((await request('/api/admin/gad-plans', { officeId: office.id, fiscalYear: 2091 })).status, 409);
  });
  await check('user create/readback and duplicate conflict', async () => {
    const payload = { email: 'recovery-created@synthetic.invalid', fullName: 'Synthetic created account', password: 'Synthetic-test-only-2092!', role: 'ENCODER', officeId: office.id };
    const record = await created('/api/admin/users', payload);
    assert.equal((await request('/api/admin/users/' + record.id)).body.data.officeId, office.id);
    assert.equal((await request('/api/admin/users', payload)).status, 409);
    assert.equal(record.passwordHash, undefined);
  });
  await check('unknown barangay name rejected without reassignment', async () => {
    const { barangayId, ...payload } = beneficiary;
    assert.equal((await request('/api/beneficiaries', { ...payload, barangay: 'NONEXISTENT-SYNTHETIC' })).status, 422);
  });
  await check('unknown office name rejected without reassignment', async () => {
    const { officeId, ...payload } = program;
    assert.equal((await request('/api/programs', { ...payload, office: 'NONEXISTENT-SYNTHETIC' })).status, 422);
  });
  await check('beneficiary supplied unknown office rejected without losing ownership', async () => {
    const { officeId, ...payload } = beneficiary;
    const before = await prisma.beneficiary.count();
    assert.equal((await request('/api/beneficiaries', { ...payload, office: 'NONEXISTENT-SYNTHETIC' })).status, 422);
    assert.equal(await prisma.beneficiary.count(), before);
  });
  await check('foreign key error is actionable and private', async () => {
    const response = await request('/api/beneficiaries', { ...beneficiary, barangayId: '00000000-0000-4000-8000-000000000001' });
    assert.equal(response.status, 422); assert.doesNotMatch(JSON.stringify(response.body), /prisma|Foreign key constraint|tagad_/i);
  });
  await check('legacy malformed program rejected by validation', async () => {
    assert.equal((await request('/api/programs', { ...program, targetMale: '2oops' })).status, 422);
  });
  await check('authentication, viewer denial and office boundary', async () => {
    assert.equal((await request('/api/beneficiaries', beneficiary, null)).status, 401);
    assert.equal((await request('/api/beneficiaries', beneficiary, viewer)).status, 403);
    assert.equal((await request('/api/beneficiaries', { ...beneficiary, officeId: '00000000-0000-4000-8000-000000000001' }, encoder)).status, 403);
  });
  await check('audit failure rolls back beneficiary and nested plan inserts', async () => {
    const count = await prisma.beneficiary.count();
    const plansBefore = await prisma.gADPlan.count();
    const itemsBefore = await prisma.gADPlanItem.count();
    await prisma.$executeRawUnsafe(`CREATE FUNCTION recovery_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic audit failure'; END $$`);
    await prisma.$executeRawUnsafe('CREATE TRIGGER recovery_audit_failure BEFORE INSERT ON tagad_audit_logs FOR EACH ROW EXECUTE FUNCTION recovery_audit_failure()');
    try {
      assert.equal((await request('/api/beneficiaries', beneficiary)).status, 500); assert.equal(await prisma.beneficiary.count(), count);
      assert.equal((await request('/api/admin/gad-plans', { officeId: office.id, fiscalYear: 2089, items: [{ genderIssue: 'Synthetic', gadResult: 'Synthetic', activity: 'Synthetic', performanceIndicator: 'Synthetic', targetGroup: 'Synthetic', timeline: '2089', responsibleOffice: office.code, budget: 1 }] })).status, 500);
      assert.equal(await prisma.gADPlan.count(), plansBefore); assert.equal(await prisma.gADPlanItem.count(), itemsBefore);
    }
    finally { await prisma.$executeRawUnsafe('DROP TRIGGER recovery_audit_failure ON tagad_audit_logs'); await prisma.$executeRawUnsafe('DROP FUNCTION recovery_audit_failure()'); }
  });
  if (process.env.RECOVERY_BROWSER === '1') await check('Edge program/beneficiary forms persist and dashboard filters reconcile', async () => {
    const login = await request('/api/auth/login', { email: 'recovery-created@synthetic.invalid', password: 'Synthetic-test-only-2092!' });
    assert.equal(login.status, 200);
    const { qualifyInsertionBrowser } = await import('../../frontend/scripts/qualify-insertion-browser.mjs');
    const { programId: id, beneficiaryId } = await qualifyInsertionBrowser(base, { email: 'recovery-created@synthetic.invalid', password: 'Synthetic-test-only-2092!' }, office.code, barangay.name);
    const saved = await prisma.program.findUniqueOrThrow({ where: { id } });
    assert.equal(saved.officeId, office.id); assert.equal(Number(saved.budgetTarget), 321.45); assert.equal(saved.fiscalYear, new Date().getFullYear());
    assert.equal(await prisma.auditLog.count({ where: { entityId: id, action: 'PROGRAM_CREATED' } }), 1);
    const beneficiary = await prisma.beneficiary.findUniqueOrThrow({ where: { id: beneficiaryId } });
    assert.equal(beneficiary.officeId, office.id);
    assert.equal(beneficiary.barangayId, barangay.id);
    assert.equal(await prisma.auditLog.count({ where: { entityId: beneficiaryId, action: 'BENEFICIARY_CREATED' } }), 1);
  });
  if (process.env.RECOVERY_BROWSER === '1') await check('admin catalog, accounts and persisted barangay charts', async () => {
    const credentials = { email: 'catalog@synthetic.invalid', password: 'Synthetic-catalog-2092!' };
    const admin = await created('/api/users', { ...credentials, name: 'Catalog tester', office: office.code, role: 'ADMIN' });
    await prisma.provisionalGadReference.create({ data: { barangayId: barangay.id, isSynthetic: true, evidence: 'Qualification only' } });
    assert.equal((await request('/api/users', { ...credentials, name: 'Test', email: 'other@synthetic.invalid', role: 'SUPER_ADMIN' }, admin)).status, 403);
    assert.equal((await request('/api/admin/offices/' + office.id, undefined, encoder)).status, 403);
    const { qualifyInsertionBrowser } = await import('../../frontend/scripts/qualify-insertion-browser.mjs');
    await qualifyInsertionBrowser(base, credentials, office.code, barangay.name, true);
    const row = await prisma.provisionalGadEntry.findFirstOrThrow({ where: { barangayId: barangay.id } });
    assert.deepEqual([row.male, row.female, row.owningOfficeId], [3, 4, office.id]);
    const account = await prisma.user.findUniqueOrThrow({ where: { email: 'browser@synthetic.invalid' } });
    assert.equal(account.barangayId, barangay.id);
    assert.equal(account.isActive, false);
    // The next isolated scenario needs a clean statistical catalog.
    const definition = await prisma.statisticalTableDefinition.findUniqueOrThrow({ where: { tableCode: 'QUAL-TABLE' } });
    await prisma.tableDimensionBinding.deleteMany({ where: { tableDefinitionId: definition.id } });
    await prisma.statisticalDimension.delete({ where: { dimensionCode: 'QUAL-AXIS' } });
    await prisma.statisticalIndicator.deleteMany({ where: { tableDefinitionId: definition.id } });
    await prisma.statisticalTableDefinition.delete({ where: { id: definition.id } });
    assert.equal((await prisma.statisticalDataset.findUniqueOrThrow({ where: { datasetCode: 'QUAL-DATA' } })).publicationStatus, 'WITHDRAWN');
  });
  await check('office isolation, real workbook contents and assigned barangay enforcement', async () => {
    const otherOffice = await prisma.office.create({ data: { code: 'PILOT-OTHER', name: 'Synthetic other office' } });
    const otherBarangay = await prisma.barangay.create({ data: { code: 'PILOT-OTHER', name: 'Synthetic other barangay' } });
    await prisma.user.update({ where: { id: encoder.id }, data: { barangayId: barangay.id } });
    const foreignPlan = await prisma.gADPlan.create({ data: { officeId: otherOffice.id, fiscalYear: 2091 } });
    assert.equal((await request('/api/admin/gad-plans/' + foreignPlan.id, undefined, encoder)).status, 404);
    assert.equal((await request('/api/gad-plans/' + foreignPlan.id, undefined, encoder)).status, 404);
    assert.equal((await request('/api/admin/gad-plans/' + foreignPlan.id)).status, 200);
    const foreign = await created('/api/beneficiaries', { ...beneficiary, firstName: 'ForeignOfficeMarker', officeId: otherOffice.id });
    // The registry deliberately conceals foreign record existence with 404.
    assert.equal((await request('/api/beneficiaries/' + foreign.id, undefined, encoder)).status, 404);
    const listing = await request('/api/beneficiaries?limit=100', undefined, encoder);
    assert.equal(listing.status, 200);
    assert.ok(!JSON.stringify(listing.body).includes('ForeignOfficeMarker'));
    const unassigned = await prisma.user.create({ data: { email: 'pilot-unassigned@synthetic.invalid', fullName: 'Synthetic unassigned', passwordHash: 'not-a-login', role: 'ENCODER' } });
    assert.equal((await request('/api/beneficiaries', undefined, unassigned)).status, 403);
    const headers = { Authorization: `Bearer ${signAccessToken(encoder)}` };
    const exportResponse = await fetch(base + '/api/reports/gpb-excel?year=2092', { headers });
    assert.equal(exportResponse.status, 200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await exportResponse.arrayBuffer()) as any);
    const rows = JSON.stringify(workbook.getWorksheet('GPB')!.getSheetValues());
    assert.ok(rows.includes('Synthetic activity'));
    assert.ok(rows.includes('12.34'));
    const pdf = await fetch(base + '/api/reports/beneficiaries-pdf', { headers });
    assert.equal(pdf.status, 200);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    assert.equal((await fetch(base + '/api/reports/gpb-excel')).status, 401);
    await created('/api/beneficiaries', { ...beneficiary, age: 17, sex: 'MALE' });
    await created('/api/beneficiaries', { ...beneficiary, age: 18, sex: 'FEMALE' });
    await created('/api/beneficiaries', { ...beneficiary, age: 8, officeId: otherOffice.id });
    const children = await request('/api/admin/dashboard/barangays?age=under18', undefined, encoder);
    assert.deepEqual(children.body.data, [{ barangayId: barangay.id, name: barangay.name, male: 1, female: 0, total: 1 }]);
    assert.equal((await request('/api/admin/dashboard/barangays?age=unknown', undefined, encoder)).status, 422);
    const payload = { ...beneficiary, barangayId: otherBarangay.id };
    assert.equal((await request('/api/beneficiaries', payload, encoder)).status, 403);
    const outside = await created('/api/beneficiaries', payload);
    assert.equal((await request('/api/beneficiaries/' + outside.id, undefined, encoder)).status, 404);
    assert.equal((await request('/api/admin/beneficiaries?barangayId=' + otherBarangay.id, undefined, encoder)).status, 403);
    const scoped = await request('/api/admin/dashboard', undefined, encoder);
    assert.deepEqual(scoped.body.data.byBarangay.map((b: any) => b.barangay), [barangay.name]);
    for (const method of ['PUT', 'DELETE']) {
      const response = await fetch(base + '/api/admin/beneficiaries/' + outside.id, { method,
        headers: { ...headers, 'Content-Type': 'application/json' }, body: method === 'PUT' ? JSON.stringify(payload) : undefined });
      assert.equal(response.status, 403);
    }
    console.log('PILOT PARTIAL REP07: real GPB workbook values and PDF signature verified; official templates, export audit and PDF content remain unqualified.');
  });
  await check('missing revocation migration blocks writes with 503 and recovers after restoration', async () => {
    const count = await prisma.program.count();
    await prisma.$executeRawUnsafe('ALTER TABLE tagad_revoked_tokens RENAME TO recovery_hidden_revoked_tokens');
    try {
      const response = await request('/api/programs', program);
      assert.equal(response.status, 503); assert.equal(response.body.error.code, 'REVOCATION_STORE_UNAVAILABLE');
      assert.equal(await prisma.program.count(), count);
    } finally { await prisma.$executeRawUnsafe('ALTER TABLE recovery_hidden_revoked_tokens RENAME TO tagad_revoked_tokens'); }
    assert.equal((await request('/api/programs')).status, 200);
  });
  console.log(`RECOVERY RESULTS ${passed} passed, ${failed} failed`);
  if (failed) process.exitCode = 1;
} finally { await new Promise<void>(resolve => server.close(() => resolve())); await prisma.$disconnect(); }
