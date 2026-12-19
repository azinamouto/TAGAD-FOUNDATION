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

  const publisher = await prisma.user.findFirstOrThrow({ where: { role: 'SUPER_ADMIN' } });
  const publishHeaders = { ...headers, Authorization: 'Bearer ' + signAccessToken({
    id: publisher.id, email: publisher.email, role: publisher.role,
  }) };
  const publish = async (body: object, expected = 200) => {
    const response = await fetch(base + root + '/publication', {
      method: 'POST', headers: publishHeaders, body: JSON.stringify(body),
    });
    assert.equal(response.status, expected, 'Unexpected publication status');
    return (await response.json() as any).data;
  };
  const publicReports = async () => {
    const res = await fetch(base + '/public/population');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('cache-control') ?? '', /no-store/);
    return (await res.json() as any).data;
  };
  const release = { action: 'publish', seriesId, period: '2099', approved: true,
    rows: stats.rows.map(({ code, male, female }: any) => ({ code, male, female })) };
  assert.deepEqual(await publicReports(), []);
  await request(root + '/publication', release, 403); // ordinary admin
  await publish(release, 403); // no owning office
  const firstId = stats.rows[0].barangayId;
  const otherOffice = await prisma.office.findFirstOrThrow({ where: { id: { not: admin.officeId! }, isActive: true } });
  await prisma.user.update({ where: { id: publisher.id }, data: { officeId: otherOffice.id } });
  await publish(release, 403);
  await prisma.user.update({ where: { id: publisher.id }, data: { officeId: admin.officeId, barangayId: firstId } });
  await publish(release, 403);
  await prisma.user.update({ where: { id: publisher.id }, data: { barangayId: null } });
  await publish({ ...release, approved: false }, 422);
  await publish({ ...release, period: '2098' }, 409); // forged full set against one actual submission
  await publish({ ...release, rows: release.rows.slice(1) }, 422);
  await publish({ ...release, rows: [{ ...release.rows[0], male: 999 }, ...release.rows.slice(1)] }, 409);
  const setReference = (isActive: boolean, isSynthetic: boolean) => prisma.provisionalGadReference.update({
    where: { barangayId: firstId }, data: { isActive, isSynthetic },
  });
  await setReference(false, false);
  await publish(release, 409);
  await setReference(true, true);
  await publish(release, 409);
  await setReference(true, false);
  assert.deepEqual(await publicReports(), []);
  const published = await publish(release);
  await publish(release, 409);
  const status = await request(root + '/publication' + query + '&period=2099');
  assert.equal(status.canPublish, false);
  assert.equal(status.release.id, published.release.id);
  const reports = await publicReports();
  assert.deepEqual(reports, [{ releaseId: published.release.id, period: '2099', publishedAt: published.release.publishedAt,
    rows: TALIBON_ROSTER.map(({ code, name }, i) => ({ code, barangayName: name, male: rows[i].male, female: rows[i].female })) }]);
  const withdraw = { action: 'withdraw', seriesId, period: '2099', releaseId: published.release.id, confirmed: true };
  await request(root + '/publication', withdraw, 403);
  await publish({ ...withdraw, confirmed: false }, 422);
  await publish({ ...withdraw, period: '2098' }, 409);
  await publish(withdraw);
  assert.deepEqual(await publicReports(), []);
  assert.equal(await prisma.provisionalGadEntry.count({ where: { seriesId } }), 27);
  assert.equal(await prisma.auditLog.count({ where: { entityId: published.release.id, userId: publisher.id } }), 2);
  const republished = await publish(release);
  await publish(withdraw, 409);
  assert.equal((await publicReports())[0].releaseId, republished.release.id);
  await publish({ ...withdraw, releaseId: republished.release.id });
  const partial = { ...release, period: '2098', rows: release.rows.map((row: any) =>
    row.code === rows[0].barangay_code ? row : { code: row.code, male: null, female: null }) };
  await publish({ ...partial, approved: false }, 422);
  await publish({ ...partial, rows: partial.rows.map((r: any) => ({ ...r, male: null, female: null })) }, 422);
  await publish({ ...partial, rows: partial.rows.map((r: any) => ({ ...r, female: null })) }, 422);
  await request(root + '/publication', partial, 403);
  const initial = await publish(partial);
  assert.equal(initial.release.reported, 1);
  const [one] = await publicReports();
  assert.equal(one.rows.length, 25);
  assert.equal(one.rows.filter((r: any) => r.male === null && r.female === null).length, 24);
  assert.equal(one.rows[0].male, rows[0].male);
  const zero = { ...rows[1], male: 0, female: 0, period: '2098' };
  const additional = await request(root + '/preview', { seriesId, rows: [zero] });
  await request(root + '/commit', { seriesId, ...additional, confirmed: true });
  assert.deepEqual(await publicReports(), [one]);
  const replace = { ...partial, replaceReleaseId: one.releaseId };
  await publish(replace, 409);
  assert.deepEqual(await publicReports(), [one]); // failed replacement rolls back the withdrawal
  const next = { ...replace, rows: replace.rows.map((r: any) =>
    r.code === zero.barangay_code ? { ...r, male: 0, female: 0 } : r) };
  const updated = await publish(next);
  await publish(next, 409);
  const [two] = await publicReports();
  assert.equal(updated.release.reported, 2);
  assert.equal(two.rows[1].male, 0);
  assert.equal(two.rows[1].female, 0);
  assert.equal(two.rows[2].male, null);
  assert.equal(two.releaseId, updated.release.id);
  await publish({ ...withdraw, period: '2098', releaseId: two.releaseId });
  assert.deepEqual(await publicReports(), []);
  console.log('PASS complete and partial approved snapshots, zeros, private additions, atomic updates and withdrawal');

  const empty = (await request('/public/dashboard?year=2099')).summary;
  assert.equal(empty.totalPrograms, 0);
  assert.equal(empty.totalBudgetAllocated, 0);
  assert.equal(empty.totalBudgetUsed, 0);
  const program = await request('/programs', { title: 'Synthetic program', sector: 'GAD', office: 'MPDC',
    year: 2099, budget: 500, targetMale: 12, targetFemale: 13 }, 201);
  assert.equal((await request('/public/dashboard?year=2099')).summary.totalBudgetAllocated, 500);
  assert.equal((await request('/public/dashboard?year=2098')).summary.totalPrograms, 0);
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
