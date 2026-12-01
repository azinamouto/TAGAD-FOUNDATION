import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { ProvisionalGadService } from '../server/services/ProvisionalGadService';

export async function qualifyGadManagement(db: PrismaClient, service: ProvisionalGadService, base: string, token: string,
  actorId: string, viewerId: string, outsiderId: string, barangays: { id: string; code: string }[],
  check: (name: string, fn: () => Promise<void>) => Promise<void>) {
  const series = await service.createSeries(actorId, { code: 'R23-SYNTH', name: 'R2.3 synthetic management', sourceReference: 'Synthetic R2.3 only' });
  const row = { barangay_code: barangays[0].code, period: '2050', male: 0, female: 0, source_reference: 'Synthetic R2.3 source' };
  async function save(rows: unknown[], filename: string | null) {
    const preview = await service.preview(actorId, series.id, rows, filename);
    assert.ok(preview.confirmationToken);
    return service.commit(actorId, { seriesId: series.id, ...preview, confirmed: true });
  }
  const csv = await save(Array.from({ length: 23 }, (_, i) => ({ ...row, period: String(2100 + i), barangay_code: barangays[i % 2].code, male: i })), 'r23.CSV');
  const xlsx = await save([{ ...row, period: '2050-Q1' }], 'r23.xlsx');
  await save([row], null);
  const before = await db.provisionalGadEntry.findMany({ where: { seriesId: series.id }, orderBy: { id: 'asc' } });
  const auditsBefore = await db.auditLog.count();
  await check('R2.3 real record pagination is stable, bounded and preserves exact zero and period/source isolation', async () => {
    const first = await service.records(viewerId, { seriesId: series.id, origin: 'csv' });
    const second = await service.records(viewerId, { seriesId: series.id, origin: 'csv', page: '2' });
    assert.equal(first.rows.length, 20); assert.equal(second.rows.length, 3); assert.equal(first.pagination.total, 23);
    assert.equal(new Set([...first.rows, ...second.rows].map(r => r.id)).size, 23);
    assert.deepEqual((await service.records(viewerId, { seriesId: series.id, origin: 'csv' })).rows.map(r => r.id), first.rows.map(r => r.id));
    const zero = await service.records(viewerId, { seriesId: series.id, period: '2050' });
    assert.equal(zero.rows.length, 1); assert.equal(zero.rows[0].male, 0); assert.equal(zero.rows[0].female, 0);
    assert.equal(zero.rows[0].origin, 'manual'); assert.equal(zero.correctionsEnabled, false);
    assert.equal((await service.records(viewerId, { seriesId: series.id, period: '2050-Q1' })).rows[0].origin, 'xlsx');
    assert.equal((await service.records(viewerId, { seriesId: series.id, period: '2050-01' })).rows.length, 0);
    assert.ok([...first.rows, ...second.rows, ...zero.rows].every(r => r.seriesId === series.id && r.creationAudit?.userId === actorId));
    assert.ok(first.rows.every(r => !('afterState' in r.creationAudit!) && !('ipAddress' in r.creationAudit!)));
  });
  await check('R2.3 import history uses only persisted file batches, with real provenance and paginated drilldown', async () => {
    const history = await service.importHistory(viewerId, { seriesId: series.id, limit: '1' });
    assert.equal(history.pagination.total, 2); assert.equal(history.rows.length, 1);
    const next = await service.importHistory(viewerId, { seriesId: series.id, limit: '1', page: '2' });
    assert.notEqual(next.rows[0].batchId, history.rows[0].batchId);
    const batch = (await service.importHistory(viewerId, { seriesId: series.id, origin: 'csv' })).rows[0];
    assert.equal(batch.batchId, csv.batchId); assert.equal(batch.status, 'Persisted'); assert.equal(batch.visibleRecords, 23);
    assert.deepEqual(batch.provenance, [{ sourceFileName: 'r23.CSV', creatorId: actorId }]);
    assert.ok(batch.firstCreatedAt instanceof Date && batch.lastCreatedAt instanceof Date);
    assert.equal((await service.records(viewerId, { seriesId: series.id, batchId: xlsx.batchId })).rows.length, 1);
    assert.equal((await service.importHistory(viewerId, { seriesId: series.id, origin: 'manual' })).rows.length, 0);
    const preview = await service.preview(actorId, series.id, [{ ...row, period: '2052' }], 'preview-only.csv');
    assert.ok(preview.confirmationToken);
    assert.equal((await service.importHistory(viewerId, { seriesId: series.id })).pagination.total, 2);
  });
  await check('R2.3 office and assigned-barangay intersections restrict records, options, audit IDs and partial batch counts', async () => {
    for (const read of [service.records.bind(service), service.importHistory.bind(service)]) {
      await assert.rejects(read(outsiderId, { seriesId: series.id }), /owning office/);
      await assert.rejects(read(actorId, { seriesId: series.id, barangayId: randomUUID() }), /unavailable/);
    }
    await db.user.update({ where: { id: viewerId }, data: { barangayId: barangays[1].id } });
    try {
      const records = await service.records(viewerId, { seriesId: series.id });
      assert.equal(records.rows.length, 11); assert.ok(records.rows.every(r => r.barangayId === barangays[1].id));
      assert.deepEqual(records.availableBarangays.map(b => b.id), [barangays[1].id]);
      const history = await service.importHistory(viewerId, { seriesId: series.id });
      assert.equal(history.rows.length, 1); assert.equal(history.rows[0].visibleRecords, 11);
      for (const read of [service.records.bind(service), service.importHistory.bind(service)]) await assert.rejects(read(viewerId, { seriesId: series.id, barangayId: barangays[0].id }), /unavailable/);
      assert.equal((await service.records(viewerId, { seriesId: series.id, batchId: xlsx.batchId })).rows.length, 0);
    } finally { await db.user.update({ where: { id: viewerId }, data: { barangayId: null } }); }
  });
  await check('R2.3 retained inactive records remain readable and synthetic evidence remains excluded outside test mode', async () => {
    await db.provisionalGadReference.update({ where: { barangayId: barangays[0].id }, data: { isActive: false } });
    try {
      assert.equal((await service.records(actorId, { seriesId: series.id, barangayId: barangays[0].id, period: '2050' })).rows.length, 1);
      assert.equal((await service.importHistory(actorId, { seriesId: series.id, barangayId: barangays[0].id, origin: 'csv' })).rows[0].visibleRecords, 12);
      process.env.NODE_ENV = 'development';
      assert.equal((await service.records(actorId, { seriesId: series.id })).pagination.total, 0);
      assert.equal((await service.importHistory(actorId, { seriesId: series.id })).pagination.total, 0);
    } finally {
      process.env.NODE_ENV = 'test';
      await db.provisionalGadReference.update({ where: { barangayId: barangays[0].id }, data: { isActive: true } });
    }
  });
  await check('R2.3 duplicate/conflicting feedback never overwrites counts, provenance or original audits', async () => {
    const duplicate = await service.preview(actorId, series.id, [row]);
    assert.match(duplicate.results[0].errors.join(), /Duplicate persisted.*record/); assert.equal(duplicate.confirmationToken, null);
    const conflict = await service.preview(actorId, series.id, [{ ...row, male: 99 }], 'conflict.xlsx');
    assert.match(conflict.results[0].errors.join(), /Conflicting persisted.*Record management/); assert.equal(conflict.confirmationToken, null);
    assert.deepEqual(await db.provisionalGadEntry.findMany({ where: { seriesId: series.id }, orderBy: { id: 'asc' } }), before);
    assert.equal(await db.auditLog.count(), auditsBefore);
  });
  await check('R2.3 HTTP read contract authenticates, rejects ambiguous filters, disables correction verbs and sends no-store', async () => {
    const headers = { Authorization: 'Bearer ' + token };
    for (const endpoint of ['records', 'imports']) {
      const url = base + '/api/provisional-gad/' + endpoint + '?seriesId=' + series.id;
      assert.equal((await fetch(url)).status, 401);
      const result = await fetch(url, { headers }); assert.equal(result.status, 200); assert.equal(result.headers.get('cache-control'), 'no-store');
      assert.ok((await result.json() as any).data.pagination.total > 0);
      assert.equal((await fetch(url + '&page=0', { headers })).status, 422);
      assert.equal((await fetch(url + '&period=2050&period=2051', { headers })).status, 422);
    }
    for (const method of ['PATCH', 'PUT', 'DELETE']) assert.equal((await fetch(base + '/api/provisional-gad/records/' + before[0].id, { method, headers })).status, 404);
    assert.equal((await fetch(base + '/api/provisional-gad/corrections', { method: 'POST', headers })).status, 404);
    assert.deepEqual(await db.provisionalGadEntry.findMany({ where: { seriesId: series.id }, orderBy: { id: 'asc' } }), before);
  });
}
