import express, { type RequestHandler } from 'express';
import { createCustomRateLimiter, positiveLimit } from './rateLimiter';

// Count open responses, including uploads. Never queue request bodies in memory.
export function limitConcurrency(max: number): RequestHandler {
  let active = 0;
  return (_req, res, next) => {
    if (active >= max) {
      res.set('Retry-After', '2');
      res.status(503).json({
        success: false,
        error: { code: 'SERVER_BUSY', message: 'Server busy. Please try again shortly.' },
      });
      return;
    }
    active++;
    const release = () => {
      res.off('finish', release);
      res.off('close', release);
      active--;
    };
    res.once('finish', release);
    res.once('close', release);
    next();
  };
}

export function bodyParsers(limit: string) {
  return [express.json({ limit }), express.urlencoded({ extended: true, limit })];
}

export const bulkPaths = [
  '/ingestion', '/statistical-import',
  '/table-builder/tables/:id/observations/bulk', '/table-builder/:id/observations/bulk',
];

export function installTrafficLimits(app: express.Express) {
  const perMinute = (name: string, fallback: number) =>
    createCustomRateLimiter({ windowMs: 60_000, max: positiveLimit(name, fallback) });

  app.use('/api', perMinute('RATE_LIMIT_API_MAX', 600));
  app.use('/api/public', perMinute('RATE_LIMIT_PUBLIC_MAX', 180));
  app.use('/api/auth/refresh', perMinute('RATE_LIMIT_REFRESH_MAX', 60));
  app.use('/api/reports', perMinute('RATE_LIMIT_REPORTS_MAX', 30));

  app.use('/api', limitConcurrency(positiveLimit('API_MAX_CONCURRENT', 64)));
  const heavy = limitConcurrency(positiveLimit('HEAVY_MAX_CONCURRENT', 4));
  app.use([
    '/api/reports', ...bulkPaths.map(path => '/api/admin' + path),
    '/api/admin/table-builder/tables/:id/observations/export', '/api/admin/table-builder/:id/observations/export',
    '/api/provisional-gad/preview', '/api/provisional-gad/export', '/api/provisional-gad/template',
  ], heavy);
  app.post('/api/admin/accomplishments/:id/mov', heavy);
}
