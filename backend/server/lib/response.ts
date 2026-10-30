import { captureBackendError } from './errorTracking';
import { Response } from 'express';
import { AppError } from './errors';
import { Prisma } from '@prisma/client';

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  meta?: Record<string, any>;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
}

export const sendSuccess = <T>(
  res: Response,
  data: T,
  meta?: Record<string, any>,
  statusCode: number = 200
): Response => {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    ...(meta ? { meta } : {}),
  };
  return res.status(statusCode).json(payload);
};

export const sendError = (
  res: Response,
  error: AppError | Error | string,
  statusCode: number = 500
): Response => {
  captureBackendError(error, error instanceof AppError ? error.statusCode : statusCode);
  // Classify storage failures without returning SQL, constraint names or values.
  if (error instanceof Prisma.PrismaClientKnownRequestError || error instanceof Prisma.PrismaClientInitializationError) {
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error.errorCode;
    const mapped = code === 'P2002' ? [409, 'CONFLICT', 'A record with these unique values already exists.']
      : code === 'P2003' ? [422, 'INVALID_REFERENCE', 'A selected reference is unavailable. Refresh the form and select an existing record.']
      : code === 'P2025' ? [404, 'NOT_FOUND', 'The requested record no longer exists.']
      : ['P1001', 'P1002', 'P1008', 'P1017', 'P2024'].includes(code || '') ? [503, 'DATA_UNAVAILABLE', 'Storage temporarily unavailable; no save was confirmed.']
      : [500, 'INTERNAL_SERVER_ERROR', 'Unable to save the record. Contact the administrator if this continues.'];
    return res.status(mapped[0] as number).json({ success: false, error: { code: mapped[1], message: mapped[2] } });
  }
  // Only deliberately constructed client errors are safe to disclose. Controller
  // fallback status codes must not expose database messages, paths, or SDK details.
  if (process.env.NODE_ENV === 'production' &&
      (!(error instanceof AppError) || error.statusCode >= 500)) {
    const unavailable = error instanceof AppError && error.statusCode === 503;
    return res.status(unavailable ? 503 : 500).json({
      success: false,
      error: {
        code: unavailable ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_SERVER_ERROR',
        message: unavailable ? 'Service temporarily unavailable' : 'Internal server error',
      },
    });
  }
  if (error instanceof AppError) {
    const code = error.code || 'APP_ERROR';
    return res.status(error.statusCode).json({
      success: false,
      error: {
        code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
  }

  if (error instanceof Error) {
    return res.status(500).json({ success: false, error: { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' } });
  }

  const message = typeof error === 'string' ? error : 'Internal server error';
  const code = (error as any)?.code || (error as any)?.errorCode || 'INTERNAL_SERVER_ERROR';

  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
    },
  });
};
