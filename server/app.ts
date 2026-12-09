/**
 * Shared Express Application Setup
 * Haidar Bhai 1 Digital Network
 *
 * Configures all backend routes, security headers, body parsers, and error handlers.
 * Shared by both standalone server (server.ts) and Netlify Functions (netlify/functions/api.ts).
 */

import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import paymentRoutes from './routes/payment.js';
import adminRoutes from './routes/admin.js';
import coursesRoutes from './routes/courses.js';
import studentRoutes, { handleExternalStudentVerification } from './routes/student.js';
import seoRoutes from './routes/seo.js';
import { config } from './config.js';
import { isTrustedOrigin } from './auth.js';

export interface CreateExpressAppOptions {
  isServerless?: boolean;
}

export function createExpressApp(options: CreateExpressAppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);

  // Normalize Netlify Functions base prefix and stripped :splat paths
  // (e.g. /.netlify/functions/api/courses or serverless /courses -> /api/courses)
  app.use((req: Request, _res: Response, next: NextFunction) => {
    let fromNetlifyPrefix = false;
    if (req.url.startsWith('/.netlify/functions/api')) {
      fromNetlifyPrefix = true;
      const stripped = req.url.slice('/.netlify/functions/api'.length);
      req.url = stripped ? (stripped.startsWith('/') ? stripped : `/${stripped}`) : '/';
    }

    if (options.isServerless || fromNetlifyPrefix) {
      if (
        req.url === '/health' ||
        req.url.startsWith('/health?') ||
        req.url === '/payment' ||
        req.url.startsWith('/payment/') ||
        req.url.startsWith('/payment?') ||
        req.url === '/admin' ||
        req.url.startsWith('/admin/') ||
        req.url.startsWith('/admin?') ||
        req.url === '/courses' ||
        req.url.startsWith('/courses/') ||
        req.url.startsWith('/courses?') ||
        req.url === '/student' ||
        req.url.startsWith('/student/') ||
        req.url.startsWith('/student?') ||
        req.url === '/seo' ||
        req.url.startsWith('/seo/') ||
        req.url.startsWith('/seo?') ||
        req.url === '/integration' ||
        req.url.startsWith('/integration/') ||
        req.url.startsWith('/integration?') ||
        req.url === '/hero-media' ||
        req.url.startsWith('/hero-media?')
      ) {
        req.url = `/api${req.url}`;
      }
    }

    next();
  });

  // Security Headers
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Strict CORS Allowlist + Origin Verification
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';

    if (requestOrigin && !isTrustedOrigin(requestOrigin, req)) {
      res.status(403).json({
        success: false,
        error: 'অননুমোদিত অরিজিন থেকে অনুরোধ প্রত্যাখ্যাত হয়েছে।',
        code: 'CORS_ORIGIN_DENIED',
      });
      return;
    }

    const corsMiddleware = cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (isTrustedOrigin(origin, req)) {
          callback(null, origin);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    });

    corsMiddleware(req, res, next);
  });

  // CSRF Guard for mutating API requests
  app.use((req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (originHeader && !isTrustedOrigin(originHeader, req)) {
      res.status(403).json({
        success: false,
        error: 'ক্রস-সাইট অনুরোধ নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।',
        code: 'CSRF_ORIGIN_REJECTED',
      });
      return;
    }

    if (!originHeader && typeof req.headers.referer === 'string' && req.headers.referer.trim()) {
      try {
        const refOrigin = new URL(req.headers.referer.trim()).origin;
        if (!isTrustedOrigin(refOrigin, req)) {
          res.status(403).json({
            success: false,
            error: 'ক্রস-সাইট রেফারার নিরাপত্তা যাচাইয়ে ব্যর্থ হয়েছে।',
            code: 'CSRF_ORIGIN_REJECTED',
          });
          return;
        }
      } catch {
        res.status(403).json({
          success: false,
          error: 'অকার্যকর রেফারার হেডার।',
          code: 'CSRF_ORIGIN_REJECTED',
        });
        return;
      }
    }

    next();
  });

  // Body parsers: json & urlencoded.
  // Preserve raw binary stream for ephemeral dev upload-session endpoint.
  const jsonParser = express.json({ limit: '2mb' });
  const urlencodedParser = express.urlencoded({ extended: true, limit: '2mb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/admin/resources/upload-session/')) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/admin/resources/upload-session/')) {
      next();
      return;
    }
    urlencodedParser(req, res, next);
  });
  app.use(cookieParser());

  // Health check endpoint (both /api/health and /health)
  const healthHandler = (_req: Request, res: Response) => {
    res.json({
      status: 'healthy',
      business: 'Haidar Bhai 1 Digital Network',
      mode: config.mode,
      timestamp: new Date().toISOString(),
      runtime: process.env.NETLIFY ? 'netlify-functions' : 'node-express',
    });
  };
  app.get('/api/health', healthHandler);
  app.get('/health', healthHandler);

  // Mount API Endpoints strictly under /api/* so frontend SPA routes
  // (/courses/:id, /payment/success, /payment/status/:tranId, /admin/*) always render HTML on refresh.
  app.use('/api/courses', coursesRoutes);
  app.use('/api/payment', paymentRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/student', studentRoutes);
  app.get('/api/integration/verify-student', handleExternalStudentVerification);
  app.post('/api/integration/verify-student', handleExternalStudentVerification);
  app.use('/', seoRoutes);

  // JSON 404 for unmatched API endpoints (must not catch frontend SPA routes)
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({
      error: 'অনুরোধকৃত এপিআই এন্ডপয়েন্ট পাওয়া যায়নি।',
      code: 'API_NOT_FOUND',
    });
  });

  // Central Error Handler (handles malformed JSON with 400 and never leaks stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const isJsonSyntaxError =
      err instanceof SyntaxError &&
      typeof (err as { status?: number }).status === 'number' &&
      (err as { status?: number }).status === 400;

    if (isJsonSyntaxError) {
      console.warn('[Bad Request] Malformed JSON payload rejected');
      res.status(400).json({
        success: false,
        error: 'অনুরোধের JSON ফরম্যাট সঠিক নয়।',
        code: 'INVALID_JSON',
      });
      return;
    }

    console.error('[Unhandled Server Error]:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({
      success: false,
      error: 'সার্ভারে একটি অনাকাঙ্ক্ষিত ত্রুটি ঘটেছে। দয়া করে কিছুক্ষণ পরে আবার চেষ্টা করুন।',
      code: 'INTERNAL_ERROR',
    });
  });

  return app;
}
