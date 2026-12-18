import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Role } from '@prisma/client';
import prisma, { setDatabaseConnected } from '../server/lib/prisma';
import { GADPlanService } from '../server/services/GADPlanService';

test('both plan and item lookups require encoder office and limit creator fields', async t => {
  const encoder = { id: 'encoder', role: Role.ENCODER, officeId: 'assigned' };
  setDatabaseConnected(true);
  t.after(() => setDatabaseConnected(false));
  const originalPlan = prisma.gADPlan.findUnique;
  const originalItem = prisma.gADPlanItem.findUnique;
  t.after(() => {
    prisma.gADPlan.findUnique = originalPlan;
    prisma.gADPlanItem.findUnique = originalItem;
  });
  const plan = t.mock.fn(async (query: any) => {
    assert.equal(query.where.officeId, encoder.officeId);
    assert.deepEqual(query.include.createdBy, { select: { id: true, fullName: true } });
    return null;
  });
  const item = t.mock.fn(async (query: any) => {
    assert.equal(query.where.gadPlan.officeId, encoder.officeId);
    return null;
  });
  Object.assign(prisma.gADPlan, { findUnique: plan });
  Object.assign(prisma.gADPlanItem, { findUnique: item });
  await assert.rejects(GADPlanService.getGADPlanById('id'), { statusCode: 403 });
  await assert.rejects(GADPlanService.getGADPlanById('id', { ...encoder, officeId: null }), { statusCode: 403 });
  assert.equal(plan.mock.callCount(), 0);
  await assert.rejects(GADPlanService.getGADPlanById('id', encoder), { statusCode: 404 });
  assert.equal(plan.mock.callCount(), 1);
  assert.equal(item.mock.callCount(), 1);
});

