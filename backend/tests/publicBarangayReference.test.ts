import './testEnvironment';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import publicRouter from '../server/routes/public';
import prisma, { setDatabaseConnected } from '../server/lib/prisma';

test('public roster preserves geographic labels and excludes private fields', async () => {
  const original = prisma.barangay.findMany;
  setDatabaseConnected(true);
  prisma.barangay.findMany = (async () => [{ id: 'test', code: 'TEST', name: 'Synthetic place', fullName: 'Private person', contactNumber: 'private' }]) as any;
  const app = express(); app.use(publicRouter);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${(server.address() as any).port}/barangays`);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json() as any).data, [{ id: 'test', code: 'TEST', barangayName: 'Synthetic place' }]);
  } finally {
    prisma.barangay.findMany = original; setDatabaseConnected(false);
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
