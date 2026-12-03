import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../backend/app';

// Share initialization across concurrent requests in each warm function instance.
let appPromise: ReturnType<typeof createApp> | undefined;
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  appPromise ??= createApp().catch((error) => {
    appPromise = undefined;
    throw error;
  });
  const app = await appPromise;
  app(req, res);
}
