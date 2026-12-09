/**
 * Full-Stack Server Entry Point
 * Haidar Bhai 1 Digital Network
 *
 * Implements Express backend with Vite middleware in development
 * and static production file serving.
 */

import http from 'node:http';
import { Request, Response, NextFunction } from 'express';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createExpressApp } from './server/app.js';
import { config } from './server/config.js';
import { db } from './server/db.js';
import {
  injectServerSeoIntoHtml,
  resolvePublicOrigin,
  resolveServerRouteSeo,
} from './server/seo.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getCliFlag(flagName: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === flagName && args[i + 1]) {
      return args[i + 1].trim();
    }
    if (arg.startsWith(`${flagName}=`)) {
      return arg.slice(flagName.length + 1).trim();
    }
  }
  return undefined;
}

async function startServer() {
  const app = createExpressApp();
  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production';
  const cliPort = getCliFlag('--port');
  const cliHost = getCliFlag('--host');
  const envPort = !isProd && process.env.PORT === '8080' ? undefined : process.env.PORT;
  const rawPort = cliPort || envPort || '3000';
  const parsedPort = parseInt(rawPort, 10);
  const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
  const HOST = cliHost || '0.0.0.0';

  // Enforce strict no-referrer & no-store headers on post-payment and setup HTML responses
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/student/setup-account' || req.path === '/payment/success') {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  // Client SPA Setup
  if (!isProd) {
    // Development mode: Mount Vite dev server middleware
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);

    // Fallback for HTML5 client-side routing with route-specific SEO & accurate HTTP status
    app.use('*', async (req: Request, res: Response, next: NextFunction) => {
      const url = req.originalUrl;
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(templatePath, 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        const origin = resolvePublicOrigin(req);
        const seoHead = await resolveServerRouteSeo(
          req.path,
          origin,
          (idOrSlug) => db.getPublicCourse(idOrSlug),
          () => db.listPublicCourses()
        );
        const finalHtml = injectServerSeoIntoHtml(template, seoHead);
        res.status(seoHead.statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(finalHtml);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    // Production mode: Serve built static files from dist/ (index: false so root `/` gets dynamic SEO injection)
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath, { index: false }));

    app.use('*', async (req: Request, res: Response) => {
      const noStore = req.path === '/student/setup-account' || req.path === '/payment/success';
      if (noStore) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      }
      try {
        const indexPath = path.resolve(distPath, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const origin = resolvePublicOrigin(req);
        const seoHead = await resolveServerRouteSeo(
          req.path,
          origin,
          (idOrSlug) => db.getPublicCourse(idOrSlug),
          () => db.listPublicCourses()
        );
        const finalHtml = injectServerSeoIntoHtml(template, seoHead);
        res.status(seoHead.statusCode).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(finalHtml);
      } catch {
        res.sendFile(
          path.resolve(distPath, 'index.html'),
          noStore ? { cacheControl: false } : {}
        );
      }
    });
  }

  httpServer.on('error', (err) => {
    console.error('[Server Listen Error]', err instanceof Error ? err.message : err);
    process.exit(1);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`====================================================`);
    console.log(`Haidar Bhai 1 Digital Network - Payment Server`);
    console.log(`Port: ${PORT} | Runtime: ${config.isProductionRuntime ? 'PRODUCTION' : 'DEVELOPMENT'}`);
    console.log(`Gateway: bKash Manual & SMS Auto-Matching`);
    console.log(
      `App Base URL: ${
        config.isAppBaseUrlConfigured
          ? config.appBaseUrl
          : 'Not configured (AI Studio preview mode)'
      }`
    );
    console.log(`====================================================`);
  });
}

startServer().catch((err) => {
  console.error('[Fatal] Failed to bootstrap server:', err);
  process.exit(1);
});
