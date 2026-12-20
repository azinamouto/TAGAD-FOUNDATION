import cors from 'cors';
import { logger } from './logger';

export function configureCors(): cors.CorsOptions {
  const envOrigins = process.env.CORS_ORIGINS || process.env.ALLOWED_ORIGINS || '';
  const parsed = envOrigins
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  const defaults: string[] = process.env.NODE_ENV === 'production' ? [] : [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
  ];

  if (process.env.APP_URL) {
    defaults.push(process.env.APP_URL.trim());
  }
  if (process.env.CLIENT_URL) {
    defaults.push(process.env.CLIENT_URL.trim());
  }

  // Trust only this Vercel deployment's exact hostnames, never *.vercel.app.
  if (process.env.VERCEL === '1') {
    for (const host of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
      if (host && /^[a-z0-9.-]+$/i.test(host)) defaults.push('https://' + host);
    }
  }

  const allowedOrigins = Array.from(new Set([...defaults, ...parsed]));

  return {
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      const isAllowed = allowedOrigins.some((allowed) => {
        return allowed === origin || allowed === origin.replace(/\/$/, '');
      });

      if (isAllowed || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        logger.warn('CORS_ORIGIN_BLOCKED', { origin, allowedOrigins });
        callback(new Error(`CORS Error: Origin ${origin} not permitted by GAD-SDD security policy`));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'X-Request-Id',
      'Accept',
      'Origin',
    ],
    exposedHeaders: ['X-Request-Id', 'Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
  };
}
