import test from 'node:test';
import assert from 'node:assert/strict';
import { ProvisionalGadService } from '../server/services/ProvisionalGadService';
import { TALIBON_ROSTER } from '../server/lib/talibonRoster';

const actorId = '11111111-1111-4111-8111-111111111111';
function fixture(role = 'ADMIN', scoped = false) {
  const barangays = TALIBON_ROSTER.map((r, i) => ({ id: String(i), name: r.name, code: r.correspondenceCode }));
  const refs = new Map<string, any>(); const audits: any[] = [];
  const tx: any = {
    user: { findUnique: async () => ({ id: actorId, role, isActive: true, officeId: 'office', office: { isActive: true }, barangayId: scoped ? '0' : null }) },
    barangay: { findMany: async () => barangays.map(b => ({ ...b, provisionalReference: refs.get(b.id) ?? null })), update: async ({ where, data }: any) => Object.assign(barangays.find(b => b.id === where.id)!, data), create: async () => { throw Error('Existing records must be reused'); } },
    provisionalGadReference: { findUnique: async ({ where }: any) => refs.get(where.barangayId), upsert: async ({ where, create }: any) => { refs.set(where.barangayId, create); return create; } },
    auditLog: { createMany: async ({ data }: any) => { audits.push(...data); } },
  };
  return { service: new ProvisionalGadService({ $transaction: async (fn: any) => fn(tx) } as any), barangays, refs, audits, tx };
}
test('PSA roster has 25 unique official codes and preserves the accented name', () => {
  assert.equal(TALIBON_ROSTER.length, 25);
  assert.equal(new Set(TALIBON_ROSTER.map(r => r.code)).size, 25);
  assert.equal(TALIBON_ROSTER.find(r => r.code === '0701243033')?.name, 'Santo Niño');
});
test('directory lookup respects assignment and never supplies an ID or approval before setup', async () => {
  const f = fixture('ENCODER', true);
  const service = new ProvisionalGadService({
    ...f.tx,
    barangay: { findMany: async ({ where }: any) => {
      assert.deepEqual(where, { id: '0' });
      return f.barangays.filter(b => b.id === where.id);
    } },
    provisionalGadSeries: { findMany: async () => [] },
    provisionalGadReference: { findMany: async () => [] },
  } as any);
  const result = await service.context(actorId);
  assert.deepEqual(result.pendingBarangays, [{ name: 'Bagacay', code: '0701243001' }]);
  assert.deepEqual(result.references, []);
  f.barangays[0].code = TALIBON_ROSTER[1].code;
  assert.deepEqual((await service.context(actorId)).pendingBarangays, []);
  f.barangays[0] = { id: '0', name: 'Tanghaligi', code: 'TLB-TAN' };
  assert.deepEqual((await service.context(actorId)).pendingBarangays, []);
  assert.equal(f.refs.size, 0);
  assert.equal(f.audits.length, 0);
});
test('setup reuses IDs, upgrades correspondence codes, audits provenance and is idempotent', async () => {
  const f = fixture();
  assert.deepEqual(await f.service.setupRoster(actorId, { evidence: 'Approval 2026-01' }), { activated: 25, checked: 25 });
  assert.equal(f.barangays[0].id, '0'); assert.equal(f.barangays[0].code, '0701243001');
  assert.equal(f.audits.length, 25); assert.match(f.refs.get('0').evidence, /psa.gov.ph.*Approval 2026-01/);
  assert.deepEqual(await f.service.setupRoster(actorId, { evidence: 'Second approval' }), { activated: 0, checked: 25 });
  assert.equal(f.audits.length, 25);
});
test('setup rejects encoders, missing provenance, duplicate records and audit failures', async () => {
  await assert.rejects(fixture('ENCODER').service.setupRoster(actorId, { evidence: 'Approval' }), { statusCode: 403 });
  await assert.rejects(fixture().service.setupRoster(actorId, { evidence: '' }), { statusCode: 422 });
  const duplicate = fixture(); duplicate.barangays.push({ id: 'extra', name: ' BAGACAY ', code: 'other' });
  await assert.rejects(duplicate.service.setupRoster(actorId, { evidence: 'Approval' }), { statusCode: 409 });
  const failure = fixture(); failure.tx.auditLog.createMany = async () => { throw Error('Audit unavailable'); };
  await assert.rejects(failure.service.setupRoster(actorId, { evidence: 'Approval' }), /Audit unavailable/);
});
test('an ambiguous legacy directory cannot silently expand the roster', async () => {
  const f = fixture();
  f.barangays[0] = { id: '0', name: 'Unmatched', code: 'LEGACY-1' };
  await assert.rejects(f.service.setupRoster(actorId, { evidence: 'Approval' }), { statusCode: 409 });
  assert.equal(f.barangays.length, 25);
  assert.equal(f.refs.size, 0);
  assert.equal(f.audits.length, 0);
});
test('barangay-scoped administrator sets up only their assigned barangay', async () => {
  const f = fixture('ADMIN', true);
  assert.deepEqual(await f.service.setupRoster(actorId, { evidence: 'Approval' }), { activated: 1, checked: 1 });
  assert.equal(f.refs.size, 1); assert.ok(f.refs.has('0'));
});
test('missing database roster creates only official barangays and no statistics', async () => {
  const f = fixture(); f.barangays.length = 0;
  f.tx.barangay.create = async ({ data }: any) => {
    const barangay = { id: String(f.barangays.length), ...data }; f.barangays.push(barangay); return barangay;
  };
  await f.service.setupRoster(actorId, { evidence: 'Municipal approval' });
  assert.equal(f.barangays.length, 25); assert.equal(f.refs.size, 25); assert.equal(f.audits.length, 25);
  assert.deepEqual(f.barangays.map(b => b.code), TALIBON_ROSTER.map(b => b.code));
});
