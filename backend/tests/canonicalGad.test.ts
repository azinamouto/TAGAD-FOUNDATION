import test from 'node:test';
import assert from 'node:assert/strict';
import { ProvisionalGadService } from '../server/services/ProvisionalGadService';
import { csvCell } from '../server/lib/gadStatisticsCsv';

test('CSV quotes separators and neutralizes formula and control prefixes without changing numeric zero', () => {
  for (const value of ['=1+1', '+cmd', '-1+1', '@SUM(A1)', '  =1', '\t=1', '\rtext', '\ntext', '\u0000+cmd', '＝1']) {
    assert.ok(csvCell(value).startsWith('"\''), JSON.stringify(value));
  }
  assert.equal(csvCell('a,"b"\nc'), '"a,""b""\nc"');
  assert.equal(csvCell(0), '"0"'); assert.equal(csvCell(null), '""');
});

test('canonical coverage keeps recorded zero, missing and inactive references distinct', async () => {
  const userId = '10000000-0000-4000-8000-000000000002';
  const seriesId = '10000000-0000-4000-8000-000000000001';
  const db = {
    user: { findUnique: async () => ({ id: userId, role: 'VIEWER', isActive: true, officeId: 'office', office: { isActive: true }, barangayId: 'assigned' }) },
    provisionalGadSeries: { findUnique: async () => ({ id: seriesId, owningOfficeId: 'office' }) },
    provisionalGadReference: { findMany: async ({ where }: any) => {
      assert.equal(where.barangayId, 'assigned');
      return [{ barangayId: 'zero', barangay: { code: 'Z', name: 'Zero' } }, { barangayId: 'missing', barangay: { code: 'M', name: 'Missing' } }];
    } },
    provisionalGadEntry: { groupBy: async ({ where, by, orderBy }: any) => {
      assert.deepEqual(by, ['period']); assert.deepEqual(orderBy, { period: 'desc' });
      assert.equal(where.owningOfficeId, 'office'); assert.equal(where.barangayId, 'assigned'); assert.equal(where.seriesId, seriesId);
      return [{ period: '2026' }];
    }, findMany: async ({ where }: any) => {
      assert.equal(where.owningOfficeId, 'office'); assert.equal(where.barangayId, 'assigned'); assert.equal(where.seriesId, seriesId);
      assert.equal(where.period, '2026');
      return [{ barangayId: 'zero', male: 0, female: 0, barangay: { code: 'Z', name: 'Zero' } }, { barangayId: 'inactive', male: 2, female: 3, barangay: { code: 'I', name: 'Inactive' } }];
    } },
  };
  const service = new ProvisionalGadService(db as any);
  const stats = await service.statistics(userId, seriesId, '2026');
  assert.deepEqual(stats.coverage, { eligible: 2, recorded: 2, missing: 1, recordedEligible: 1, inactiveRecorded: 1 });
  assert.deepEqual(stats.totals, { male: 2, female: 3, total: 5 });
  assert.equal(stats.rows.find(r => r.code === 'Z')?.total, 0);
  assert.equal(stats.rows.find(r => r.code === 'M')?.total, null);
  assert.deepEqual(await service.periods(userId, seriesId), ['2026']);
  await assert.rejects(service.statistics(userId, seriesId, '2026,2025'), /one valid/);
  await assert.rejects(service.statistics(userId, seriesId, '2026\n'), /one valid/);
});
