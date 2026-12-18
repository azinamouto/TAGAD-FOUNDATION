import test from 'node:test';
import assert from 'node:assert/strict';
import { ProvisionalGadService } from '../server/services/ProvisionalGadService';
import { parseBarangaySelection } from '../server/lib/gadBarangaySelection';
import { statisticsCsv } from '../server/lib/gadStatisticsCsv';
import { parseCsv } from '../server/lib/csvParser';

const ids = [1, 2, 3, 4, 5].map(n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`);
const seriesId = ids[4];
const actorId = '10000000-0000-4000-8000-000000000006';
function fixture(assigned: string | null = null) {
  let countQueries = 0;
  const references = ids.slice(0, 3).map((id, i) => ({ barangayId: id, isSynthetic: true, barangay: { id, code: `B${i}`, name: `Barangay ${i}` } }));
  const entries = [
    { ...references[0], male: 10, female: 12 },
    { ...references[1], male: 0, female: 0 },
    { barangayId: ids[3], barangay: { id: ids[3], code: 'OLD', name: 'Inactive' }, male: 3, female: 4 },
  ];
  const db = {
    user: { findUnique: async () => ({ id: actorId, role: 'VIEWER', isActive: true, officeId: 'office', office: { isActive: true }, barangayId: assigned }) },
    provisionalGadSeries: { findUnique: async () => ({ id: seriesId, owningOfficeId: 'office', code: 'TEST', name: 'Synthetic', sourceReference: 'Test' }) },
    provisionalGadReference: { findMany: async () => references.filter(r => !assigned || r.barangayId === assigned) },
    provisionalGadEntry: { findMany: async ({ where, select }: any) => {
      assert.equal(where.owningOfficeId, 'office'); assert.equal(where.seriesId, seriesId);
      assert.equal(where.barangayId, assigned ?? undefined);
      if (!select) countQueries++;
      return entries.filter(e => where.period === '2026' && (!assigned || e.barangayId === assigned) && (!where.AND || where.AND[0].barangayId.in.includes(e.barangayId)));
    } },
  };
  return { service: new ProvisionalGadService(db as any), countQueries: () => countQueries };
}

test('barangay query parsing distinguishes all and empty, rejects ambiguous, duplicate or malformed selections', () => {
  assert.equal(parseBarangaySelection(undefined), undefined);
  assert.deepEqual(parseBarangaySelection('[]'), []);
  assert.deepEqual(parseBarangaySelection(JSON.stringify(ids.slice(0, 2))), ids.slice(0, 2));
  for (const value of ['', 'null', '{}', '"all"', '[1]', '["bad"]', ['[]'], { ids }, JSON.stringify([ids[0], ids[0]]), JSON.stringify(Array(1001).fill(ids[0]))]) {
    assert.throws(() => parseBarangaySelection(value), /identifiers|JSON array/);
  }
});

test('all, single, multiple and empty selections aggregate only selected rows and coverage', async () => {
  const { service } = fixture();
  const all = await service.statistics(actorId, seriesId, '2026');
  assert.deepEqual(all.totals, { male: 13, female: 16, total: 29 });
  assert.deepEqual(all.coverage, { eligible: 3, recorded: 3, missing: 1, recordedEligible: 2, inactiveRecorded: 1 });
  for (const [selection, expected, missing, recorded] of [
    [[ids[0]], { male: 10, female: 12, total: 22 }, 0, 1],
    [[ids[0], ids[2]], { male: 10, female: 12, total: 22 }, 1, 1],
    [[ids[0], ids[3]], { male: 13, female: 16, total: 29 }, 0, 2],
    [[ids[1]], { male: 0, female: 0, total: 0 }, 0, 1],
    [[ids[2]], null, 1, 0],
    [[], null, 0, 0],
    [[ids[3]], { male: 3, female: 4, total: 7 }, 0, 1],
  ] as const) {
    const stats = await service.statistics(actorId, seriesId, '2026', [...selection]);
    assert.deepEqual(stats.totals, expected);
    assert.equal(stats.missing, missing); assert.equal(stats.coverage.recorded, recorded);
    assert.deepEqual(stats.rows.map(r => r.barangayId).sort(), [...selection].sort());
    assert.equal(stats.availableBarangays.length, 4);
    const csv = parseCsv(statisticsCsv(stats)).rawRecords;
    assert.equal(csv.length, selection.length + 1);
    for (const row of stats.rows) {
      const exported = csv.find(r => r.barangay_code === row.code)!;
      for (const key of ['male', 'female', 'total'] as const) assert.equal(exported[key], row[key] == null ? '' : String(row[key]));
    }
    assert.equal(csv.at(-1)!.total, expected === null ? '' : String(expected.total));
    assert.equal(csv.at(-1)!.missing_eligible_barangays, String(missing));
  }
  const otherPeriod = await service.statistics(actorId, seriesId, '2026-Q1', [ids[0]]);
  assert.equal(otherPeriod.totals, null); assert.equal(otherPeriod.missing, 1);
});

test('percentages use summed counts, preserve zero and missing, and agree with CSV', async () => {
  const { service } = fixture();
  const stats = await service.statistics(actorId, seriesId, '2026');
  assert.deepEqual(stats.percentages, { male: 44.83, female: 55.17 });
  assert.equal(stats.completeMunicipalCoverage, false);
  assert.deepEqual(stats.rows[0].percentages, { male: 45.45, female: 54.55 });
  assert.equal(stats.rows[1].percentages, null);
  assert.equal(stats.rows[2].percentages, null);
  for (const selection of [[], [ids[1]], [ids[2]]]) {
    assert.equal((await service.statistics(actorId, seriesId, '2026', selection)).percentages, null);
  }
  const csv = parseCsv(statisticsCsv(stats)).rawRecords;
  assert.equal(csv.at(-1)!.male_percentage, '44.83');
  assert.equal(csv[1].female_percentage, '');
});

test('unauthorized IDs fail before querying counts, including mixed and direct service inputs', async () => {
  const { service, countQueries } = fixture(ids[0]);
  for (const selection of [[ids[1]], [ids[0], ids[1]], [ids[4]]]) {
    await assert.rejects(service.statistics(actorId, seriesId, '2026', selection), /unavailable/);
  }
  await assert.rejects(service.statistics(actorId, seriesId, '2026', [ids[0], ids[0]]), /unique/);
  assert.equal(countQueries(), 0);
  const all = await service.statistics(actorId, seriesId, '2026');
  assert.deepEqual(all.availableBarangays.map(r => r.barangayId), [ids[0]]);
  assert.equal(all.totals?.total, 22);
});
