console.error('No Prisma migration history exists in this repository. db:migrate cannot deploy the Supabase SQL chain.');
console.error('Run npm run db:check for read-only readiness and npm run test:qualification for isolated replay.');
console.error('For existing databases reconcile the operator migration ledger and backups using docs/realignment/wp03/MIGRATION_REPLAY.md and backend/docs/manual-deployment.md. No database changes were made.');
process.exitCode = 1;
