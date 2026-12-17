import { AppError } from './errors';
import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { DatabaseConnectionMonitor } from './databaseConnectionMonitor';
import { logger } from './logger';
if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL && !process.env.DIRECT_URL && process.env.DATABASE_PROBE_DISABLED !== 'true') {
  throw new Error('Production requires DATABASE_URL or DIRECT_URL');
}
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DIRECT_URL || 'postgresql://postgres:postgres@localhost:5432/tagad?schema=public';
}
const prisma = new PrismaClient({ log: [] });
const monitor = new DatabaseConnectionMonitor(async () => {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    const initializing = error instanceof Prisma.PrismaClientInitializationError;
    const prismaCode = initializing ? error.errorCode
      : error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
    const sqlState = error instanceof Prisma.PrismaClientKnownRequestError ? error.meta?.code : undefined;
    logger.warn('DATABASE_PROBE_FAILED', {
      phase: initializing ? 'initialization' : 'query',
      prismaCode: prismaCode && /^P\d{4}$/.test(prismaCode) ? prismaCode : undefined,
      sqlState: typeof sqlState === 'string' && /^[0-9A-Z]{5}$/.test(sqlState) ? sqlState : undefined,
    });
    throw error;
  }
});
export async function testDatabaseConnection(): Promise<boolean> { return monitor.check(); }
export function isDatabaseConnected(): boolean { return monitor.connected; }
/** Explicit test fixture override; also cancels scheduled background probes. */
export function setDatabaseConnected(connected: boolean): void { monitor.stop(); monitor.connected = connected; }
export function stopDatabaseConnectionMonitor(): void { monitor.stop(); }
// NODE_TEST_CONTEXT is set by Node's isolated test runner. Qualification scripts
// explicitly call testDatabaseConnection against their disposable PostgreSQL DB.
if (!process.env.NODE_TEST_CONTEXT && process.env.DATABASE_PROBE_DISABLED !== 'true') {
  void testDatabaseConnection();
}
export default prisma;

/** Only Node's isolated unit tests may use the legacy in-memory fixtures. */
export function requireTestFixtures(): void {
  if (!process.env.NODE_TEST_CONTEXT || process.env.NODE_ENV === 'production') {
    throw new AppError('Storage temporarily unavailable', 503, 'DATA_UNAVAILABLE');
  }
}
export function usePersistentStorage(): boolean {
  if (!isDatabaseConnected()) requireTestFixtures();
  return isDatabaseConnected();
}
