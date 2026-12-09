/**
 * Public Read-Only Course Catalog API Routes (/api/courses)
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - Publicly returns ONLY published (`isPublished === true`) and non-archived (`isArchived === false`) courses.
 * - Never allows public writes, mutations, or exposure of draft/archived courses.
 */

import { Router, Request, Response } from 'express';
import { db, DatabaseConfigurationError } from '../db.js';
import { checkRateLimit } from '../validation.js';

const router = Router();

/**
 * GET /api/courses
 * Lists all published, non-archived courses ordered by sortOrder
 */
router.get('/', async (req: Request, res: Response) => {
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
  const rateLimit = checkRateLimit(`courses-list-${clientIp}`, 120, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({ error: 'অতিরিক্ত অনুরোধ করা হয়েছে। দয়া করে কিছুক্ষণ পর চেষ্টা করুন।' });
    return;
  }

  try {
    const courses = await db.listPublicCourses();
    res.json({ courses });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Public Courses List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্সের তালিকা লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/courses/:idOrSlug
 * Retrieves a single published, non-archived course by ID or slug
 */
router.get('/:idOrSlug', async (req: Request, res: Response) => {
  const idOrSlug = (req.params.idOrSlug || '').trim();
  if (!idOrSlug || idOrSlug.length > 100) {
    res.status(400).json({ error: 'অকার্যকর কোর্স আইডি।' });
    return;
  }

  try {
    const course = await db.getPublicCourse(idOrSlug);
    if (!course) {
      res.status(404).json({
        error: 'কোর্সটি খুঁজে পাওয়া যায়নি অথবা বর্তমানে উপলব্ধ নয়।',
        code: 'COURSE_NOT_FOUND',
      });
      return;
    }

    res.json({ course });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Public Course Detail Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্সের বিস্তারিত লোড করতে সমস্যা হয়েছে।' });
  }
});

export default router;
