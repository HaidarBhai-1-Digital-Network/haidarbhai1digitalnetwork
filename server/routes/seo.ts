/**
 * Technical SEO Routes (/sitemap.xml, /robots.txt, /api/seo/meta)
 * Haidar Bhai 1 Digital Network Online Courses
 */

import { Router, Request, Response } from 'express';
import { db } from '../db.js';
import { config } from '../config.js';
import {
  OFFICIAL_BRAND_NAME,
  generateRobotsTxt,
  generateSitemapXml,
  resolvePublicOrigin,
} from '../seo.js';

const router = Router();

/**
 * GET /sitemap.xml
 * Dynamically builds the XML sitemap from all currently published, non-archived courses
 * plus core public pages. Automatically includes future courses created in Admin Panel.
 */
router.get('/sitemap.xml', async (req: Request, res: Response) => {
  const origin = resolvePublicOrigin(req);
  try {
    const publicCourses = await db.listPublicCourses();
    const xml = generateSitemapXml(origin, publicCourses);
    res.status(200);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
    res.send(xml);
  } catch (err) {
    console.error('[Sitemap Generation Error]', err instanceof Error ? err.message : 'Unknown error');
    const fallbackXml = generateSitemapXml(origin, []);
    res.status(200);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(fallbackXml);
  }
});

/**
 * GET /robots.txt
 * Directs search engine crawlers to public course & informational pages
 * and blocks private admin/student/checkout/API routes.
 */
router.get('/robots.txt', (req: Request, res: Response) => {
  const origin = resolvePublicOrigin(req);
  const content = generateRobotsTxt(origin);
  res.status(200);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  res.send(content);
});

/**
 * GET /api/seo/meta
 * Public non-secret Search Console / Bing Webmaster verification tokens (if configured).
 */
router.get('/api/seo/meta', (_req: Request, res: Response) => {
  res.json({
    officialBrandName: OFFICIAL_BRAND_NAME,
    googleSiteVerification: config.seo.googleSiteVerification || null,
    bingSiteVerification: config.seo.bingSiteVerification || null,
  });
});

/**
 * GET /api/hero-media
 * Public read-only endpoint returning homepage hero banner image / YouTube showcase settings.
 */
router.get('/api/hero-media', async (_req: Request, res: Response) => {
  try {
    const settings = await db.getHeroMediaSettings();
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    res.json({
      bannerImageUrl: settings.bannerImageUrl,
      youtubeUrl: settings.youtubeUrl,
      youtubeEmbedUrl: settings.youtubeEmbedUrl,
      youtubeVideoId: settings.youtubeVideoId,
      displayMode: settings.displayMode,
      updatedAt: settings.updatedAt || null,
    });
  } catch {
    res.json({
      bannerImageUrl: '',
      youtubeUrl: '',
      youtubeEmbedUrl: '',
      youtubeVideoId: '',
      displayMode: 'split_video',
      updatedAt: null,
    });
  }
});

export default router;
