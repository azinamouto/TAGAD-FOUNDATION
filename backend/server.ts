import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'node:url';
import fs from 'fs';
import { createServer } from 'node:http';
import { createApp } from './app';
import { logger } from './server/lib/logger';

export { configureCors } from './app';

async function startServer() {
  const app = await createApp();
  const httpServer = createServer(app);
  const PORT = Number(process.env.PORT || 3000);
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error('PORT must be an integer from 1 to 65535');

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      logger.error('SERVER_PORT_IN_USE', {
        port: PORT,
        message: `Port ${PORT} is already in use. Stop the existing server before starting another instance.`,
      });
    } else {
      logger.error('SERVER_LISTEN_FAILED', err);
    }
    process.exit(1);
  });

  // Frontend integration: Serve React SPA via Vite middleware in dev, static files in production test
  const frontendDir = fileURLToPath(new URL('../frontend', import.meta.url));
  const distPath = path.resolve(frontendDir, 'dist');

  if (process.env.NODE_ENV !== 'production' && !process.env.SERVE_STATIC) {
    try {
      const viteModuleName = new URL('../frontend/vite-server.mjs', import.meta.url).href;
      const { createServer: createViteServer } = (await import(viteModuleName)) as any;
      const vite = await createViteServer({
        root: frontendDir,
        configFile: path.resolve(frontendDir, 'vite.config.ts'),
        cacheDir: path.resolve(frontendDir, 'node_modules/.vite-middleware'),
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      logger.info('VITE_MIDDLEWARE_ATTACHED', { root: frontendDir });
    } catch (err: any) {
      logger.warn('VITE_MIDDLEWARE_ATTACH_FAILED', { error: err.message });
      if (fs.existsSync(distPath)) {
        app.use(express.static(distPath));
        app.get('*', (_req: Request, res: Response) => {
          res.sendFile(path.join(distPath, 'index.html'));
        });
      }
    }
  } else {
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'), () => {
    logger.info('TAGAD_BACKEND_SERVER_STARTED', {
      port: PORT,
      url: `http://localhost:${PORT}`,
      env: process.env.NODE_ENV || 'development',
    });
  });
}

// Only start when executed directly
if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    logger.error('FATAL_STARTUP_ERROR', err);
    process.exit(1);
  });
}
