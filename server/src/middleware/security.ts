import cors, { type CorsOptionsDelegate } from 'cors';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

export function configureSecurityMiddleware() {
  const allowedOrigin = process.env.CLIENT_ORIGIN?.trim() || 'http://localhost:5173';

  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  });

  const corsOptionsDelegate: CorsOptionsDelegate<Request> = (req, callback) => {
    const origin = req.header('origin');
    const host = req.header('host');

    if (!origin || origin === allowedOrigin) {
      callback(null, {
        origin: true,
        methods: ['GET', 'POST'],
        allowedHeaders: ['Content-Type'],
        maxAge: 600,
      });
      return;
    }

    // Permit same-host browser POST requests on deployed domains (e.g. Vercel preview/prod URLs)
    try {
      const originHost = new URL(origin).host;
      if (host && originHost === host) {
        callback(null, {
          origin: true,
          methods: ['GET', 'POST'],
          allowedHeaders: ['Content-Type'],
          maxAge: 600,
        });
        return;
      }
    } catch {
      // Malformed origin falls through to reject
    }

    callback(new Error('CORS origin not permitted'), { origin: false });
  };

  const corsMiddleware = cors(corsOptionsDelegate);

  const generalApiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests. Please slow down and try again shortly.',
    },
  });

  const expensiveEndpointLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Rate limit exceeded for AI/simulation endpoint. Please wait before retrying.',
    },
  });

  return {
    helmetMiddleware,
    corsMiddleware,
    generalApiLimiter,
    expensiveEndpointLimiter,
  };
}

export function safeErrorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const isCors = err.message === 'CORS origin not permitted';
  const status = isCors ? 403 : 500;
  const message =
    process.env.NODE_ENV === 'production' && status === 500
      ? 'An internal server error occurred.'
      : err.message || 'Unexpected server error';

  res.status(status).json({
    error: message,
  });
}
