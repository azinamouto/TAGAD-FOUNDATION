import test from 'node:test';
import assert from 'node:assert/strict';
import { managementFilters, entryOrigin } from '../server/lib/gadManagement';
import { COLUMNS, parseEntryFile, validateEntryRows, ProvisionalGadService } from '../server/services/ProvisionalGadService';

const seriesId = '10000000-0000-4000-8000-000000000001';
const actorId = '10000000-0000-4000-8000-000000000002';
test('import history reads file origins once per nonempty page within the same scope', async () => {
  let fileReads = 0;
  const db: any = {
    user: { findUnique: async () => ({ id: actorId, isActive: true, role: 'VIEWER', officeId: 'office', office: { isActive: true }, barangayId: 'assigned' }) },
    provisionalGadSeries: { findUnique: async () => ({ id: seriesId, owningOfficeId: 'office' }) },
    provisionalGadReference: { findMany: async () => [] },
    provisionalGadEntry: {
      findMany: async ({ distinct }: any) => { assert.deepEqual(distinct, ['barangayId']); return []; },
      groupBy: async ({ where, by, take, skip }: any) => {
        if (by.includes('creatorId')) {
          fileReads++;
          assert.deepEqual(by, ['batchId', 'sourceFileName', 'creatorId']);
          const [scope, page] = where.AND;
          assert.equal(scope.seriesId, seriesId);
          assert.equal(scope.owningOfficeId, 'office');
          assert.equal(scope.barangayId, 'assigned');
          assert.equal(scope.period, '2026');
          assert.deepEqual(scope.sourceFileName, { not: null });
          assert.deepEqual(page.batchId.in, ['a', 'b']);
          return ['b', 'a'].map(batchId => ({ batchId, sourceFileName: 'same.csv', creatorId: batchId }));
        }
        const batches = ['a', 'b'].map(batchId => ({ batchId, _count: { _all: 2 }, _min: {}, _max: {} }));
        return take ? batches.slice(skip, skip + take) : batches;
      },
    },
  };
  db.$transaction = (fn: any) => fn(db);
  const service = new ProvisionalGadService(db);
  const filters = { seriesId, period: '2026' };
  const result = await service.importHistory(actorId, filters);
  assert.deepEqual(result.rows.map(row => row.provenance), ['a', 'b'].map(creatorId => [{ sourceFileName: 'same.csv', creatorId }]));
  assert.deepEqual((await service.importHistory(actorId, { ...filters, page: '2' })).rows, []);
  assert.equal(fileReads, 1);
});

