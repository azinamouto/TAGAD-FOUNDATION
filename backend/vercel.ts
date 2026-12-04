import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from './app';
import { testDatabaseConnection } from './server/lib/prisma';

async function initializeApp() {
  if (process.env.DATABASE_PROBE_DISABLED !== 'true') await testDatabaseConnection();
  return createApp();
}

// Share initialization across concurrent requests in each warm function instance.
let appPromise: ReturnType<typeof createApp> | undefined;
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  appPromise ??= initializeApp().catch((error) => {
    appPromise = undefined;
    throw error;
  });
  const app = await appPromise;
  app(req, res);
}
