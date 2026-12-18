// Read-only schema readiness check. Never prints credentials or application rows.
import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
try {
  const { columns, unprotected } = await prisma.$transaction(async transaction => {
    await transaction.$executeRaw`SET TRANSACTION READ ONLY`;
    const columns = await transaction.$queryRaw<Array<{ table_name: string; column_name: string }>>`
      SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`;
    const unprotected = await transaction.$queryRaw<Array<{ table_name: string }>>`
      SELECT relname::text AS table_name
      FROM pg_class JOIN pg_namespace ON relnamespace = pg_namespace.oid
      WHERE nspname = 'public' AND relkind IN ('r', 'p') AND left(relname, 6) = 'tagad_'
        AND (NOT relrowsecurity
          OR has_table_privilege('anon', pg_class.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          OR has_table_privilege('authenticated', pg_class.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          OR has_any_column_privilege('anon', pg_class.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
          OR has_any_column_privilege('authenticated', pg_class.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
          OR NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = relname
              AND policyname = 'tagad_deny_data_api' AND permissive = 'RESTRICTIVE' AND cmd = 'ALL'
              AND roles @> ARRAY['anon', 'authenticated']::name[] AND qual = 'false' AND with_check = 'false'
          ))
      ORDER BY relname`;
    return { columns, unprotected };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15_000 });
  console.log('Database connectivity: PASS');
  let missing = 0;
  for (const model of Prisma.dmmf.datamodel.models) {
    const table = model.dbName || model.name;
    const actual = new Set(columns.filter(c => c.table_name === table).map(c => c.column_name));
    if (!actual.size) { console.error(`MISSING TABLE ${table}`); missing++; continue; }
    for (const field of model.fields.filter(f => f.kind !== 'object')) {
      const column = field.dbName || field.name;
      if (!actual.has(column)) { console.error(`MISSING COLUMN ${table}.${column}`); missing++; }
    }
  }
  console.log(`Schema presence: ${missing ? 'BLOCKED' : 'PASS'} (${missing} missing tables/columns)`);
  for (const table of unprotected) console.error(`DATA API ISOLATION INCOMPLETE ${table.table_name}`);
  console.log(`Data API table isolation: ${unprotected.length ? 'BLOCKED' : 'PASS'}`);
  console.log('This check does not verify column types, constraints, migration history or recovery.');
  if (missing || unprotected.length) process.exitCode = 1;
} catch (error: any) {
  console.error(`Database readiness: BLOCKED (${error.errorCode || error.code || error.name})`);
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }
