import assert from 'node:assert/strict';
import test from 'node:test';
import { canReuse, schemaText } from '../scripts/ensure-prisma-client.mjs';

test('only local Windows builds may reuse a matching Prisma client', () => {
  assert.equal(canReuse('win32', {}, () => true), true);
  assert.equal(canReuse('win32', {}, () => false), false);
  for (const [platform, env] of [['win32', { CI: 'true' }], ['win32', { VERCEL: '1' }], ['linux', {}]] as const) {
    assert.equal(canReuse(platform, env, () => true), false);
  }
});

test('formatting differences are harmless but a changed Prisma field or default requires regeneration', () => {
  const original = schemaText('model T {\r\n  label String @default("two  words")\r\n}');
  assert.equal(original, schemaText('model T {\n\n  label     String @default("two  words")\n}'));
  assert.notEqual(original, schemaText('model T {\n label String? @default("two  words")\n}'));
  assert.notEqual(original, schemaText('model T {\n label String @default("two words")\n}'));
});
