/**
 * Protected Student Authentication, Course Enrollment, Lesson Viewer, and Updates API (/api/student/*)
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - No open signup without a server-verified paid course purchase and valid one-time setup token.
 * - Course & lesson endpoints verify ALL 8 checks strictly on the server before returning any lesson/video data.
 * - Never leaks raw setup tokens, password digests, other students' enrollments, unpublished/archived lessons,
 *   or lesson URLs/IDs for unpurchased courses.
 */

import { Router, Request, Response } from 'express';
import { db, DatabaseConfigurationError, ConflictError } from '../db.js';
import { config, isDemoStudentModeAllowed } from '../config.js';
import {
  requireStudentAuth,
  extractStudentTokenFromRequest,
  verifyStudentToken,
  signStudentToken,
  hashPasswordWithNewSalt,
  verifyScryptPassword,
  extractSetupTokenFromCookie,
  setStudentSetupCookie,
  clearStudentSetupCookie,
  shouldUseSecureCookie,
} from '../auth.js';
import {
  checkRateLimit,
  validateEmail,
  validateStudentPassword,
  validateCustomerName,
  maskEmailAddress,
  normalizeStudentEmail,
  validateExternalSupportBoxUrl,
  validateDeviceId,
} from '../validation.js';
import { buildSafeEmbedInfo } from '../videoEmbed.js';
import { validateExternalResourceUrl } from '../resourceValidation.js';
import {
  resourceStorage,
  verifyStudentDownloadTicket,
  sanitizeContentDispositionFileName,
  StorageConfigurationError,
} from '../storage.js';
import { dispatchSupportBoxCourseWebhook } from '../supportBoxWebhook.js';
import {
  Course,
  CourseResource,
  StudentAccount,
  StudentEnrollment,
  StudentCourseUpdate,
  StudentLessonPlaybackItem,
  StudentCourseResourceItem,
} from '../types.js';

const router = Router();

export const STUDENT_GATE_PROMPT_MESSAGE =
  'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।';

export const STUDENT_COURSE_LOCKED_MESSAGE =
  'আপনি এই কোর্সটি এখনো কিনেননি। এই কোর্সটি দেখতে হলে প্রথমে কোর্সটি নির্বাচন করে পেমেন্ট সম্পন্ন করুন।';

const NEW_LESSON_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

function toPublicSafeStudent(student: StudentAccount) {
  return {
    id: student.id,
    emailMasked: maskEmailAddress(student.email),
    fullName: student.fullName,
    status: student.status,
    createdAt: student.createdAt,
  };
}

function toLockedCourseSummary(course: Course) {
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    shortDescription: course.shortDescription,
    imageUrl: course.imageUrl,
    category: course.category,
    price: course.price,
    regularPrice: course.regularPrice,
    discountPrice: course.discountPrice,
    discountEnabled: course.discountEnabled,
    offerEndAt: course.offerEndAt,
    currency: course.currency,
    locked: true as const,
  };
}

function isLessonRecent(publishedAt?: string | null): boolean {
  if (!publishedAt) return false;
  const ms = Date.parse(publishedAt);
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms <= NEW_LESSON_WINDOW_MS;
}

/**
 * Checks if a single course enrollment & its underlying CoursePurchase satisfy
 * ALL strict server-side unlock checks for a specific active student.
 */
async function verifyStudentCourseAccess(
  student: StudentAccount,
  course: Course
): Promise<{
  unlocked: boolean;
  enrollment: StudentEnrollment | null;
  reason?: string;
}> {
  // Check 1 & 2: Valid active student
  if (!student || student.status !== 'active') {
    return { unlocked: false, enrollment: null, reason: 'STUDENT_INACTIVE' };
  }

  // Check 3 & 7: Course exists, published, non-archived
  if (!course || !course.isPublished || course.isArchived) {
    return { unlocked: false, enrollment: null, reason: 'COURSE_UNAVAILABLE' };
  }

  // Check 4: Matching studentEnrollments record exists for student.id + course.id
  const enrollment = await db.getStudentCourseEnrollment(student.id, course.id);
  if (!enrollment) {
    return { unlocked: false, enrollment: null, reason: 'NO_ENROLLMENT' };
  }

  // Check 8: Ownership match (both studentId and normalized email)
  if (
    enrollment.studentId !== student.id ||
    enrollment.studentEmail.toLowerCase() !== student.email.toLowerCase()
  ) {
    return { unlocked: false, enrollment: null, reason: 'OWNERSHIP_MISMATCH' };
  }

  // Check 5 & 6: Enrollment and linked CoursePurchase both verified paid and active/completed
  if (
    enrollment.paymentStatus !== 'paid' ||
    (enrollment.enrollmentStatus !== 'active' && enrollment.enrollmentStatus !== 'completed')
  ) {
    return { unlocked: false, enrollment, reason: 'ENROLLMENT_NOT_ACTIVE' };
  }

  const purchase = await db.getCoursePurchase(enrollment.purchaseId);
  if (
    !purchase ||
    purchase.paymentStatus !== 'paid' ||
    (purchase.enrollmentStatus !== 'active' && purchase.enrollmentStatus !== 'completed') ||
    purchase.courseId !== course.id
  ) {
    return { unlocked: false, enrollment, reason: 'PURCHASE_NOT_VERIFIED_ACTIVE' };
  }

  return { unlocked: true, enrollment };
}

/**
 * Loads authenticated active student AND guarantees at least one active paid course enrollment.
 */
async function resolveAuthenticatedStudentWithActiveCourse(req: Request): Promise<
  | { ok: true; student: StudentAccount; activeEnrollments: StudentEnrollment[] }
  | { ok: false; status: number; code: string; error: string }
> {
  if (!req.studentUser) {
    return {
      ok: false,
      status: 401,
      code: 'STUDENT_AUTH_REQUIRED',
      error: STUDENT_GATE_PROMPT_MESSAGE,
    };
  }

  const student = await db.getStudentById(req.studentUser.studentId);
  if (
    !student ||
    student.status !== 'active' ||
    student.email.toLowerCase() !== req.studentUser.email.toLowerCase()
  ) {
    return {
      ok: false,
      status: 401,
      code: 'STUDENT_SESSION_INVALID',
      error: 'আপনার স্টুডেন্ট অ্যাকাউন্ট সক্রিয় নয়। পুনরায় লগইন করুন।',
    };
  }

  if (student.boundDeviceId) {
    const tokenDeviceId =
      typeof req.studentUser.deviceId === 'string'
        ? req.studentUser.deviceId.trim().toUpperCase()
        : '';
    if (!tokenDeviceId || tokenDeviceId !== student.boundDeviceId.trim().toUpperCase()) {
      return {
        ok: false,
        status: 403,
        code: 'DEVICE_MISMATCH',
        error:
          'এই অ্যাকাউন্টটি অন্য একটি ডিভাইসের (Device ID) সাথে লক করা আছে। একটি অ্যাকাউন্ট একসাথে দুইটি ডিভাইসে ব্যবহার করা যাবে না।',
      };
    }
  }

  const enrollments = await db.listStudentEnrollments(student.id);
  const validActiveEnrollments: StudentEnrollment[] = [];

  for (const enr of enrollments) {
    if (
      enr.studentId === student.id &&
      enr.paymentStatus === 'paid' &&
      (enr.enrollmentStatus === 'active' || enr.enrollmentStatus === 'completed')
    ) {
      const purchase = await db.getCoursePurchase(enr.purchaseId);
      if (
        purchase &&
        purchase.paymentStatus === 'paid' &&
        (purchase.enrollmentStatus === 'active' || purchase.enrollmentStatus === 'completed')
      ) {
        validActiveEnrollments.push(enr);
      }
    }
  }

  if (validActiveEnrollments.length === 0) {
    return {
      ok: false,
      status: 403,
      code: 'NO_ACTIVE_ENROLLMENT',
      error: STUDENT_GATE_PROMPT_MESSAGE,
    };
  }

  return { ok: true, student, activeEnrollments: validActiveEnrollments };
}

