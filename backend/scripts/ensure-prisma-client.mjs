// A running Windows dev server locks query_engine-windows.dll.node. Reuse
// only the local, matching client. CI and Vercel always generate from source.
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const schema = resolve(root, 'prisma/schema.prisma');

// Prisma aligns columns and adds blank lines when it copies the schema.
// Keep line boundaries, quoted defaults and escape sequences significant.
export function schemaText(text) {
  return text.split(/\r?\n/).map(line => line.trim()
    .replace(/("(?:\\.|[^"\\])*")|[ \t]+/g, (_, quoted) => quoted ?? ' '))
    .filter(Boolean).join('\n');
}

export function canReuse(platform, env, matches) {
  return platform === 'win32' && !env.CI && !env.VERCEL && matches();
}

function matchingClient() {
  const client = resolve(root, 'node_modules/.prisma/client');
  const engine = 'query_engine-windows.dll.node';
  try {
    if (!['index.d.ts', 'default.d.ts', 'default.js', 'index.js'].every(file => existsSync(resolve(client, file)))) return false;
    const generated = require(client).Prisma.prismaVersion;
    if (generated.client !== require('@prisma/client/package.json').version ||
        generated.client !== require('prisma/package.json').version) return false;
    if (schemaText(readFileSync(schema, 'utf8')) !== schemaText(readFileSync(resolve(client, 'schema.prisma'), 'utf8'))) return false;
    return readFileSync(resolve(client, engine)).equals(readFileSync(resolve(root, 'node_modules/@prisma/engines', engine)));
  } catch {
    return false;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (canReuse(process.platform, process.env, matchingClient)) {
    console.log('Prisma Client matches the installed engine and schema.');
  } else {
    const child = spawnSync(process.execPath, [require.resolve('prisma'), 'generate', '--schema=prisma/schema.prisma'],
      { cwd: root, windowsHide: true, stdio: 'inherit' });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
  }
}