test('management filters reject ambiguous, unbounded and malformed input', () => {
  assert.deepEqual(managementFilters({ seriesId }), { seriesId, page: 1, limit: 20 });
  for (const patch of [{ seriesId: [seriesId] }, { period: '2026\n' }, { period: '2026-Q5' }, { period: ['2026'] },
    { page: '0' }, { page: '-1' }, { page: '1.5' }, { page: '1e2' }, { page: '100001' }, { limit: '101' }, { limit: 20 },
    { search: '' }, { search: 'x'.repeat(201) }, { search: ['x'] }, { origin: 'all' }, { barangayId: 'bad' }, { batchId: 'bad' }, { owningOfficeId: seriesId }]) {
    assert.throws(() => managementFilters({ seriesId, ...patch }), /Use one source/);
  }
  assert.deepEqual(managementFilters({ seriesId, barangayIds: '[]' }).barangayIds, []);
  assert.throws(() => managementFilters({ seriesId, barangayIds: '["bad"]' }));
  for (const period of ['2026', '2026-Q1', '2026-01']) assert.equal(managementFilters({ seriesId, period, page: '2', limit: '100' }).period, period);
});
test('origin describes recorded filename only, including legacy unknown extensions', () => {
  assert.equal(entryOrigin(null), 'manual'); assert.equal(entryOrigin('SOURCE.CSV'), 'csv');
  assert.equal(entryOrigin('source.XLSX'), 'xlsx'); assert.equal(entryOrigin('legacy.xls'), 'other'); assert.equal(entryOrigin(''), 'other');
});
test('duplicate messages distinguish identical input from conflicting counts or references', () => {
  const row = { barangay_code: 'SYNTH', period: '2026', male: 0, female: 1, source_reference: 'Synthetic' };
  assert.ok(validateEntryRows([row, row]).every(r => /Duplicate.*Keep one/.test(r.errors.join())));
  for (const change of [{ male: 1 }, { source_reference: 'Different reference' }]) {
    assert.ok(validateEntryRows([row, { ...row, ...change }]).every(r => /Conflicting.*Reconcile/.test(r.errors.join())));
  }
});
test('incomplete CSV records identify the source row and do not turn missing counts into zero', async () => {
  await assert.rejects(parseEntryFile({ originalname: 'test.csv', buffer: Buffer.from(COLUMNS.join(',') + '\nSYNTH,2026,0,1') }), /Row 2.*five columns/);
  const result = await parseEntryFile({ originalname: 'test.csv', buffer: Buffer.from(COLUMNS.join(',') + '\nSYNTH,2026,,1,Synthetic') });
  assert.match(validateEntryRows(result.rows)[0].errors.join(), /male/);
});
test('management reads require active office/account even for administrators', async () => {
  for (const user of [null, { isActive: false }, { isActive: true, officeId: null }, { isActive: true, officeId: 'o', office: { isActive: false } },
    { isActive: true, officeId: 'o', office: { isActive: true }, role: 'UNKNOWN' }]) {
    const db: any = { user: { findUnique: async () => user } }; db.$transaction = (fn: any) => fn(db);
    const service = new ProvisionalGadService(db);
    for (const read of [service.records.bind(service), service.importHistory.bind(service)]) await assert.rejects(read('actor', { seriesId }), /required|role/);
  }
});
test('paged record reads retain office/barangay scope and expose only authorized creation audit metadata', async () => {
  const entry = { id: 'entry', sourceFileName: null };
  const db: any = {
    user: { findUnique: async () => ({ id: actorId, isActive: true, role: 'VIEWER', officeId: 'office', office: { isActive: true }, barangayId: 'assigned' }) },
    provisionalGadSeries: { findUnique: async () => ({ id: seriesId, owningOfficeId: 'office' }) },
    provisionalGadReference: { findMany: async () => [] },
    provisionalGadEntry: {
      count: async ({ where }: any) => { assert.equal(where.owningOfficeId, 'office'); assert.equal(where.barangayId, 'assigned'); assert.equal(where.period, '2026'); assert.ok(where.AND.some((part: any) => part.OR?.some((term: any) => term.sourceReference?.contains === 'needle'))); return 21; },
      findMany: async ({ where, distinct, take, skip, orderBy }: any) => {
        assert.equal(where.seriesId, seriesId); assert.equal(where.barangayId, 'assigned'); assert.equal(where.owningOfficeId, 'office');
        if (distinct) return [];
        assert.equal(take, 20); assert.equal(skip, 20); assert.deepEqual(orderBy, [{ createdAt: 'desc' }, { id: 'asc' }]); return [entry];
      },
    },
    auditLog: { findMany: async ({ where, select }: any) => {
      assert.deepEqual(where.entityId, { in: ['entry'] }); assert.equal(where.action, 'PROVISIONAL_GAD_ENTRY_CREATED');
      assert.equal(select.afterState, undefined); assert.equal(select.ipAddress, undefined); return [];
    } },
  };
  db.$transaction = (fn: any, options: any) => { assert.equal(options.isolationLevel, 'RepeatableRead'); return fn(db); };
  const result = await new ProvisionalGadService(db).records(actorId, { seriesId, page: '2', period: '2026', search: 'needle' });
  assert.equal(result.correctionsEnabled, false); assert.equal(result.rows[0].creationAudit, null); assert.equal(result.pagination.totalPages, 2);
});
