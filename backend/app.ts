import { isDatabaseConnected } from './server/lib/prisma';
import './server/instrument';
import 'dotenv/config';
import express, { Request, Response, NextFunction } from "express";
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { validateJwtConfig } from './server/lib/jwt';
import { TokenRevocationService } from './server/services/TokenRevocationService';
import { requestLogger } from './server/middleware/requestLogger';
import { bodyParsers, installTrafficLimits } from './server/middleware/traffic';
import { clearPublicDashboard } from './server/lib/publicDashboardCache';
import { AppError } from './server/lib/errors';
import { logger } from './server/lib/logger';
import { sendError } from './server/lib/response';
import { configureCors } from './server/lib/cors';
import { parseTrustProxy } from './server/lib/trustProxy';
import { logDemoModeWarning, validateDemoModeConfig } from './server/services/AuthService';

// Route imports
import authRoutes from './server/routes/auth';
import publicRoutes from './server/routes/public';
import adminRoutes from './server/routes/admin/index';

// Transitional legacy compatibility routes
import userRoutes from './server/routes/users';
import beneficiaryRoutes from './server/routes/beneficiaries';
import programRoutes from './server/routes/programs';
import gadPlanRoutes from './server/routes/gadPlans';
import accomplishmentRoutes from './server/routes/accomplishments';
import dashboardRoutes from './server/routes/dashboard';
import reportRoutes from './server/routes/reports';
import provisionalGadRoutes from './server/routes/provisionalGad';

export { configureCors };

export async function createApp() {
  try {
    validateDemoModeConfig();
    logDemoModeWarning();
  } catch (err: any) {
    logger.error('FATAL_STARTUP_DEMO_MODE_CONFIG_ERROR', err);
    throw err;
  }

  // Validate critical security & JWT configuration
  try {
    validateJwtConfig();
  } catch (err: any) {
    logger.error('FATAL_STARTUP_JWT_CONFIG_ERROR', err);
    if (process.env.NODE_ENV === 'production') {
      throw err;
    }
  }

  // Hydrate durable token revocation store
  try {
    await TokenRevocationService.hydrateFromDatabase();
  } catch (err: any) {
    logger.warn('TOKEN_REVOCATION_HYDRATION_WARNING', { error: err.message });
  }

  const app = express();
  app.set('trust proxy', parseTrustProxy());

  // BE-2: Security Headers via Helmet
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
      xContentTypeOptions: true,
      xDnsPrefetchControl: true,
      xDownloadOptions: true,
      xPermittedCrossDomainPolicies: true,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  // BE-2: Explicit CORS Allowlist (No wildcard with credentials)
  app.use(cors(configureCors()));

  // BE-6: Structured Request Tracing & Logging Middleware
  app.use(requestLogger);

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  // Readiness is distinct from liveness: never route authenticated traffic
  // before database connectivity and durable revocation state are available.
  app.get('/api/ready', (_req, res) => {
    const ready = isDatabaseConnected() && TokenRevocationService.isReady();
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready' });
  });

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      system: "TAGAD - Talibon Analytics for Gender and Development",
      version: "2.0.0",
      timestamp: new Date().toISOString(),
    });
  });

  installTrafficLimits(app);
  app.use(['/api/auth', '/api/public'], bodyParsers('128kb'));

  app.use('/api/auth', (_req, res, next) => {
    if (!isDatabaseConnected()) {
      res.status(503).json({ success: false, error: { code: 'DATA_UNAVAILABLE', message: 'Storage temporarily unavailable' } });
      return;
    }
    next();
  });

  // Canonical Target API Boundaries
  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);

  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      res.once('finish', () => {
        if (res.statusCode < 300) clearPublicDashboard();
      });
    }
    next();
  });
  // Admin routes authenticate before accepting large import bodies.
  app.use('/api/admin', adminRoutes);

  // Transitional Compatibility Layer (Delegates directly to hardened services)
  app.use('/api', bodyParsers('2mb'));
  app.use('/api/users', userRoutes);
  app.use('/api/beneficiaries', beneficiaryRoutes);
  app.use('/api/programs', programRoutes);
  app.use('/api/gad-plans', gadPlanRoutes);
  app.use('/api/accomplishments', accomplishmentRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/provisional-gad', provisionalGadRoutes);

  // Centralized Error Handling Middleware for API routes (BE-6)
  app.use('/api', (err: any, req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (['LIMIT_FILE_SIZE', 'LIMIT_FILE_COUNT', 'LIMIT_FIELD_VALUE', 'LIMIT_FIELD_COUNT'].includes(err.code)) {
        return sendError(res, new AppError('Upload limit exceeded.', 413, 'UPLOAD_LIMIT_EXCEEDED'));
      }
      return sendError(res, new AppError('Invalid upload field.', 400, err.code));
    }
    if (err.type === 'entity.too.large' || err.type === 'parameters.too.many') {
      return sendError(res, new AppError('Request body too large.', 413, 'PAYLOAD_TOO_LARGE'));
    }
    if (err.type === 'entity.parse.failed') {
      return sendError(res, new AppError('Malformed request body.', 400, 'INVALID_BODY'));
    }
    logger.error('API_UNHANDLED_ERROR', err, {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl || req.url,
      statusCode: err.statusCode || 500,
    });
    sendError(res, err, err.statusCode || 500);
  });

  // 404 fallback for undefined API routes
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint not found', path: req.originalUrl });
  });

  return app;
}
