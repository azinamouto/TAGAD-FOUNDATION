import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { createApp } from '../app';
import prisma, { testDatabaseConnection, stopDatabaseConnectionMonitor } from '../server/lib/prisma';
import { signAccessToken } from '../server/lib/jwt';
import { TALIBON_ROSTER } from '../server/lib/talibonRoster';

if (process.env.GAD_ISOLATED_QUALIFICATION !== '1' ||
    !/^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/tagad_mission_test$/.test(process.env.DATABASE_URL || '')) {
  throw new Error('Use the disposable GAD qualification runner.');
}
assert.ok(await testDatabaseConnection());
const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
const headers = { Authorization: 'Bearer ' + signAccessToken({ id: admin.id, email: admin.email, role: admin.role }), 'Content-Type': 'application/json' };
const server = (await createApp()).listen(0, '127.0.0.1');
await new Promise<void>(resolve => server.once('listening', resolve));
const base = 'http://127.0.0.1:' + (server.address() as any).port + '/api';
async function request(path: string, body?: object, status = 200, method = body ? 'POST' : 'GET') {
  const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
  const json = await response.json() as any;
  assert.equal(response.status, status, method + ' ' + path + ' ' + JSON.stringify(json.error));
  return json.type === 'FeatureCollection' ? json : json.data;
}
try {
  assert.equal(await prisma.barangay.count(), 25);
  assert.equal(await prisma.statisticalTableDefinition.count(), 0);
  assert.equal(await prisma.provisionalGadReference.count(), 0);
  for (const path of ['/statistical-catalog', '/admin/statistical-catalog', '/admin/statistical-search']) {
    await request(path, undefined, 404);
  }
  await prisma.statisticalDataset.create({ data: { datasetCode: 'CBMS-HISTORICAL', name: 'Retained test register' } });
  assert.equal((await request('/admin/datasets')).length, 0);
  assert.equal(await prisma.statisticalDataset.count(), 1);
  const root = '/provisional-gad';
  const beforeSetup = await request(root + '/context');
  assert.deepEqual(beforeSetup.pendingBarangays, TALIBON_ROSTER.map(({ name, code }) => ({ name, code })));
  assert.deepEqual(beforeSetup.references, []);
  assert.equal(await prisma.provisionalGadReference.count(), 0);
  const evidence = { evidence: 'Disposable test only' };
  assert.equal((await request(root + '/roster', evidence)).activated, 25);
  assert.equal((await request(root + '/roster', evidence)).activated, 0);
  assert.equal((await request('/public/barangays')).length, 25);
  assert.equal((await request('/public/barangays/geo')).features.length, 25);
  const ready = await request(root + '/context');
  assert.equal(ready.references.length, 25);
  assert.deepEqual(ready.pendingBarangays, []);
  assert.equal(await prisma.barangay.count({ where: { code: { in: ['TLB-TAN', 'TLB-TIL'] } } }), 2);
  const { id: seriesId } = await request(root + '/series', {
    code: 'TEST-COUNTS', name: 'Synthetic counts', sourceReference: 'Synthetic source',
  });
  const rows = TALIBON_ROSTER.map(({ code }, i) => ({
    barangay_code: code, period: '2099', male: i === 0 ? 9 : 10, female: i === 0 ? 1 : 90, source_reference: 'Test',
  }));
  const batch = [...rows, { ...rows[0], period: '2098' }, { ...rows[0], period: '2099-Q1' }];
  const preview = await request(root + '/preview', { seriesId, rows: batch });
  assert.ok(preview.confirmationToken);
  assert.equal((await request(root + '/commit', { seriesId, ...preview, confirmed: true })).inserted, 27);
  assert.equal(await prisma.auditLog.count({ where: { action: 'PROVISIONAL_GAD_ENTRY_CREATED' } }), 27);
  const query = '?seriesId=' + seriesId;
  const stats = await request(root + '/statistics' + query + '&period=2099');
  assert.equal(stats.completeMunicipalCoverage, true);
  assert.deepEqual(stats.totals, { male: 249, female: 2161, total: 2410 });
  const selection = '&barangayIds=' + encodeURIComponent(JSON.stringify(stats.rows.slice(0, 2).map((r: any) => r.barangayId)));
  const cluster = await request(root + '/statistics' + query + '&period=2099' + selection);
  assert.equal(cluster.completeMunicipalCoverage, false);
  assert.deepEqual(cluster.percentages, { male: 17.27, female: 82.73 });
  const trend = await request(root + '/trends' + query + '&interval=year' + selection);
  assert.deepEqual(trend.points.map((p: any) => [p.period, p.missing, p.totals.total]), [['2098', 1, 10], ['2099', 0, 110]]);
  await request(root + '/trends' + query + '&interval=all', undefined, 422);
  console.log('PASS Talibon directory, scoped import, weighted shares, coverage, trends and retired routes');

  const program = await request('/programs', { title: 'Synthetic program', sector: 'GAD', office: 'MPDC',
    year: 2099, budget: 500, targetMale: 12, targetFemale: 13 }, 201);
  const form = { year: 2099, office: 'MPDC', programId: program.id, activity: 'Synthetic activity',
    genderIssue: 'Test', gadResult: 'Test', targetGroup: 'Test', performanceIndicator: 'Test',
    timeline: '2099', responsibleOffice: 'MPDC', budget: 100 };
  await request('/gad-plans', { ...form, budget: -1 }, 422);
  const item = await request('/gad-plans', form, 201);
  const plan = () => prisma.gADPlan.findUniqueOrThrow({ where: { id: item.planId } });
  assert.equal(Number((await plan()).totalBudget), 0);
  const other = await request('/gad-plans', { ...form, budget: 40 }, 201);
  await request('/gad-plans/' + item.id, { budget: 150 }, 200, 'PUT');
  assert.equal(Number((await plan()).gadBudget), 190);
  await request('/gad-plans/' + other.id, undefined, 200, 'DELETE');
  assert.equal(Number((await plan()).gadBudget), 150);
  await request('/admin/gad-plans/' + item.planId, { totalBudget: 2000 }, 200, 'PUT');
  const output = { gadPlanId: item.id, fiscalYear: 2099, actualOutput: 'Synthetic delivery',
    actualBeneficiaryMale: 8, actualBeneficiaryFemale: 10, actualBudgetUsed: 120 };
  await request('/accomplishments', output, 422);
  await request('/gad-plans/' + item.id + '/submit', {});
  await request('/gad-plans/' + item.id + '/approve', {});
  await request('/accomplishments', { ...output, fiscalYear: 2098 }, 422);
  const saved = await request('/accomplishments', output, 201);
  assert.equal(saved.quarter, null);
  assert.equal(saved.programId, program.id);
  const draft = await request('/programs', { title: 'Draft program', sector: 'GAD', office: 'MPDC',
    year: 2099, status: 'DRAFT', budget: 1000 }, 201);
  await prisma.gADAccomplishment.create({ data: { programId: draft.id, fiscalYear: 2099, actualOutput: 'Historical draft', actualBudgetUsed: 45 } });
  const { summary } = await request('/public/dashboard?year=2099');
  assert.equal(summary.totalPrograms, 1);
  assert.equal(summary.totalBudgetAllocated, 500);
  assert.equal(summary.totalBudgetUsed, 120);
  assert.equal((await request('/public/accomplishments?year=2099')).length, 1);
  assert.equal((await request('/public/programs?year=2099')).length, 1);
  await request('/programs/' + program.id, undefined, 409, 'DELETE');
  for (const report of ['gpb', 'gar']) {
    const response = await fetch(base + '/reports/' + report + '-excel?year=2099', { headers });
    assert.equal(response.status, 200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await response.arrayBuffer());
    const values = workbook.worksheets[0].getSheetValues().flat();
    assert.ok(values.includes(form.activity));
    if (report === 'gar') for (const value of [output.actualOutput, 120, 8, 10, 18]) assert.ok(values.includes(value));
  }
  console.log('PASS GAD program, budget changes, approval, accomplishments and GPB/GAR workbook values');
} finally {
  await new Promise<void>(resolve => server.close(() => resolve()));
  stopDatabaseConnectionMonitor();
  await prisma.$disconnect();
}