function setStudentAuthCookie(req: Request, res: Response, token: string): void {
  res.cookie('student_token', token, {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function applySetupSecurityHeaders(res: Response): void {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

/**
 * GET /api/student/session
 * Non-throwing session probe for navbar/homepage UI (returns authenticated: false for visitors).
 */
router.get('/session', async (req: Request, res: Response) => {
  try {
    const rawToken = extractStudentTokenFromRequest(req);
    if (!rawToken) {
      res.json({ authenticated: false, student: null });
      return;
    }

    const decoded = verifyStudentToken(rawToken);
    if (!decoded) {
      res.json({ authenticated: false, student: null });
      return;
    }

    req.studentUser = decoded;
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.json({ authenticated: false, student: null });
      return;
    }

    res.json({
      authenticated: true,
      student: toPublicSafeStudent(resolved.student),
    });
  } catch {
    res.json({ authenticated: false, student: null });
  }
});

/**
 * GET /api/student/me
 * Strictly protected current-student endpoint (returns 401/403 unless active paid student).
 */
router.get('/me', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
      return;
    }

    res.json({
      authenticated: true,
      student: toPublicSafeStudent(resolved.student),
      enrolledCourseCount: resolved.activeEnrollments.length,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Student Me Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'স্টুডেন্ট তথ্য যাচাই করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/student/login
 * Rate-limited student authentication. Requires verified active enrollment.
 */
router.post('/login', async (req: Request, res: Response) => {
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const rateLimit = checkRateLimit(`student-login-${clientIp}`, 10, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({
      success: false,
      error: 'অতিরিক্ত লগইন চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পরে চেষ্টা করুন।',
      code: 'LOGIN_RATE_LIMIT',
    });
    return;
  }

  try {
    const emailCheck = validateEmail(req.body?.email || '');
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!emailCheck.isValid || !password) {
      res.status(400).json({
        success: false,
        error: 'সঠিক ইমেইল এবং পাসওয়ার্ড প্রদান করা আবশ্যক।',
        code: 'MISSING_CREDENTIALS',
      });
      return;
    }

    const student = await db.getStudentByEmail(emailCheck.normalized);
    if (!student || !verifyScryptPassword(password, student.passwordSalt, student.passwordDigest)) {
      res.status(401).json({
        success: false,
        error: 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।',
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    if (student.status !== 'active') {
      res.status(403).json({
        success: false,
        error: 'আপনার স্টুডেন্ট অ্যাকাউন্ট সাময়িকভাবে স্থগিত রয়েছে। সহায়তার জন্য যোগাযোগ করুন।',
        code: 'ACCOUNT_SUSPENDED',
      });
      return;
    }

    const rawDeviceId =
      typeof req.body?.deviceId === 'string'
        ? req.body.deviceId
        : typeof req.headers['x-device-id'] === 'string'
          ? req.headers['x-device-id']
          : '';
    let validDeviceId: string | undefined;
    if (rawDeviceId.trim()) {
      const devCheck = validateDeviceId(rawDeviceId);
      if (!devCheck.isValid) {
        res.status(400).json({
          success: false,
          error: devCheck.error || 'অকার্যকর ডিভাইস আইডি ফরম্যাট।',
          code: 'INVALID_DEVICE_ID',
        });
        return;
      }
      validDeviceId = devCheck.normalized;
    }

    if (student.boundDeviceId) {
      const lockedId = student.boundDeviceId.trim().toUpperCase();
      if (!validDeviceId || validDeviceId !== lockedId) {
        res.status(403).json({
          success: false,
          error:
            'এই অ্যাকাউন্টটি আপনার পূর্ববর্তী নিবন্ধিত ডিভাইসের (Device ID) সাথে লক করা আছে। একটি অ্যাকাউন্ট একই সাথে দুইটি ডিভাইসে লগইন করা যাবে না। ডিভাইস পরিবর্তন করতে অ্যাডমিনের সাথে যোগাযোগ করুন।',
          code: 'DEVICE_MISMATCH',
        });
        return;
      }
    }

    req.studentUser = {
      studentId: student.id,
      email: student.email,
      role: 'student',
      deviceId: validDeviceId || student.boundDeviceId || undefined,
    };
    const verified = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!verified.ok) {
      res.status(403).json({
        success: false,
        error: verified.error,
        code: verified.code,
      });
      return;
    }

    let resolvedDeviceId = student.boundDeviceId || validDeviceId || undefined;
    if (!student.boundDeviceId && validDeviceId) {
      const boundStudent = await db.bindStudentDeviceIfUnset(student.id, validDeviceId);
      if (boundStudent?.boundDeviceId) {
        resolvedDeviceId = boundStudent.boundDeviceId;
      }
    }

    const token = signStudentToken(student.id, student.email, resolvedDeviceId);
    setStudentAuthCookie(req, res, token);

    res.json({
      success: true,
      token,
      student: toPublicSafeStudent(student),
      deviceBound: Boolean(resolvedDeviceId),
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Student Login Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'লগইন সম্পন্ন করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/student/logout
 */
router.post('/logout', (req: Request, res: Response) => {
  res.clearCookie('student_token', {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    path: '/',
  });
  res.json({ success: true });
});

/**
 * Shared handler for GET & POST /api/student/setup-context.
 * Reads HttpOnly student_setup_token cookie first; if a legacy token is supplied via
 * POST body (or GET query compatibility), validates it and upgrades it to the HttpOnly cookie.
 */
async function handleSetupContext(req: Request, res: Response): Promise<void> {
  applySetupSecurityHeaders(res);
  try {
    const cookieTokenInfo = extractSetupTokenFromCookie(req);
    const bodyToken =
      typeof req.body?.token === 'string'
        ? req.body.token.trim()
        : typeof req.body?.setup_token === 'string'
          ? req.body.setup_token.trim()
          : '';
    const queryToken =
      typeof req.query.token === 'string'
        ? req.query.token.trim()
        : typeof req.query.setup_token === 'string'
          ? req.query.setup_token.trim()
          : '';

    const tranIdQuery = typeof req.query.tran_id === 'string' ? req.query.tran_id.trim() : '';
    const tranIdBody = typeof req.body?.tranId === 'string' ? req.body.tranId.trim() : '';
    const requestedTranId = tranIdBody || tranIdQuery;

    // Prefer HttpOnly purpose-bound setup cookie unless an explicit fallback token is supplied cleanly
    let rawToken = cookieTokenInfo.rawToken || bodyToken || queryToken;
    let boundTranId = cookieTokenInfo.rawToken ? cookieTokenInfo.tranId : requestedTranId;

    if (
      cookieTokenInfo.rawToken &&
      cookieTokenInfo.tranId &&
      requestedTranId &&
      cookieTokenInfo.tranId !== requestedTranId
    ) {
      res.json({
        valid: false,
        alreadyHasAccount: false,
        reason: 'TRAN_ID_MISMATCH',
        error: 'সেটআপ সেশনটি এই লেনদেনের সাথে মেলে না।',
      });
      return;
    }

    const rawClaimDeviceId =
      typeof req.body?.deviceId === 'string'
        ? req.body.deviceId.trim()
        : typeof req.headers['x-device-id'] === 'string'
          ? req.headers['x-device-id'].trim()
          : '';

    let justClaimedManual = false;
    if (!rawToken && req.method === 'POST' && requestedTranId && rawClaimDeviceId) {
      const devCheck = validateDeviceId(rawClaimDeviceId);
      if (!devCheck.isValid) {
        res.json({
          valid: false,
          alreadyHasAccount: false,
          reason: 'INVALID_DEVICE_ID',
          error: devCheck.error || 'অকার্যকর ডিভাইস আইডি।',
        });
        return;
      }
      try {
        const claimed = await db.claimManualBkashSetupToken({
          tranId: requestedTranId,
          deviceId: devCheck.normalized,
        });
        rawToken = claimed.rawToken;
        boundTranId = claimed.tranId;
        justClaimedManual = true;
        setStudentSetupCookie(req, res, claimed.rawToken, claimed.tranId);
      } catch (claimErr) {
        if (claimErr instanceof ConflictError) {
          const ord = await db.getOrder(requestedTranId).catch(() => null);
          const alreadyExists = Boolean(
            ord && ord.status === 'paid' && (await db.hasExistingStudentAccountByEmail(ord.customerEmail))
          );
          res.json({
            valid: false,
            alreadyHasAccount: alreadyExists,
            reason: alreadyExists ? 'ACCOUNT_ALREADY_EXISTS' : 'MANUAL_CLAIM_DENIED',
            error: claimErr.message,
          });
          return;
        }
        throw claimErr;
      }
    }

    const context = await db.getSetupContext({
      rawToken: rawToken || undefined,
      tranId: boundTranId || undefined,
    });

    // Upgrade valid compatibility token into short-lived HttpOnly cookie so URL/memory copies are no longer needed
    const resolvedUpgradeTranId = context.tranId || requestedTranId;
    if (context.valid && !cookieTokenInfo.rawToken && !justClaimedManual && rawToken && resolvedUpgradeTranId) {
      setStudentSetupCookie(req, res, rawToken, resolvedUpgradeTranId);
    } else if (
      !context.valid &&
      cookieTokenInfo.rawToken &&
      (context.reason === 'TOKEN_ALREADY_USED' ||
        context.reason === 'TOKEN_EXPIRED' ||
        context.reason === 'ACCOUNT_ALREADY_EXISTS')
    ) {
      clearStudentSetupCookie(req, res);
    }

    res.json(context);
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ valid: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Student Setup Context Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ valid: false, error: 'সেটআপ তথ্য যাচাই করতে সমস্যা হয়েছে।' });
  }
}

router.get('/setup-context', handleSetupContext);
router.post('/setup-context', handleSetupContext);

/**
 * POST /api/student/setup-account
 * Creates a post-payment student account ONLY with a valid single-use non-expired setup token
 * bound to a verified paid course purchase (via HttpOnly setup cookie primary or body fallback).
 */
router.post('/setup-account', async (req: Request, res: Response) => {
  applySetupSecurityHeaders(res);
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const rateLimit = checkRateLimit(`student-setup-${clientIp}`, 12, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({
      success: false,
      error: 'অতিরিক্ত অনুরোধ করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।',
      code: 'RATE_LIMIT_EXCEEDED',
    });
    return;
  }

  try {
    const cookieTokenInfo = extractSetupTokenFromCookie(req);
    const bodyToken =
      typeof req.body?.token === 'string'
        ? req.body.token.trim()
        : typeof req.body?.setup_token === 'string'
          ? req.body.setup_token.trim()
          : '';
    const rawToken = cookieTokenInfo.rawToken || bodyToken;

    if (!rawToken) {
      res.status(403).json({
        success: false,
        error: STUDENT_GATE_PROMPT_MESSAGE,
        code: 'SETUP_TOKEN_REQUIRED',
      });
      return;
    }

    const passwordVal = validateStudentPassword(req.body?.password);
    if (!passwordVal.isValid) {
      res.status(400).json({
        success: false,
        error: passwordVal.error || 'অকার্যকর পাসওয়ার্ড।',
        code: 'INVALID_PASSWORD',
      });
      return;
    }

    let optionalFullName: string | undefined;
    if (typeof req.body?.fullName === 'string' && req.body.fullName.trim()) {
      const nameCheck = validateCustomerName(req.body.fullName);
      if (!nameCheck.isValid) {
        res.status(400).json({
          success: false,
          error: nameCheck.error || 'সঠিক নাম লিখুন।',
          code: 'INVALID_NAME',
        });
        return;
      }
      optionalFullName = nameCheck.sanitized;
    }

    const rawDeviceId =
      typeof req.body?.deviceId === 'string'
        ? req.body.deviceId
        : typeof req.headers['x-device-id'] === 'string'
          ? req.headers['x-device-id']
          : '';
    let validDeviceId: string | undefined;
    if (rawDeviceId.trim()) {
      const devCheck = validateDeviceId(rawDeviceId);
      if (!devCheck.isValid) {
        res.status(400).json({
          success: false,
          error: devCheck.error || 'অকার্যকর ডিভাইস আইডি ফরম্যাট।',
          code: 'INVALID_DEVICE_ID',
        });
        return;
      }
      validDeviceId = devCheck.normalized;
    }

    const { salt, digest } = hashPasswordWithNewSalt(passwordVal.value);
    const { student, courseId } = await db.consumeSetupTokenAndCreateStudent({
      rawToken,
      passwordSalt: salt,
      passwordDigest: digest,
      fullName: optionalFullName,
      expectedTranId: cookieTokenInfo.tranId,
      deviceId: validDeviceId,
    });

    clearStudentSetupCookie(req, res);
    const sessionToken = signStudentToken(
      student.id,
      student.email,
      student.boundDeviceId || validDeviceId || undefined
    );
    setStudentAuthCookie(req, res, sessionToken);

    void dispatchSupportBoxCourseWebhook({
      event: 'student.created',
      student: {
        email: student.email,
        fullName: student.fullName,
        studentId: student.id,
      },
      course: {
        courseId,
      },
      enrollmentStatus: 'active',
    });

    res.status(201).json({
      success: true,
      token: sessionToken,
      student: toPublicSafeStudent(student),
      courseId,
      deviceBound: Boolean(student.boundDeviceId),
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      clearStudentSetupCookie(req, res);
      res.status(403).json({
        success: false,
        error: err.message,
        code: 'SETUP_TOKEN_REJECTED',
      });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Student Setup Account Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'অ্যাকাউন্ট তৈরি করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/student/courses
 * Lists authenticated student's unlocked enrolled courses (with latest published lesson indicator, NO video URLs)
 * and unpurchased courses marked strictly locked: true with ONLY public catalog info.
 */
router.get('/courses', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
      return;
    }

    const publicCourses = await db.listPublicCourses();
    const unlockedCourses: Array<{
      id: string;
      slug: string;
      title: string;
      shortDescription: string;
      imageUrl: string;
      category: string;
      currency: 'BDT';
      sortOrder: number;
      enrollmentStatus: string;
      unlocked: true;
      publishedLessonCount: number;
      latestLessonTitle: string | null;
      latestLessonPublishedAt: string | null;
      hasNewLesson: boolean;
      publishedResourceCount: number;
      publishedResources: StudentCourseResourceItem[];
    }> = [];
    const lockedCourses: Array<ReturnType<typeof toLockedCourseSummary>> = [];

    for (const course of publicCourses) {
      const access = await verifyStudentCourseAccess(resolved.student, course);
      if (access.unlocked && access.enrollment) {
        const [publishedLessons, publishedResources] = await Promise.all([
          db.listPublishedCourseLessons(course.id),
          db.listPublishedCourseResources(course.id),
        ]);
        const publishedLessonIds = new Set(publishedLessons.map((l) => l.id));
        let latestLesson = null;
        let latestMs = -1;
        for (const l of publishedLessons) {
          const ts = l.publishedAt || l.updatedAt || l.createdAt;
          const ms = Date.parse(ts);
          if (Number.isFinite(ms) && ms > latestMs) {
            latestMs = ms;
            latestLesson = l;
          }
        }
        const latestPublishedAt = latestLesson ? latestLesson.publishedAt || latestLesson.updatedAt : null;

        const safeResources = publishedResources
          .filter((r) => !r.lessonId || publishedLessonIds.has(r.lessonId))
          .map((r) => toStudentSafeResource(r, course.id))
          .filter((r) => r.hasStoredFile || Boolean(r.externalUrl));

        unlockedCourses.push({
          id: course.id,
          slug: course.slug,
          title: course.title,
          shortDescription: course.shortDescription,
          imageUrl: course.imageUrl,
          category: course.category,
          currency: course.currency,
          sortOrder: Number.isFinite(course.sortOrder) ? course.sortOrder : 999999,
          enrollmentStatus: access.enrollment.enrollmentStatus,
          unlocked: true,
          publishedLessonCount: publishedLessons.length,
          latestLessonTitle: latestLesson ? latestLesson.title : null,
          latestLessonPublishedAt: latestPublishedAt,
          hasNewLesson: isLessonRecent(latestPublishedAt),
          publishedResourceCount: safeResources.length,
          publishedResources: safeResources,
        });
      } else {
        lockedCourses.push(toLockedCourseSummary(course));
      }
    }

    unlockedCourses.sort((a, b) => {
      const newDiff = (b.hasNewLesson ? 1 : 0) - (a.hasNewLesson ? 1 : 0);
      if (newDiff !== 0) return newDiff;
      const orderDiff = (a.sortOrder ?? 999999) - (b.sortOrder ?? 999999);
      if (orderDiff !== 0) return orderDiff;
      const titleDiff = a.title.localeCompare(b.title, 'bn', { sensitivity: 'base', numeric: true });
      if (titleDiff !== 0) return titleDiff;
      return a.id.localeCompare(b.id);
    });

    let supportBoxUrl: string | null = null;
    if (unlockedCourses.length > 0) {
      const supportBox = await db.getSupportBoxSettings();
      if (supportBox?.url) {
        const check = validateExternalSupportBoxUrl(supportBox.url);
        if (check.isValid && check.value) {
          supportBoxUrl = check.value;
        }
      }
    }

    res.json({
      student: toPublicSafeStudent(resolved.student),
      unlockedCourses,
      lockedCourses,
      supportBoxUrl,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Student Courses Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'স্টুডেন্ট কোর্স তালিকা লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/student/updates
 * Returns published lesson updates STRICTLY for courses unlocked by this authenticated student.
 * Never exposes video URLs/IDs or unpurchased course data.
 */
router.get('/updates', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ error: resolved.error, code: resolved.code, updates: [] });
      return;
    }

    const publicCourses = await db.listPublicCourses();
    const updates: StudentCourseUpdate[] = [];

    for (const course of publicCourses) {
      const access = await verifyStudentCourseAccess(resolved.student, course);
      if (!access.unlocked) continue;

      const publishedLessons = await db.listPublishedCourseLessons(course.id);
      if (publishedLessons.length === 0) continue;

      let latest = publishedLessons[0];
      let latestMs = Date.parse(latest.publishedAt || latest.updatedAt || latest.createdAt) || 0;
      for (const lesson of publishedLessons) {
        const ms = Date.parse(lesson.publishedAt || lesson.updatedAt || lesson.createdAt) || 0;
        if (ms > latestMs) {
          latestMs = ms;
          latest = lesson;
        }
      }

      const publishedAt = latest.publishedAt || latest.updatedAt || latest.createdAt;
      updates.push({
        courseId: course.id,
        courseSlug: course.slug,
        courseTitle: course.title,
        lessonId: latest.id,
        lessonTitle: latest.title,
        publishedAt,
        isNew: isLessonRecent(publishedAt),
      });
    }

    updates.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    res.json({ updates });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code, updates: [] });
      return;
    }
    console.error('[Student Updates Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্স আপডেট লোড করতে সমস্যা হয়েছে।', updates: [] });
  }
});

/**
 * GET /api/student/courses/:courseId
 * Verifies all 8 checks. Returns safe locked status (403) without lesson/video data when locked.
 */
router.get('/courses/:courseId', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ unlocked: false, error: resolved.error, code: resolved.code });
      return;
    }

    const course = await db.getCourseByIdOrSlug(req.params.courseId);
    if (!course) {
      res.status(404).json({
        unlocked: false,
        error: 'কোর্সটি খুঁজে পাওয়া যায়নি।',
        code: 'COURSE_NOT_FOUND',
      });
      return;
    }

    const access = await verifyStudentCourseAccess(resolved.student, course);
    if (!access.unlocked) {
      res.status(403).json({
        unlocked: false,
        code: 'COURSE_LOCKED',
        error: STUDENT_COURSE_LOCKED_MESSAGE,
        course: toLockedCourseSummary(course),
      });
      return;
    }

    const publishedLessons = await db.listPublishedCourseLessons(course.id);
    res.json({
      unlocked: true,
      enrollmentStatus: access.enrollment?.enrollmentStatus || 'active',
      publishedLessonCount: publishedLessons.length,
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        shortDescription: course.shortDescription,
        fullDescription: course.fullDescription,
        imageUrl: course.imageUrl,
        category: course.category,
        features: course.features,
        currency: course.currency,
      },
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ unlocked: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Student Course Detail Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ unlocked: false, error: 'কোর্সের তথ্য লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/student/courses/:courseId/lessons
 * Enforces ALL 8 access verification checks strictly.
 * Returns ONLY published non-archived lessons sorted by sortOrder with sanitized embed URLs.
 */
router.get('/courses/:courseId/lessons', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({
        unlocked: false,
        error: resolved.error,
        code: resolved.code,
        lessons: [],
      });
      return;
    }

    const course = await db.getCourseByIdOrSlug(req.params.courseId);
    if (!course) {
      res.status(404).json({
        unlocked: false,
        error: 'কোর্সটি খুঁজে পাওয়া যায়নি।',
        code: 'COURSE_NOT_FOUND',
        lessons: [],
      });
      return;
    }

    const access = await verifyStudentCourseAccess(resolved.student, course);
    if (!access.unlocked) {
      res.status(403).json({
        unlocked: false,
        code: 'COURSE_LOCKED',
        error: STUDENT_COURSE_LOCKED_MESSAGE,
        course: toLockedCourseSummary(course),
        lessons: [],
      });
      return;
    }

    const publishedLessons = await db.listPublishedCourseLessons(course.id);
    const playbackLessons: StudentLessonPlaybackItem[] = [];

    for (const lesson of publishedLessons) {
      const embedResult = buildSafeEmbedInfo(lesson.videoProvider, lesson.videoUrl);
      if (!embedResult.ok || !embedResult.info) {
        continue;
      }

      playbackLessons.push({
        id: lesson.id,
        courseId: course.id,
        title: lesson.title,
        description: lesson.description,
        videoProvider: embedResult.info.provider,
        embedUrl: embedResult.info.embedUrl,
        playbackKind: embedResult.info.kind,
        ...(embedResult.info.externalUrl ? { fallbackUrl: embedResult.info.externalUrl } : {}),
        ...(typeof embedResult.info.supportsEmbed === 'boolean'
          ? { supportsEmbed: embedResult.info.supportsEmbed }
          : {}),
        sortOrder: lesson.sortOrder,
        publishedAt: lesson.publishedAt || lesson.updatedAt || null,
      });
    }

    res.json({
      unlocked: true,
      enrollmentStatus: access.enrollment?.enrollmentStatus || 'active',
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        category: course.category,
        shortDescription: course.shortDescription,
        imageUrl: course.imageUrl,
      },
      lessons: playbackLessons,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ unlocked: false, error: err.message, code: err.code, lessons: [] });
      return;
    }
    console.error('[Student Lessons Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ unlocked: false, error: 'লেসন লোড করতে সমস্যা হয়েছে।', lessons: [] });
  }
});

// ============================================================================
// PROTECTED STUDENT COURSE RESOURCES & DOWNLOADS
// ============================================================================

function toStudentSafeResource(resource: CourseResource, canonicalCourseId: string): StudentCourseResourceItem {
  const hasStoredFile = Boolean(resource.storagePath);
  let safeExternalUrl = '';
  if (!hasStoredFile && resource.externalUrl) {
    const extCheck = validateExternalResourceUrl(
      resource.externalUrl,
      config.resources.allowedExternalHosts
    );
    if (extCheck.isValid && extCheck.value) {
      safeExternalUrl = extCheck.value;
    }
  }

  return {
    id: resource.id,
    courseId: canonicalCourseId,
    lessonId: resource.lessonId || null,
    lessonTitleSnapshot: resource.lessonTitleSnapshot || null,
    sourceKind: hasStoredFile ? 'uploaded_file' : 'external_link',
    hasStoredFile,
    title: resource.title,
    description: resource.description,
    resourceType: resource.resourceType,
    externalUrl: safeExternalUrl,
    originalFileName: resource.originalFileName || '',
    fileSize: resource.fileSize || 0,
    mimeType: resource.mimeType || '',
    fileExtension: resource.fileExtension || '',
    sortOrder: resource.sortOrder,
    publishedAt: resource.publishedAt || null,
    createdAt: resource.createdAt,
    updatedAt: resource.updatedAt,
  };
}

function applyProtectedDownloadSecurityHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

async function verifyResourceLessonAvailability(
  courseId: string,
  resource: CourseResource,
  requestedLessonId?: string
): Promise<boolean> {
  if (requestedLessonId && resource.lessonId !== requestedLessonId) {
    return false;
  }
  if (!resource.lessonId) return true;
  const lesson = await db.getCourseLessonById(resource.lessonId);
  return Boolean(lesson && lesson.courseId === courseId && !lesson.isArchived && lesson.isPublished);
}

/**
 * GET /api/student/courses/:courseId/resources
 * Lists ONLY published, non-archived resources for an enrolled paid student.
 * Supports both private stored files and verified Google Drive links.
 */
router.get('/courses/:courseId/resources', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({
        unlocked: false,
        error: resolved.error,
        code: resolved.code,
        resources: [],
      });
      return;
    }

    const course = await db.getCourseByIdOrSlug(req.params.courseId);
    if (!course) {
      res.status(404).json({
        unlocked: false,
        error: 'কোর্সটি খুঁজে পাওয়া যায়নি।',
        code: 'COURSE_NOT_FOUND',
        resources: [],
      });
      return;
    }

    const access = await verifyStudentCourseAccess(resolved.student, course);
    if (!access.unlocked) {
      res.status(403).json({
        unlocked: false,
        code: 'COURSE_LOCKED',
        error: STUDENT_COURSE_LOCKED_MESSAGE,
        course: toLockedCourseSummary(course),
        resources: [],
      });
      return;
    }

    const [publishedResources, publishedLessons] = await Promise.all([
      db.listPublishedCourseResources(course.id),
      db.listPublishedCourseLessons(course.id),
    ]);
    const publishedLessonIds = new Set(publishedLessons.map((l) => l.id));
    const filterLessonId =
      typeof req.query.lessonId === 'string' && req.query.lessonId.trim()
        ? req.query.lessonId.trim()
        : '';

    const safeResources = publishedResources
      .filter((r) => !r.lessonId || publishedLessonIds.has(r.lessonId))
      .filter((r) => (!filterLessonId ? true : r.lessonId === filterLessonId))
      .map((r) => toStudentSafeResource(r, course.id))
      .filter((r) => r.hasStoredFile || Boolean(r.externalUrl));

    res.json({
      unlocked: true,
      enrollmentStatus: access.enrollment?.enrollmentStatus || 'active',
      resources: safeResources,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ unlocked: false, error: err.message, code: err.code, resources: [] });
      return;
    }
    console.error('[Student Resources List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ unlocked: false, error: 'কোর্স রিসোর্স লোড করতে সমস্যা হয়েছে।', resources: [] });
  }
});

/**
 * GET /api/student/courses/:courseId/resources/:resourceId
 * Returns safe metadata for a single published, non-archived course resource.
 */
router.get('/courses/:courseId/resources/:resourceId', requireStudentAuth, async (req: Request, res: Response) => {
  try {
    const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
    if (!resolved.ok) {
      res.status(resolved.status).json({ unlocked: false, error: resolved.error, code: resolved.code });
      return;
    }

    const course = await db.getCourseByIdOrSlug(req.params.courseId);
    if (!course) {
      res.status(404).json({ unlocked: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const access = await verifyStudentCourseAccess(resolved.student, course);
    if (!access.unlocked) {
      res.status(403).json({
        unlocked: false,
        code: 'COURSE_LOCKED',
        error: STUDENT_COURSE_LOCKED_MESSAGE,
      });
      return;
    }

    const resource = await db.getCourseResourceById(req.params.resourceId);
    if (
      !resource ||
      resource.courseId !== course.id ||
      resource.isArchived ||
      !resource.isPublished ||
      !(await verifyResourceLessonAvailability(course.id, resource))
    ) {
      res.status(404).json({
        error: 'অনুরোধকৃত রিসোর্সটি খুঁজে পাওয়া যায়নি অথবা বর্তমানে উপলব্ধ নয়।',
        code: 'RESOURCE_NOT_FOUND',
      });
      return;
    }

    const safeResource = toStudentSafeResource(resource, course.id);
    if (!safeResource.hasStoredFile && !safeResource.externalUrl) {
      res.status(404).json({
        error: 'রিসোর্সটির বৈধ ফাইল বা Google Drive লিংক পাওয়া যায়নি।',
        code: 'RESOURCE_UNAVAILABLE',
      });
      return;
    }

    res.json({
      unlocked: true,
      resource: safeResource,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ unlocked: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Student Resource Detail Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ unlocked: false, error: 'রিসোর্স তথ্য লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/student/courses/:courseId/resources/:resourceId/download
 * Verifies student auth, course/enrollment ownership, publish/archive state, and optional lesson association.
 * Records immutable `resource_downloaded` audit event, sets private/no-store/nosniff headers,
 * and issues a short-lived signed download URL for private files or validated external Drive link.
 */
router.get(
  '/courses/:courseId/resources/:resourceId/download',
  requireStudentAuth,
  async (req: Request, res: Response) => {
    try {
      const resolved = await resolveAuthenticatedStudentWithActiveCourse(req);
      if (!resolved.ok) {
        res.status(resolved.status).json({ unlocked: false, error: resolved.error, code: resolved.code });
        return;
      }

      const course = await db.getCourseByIdOrSlug(req.params.courseId);
      if (!course) {
        res.status(404).json({ unlocked: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
        return;
      }

      const access = await verifyStudentCourseAccess(resolved.student, course);
      if (!access.unlocked) {
        res.status(403).json({
          unlocked: false,
          code: 'COURSE_LOCKED',
          error: STUDENT_COURSE_LOCKED_MESSAGE,
        });
        return;
      }

      const requestedLessonId =
        typeof req.query.lessonId === 'string' && req.query.lessonId.trim()
          ? req.query.lessonId.trim()
          : undefined;

      const resource = await db.getCourseResourceById(req.params.resourceId);
      if (
        !resource ||
        resource.courseId !== course.id ||
        resource.isArchived ||
        !resource.isPublished ||
        !(await verifyResourceLessonAvailability(course.id, resource, requestedLessonId))
      ) {
        res.status(404).json({
          error: 'অনুরোধকৃত রিসোর্সটি খুঁজে পাওয়া যায়নি অথবা ডাউনলোডের জন্য উপলব্ধ নয়।',
          code: 'RESOURCE_NOT_FOUND',
        });
        return;
      }

      const wantsJson =
        String(req.query.mode || '').toLowerCase() === 'authorize' ||
        String(req.headers.accept || '').includes('application/json');

      applyProtectedDownloadSecurityHeaders(res);

      if (resource.storagePath) {
        const signed = await resourceStorage.createShortLivedDownloadUrl({
          storagePath: resource.storagePath,
          originalFileName: resource.originalFileName || resource.safeFileName || 'resource',
          mimeType: resource.mimeType || 'application/octet-stream',
          resourceId: resource.id,
          courseId: course.id,
          studentId: resolved.student.id,
          expiresSeconds: 60,
        });

        await db.recordCourseResourceAuditEvent({
          resourceId: resource.id,
          courseId: course.id,
          action: 'resource_downloaded',
          actorType: 'student',
          actorId: resolved.student.id,
          metadata: {
            resourceType: resource.resourceType,
            accessMode: 'signed_download',
            storageMode: signed.mode,
            lessonId: resource.lessonId || null,
            fileExtension: resource.fileExtension || null,
            fileSize: resource.fileSize || 0,
          },
        });

        if (wantsJson) {
          res.json({
            success: true,
            accessType: 'signed_download',
            downloadUrl: signed.downloadUrl,
            expiresAt: signed.expiresAt,
            expiresInSeconds: signed.expiresInSeconds,
            fileName: resource.originalFileName || resource.safeFileName,
            fileSize: resource.fileSize || 0,
            mimeType: resource.mimeType || 'application/octet-stream',
            title: resource.title,
            resourceType: resource.resourceType,
          });
          return;
        }

        res.redirect(302, signed.downloadUrl);
        return;
      }

      const extCheck = validateExternalResourceUrl(
        resource.externalUrl,
        config.resources.allowedExternalHosts
      );
      if (!extCheck.isValid || !extCheck.value) {
        res.status(404).json({
          error: 'রিসোর্স ফাইল বা লিংকটি বর্তমানে বৈধ নয় বা অকার্যকর।',
          code: 'INVALID_EXTERNAL_RESOURCE_URL',
        });
        return;
      }

      await db.recordCourseResourceAuditEvent({
        resourceId: resource.id,
        courseId: course.id,
        action: 'resource_downloaded',
        actorType: 'student',
        actorId: resolved.student.id,
        metadata: {
          resourceType: resource.resourceType,
          accessMode: 'external_link',
          lessonId: resource.lessonId || null,
          fileExtension: resource.fileExtension || null,
          fileSize: resource.fileSize || 0,
        },
      });

      if (wantsJson) {
        res.json({
          success: true,
          accessType: 'external_link',
          externalUrl: extCheck.value,
          downloadUrl: extCheck.value,
          title: resource.title,
          resourceType: resource.resourceType,
        });
        return;
      }

      res.redirect(302, extCheck.value);
    } catch (err) {
      if (err instanceof StorageConfigurationError || err instanceof DatabaseConfigurationError) {
        res.status(503).json({ unlocked: false, error: err.message, code: err.code });
        return;
      }
      console.error('[Student Resource Download Error]', err instanceof Error ? err.message : 'Unknown error');
      res.status(500).json({ unlocked: false, error: 'রিসোর্স ডাউনলোড লোড করতে সমস্যা হয়েছে।' });
    }
  }
);

/**
 * GET /api/student/downloads/:ticket
 * Serves private resource object for a short-lived HMAC download ticket after re-verifying
 * student status, paid course enrollment, and publish/archive rules.
 */
router.get('/downloads/:ticket', async (req: Request, res: Response) => {
  applyProtectedDownloadSecurityHeaders(res);
  try {
    const ticketCheck = verifyStudentDownloadTicket(req.params.ticket);
    if (!ticketCheck.valid || !ticketCheck.payload) {
      if (ticketCheck.expired) {
        res.status(410).json({
          success: false,
          code: 'DOWNLOAD_TICKET_EXPIRED',
          error: 'ডাউনলোড লিংকটির মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে পুনরায় ডাউনলোড বাটনে ক্লিক করুন।',
        });
        return;
      }
      res.status(403).json({
        success: false,
        code: 'INVALID_DOWNLOAD_TICKET',
        error: 'অকার্যকর ডাউনলোড টিকিট।',
      });
      return;
    }

    const { payload } = ticketCheck;
    const student = await db.getStudentById(payload.studentId);
    if (!student || student.status !== 'active') {
      res.status(403).json({
        success: false,
        code: 'STUDENT_UNAVAILABLE',
        error: 'শিক্ষার্থীর অ্যাকাউন্টটি সক্রিয় নয়।',
      });
      return;
    }

    const course = await db.getCourseByIdOrSlug(payload.courseId);
    if (!course) {
      res.status(404).json({ success: false, code: 'COURSE_NOT_FOUND', error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const access = await verifyStudentCourseAccess(student, course);
    if (!access.unlocked) {
      res.status(403).json({
        success: false,
        code: 'COURSE_LOCKED',
        error: STUDENT_COURSE_LOCKED_MESSAGE,
      });
      return;
    }

    const resource = await db.getCourseResourceById(payload.resourceId);
    if (
      !resource ||
      resource.courseId !== course.id ||
      resource.isArchived ||
      !resource.isPublished ||
      !resource.storagePath ||
      !(await verifyResourceLessonAvailability(course.id, resource))
    ) {
      res.status(404).json({
        success: false,
        code: 'RESOURCE_NOT_FOUND',
        error: 'রিসোর্স ফাইলটি খুঁজে পাওয়া যায়নি বা বর্তমানে উপলব্ধ নয়।',
      });
      return;
    }

    const obj = await resourceStorage.readObjectBuffer(resource.storagePath);
    if (!obj) {
      res.status(404).json({
        success: false,
        code: 'RESOURCE_OBJECT_MISSING',
        error: 'রিসোর্স ফাইলটি স্টোরেজে পাওয়া যায়নি।',
      });
      return;
    }

    const { asciiFallback, encodedUtf8 } = sanitizeContentDispositionFileName(
      resource.originalFileName || payload.originalFileName || 'resource'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`
    );
    res.setHeader('Content-Type', resource.mimeType || obj.contentType || 'application/octet-stream');
    res.setHeader('Content-Length', String(obj.buffer.length));
    res.send(obj.buffer);
  } catch (err) {
    if (err instanceof StorageConfigurationError || err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Student Signed Ticket Download Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ফাইল ডাউনলোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * Temporary Read-Only Student Dashboard UI Demo Mode (/api/student/demo/*)
 * - Strictly gated on server by isDemoStudentModeAllowed(config)
 * - Never writes or queries database records, never signs tokens/cookies,
 *   and never returns real student data, paid lessons, video URLs, or Drive links.
 */
const DEMO_DASHBOARD_BANNER = 'DEMO — নমুনা তথ্য; কোনো payment বা real course access নেই';
const DEMO_CONTENT_NOTICE = 'Demo mode—বাস্তব content দেখানো হচ্ছে না';

function buildStaticDemoDashboardPayload() {
  return {
    enabled: true as const,
    demoMode: true as const,
    bannerText: DEMO_DASHBOARD_BANNER,
    previewNoticeText: DEMO_CONTENT_NOTICE,
    student: {
      id: 'demo-student-preview',
      emailMasked: 'd***o@demo.local',
      fullName: 'নমুনা শিক্ষার্থী (Demo User)',
      status: 'demo',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    unlockedCourses: [
      {
        id: 'demo-course-1',
        slug: 'digital-marketing',
        title: 'Digital Marketing ও Automation Mastery (নমুনা কোর্স)',
        shortDescription:
          'কোর্স কার্ড, প্রগ্রেস বার, রিসোর্স তালিকা এবং ক্লাস লেআউট দেখার জন্য এটি একটি সম্পূর্ণ নমুনা কোর্স।',
        imageUrl: '',
        category: 'Digital Marketing',
        locked: false as const,
        progressPercent: 65,
        publishedLessonCount: 3,
        latestLessonTitle: 'ক্লাস ৩: অডিয়েন্স টার্গেটিং নমুনা লেআউট',
        hasNewLesson: true,
        demoLessons: [
          { id: 'demo-lesson-1', title: 'ক্লাস ১: পরিচিতি ও প্ল্যাটফর্ম ওভারভিউ (নমুনা)', duration: '১২:০০', completed: true },
          { id: 'demo-lesson-2', title: 'ক্লাস ২: ক্যাম্পেইন স্ট্রাকচার গাইড (নমুনা)', duration: '১৮:৩০', completed: true },
          { id: 'demo-lesson-3', title: 'ক্লাস ৩: অডিয়েন্স টার্গেটিং নমুনা লেআউট', duration: '১৫:৪৫', completed: false },
        ],
        demoResources: [
          {
            id: 'demo-res-1',
            title: 'নমুনা ক্যাম্পেইন চেকলিস্ট PDF',
            description: 'শুধুমাত্র UI প্রদর্শনের জন্য নমুনা রিসোর্স কার্ড।',
            resourceType: 'pdf',
          },
          {
            id: 'demo-res-2',
            title: 'Automation ওয়ার্কফ্লো টেমপ্লেট (নমুনা)',
            description: 'ক্লিক করলে আসল ফাইল নয়, কেবল ডেমো নোটিশ দেখাবে।',
            resourceType: 'script',
          },
        ],
      },
      {
        id: 'demo-course-2',
        slug: 'graphics-design',
        title: 'USA-Targeted T-Shirt ও Graphics Design (নমুনা কোর্স)',
        shortDescription:
          'ডিজাইন লেআউট ও স্টুডেন্ট ড্যাশবোর্ড গ্রিড পরীক্ষা করার জন্য দ্বিতীয় নমুনা কোর্স।',
        imageUrl: '',
        category: 'Graphics Design',
        locked: false as const,
        progressPercent: 30,
        publishedLessonCount: 2,
        latestLessonTitle: 'ক্লাস ২: টাইপোগ্রাফি নমুনা মডিউল',
        hasNewLesson: false,
        demoLessons: [
          { id: 'demo-lesson-4', title: 'ক্লাস ১: নিশ রিসার্চ পরিচিতি (নমুনা)', duration: '১৪:২০', completed: true },
          { id: 'demo-lesson-5', title: 'ক্লাস ২: টাইপোগ্রাফি নমুনা মডিউল', duration: '২০:১০', completed: false },
        ],
        demoResources: [
          {
            id: 'demo-res-3',
            title: 'নমুনা কালার প্যালেট গাইড',
            description: 'UI লেআউট যাচাইয়ের জন্য নমুনা রিসোর্স আইটেম।',
            resourceType: 'document',
          },
        ],
      },
    ],
    lockedCourses: [
      {
        id: 'demo-course-3',
        slug: 'content-creation',
        title: 'Content Creation ও Video Editing (নমুনা লকড কোর্স)',
        shortDescription: 'ড্যাশবোর্ডে লক করা কোর্স কার্ডের ডিজাইন দেখার জন্য নমুনা আইটেম।',
        imageUrl: '',
        category: 'Content Creation',
        price: 1500,
        currency: 'BDT',
        locked: true as const,
      },
    ],
  };
}

/**
 * GET /api/student/demo/status
 * Public capability check returning ONLY { enabled: boolean } (zero PII, zero tokens, zero demo data).
 */
router.get('/demo/status', (_req: Request, res: Response) => {
  applySetupSecurityHeaders(res);
  res.json({
    enabled: isDemoStudentModeAllowed(config),
  });
});

/**
 * GET /api/student/demo
 * Returns strictly static, fake UI preview data ONLY when isDemoStudentModeAllowed(config) is true.
 * Returns 403 in production, Netlify, live mode, or whenever DEMO_STUDENT_MODE !== 'true'.
 */
router.get('/demo', (_req: Request, res: Response) => {
  applySetupSecurityHeaders(res);
  if (!isDemoStudentModeAllowed(config)) {
    res.status(403).json({
      enabled: false,
      code: 'DEMO_MODE_DISABLED',
      error: 'Student Dashboard Demo Mode বর্তমানে নিষ্ক্রিয় রয়েছে।',
    });
    return;
  }
  res.json(buildStaticDemoDashboardPayload());
});

function extractVerificationApiKeyFromRequest(req: Request): string {
  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  const headerCandidates = [
    req.headers['x-api-key'],
    req.headers['x-student-verification-key'],
    req.headers['x-verification-secret'],
    req.headers['x-verification-token'],
  ];
  for (const val of headerCandidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

/**
 * Server-to-Server External Student Verification API
 * GET /api/student/verify-external?email=...
 * POST /api/student/verify-external { email, courseId? }
 * Alias mounted at /api/integration/verify-student
 */
export async function handleExternalStudentVerification(req: Request, res: Response): Promise<void> {
  applySetupSecurityHeaders(res);
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';
  const rateLimit = checkRateLimit(`student-verify-ext-${clientIp}`, 60, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({
      success: false,
      verified: false,
      code: 'RATE_LIMIT_EXCEEDED',
      error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পরে চেষ্টা করুন।',
    });
    return;
  }

  // Block secrets in query parameters to prevent accidental URL/log exposure
  if (
    req.query &&
    (typeof req.query.apiKey === 'string' ||
      typeof req.query.key === 'string' ||
      typeof req.query.secret === 'string' ||
      typeof req.query.token === 'string')
  ) {
    res.status(401).json({
      success: false,
      verified: false,
      code: 'QUERY_KEY_FORBIDDEN',
      error: 'নিরাপত্তার কারণে API Key অবশ্যই Request Header-এ পাঠাতে হবে।',
    });
    return;
  }

  try {
    const candidateKey = extractVerificationApiKeyFromRequest(req);
    const keyCheck = await db.verifySupportBoxVerificationKey(candidateKey);
    if (!keyCheck.configured) {
      res.status(503).json({
        success: false,
        verified: false,
        code: 'VERIFICATION_KEY_NOT_CONFIGURED',
        error: 'Student Verification API Key এখনো সার্ভার বা অ্যাডমিন প্যানেলে সেট করা হয়নি।',
      });
      return;
    }
    if (!keyCheck.valid) {
      res.status(401).json({
        success: false,
        verified: false,
        code: 'INVALID_VERIFICATION_API_KEY',
        error: 'অবৈধ বা অনুপস্থিত Verification API Key।',
      });
      return;
    }

    const rawEmail =
      req.method === 'GET'
        ? req.query.email
        : req.body && typeof req.body === 'object'
          ? (req.body as { email?: unknown }).email
          : undefined;
    const rawCourseId =
      req.method === 'GET'
        ? req.query.courseId
        : req.body && typeof req.body === 'object'
          ? (req.body as { courseId?: unknown }).courseId
          : undefined;

    if (typeof rawEmail !== 'string' || !validateEmail(rawEmail.trim())) {
      res.status(400).json({
        success: false,
        verified: false,
        code: 'INVALID_EMAIL',
        error: 'যাচাইয়ের জন্য একটি বৈধ শিক্ষার্থীর ইমেইল প্রদান করুন।',
      });
      return;
    }

    const normalizedEmail = normalizeStudentEmail(rawEmail);
    const verifiedAt = new Date().toISOString();
    const student = await db.getStudentByEmail(normalizedEmail);

    if (!student) {
      res.json({
        success: true,
        verified: false,
        enrolled: false,
        active: false,
        reason: 'STUDENT_NOT_FOUND',
        enrolledCourseCount: 0,
        courses: [],
        verifiedAt,
      });
      return;
    }

    if (student.status !== 'active') {
      res.json({
        success: true,
        verified: false,
        enrolled: false,
        active: false,
        reason: 'STUDENT_SUSPENDED',
        student: {
          id: student.id,
          email: student.email,
          fullName: student.fullName,
          status: student.status,
        },
        enrolledCourseCount: 0,
        courses: [],
        verifiedAt,
      });
      return;
    }

    const publicCourses = await db.listPublicCourses();
    const activeCourses: Array<{
      courseId: string;
      slug: string;
      title: string;
      category: string;
      enrollmentStatus: string;
      enrolledAt: string;
    }> = [];

    for (const course of publicCourses) {
      const access = await verifyStudentCourseAccess(student, course);
      if (access.unlocked && access.enrollment) {
        activeCourses.push({
          courseId: course.id,
          slug: course.slug,
          title: course.title,
          category: course.category,
          enrollmentStatus: access.enrollment.enrollmentStatus,
          enrolledAt: access.enrollment.createdAt,
        });
      }
    }

    const requestedCourseFilter =
      typeof rawCourseId === 'string' && rawCourseId.trim() ? rawCourseId.trim() : '';
    const requestedCourseUnlocked = requestedCourseFilter
      ? activeCourses.some(
          (c) =>
            c.courseId === requestedCourseFilter ||
            c.slug.toLowerCase() === requestedCourseFilter.toLowerCase()
        )
      : undefined;

    const isVerified =
      activeCourses.length > 0 &&
      (requestedCourseFilter ? Boolean(requestedCourseUnlocked) : true);

    res.json({
      success: true,
      verified: isVerified,
      enrolled: activeCourses.length > 0,
      active: isVerified,
      reason: isVerified
        ? 'VERIFIED_ACTIVE_STUDENT'
        : requestedCourseFilter && activeCourses.length > 0
          ? 'REQUESTED_COURSE_NOT_ENROLLED'
          : 'NO_ACTIVE_COURSE_ENROLLMENT',
      student: {
        id: student.id,
        email: student.email,
        fullName: student.fullName,
        status: student.status,
      },
      enrolledCourseCount: activeCourses.length,
      ...(requestedCourseFilter ? { requestedCourseUnlocked } : {}),
      courses: activeCourses,
      verifiedAt,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({
        success: false,
        verified: false,
        error: err.message,
        code: err.code,
      });
      return;
    }
    console.error('[External Student Verify Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({
      success: false,
      verified: false,
      error: 'শিক্ষার্থী যাচাই করতে সার্ভার ত্রুটি হয়েছে।',
    });
  }
}

router.get('/verify-external', handleExternalStudentVerification);
router.post('/verify-external', handleExternalStudentVerification);

export default router;
