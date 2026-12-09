/**
 * Protected Admin API Routes
 * Haidar Bhai 1 Digital Network
 */

import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { db, DatabaseConfigurationError, ConflictError, ShortPaymentError } from '../db.js';
import { config, getSanitizedConfigStatus } from '../config.js';
import {
  requireAdminAuth,
  signAdminToken,
  verifyAdminLoginWithOverride,
  generateSixDigitOtp,
  hashAdminOtp,
  hashPasswordWithNewSalt,
  shouldUseSecureCookie,
} from '../auth.js';
import { otpDeliveryService } from '../otpDelivery.js';
import {
  dispatchSupportBoxCourseWebhook,
  sendSignedSupportBoxPayload,
} from '../supportBoxWebhook.js';
import {
  checkRateLimit,
  validateCourseInput,
  validateCourseLessonInput,
  validateEnrollmentStatus,
  validateExternalSupportBoxUrl,
  validateHeroBannerImageUrl,
  validateHeroDisplayMode,
  validateEmail,
  validateAdminNewPassword,
  maskEmailAddress,
  validateBkashSettingsInput,
  resolveAuthoritativeCoursePrice,
  parseMultipleBkashSmsMessages,
} from '../validation.js';
import { parseHeroYouTubeUrl } from '../videoEmbed.js';
import {
  validateCourseResourceMetadataInput,
  validateExternalCourseResourceInput,
  validateExternalResourceUrl,
  validateFileAgainstPolicy,
  validateUploadedFileMagicBytes,
  generateSafeStorageFileName,
  buildResourceStoragePath,
} from '../resourceValidation.js';
import {
  resourceStorage,
  assertStorageReady,
  StorageConfigurationError,
} from '../storage.js';
import {
  PaymentStatus,
  PaymentEvent,
  PurchasePaymentStatus,
  EnrollmentStatus,
  CourseResource,
  ResourceUploadSession,
} from '../types.js';

const router = Router();

/**
 * POST /api/admin/login
 * Rate-limited admin login
 */
router.post('/login', async (req: Request, res: Response) => {
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const rateLimit = checkRateLimit(`login-${clientIp}`, 8, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({
      error: 'অতিরিক্ত লগইন চেষ্টা। দয়া করে কিছুক্ষণ অপেক্ষা করুন।',
      code: 'LOGIN_RATE_LIMIT',
    });
    return;
  }

  if (!config.admin.isConfigured) {
    res.status(503).json({
      error:
        config.admin.jwtSecretError ||
        'অ্যাডমিন অথেনটিকেশন কনফিগার করা হয়নি। সার্ভারে ADMIN_EMAIL, ADMIN_PASSWORD এবং ADMIN_JWT_SECRET সেট করুন।',
      code: 'ADMIN_AUTH_NOT_CONFIGURED',
    });
    return;
  }

  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({
      error: 'ইমেইল এবং পাসওয়ার্ড প্রদান করা আবশ্যক',
      code: 'MISSING_CREDENTIALS',
    });
    return;
  }

  try {
    const credentialOverride = await db.getAdminCredentialOverride();
    if (verifyAdminLoginWithOverride(email, password, credentialOverride)) {
      const token = signAdminToken(config.admin.email);
      res.cookie('admin_token', token, {
        httpOnly: true,
        secure: shouldUseSecureCookie(req),
        sameSite: 'lax',
        path: '/',
      });
      res.json({
        success: true,
        token,
        admin: {
          email: config.admin.email,
          fullName: 'Admin',
          role: 'admin',
        },
      });
      return;
    }

    res.status(401).json({
      error: 'ভুল ইমেইল বা পাসওয়ার্ড',
      code: 'INVALID_CREDENTIALS',
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Login Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'লগইন যাচাই করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/password-reset/status
 * Public boolean readiness summary (never exposes email or SMTP secrets)
 */
router.get('/password-reset/status', (_req: Request, res: Response) => {
  const emailReady = Boolean(config.admin.isEmailConfigured && otpDeliveryService.isEmailReady());
  res.json({
    success: true,
    isRecoveryConfigured: Boolean(config.admin.isJwtSecretConfigured && emailReady),
    emailReady,
  });
});

/**
 * POST /api/admin/password-reset/request-otp
 * Verifies admin email and sends a 6-digit OTP via Gmail/SMTP.
 */
router.post('/password-reset/request-otp', async (req: Request, res: Response) => {
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const ipRateLimit = checkRateLimit(`admin-reset-req-${clientIp}`, 5, 15 * 60 * 1000);
  if (!ipRateLimit.allowed) {
    res.status(429).json({
      success: false,
      error: 'অতিরিক্ত OTP অনুরোধ করা হয়েছে। অনুগ্রহ করে ১৫ মিনিট পর আবার চেষ্টা করুন।',
      code: 'RESET_RATE_LIMIT',
    });
    return;
  }

  const emailReady = Boolean(config.admin.isEmailConfigured && otpDeliveryService.isEmailReady());

  if (!config.admin.isJwtSecretConfigured || !emailReady) {
    const missingItems: string[] = [];
    if (!config.admin.isEmailConfigured) missingItems.push('ADMIN_EMAIL');
    if (!config.admin.isJwtSecretConfigured) missingItems.push('ADMIN_JWT_SECRET');
    if (!otpDeliveryService.isEmailReady()) missingItems.push('SMTP_HOST / SMTP_USER / SMTP_PASS');

    res.status(503).json({
      success: false,
      error: `ইমেইল OTP রিসেট সিস্টেম সম্পূর্ণ কনফিগার করা হয়নি। অনুগ্রহ করে সার্ভারে সেট করুন: ${missingItems.join(', ')}`,
      code: 'ADMIN_RECOVERY_NOT_CONFIGURED',
    });
    return;
  }

  const { email } = req.body || {};
  const emailValidation = validateEmail(typeof email === 'string' ? email : '');

  if (!emailValidation.isValid) {
    res.status(400).json({
      success: false,
      error: emailValidation.error || 'সঠিক অ্যাডমিন ইমেইল ঠিকানা প্রদান করুন।',
      code: 'INVALID_RECOVERY_INPUT',
    });
    return;
  }

  const expectedEmailHash = crypto
    .createHash('sha256')
    .update(config.admin.email.trim().toLowerCase())
    .digest();
  const candidateEmailHash = crypto
    .createHash('sha256')
    .update(emailValidation.normalized)
    .digest();

  const emailMatches = crypto.timingSafeEqual(expectedEmailHash, candidateEmailHash);

  if (!emailMatches) {
    res.status(401).json({
      success: false,
      error: 'প্রদত্ত ইমেইল ঠিকানাটি অ্যাডমিন অ্যাকাউন্টের সাথে মেলেনি।',
      code: 'RECOVERY_IDENTITY_MISMATCH',
    });
    return;
  }

  const cooldownCheck = checkRateLimit(`admin-reset-cooldown-${config.admin.email}`, 3, 60 * 1000);
  if (!cooldownCheck.allowed) {
    res.status(429).json({
      success: false,
      error: 'অনুগ্রহ করে নতুন OTP পাঠানোর আগে ৬০ সেকেন্ড অপেক্ষা করুন।',
      code: 'OTP_COOLDOWN_ACTIVE',
    });
    return;
  }

  const challengeId = `APR-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
  const salt = crypto.randomBytes(16).toString('hex');
  const emailOtp = generateSixDigitOtp();
  const now = new Date();
  const expiresMinutes = 10;
  const expiresAt = new Date(now.getTime() + expiresMinutes * 60 * 1000).toISOString();

  try {
    await db.createAdminPasswordResetChallenge({
      challengeId,
      email: config.admin.email,
      salt,
      emailOtpHash: hashAdminOtp(emailOtp, salt, 'email'),
      attempts: 0,
      maxAttempts: 5,
      expiresAt,
      consumedAt: null,
      createdAt: now.toISOString(),
      requestedIp: clientIp,
    });

    const emailResult = await otpDeliveryService.sendAdminEmailOtp({
      toEmail: config.admin.email,
      otp: emailOtp,
      expiresInMinutes: expiresMinutes,
    });

    if (!emailResult.success) {
      await db.invalidateAdminPasswordResetChallenge(challengeId);
      res.status(502).json({
        success: false,
        error: emailResult.error || 'ইমেইলে OTP পাঠাতে সমস্যা হয়েছে।',
        code: 'OTP_DELIVERY_FAILED',
      });
      return;
    }

    res.json({
      success: true,
      challengeId,
      expiresInSeconds: expiresMinutes * 60,
      maskedEmail: maskEmailAddress(config.admin.email),
      message: 'আপনার অ্যাডমিন জিমেইল/ইমেইল ঠিকানায় ৬ ডিজিটের একটি OTP পাঠানো হয়েছে।',
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin OTP Request Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({
      success: false,
      error: 'OTP তৈরি ও পাঠানোর সময় সার্ভার ত্রুটি হয়েছে।',
    });
  }
});

/**
 * POST /api/admin/password-reset/confirm
 * Verifies Email OTP atomically, updates the admin password hash, and sends a confirmation email.
 */
router.post('/password-reset/confirm', async (req: Request, res: Response) => {
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const rateLimit = checkRateLimit(`admin-reset-confirm-${clientIp}`, 10, 15 * 60 * 1000);
  if (!rateLimit.allowed) {
    res.status(429).json({
      success: false,
      error: 'অতিরিক্ত যাচাইয়ের চেষ্টা। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      code: 'RESET_CONFIRM_RATE_LIMIT',
    });
    return;
  }

  if (!config.admin.isEmailConfigured || !config.admin.isJwtSecretConfigured) {
    res.status(503).json({
      success: false,
      error: 'অ্যাডমিন অথেনটিকেশন কনফিগার করা হয়নি।',
      code: 'ADMIN_AUTH_NOT_CONFIGURED',
    });
    return;
  }

  const { challengeId, emailOtp, newPassword, confirmPassword } = req.body || {};
  const cleanChallengeId = typeof challengeId === 'string' ? challengeId.trim() : '';
  const cleanEmailOtp = typeof emailOtp === 'string' ? emailOtp.trim() : '';

  if (!/^APR-[A-F0-9]{24}$/.test(cleanChallengeId)) {
    res.status(400).json({
      success: false,
      error: 'OTP ভেরিফিকেশন সেশন আইডি সঠিক নয়।',
      code: 'INVALID_CHALLENGE_ID',
    });
    return;
  }

  if (!/^\d{6}$/.test(cleanEmailOtp)) {
    res.status(400).json({
      success: false,
      error: 'ইমেইল OTP অবশ্যই ৬ ডিজিটের সংখ্যা হতে হবে।',
      code: 'INVALID_OTP_FORMAT',
    });
    return;
  }

  const passwordValidation = validateAdminNewPassword(newPassword);
  if (!passwordValidation.isValid) {
    res.status(400).json({
      success: false,
      error: passwordValidation.error || 'নতুন পাসওয়ার্ড গ্রহণযোগ্য নয়।',
      code: 'WEAK_NEW_PASSWORD',
    });
    return;
  }

  if (typeof confirmPassword !== 'string' || confirmPassword !== passwordValidation.value) {
    res.status(400).json({
      success: false,
      error: 'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মেলেনি।',
      code: 'PASSWORD_MISMATCH',
    });
    return;
  }

  try {
    const { salt, digest } = hashPasswordWithNewSalt(passwordValidation.value);
    const now = new Date().toISOString();

    const verificationResult = await db.verifyAndConsumeAdminPasswordResetChallenge({
      challengeId: cleanChallengeId,
      computeExpectedEmailOtpHash: (challengeSalt: string) =>
        hashAdminOtp(cleanEmailOtp, challengeSalt, 'email'),
      newOverride: {
        email: config.admin.email,
        passwordSalt: salt,
        passwordDigest: digest,
        envPasswordFingerprint: config.admin.envPasswordFingerprint,
        updatedAt: now,
        updatedBy: 'email_otp_reset',
      },
    });

    if (!verificationResult.ok) {
      const statusCode =
        verificationResult.code === 'INVALID_OTP'
          ? 401
          : verificationResult.code === 'CHALLENGE_NOT_FOUND'
          ? 404
          : 400;
      res.status(statusCode).json({
        success: false,
        error: verificationResult.error,
        code: verificationResult.code,
        attemptsRemaining: verificationResult.attemptsRemaining,
      });
      return;
    }

    // Best-effort security notification in Gmail confirming password change
    await otpDeliveryService.sendAdminPasswordChangedNotification({
      toEmail: config.admin.email,
      changedAtIso: now,
    });

    res.clearCookie('admin_token', {
      httpOnly: true,
      secure: shouldUseSecureCookie(req),
      sameSite: 'lax',
      path: '/',
    });

    res.json({
      success: true,
      message: 'অ্যাডমিন পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin OTP Confirm Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({
      success: false,
      error: 'পাসওয়ার্ড রিসেট সম্পন্ন করতে সমস্যা হয়েছে।',
    });
  }
});

/**
 * GET /api/admin/me
 */
router.get('/me', requireAdminAuth, (req: Request, res: Response) => {
  res.json({
    authenticated: true,
    email: req.adminUser?.email,
  });
});

/**
 * POST /api/admin/logout
 */
router.post('/logout', (req: Request, res: Response) => {
  res.clearCookie('admin_token', {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    path: '/',
  });
  res.json({ success: true });
});

/**
 * GET /api/admin/stats
 */
router.get('/stats', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const stats = await db.getStats();
    res.json(stats);
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Stats Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'পরিসংখ্যান লোড করতে ব্যর্থ হয়েছে' });
  }
});

/**
 * GET /api/admin/payments
 */
router.get('/payments', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const page = parseInt(String(req.query.page || '1'), 10);
    const limit = parseInt(String(req.query.limit || '20'), 10);
    const status = req.query.status ? (String(req.query.status) as PaymentStatus) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;

    const result = await db.listOrders({ page, limit, status, search, startDate, endDate });
    res.json(result);
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Payments List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'পেমেন্ট তালিকা লোড করতে ব্যর্থ হয়েছে' });
  }
});

/**
 * GET /api/admin/payments/:tranId
 */
router.get('/payments/:tranId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const tranId = req.params.tranId;
    const order = await db.getOrder(tranId);

    if (!order) {
      res.status(404).json({ error: 'পেমেন্ট রেকর্ড পাওয়া যায়নি' });
      return;
    }

    let currentCoursePrice: number | null = null;
    if (order.courseId) {
      const liveCourse = await db.getCourseById(order.courseId).catch(() => null);
      if (liveCourse) {
        currentCoursePrice = resolveAuthoritativeCoursePrice(liveCourse);
      }
    }

    res.json({
      ...order,
      ...(currentCoursePrice !== null ? { currentCoursePrice } : {}),
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Payment Detail Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'পেমেন্ট বিবরণ লোড করতে ব্যর্থ হয়েছে' });
  }
});

/**
 * POST /api/admin/payments/:tranId/manual-approve
 * Approves a pending manual bKash payment request after checking TrxID & Device ID,
 * activates course enrollment (or generates 7-day setup token), and binds device lock.
 */
router.post('/payments/:tranId/manual-approve', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const tranId = (req.params.tranId || '').trim();
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : undefined;
    const forceRebindDevice = Boolean(req.body?.forceRebindDevice);

    let receivedAmount: number | undefined;
    const rawReceived = req.body?.receivedAmount;
    if (rawReceived !== undefined && rawReceived !== null && String(rawReceived).trim() !== '') {
      const parsed = typeof rawReceived === 'number' ? rawReceived : Number(String(rawReceived).replace(/,/g, '').trim());
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10000000) {
        res.status(400).json({
          success: false,
          error: 'বিকাশে প্রাপ্ত টাকার পরিমাণ সঠিক সংখ্যায় লিখুন (১ থেকে ১,০০,০০,০০০ টাকা)।',
          code: 'INVALID_RECEIVED_AMOUNT',
        });
        return;
      }
      receivedAmount = Math.round(parsed * 100) / 100;
    }

    const result = await db.approveManualBkashOrder({
      tranId,
      adminEmail: req.adminUser?.email || 'admin',
      note,
      forceRebindDevice,
      receivedAmount,
    });

    if (result.order.status === 'paid' && result.order.courseId) {
      void dispatchSupportBoxCourseWebhook({
        event: 'enrollment.activated',
        student: {
          email: result.order.customerEmail,
          fullName: result.order.customerName,
        },
        course: {
          courseId: result.order.courseId,
          title: result.order.courseTitleSnapshot,
        },
        enrollmentStatus: result.purchase?.enrollmentStatus || 'active',
        tranId: result.order.tranId,
      });
    }

    res.json({
      success: true,
      order: result.order,
      purchase: result.purchase,
      activation: result.activation
        ? {
            requiresAccountSetup: result.activation.requiresAccountSetup,
            hasExistingAccount: result.activation.hasExistingAccount,
          }
        : null,
    });
  } catch (err) {
    if (err instanceof ShortPaymentError) {
      res.status(409).json({
        success: false,
        error: err.message,
        code: 'SHORT_PAYMENT_BLOCKED',
        expectedAmount: err.expectedAmount,
        receivedAmount: err.receivedAmount,
        shortAmount: err.shortAmount,
      });
      return;
    }
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: 'MANUAL_APPROVE_CONFLICT' });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Manual Approve Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ম্যানুয়াল পেমেন্ট অনুমোদন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/payments/:tranId/manual-reject
 * Rejects a pending manual bKash payment request (and flags short payment if underpaid).
 */
router.post('/payments/:tranId/manual-reject', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const tranId = (req.params.tranId || '').trim();
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : undefined;
    const isShortPayment = Boolean(req.body?.isShortPayment);

    let receivedAmount: number | undefined;
    const rawReceived = req.body?.receivedAmount;
    if (rawReceived !== undefined && rawReceived !== null && String(rawReceived).trim() !== '') {
      const parsed = typeof rawReceived === 'number' ? rawReceived : Number(String(rawReceived).replace(/,/g, '').trim());
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10000000) {
        res.status(400).json({
          success: false,
          error: 'প্রাপ্ত টাকার পরিমাণ সঠিক নয়।',
          code: 'INVALID_RECEIVED_AMOUNT',
        });
        return;
      }
      receivedAmount = Math.round(parsed * 100) / 100;
    }

    const result = await db.rejectManualBkashOrder({
      tranId,
      adminEmail: req.adminUser?.email || 'admin',
      reason,
      receivedAmount,
      isShortPayment,
    });

    res.json({
      success: true,
      order: result.order,
      purchase: result.purchase,
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message, code: 'MANUAL_REJECT_CONFLICT' });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Manual Reject Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ম্যানুয়াল পেমেন্ট বাতিল করতে ব্যর্থ হয়েছে।' });
  }
});

// ============================================================================
// PROTECTED ADMIN COURSE MANAGEMENT (/api/admin/courses)
// ============================================================================

/**
 * GET /api/admin/courses
 */
router.get('/courses', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const rawFilter = String(req.query.filter || 'all');
    const filter =
      rawFilter === 'published' || rawFilter === 'unpublished' || rawFilter === 'archived'
        ? rawFilter
        : 'all';
    const search = req.query.search ? String(req.query.search) : undefined;

    const courses = await db.listAdminCourses({ filter, search });
    res.json({ courses });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Courses List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্স তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses
 */
router.post('/courses', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const val = validateCourseInput(req.body || {});
    if (!val.isValid || !val.data) {
      res.status(400).json({
        success: false,
        errors: val.errors,
        error: Object.values(val.errors)[0] || 'কোর্সের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const created = await db.createCourse(val.data);
    res.status(201).json({ success: true, course: created });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Course Create Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'নতুন কোর্স তৈরি করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/courses/:id
 */
router.get('/courses/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }
    res.json({ course });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Course Detail Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্স তথ্য লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PUT /api/admin/courses/:id
 */
router.put('/courses/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseByIdOrSlug(req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const val = validateCourseInput(req.body || {});
    if (!val.isValid || !val.data) {
      res.status(400).json({
        success: false,
        errors: val.errors,
        error: Object.values(val.errors)[0] || 'কোর্সের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const updated = await db.updateCourse(existing.id, val.data);
    res.json({ success: true, course: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Course Update Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কোর্স আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PATCH /api/admin/courses/:id/publish
 */
router.patch('/courses/:id/publish', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseByIdOrSlug(req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const nextPublished = Boolean(req.body?.isPublished);
    const updated = await db.setCoursePublishState(existing.id, nextPublished);
    res.json({ success: true, course: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Course Publish Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কোর্স পাবলিশ স্ট্যাটাস পরিবর্তন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/archive
 */
router.post('/courses/:id/archive', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseByIdOrSlug(req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const archived = await db.archiveCourse(existing.id);
    res.json({ success: true, course: archived });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Course Archive Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কোর্স আর্কাইভ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/restore
 */
router.post('/courses/:id/restore', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseByIdOrSlug(req.params.id);
    if (!existing) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const restored = await db.restoreCourse(existing.id);
    res.json({ success: true, course: restored });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Course Restore Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কোর্স রিস্টোর করতে ব্যর্থ হয়েছে।' });
  }
});

// ============================================================================
// PROTECTED ADMIN COURSE LESSON MANAGEMENT (/api/admin/courses/:id/lessons & /api/admin/lessons/:lessonId)
// ============================================================================

/**
 * GET /api/admin/courses/:id/lessons
 * Default returns ONLY active (non-archived) lessons sorted by sortOrder.
 * Pass ?filter=archived to fetch archived lessons for restoration.
 */
router.get('/courses/:id/lessons', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const archivedOnly = req.query.filter === 'archived';
    const lessons = await db.listCourseLessons(course.id, { archivedOnly });
    res.json({
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        category: course.category,
      },
      lessons,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lessons List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'লেসন তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/courses/:id/lessons/audit
 */
router.get('/courses/:id/lessons/audit', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const events = await db.listCourseLessonAuditEvents(course.id);
    res.json({ events });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Audit List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'অ্যাডমিন অডিট লগ লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/lessons
 */
router.post('/courses/:id/lessons', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({
        success: false,
        error: 'অনুরোধকৃত কোর্সটি খুঁজে পাওয়া যায়নি।',
        code: 'COURSE_NOT_FOUND',
      });
      return;
    }

    if (
      req.body &&
      typeof req.body.courseId === 'string' &&
      req.body.courseId.trim() &&
      req.body.courseId.trim() !== course.id &&
      req.body.courseId.trim() !== course.slug
    ) {
      res.status(400).json({
        success: false,
        errors: { courseId: 'প্রদত্ত কোর্স আইডি নির্বাচিত কোর্সের সাথে মিলছে না।' },
        error: 'প্রদত্ত কোর্স আইডি নির্বাচিত কোর্সের সাথে মিলছে না।',
        code: 'COURSE_ID_MISMATCH',
      });
      return;
    }

    const val = validateCourseLessonInput({
      ...(req.body || {}),
      courseId: course.id,
    });

    if (!val.isValid || !val.data) {
      res.status(400).json({
        success: false,
        errors: val.errors,
        error: Object.values(val.errors)[0] || 'লেসনের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const created = await db.createCourseLesson(val.data, actorEmail);
    res.status(201).json({ success: true, lesson: created });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Create Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'নতুন লেসন তৈরি করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PUT /api/admin/courses/:id/lessons/reorder
 */
router.put('/courses/:id/lessons/reorder', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({
        success: false,
        error: 'কোর্সটি খুঁজে পাওয়া যায়নি।',
        code: 'COURSE_NOT_FOUND',
      });
      return;
    }

    const rawIds = req.body?.orderedLessonIds ?? req.body?.lessonIds;
    if (!Array.isArray(rawIds) || rawIds.some((id) => typeof id !== 'string' || !id.trim())) {
      res.status(400).json({
        success: false,
        error: 'পুনঃক্রম করার জন্য বৈধ লেসন আইডি তালিকা প্রদান করুন।',
        code: 'INVALID_REORDER_PAYLOAD',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const reordered = await db.reorderCourseLessons(
      course.id,
      rawIds.map((id) => id.trim()),
      actorEmail
    );
    res.json({ success: true, lessons: reordered });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Reorder Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'লেসন ক্রম পরিবর্তন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PUT /api/admin/lessons/:lessonId
 */
router.put('/lessons/:lessonId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseLessonById(req.params.lessonId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'লেসনটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    if (
      req.body &&
      typeof req.body.courseId === 'string' &&
      req.body.courseId.trim() &&
      req.body.courseId.trim() !== existing.courseId
    ) {
      res.status(400).json({
        success: false,
        errors: { courseId: 'লেসনের কোর্স আইডি পরিবর্তন অনুমোদিত নয়।' },
        error: 'লেসনের কোর্স আইডি পরিবর্তন অনুমোদিত নয়।',
        code: 'INVALID_COURSE_ID',
      });
      return;
    }

    const course = await db.getCourseById(existing.courseId);
    if (!course) {
      res.status(404).json({ success: false, error: 'সংশ্লিষ্ট কোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const val = validateCourseLessonInput({
      ...(req.body || {}),
      courseId: existing.courseId,
      isArchived:
        req.body && 'isArchived' in req.body ? req.body.isArchived : existing.isArchived,
    });

    if (!val.isValid || !val.data) {
      res.status(400).json({
        success: false,
        errors: val.errors,
        error: Object.values(val.errors)[0] || 'লেসনের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const updated = await db.updateCourseLesson(existing.id, val.data, actorEmail);
    res.json({ success: true, lesson: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Update Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'লেসন আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PATCH /api/admin/lessons/:lessonId/publish
 */
router.patch('/lessons/:lessonId/publish', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseLessonById(req.params.lessonId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'লেসনটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const nextPublished = Boolean(req.body?.isPublished);
    const actorEmail = req.adminUser?.email || 'admin';
    const updated = await db.setCourseLessonPublishState(existing.id, nextPublished, actorEmail);
    res.json({ success: true, lesson: updated });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Publish Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'লেসন পাবলিশ স্ট্যাটাস পরিবর্তন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/lessons/:lessonId/archive
 */
router.post('/lessons/:lessonId/archive', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseLessonById(req.params.lessonId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'লেসনটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const archived = await db.archiveCourseLesson(existing.id, actorEmail);
    res.json({ success: true, lesson: archived });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Archive Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'লেসন আর্কাইভ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/lessons/:lessonId/restore
 */
router.post('/lessons/:lessonId/restore', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseLessonById(req.params.lessonId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'লেসনটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const restored = await db.restoreCourseLesson(existing.id, actorEmail);
    res.json({ success: true, lesson: restored });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Lesson Restore Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'লেসন রিস্টোর করতে ব্যর্থ হয়েছে।' });
  }
});

// ============================================================================
// PROTECTED ADMIN PURCHASE & ENROLLMENT MANAGEMENT (/api/admin/purchases)
// ============================================================================

/**
 * GET /api/admin/purchases/stats
 */
router.get('/purchases/stats', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const stats = await db.getCoursePurchaseStats();
    res.json(stats);
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Purchase Stats Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্স ক্রয় পরিসংখ্যান লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/purchases
 */
router.get('/purchases', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const page = parseInt(String(req.query.page || '1'), 10);
    const limit = parseInt(String(req.query.limit || '15'), 10);
    const courseId = req.query.courseId ? String(req.query.courseId) : undefined;
    const paymentStatus = req.query.paymentStatus
      ? (String(req.query.paymentStatus) as PurchasePaymentStatus)
      : undefined;
    const enrollmentStatus = req.query.enrollmentStatus
      ? (String(req.query.enrollmentStatus) as EnrollmentStatus)
      : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;

    const result = await db.listCoursePurchases({
      page,
      limit,
      courseId,
      paymentStatus,
      enrollmentStatus,
      search,
      startDate,
      endDate,
    });
    res.json(result);
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Purchases List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'কোর্স ক্রয় তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/purchases/:purchaseId
 */
router.get('/purchases/:purchaseId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const purchase = await db.getCoursePurchase(req.params.purchaseId);
    if (!purchase) {
      res.status(404).json({ error: 'কোর্স ক্রয় রেকর্ড পাওয়া যায়নি।' });
      return;
    }
    const deviceLock = await db.getPurchaseDeviceLockInfo(purchase);
    res.json({
      ...purchase,
      deviceLock,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Purchase Detail Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'ক্রয় বিস্তারিত লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PATCH /api/admin/purchases/:purchaseId/enrollment
 * Allows admin ONLY to update enrollmentStatus (`not_enrolled` | `active` | `suspended` | `completed`).
 * Strictly prohibits manually setting paymentStatus to paid without gateway verification.
 */
router.patch('/purchases/:purchaseId/enrollment', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (req.body && ('paymentStatus' in req.body || 'verifiedAmount' in req.body)) {
      res.status(400).json({
        success: false,
        error: 'পেমেন্ট স্ট্যাটাস বা পরিমাণ অ্যাডমিন থেকে ম্যানুয়ালি পরিবর্তন করা যাবে না। শুধুমাত্র এনরোলমেন্ট স্ট্যাটাস আপডেট করা অনুমোদিত।',
        code: 'MANUAL_PAYMENT_OVERRIDE_FORBIDDEN',
      });
      return;
    }

    const nextStatus = req.body?.enrollmentStatus;
    if (!validateEnrollmentStatus(nextStatus)) {
      res.status(400).json({
        success: false,
        error: 'অকার্যকর এনরোলমেন্ট স্ট্যাটাস (অনুমোদিত: not_enrolled, active, suspended, completed)।',
        code: 'INVALID_ENROLLMENT_STATUS',
      });
      return;
    }

    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : undefined;
    const existing = await db.getCoursePurchase(req.params.purchaseId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'কোর্স ক্রয় রেকর্ড পাওয়া যায়নি।' });
      return;
    }

    if (nextStatus === 'active' && existing.paymentStatus !== 'paid') {
      res.status(400).json({
        success: false,
        error: 'পেমেন্ট ভেরিফাইড (Paid) না হওয়া পর্যন্ত এনরোলমেন্ট অ্যাক্টিভ করা যাবে না।',
        code: 'PAYMENT_NOT_VERIFIED',
      });
      return;
    }

    const updated = await db.updateCoursePurchaseEnrollment(
      req.params.purchaseId,
      nextStatus,
      req.adminUser?.email || 'admin',
      note
    );

    if (updated) {
      void dispatchSupportBoxCourseWebhook({
        event: 'enrollment.updated',
        student: {
          email: updated.customerEmail,
          fullName: updated.customerName,
        },
        course: {
          courseId: updated.courseId,
          title: updated.courseTitleSnapshot,
        },
        enrollmentStatus: updated.enrollmentStatus,
        tranId: updated.tranId,
      });
    }

    res.json({ success: true, purchase: updated });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Enrollment Update Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'এনরোলমেন্ট স্ট্যাটাস আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/purchases/:purchaseId/reset-device
 * Unbinds the student's boundDeviceId so they can log in from a new device (and invalidates old device sessions).
 */
router.post('/purchases/:purchaseId/reset-device', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : undefined;
    const result = await db.resetStudentDeviceLockByPurchase(
      req.params.purchaseId,
      req.adminUser?.email || 'admin',
      note
    );

    if (!result) {
      res.status(404).json({ success: false, error: 'কোর্স ক্রয় রেকর্ড পাওয়া যায়নি।' });
      return;
    }

    res.json({
      success: true,
      purchase: result.purchase,
      deviceLock: result.deviceLock,
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Device Reset Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ডিভাইস লক রিসেট করতে ব্যর্থ হয়েছে।' });
  }
});

// ============================================================================
// PROTECTED ADMIN COURSE RESOURCE MANAGEMENT
// (/api/admin/courses/:id/resources & /api/admin/resources/:resourceId)
// ============================================================================

function toAdminSafeResource(resource: CourseResource) {
  const hasStoredFile = Boolean(resource.storagePath);
  const sourceKind = resource.sourceKind || (hasStoredFile ? 'uploaded_file' : 'external_link');
  return {
    id: resource.id,
    courseId: resource.courseId,
    lessonId: resource.lessonId || null,
    lessonTitleSnapshot: resource.lessonTitleSnapshot || null,
    sourceKind,
    hasStoredFile,
    title: resource.title,
    description: resource.description,
    resourceType: resource.resourceType,
    externalUrl: resource.externalUrl || '',
    originalFileName: resource.originalFileName || '',
    safeFileName: resource.safeFileName || '',
    fileSize: resource.fileSize || 0,
    mimeType: resource.mimeType || '',
    fileExtension: resource.fileExtension || '',
    sortOrder: resource.sortOrder,
    isPublished: resource.isPublished,
    isArchived: resource.isArchived,
    isFreePreview: resource.isFreePreview,
    publishedAt: resource.publishedAt || null,
    createdAt: resource.createdAt,
    updatedAt: resource.updatedAt,
    createdBy: resource.createdBy,
    updatedBy: resource.updatedBy,
  };
}

async function resolveValidCourseLesson(
  courseId: string,
  rawLessonId: unknown
): Promise<{
  ok: boolean;
  lessonId: string | null;
  lessonTitleSnapshot: string | null;
  error?: string;
}> {
  if (rawLessonId === undefined || rawLessonId === null || String(rawLessonId).trim() === '') {
    return { ok: true, lessonId: null, lessonTitleSnapshot: null };
  }
  const trimmed = String(rawLessonId).trim();
  const lesson = await db.getCourseLessonById(trimmed);
  if (!lesson || lesson.courseId !== courseId || lesson.isArchived) {
    return {
      ok: false,
      lessonId: null,
      lessonTitleSnapshot: null,
      error: 'নির্বাচিত লেসনটি এই কোর্সের অধীনে বৈধ বা সক্রিয় নয়।',
    };
  }
  return {
    ok: true,
    lessonId: lesson.id,
    lessonTitleSnapshot: lesson.title,
  };
}

function generateUploadTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return { rawToken, tokenHash };
}

function hashRawUploadToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

async function readRawRequestBuffer(req: Request, maxAllowedBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxAllowedBytes) {
        req.pause();
        fail(new Error('FILE_TOO_LARGE'));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });

    req.on('error', (err) => fail(err));
  });
}

/**
 * GET /api/admin/courses/:id/resources
 */
router.get('/courses/:id/resources', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const filter = String(req.query.filter || '').trim().toLowerCase();
    const [resources, lessons, customNames, activeCustomName] = await Promise.all([
      db.listCourseResources(course.id, {
        archivedOnly: filter === 'archived',
      }),
      db.listCourseLessons(course.id, { archivedOnly: false }),
      db.listAdminResourceCustomNames(),
      db.getCourseResourceActiveCustomName(course.id),
    ]);

    res.json({
      course: {
        id: course.id,
        slug: course.slug,
        title: course.title,
        category: course.category,
      },
      resources: resources.map(toAdminSafeResource),
      lessons: lessons.map((l) => ({
        id: l.id,
        title: l.title,
        sortOrder: l.sortOrder,
        isPublished: l.isPublished,
      })),
      customNames,
      activeCustomName,
      storageStatus: {
        mode: resourceStorage.isCloudStorage() ? 'cloud_storage' : 'dev_memory',
        supportsFileUpload: true,
        supportsExternalLinks: true,
        allowedHosts: config.resources.allowedExternalHosts,
        isReady: resourceStorage.isReady(),
        isCloudStorage: resourceStorage.isCloudStorage(),
      },
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resources List Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'রিসোর্স তালিকা লোড করতে ব্যর্থ হয়েছে।' });
  }
});

function validateCustomResourceSectionName(raw: unknown): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { isValid: false, value: '', error: 'কাস্টম নাম খালি রাখা যাবে না।' };
  }
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return { isValid: false, value: '', error: 'কাস্টম নাম খালি রাখা যাবে না।' };
  }
  if (clean.length > 120) {
    return {
      isValid: false,
      value: '',
      error: 'কাস্টম নাম ১২০ অক্ষরের বেশি হতে পারবে না।',
    };
  }
  if (/[<>]/.test(clean) || /javascript:|<script|<iframe/i.test(clean)) {
    return { isValid: false, value: '', error: 'কাস্টম নামে অবৈধ HTML বা স্ক্রিপ্ট অক্ষর অনুমোদিত নয়।' };
  }
  return { isValid: true, value: clean };
}

/**
 * POST /api/admin/courses/:id/resource-custom-names
 * Creates a new custom display name and sets it as the active display name for the selected resource section.
 */
router.post('/courses/:id/resource-custom-names', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const nameCheck = validateCustomResourceSectionName(req.body?.name);
    if (!nameCheck.isValid) {
      res.status(400).json({
        success: false,
        errors: { name: nameCheck.error || 'বৈধ কাস্টম নাম প্রদান করুন।' },
        error: nameCheck.error || 'বৈধ কাস্টম নাম প্রদান করুন।',
        code: 'INVALID_CUSTOM_NAME',
      });
      return;
    }

    const customName = await db.createAdminResourceCustomName(course.id, nameCheck.value);
    const customNames = await db.listAdminResourceCustomNames();

    res.status(201).json({
      success: true,
      customName,
      customNames,
      activeCustomName: customName,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Custom Name Create Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কাস্টম নাম সংরক্ষণ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PUT /api/admin/resource-custom-names/:customNameId
 * Renames an existing saved custom display name.
 */
router.put('/resource-custom-names/:customNameId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const nameCheck = validateCustomResourceSectionName(req.body?.name);
    if (!nameCheck.isValid) {
      res.status(400).json({
        success: false,
        errors: { name: nameCheck.error || 'বৈধ কাস্টম নাম প্রদান করুন।' },
        error: nameCheck.error || 'বৈধ কাস্টম নাম প্রদান করুন।',
        code: 'INVALID_CUSTOM_NAME',
      });
      return;
    }

    const updated = await db.updateAdminResourceCustomName(req.params.customNameId, nameCheck.value);
    if (!updated) {
      res.status(404).json({ success: false, error: 'কাস্টম নামটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const customNames = await db.listAdminResourceCustomNames();
    res.json({
      success: true,
      customName: updated,
      customNames,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Custom Name Update Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কাস্টম নাম আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PATCH /api/admin/courses/:id/resource-custom-names/select
 * Selects a saved custom display name (or clears to null to display the default course title).
 */
router.patch('/courses/:id/resource-custom-names/select', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const rawId = req.body?.customNameId;
    const customNameId = typeof rawId === 'string' && rawId.trim() ? rawId.trim() : null;
    const activeCustomName = await db.setCourseResourceActiveCustomName(course.id, customNameId);
    const customNames = await db.listAdminResourceCustomNames();

    res.json({
      success: true,
      activeCustomName,
      customNames,
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(404).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Custom Name Select Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কাস্টম নাম নির্বাচন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/courses/:id/resources/audit
 */
router.get('/courses/:id/resources/audit', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const events = await db.listCourseResourceAuditEvents(course.id);
    res.json({ events });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Audit Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'রিসোর্স অডিট লগ লোড করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/resources
 * Creates one or multiple external-link resources scoped strictly to the specified courseId.
 * Supports `{ title, description, resourceType, externalUrl, sortOrder, isPublished }`
 * or `{ resources: [...] }`.
 */
router.post('/courses/:id/resources', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({
        success: false,
        error: 'অনুরোধকৃত কোর্সটি খুঁজে পাওয়া যায়নি।',
        code: 'COURSE_NOT_FOUND',
      });
      return;
    }

    if (
      req.body &&
      typeof req.body.courseId === 'string' &&
      req.body.courseId.trim() &&
      req.body.courseId.trim() !== course.id &&
      req.body.courseId.trim() !== course.slug
    ) {
      res.status(400).json({
        success: false,
        error: 'প্রদত্ত কোর্স আইডি নির্বাচিত কোর্সের সাথে মিলছে না।',
        code: 'COURSE_ID_MISMATCH',
      });
      return;
    }

    const existingActive = await db.listCourseResources(course.id, { archivedOnly: false });
    const baseMaxOrder =
      existingActive.length > 0 ? Math.max(...existingActive.map((r) => r.sortOrder)) : 0;

    const rawItems: Array<Record<string, unknown>> = Array.isArray(req.body?.resources)
      ? req.body.resources
      : [req.body || {}];

    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({
        success: false,
        error: 'একসাথে ১ থেকে ৫০টি পর্যন্ত রিসোর্স যুক্ত করা যাবে।',
        code: 'INVALID_BATCH_COUNT',
      });
      return;
    }

    const allowlist = config.resources.allowedExternalHosts;
    const validatedItems: Array<{
      lessonId: string | null;
      lessonTitleSnapshot: string | null;
      title: string;
      description: string;
      resourceType: CourseResource['resourceType'];
      externalUrl: string;
      sortOrder: number;
      isPublished: boolean;
    }> = [];

    for (let i = 0; i < rawItems.length; i++) {
      const rawItem = rawItems[i];
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({
          success: false,
          error: `রিসোর্স #${i + 1}: অকার্যকর রিসোর্স তথ্য।`,
          code: 'VALIDATION_FAILED',
        });
        return;
      }

      if (
        typeof rawItem.courseId === 'string' &&
        rawItem.courseId.trim() &&
        rawItem.courseId.trim() !== course.id &&
        rawItem.courseId.trim() !== course.slug
      ) {
        res.status(400).json({
          success: false,
          error: `রিসোর্স #${i + 1}: ক্রস-কোর্স আইডি অনুমোদিত নয়।`,
          code: 'COURSE_ID_MISMATCH',
        });
        return;
      }

      const rawItemLessonId =
        'lessonId' in rawItem ? rawItem.lessonId : req.body?.lessonId;
      const lessonCheck = await resolveValidCourseLesson(course.id, rawItemLessonId);
      if (!lessonCheck.ok) {
        res.status(400).json({
          success: false,
          errors: { lessonId: lessonCheck.error || 'অকার্যকর লেসন আইডি।' },
          itemIndex: i,
          error:
            rawItems.length > 1
              ? `রিসোর্স #${i + 1}: ${lessonCheck.error}`
              : lessonCheck.error || 'অকার্যকর লেসন আইডি।',
          code: 'INVALID_LESSON_ID',
        });
        return;
      }

      const fallbackSortOrder = baseMaxOrder + i + 1;
      const itemSort =
        rawItem.sortOrder !== undefined && rawItem.sortOrder !== null && String(rawItem.sortOrder).trim() !== ''
          ? rawItem.sortOrder
          : fallbackSortOrder;

      const val = validateExternalCourseResourceInput(
        {
          courseId: course.id,
          title: rawItem.title,
          description: rawItem.description ?? '',
          resourceType: rawItem.resourceType ?? 'other',
          externalUrl: rawItem.externalUrl,
          sortOrder: itemSort,
          isPublished: 'isPublished' in rawItem ? rawItem.isPublished : true,
          isArchived: false,
        },
        allowlist
      );

      if (!val.isValid || !val.data) {
        const firstErr = Object.values(val.errors)[0] || 'রিসোর্স তথ্য সঠিক নয়।';
        res.status(400).json({
          success: false,
          errors: val.errors,
          itemIndex: i,
          error: rawItems.length > 1 ? `রিসোর্স #${i + 1}: ${firstErr}` : firstErr,
          code: 'VALIDATION_FAILED',
        });
        return;
      }

      validatedItems.push({
        lessonId: lessonCheck.lessonId,
        lessonTitleSnapshot: lessonCheck.lessonTitleSnapshot,
        title: val.data.title,
        description: val.data.description,
        resourceType: val.data.resourceType,
        externalUrl: val.data.externalUrl,
        sortOrder: val.data.sortOrder,
        isPublished: val.data.isPublished,
      });
    }

    const actorEmail = req.adminUser?.email || 'admin';
    if (Array.isArray(req.body?.resources)) {
      const created = await db.createExternalCourseResourcesBatch(course.id, validatedItems, actorEmail);
      res.status(201).json({
        success: true,
        resources: created.map(toAdminSafeResource),
        resource: created[0] ? toAdminSafeResource(created[0]) : null,
      });
      return;
    }

    const createdOne = await db.createExternalCourseResource({
      courseId: course.id,
      ...validatedItems[0],
      actorEmail,
    });
    res.status(201).json({
      success: true,
      resource: toAdminSafeResource(createdOne),
      resources: [toAdminSafeResource(createdOne)],
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Create Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'কোর্স রিসোর্স সংরক্ষণ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/resources/upload-authorize
 * Validates admin auth, course/lesson ownership, metadata, file policy, and issues
 * a short-lived single-use upload session & private upload target.
 */
router.post('/courses/:id/resources/upload-authorize', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    assertStorageReady();
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const lessonCheck = await resolveValidCourseLesson(course.id, req.body?.lessonId);
    if (!lessonCheck.ok) {
      res.status(400).json({
        success: false,
        errors: { lessonId: lessonCheck.error || 'অকার্যকর লেসন আইডি।' },
        error: lessonCheck.error || 'অকার্যকর লেসন আইডি।',
        code: 'INVALID_LESSON_ID',
      });
      return;
    }

    const existingActive = await db.listCourseResources(course.id, { archivedOnly: false });
    const nextOrder =
      existingActive.length > 0 ? Math.max(...existingActive.map((r) => r.sortOrder)) + 1 : 1;

    const metaVal = validateCourseResourceMetadataInput({
      courseId: course.id,
      title: req.body?.title,
      description: req.body?.description ?? '',
      resourceType: req.body?.resourceType ?? 'pdf',
      sortOrder:
        req.body?.sortOrder !== undefined && req.body?.sortOrder !== null && String(req.body?.sortOrder).trim() !== ''
          ? req.body.sortOrder
          : nextOrder,
      isPublished: req.body && 'isPublished' in req.body ? req.body.isPublished : true,
      isArchived: false,
    });

    if (!metaVal.isValid || !metaVal.data) {
      res.status(400).json({
        success: false,
        errors: metaVal.errors,
        error: Object.values(metaVal.errors)[0] || 'রিসোর্সের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const fileVal = validateFileAgainstPolicy({
      fileName: req.body?.fileName,
      mimeType: req.body?.mimeType,
      fileSize: req.body?.fileSize,
      resourceType: metaVal.data.resourceType,
    });

    if (!fileVal.isValid) {
      res.status(400).json({
        success: false,
        errors: { file: fileVal.error || 'অনুমোদিত ফাইল নির্বাচন করুন।' },
        error: fileVal.error || 'অনুমোদিত ফাইল নির্বাচন করুন।',
        code: 'INVALID_FILE_POLICY',
      });
      return;
    }

    const resourceId = `RSC-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const safeFileName = generateSafeStorageFileName(fileVal.safeBaseName, fileVal.extension);
    const storagePath = buildResourceStoragePath(course.id, resourceId, safeFileName);
    const { rawToken, tokenHash } = generateUploadTokenPair();
    const now = new Date().toISOString();

    const uploadTarget = await resourceStorage.createSignedUploadTarget({
      storagePath,
      mimeType: fileVal.canonicalMimeType,
      rawUploadToken: rawToken,
    });

    const session: ResourceUploadSession = {
      sessionId: `UPS-${crypto.randomBytes(6).toString('hex').toUpperCase()}-${Date.now()}`,
      tokenHash,
      mode: 'create',
      courseId: course.id,
      lessonId: lessonCheck.lessonId,
      lessonTitleSnapshot: lessonCheck.lessonTitleSnapshot,
      resourceId,
      targetResourceId: null,
      safeFileName,
      originalFileName: fileVal.originalFileName,
      storagePath,
      resourceType: metaVal.data.resourceType,
      expectedExtension: fileVal.extension,
      expectedMimeType: fileVal.canonicalMimeType,
      declaredSize: fileVal.fileSize,
      maxAllowedBytes: fileVal.maxAllowedBytes,
      title: metaVal.data.title,
      description: metaVal.data.description,
      sortOrder: metaVal.data.sortOrder,
      isPublished: metaVal.data.isPublished,
      actorEmail: req.adminUser?.email || 'admin',
      expiresAt: uploadTarget.expiresAt,
      consumedAt: null,
      createdAt: now,
    };

    await db.createResourceUploadSession(session);

    res.json({
      success: true,
      uploadToken: rawToken,
      uploadTarget,
      proxyUploadUrl: `/api/admin/resources/upload-session/${encodeURIComponent(rawToken)}`,
      session: {
        sessionId: session.sessionId,
        resourceId: session.resourceId,
        courseId: session.courseId,
        lessonId: session.lessonId || null,
        lessonTitleSnapshot: session.lessonTitleSnapshot || null,
        safeFileName: session.safeFileName,
        resourceType: session.resourceType,
        canonicalMimeType: session.expectedMimeType,
        maxAllowedBytes: session.maxAllowedBytes,
        expiresAt: session.expiresAt,
        mode: uploadTarget.mode,
      },
    });
  } catch (err) {
    if (err instanceof StorageConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Upload Authorize Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ফাইল আপলোড অনুমোদন তৈরি করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PUT /api/admin/resources/upload-session/:token
 * Consumes binary upload payload for an active signed upload token.
 * Validates byte limits and magic bytes immediately; writes to private Firebase Cloud Storage
 * (when configured) or non-production dev memory.
 */
router.put('/resources/upload-session/:token', async (req: Request, res: Response) => {
  try {
    assertStorageReady();
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken || rawToken.length < 16) {
      res.status(400).json({ success: false, error: 'অকার্যকর আপলোড টোকেন।', code: 'INVALID_UPLOAD_TOKEN' });
      return;
    }

    const tokenHash = hashRawUploadToken(rawToken);
    const session = await db.getResourceUploadSessionByTokenHash(tokenHash);
    if (!session) {
      res.status(404).json({ success: false, error: 'আপলোড সেশন খুঁজে পাওয়া যায়নি বা মেয়াদ শেষ হয়েছে।', code: 'INVALID_UPLOAD_SESSION' });
      return;
    }
    if (session.consumedAt) {
      res.status(409).json({ success: false, error: 'এই আপলোড টোকেনটি ইতিমধ্যেই ব্যবহৃত হয়েছে।', code: 'UPLOAD_TOKEN_USED' });
      return;
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      res.status(410).json({ success: false, error: 'আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।', code: 'UPLOAD_SESSION_EXPIRED' });
      return;
    }

    const buffer = await readRawRequestBuffer(req, session.maxAllowedBytes);
    if (!buffer || buffer.length <= 0) {
      res.status(400).json({ success: false, error: 'খালি ফাইল আপলোড করা যাবে না।', code: 'EMPTY_FILE' });
      return;
    }

    const magicCheck = validateUploadedFileMagicBytes(session.expectedExtension, buffer.subarray(0, 64));
    if (!magicCheck.isValid) {
      res.status(400).json({
        success: false,
        error: magicCheck.error || 'ফাইলের প্রকৃত ধরন অনুমোদিত নয়।',
        code: 'INVALID_FILE_CONTENT',
      });
      return;
    }

    if (resourceStorage.isCloudStorage()) {
      await resourceStorage.putCloudStorageObject(
        session.storagePath,
        buffer,
        session.expectedMimeType
      );
      res.json({
        success: true,
        bytesReceived: buffer.length,
        mode: 'cloud_storage',
      });
      return;
    }

    resourceStorage.putDevMemoryObject(session.storagePath, buffer, session.expectedMimeType);
    res.json({
      success: true,
      bytesReceived: buffer.length,
      mode: 'dev_memory',
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'FILE_TOO_LARGE') {
      res.status(413).json({
        success: false,
        error: 'আপলোড করা ফাইলের আকার অনুমোদিত সর্বোচ্চ সীমা অতিক্রম করেছে।',
        code: 'FILE_TOO_LARGE',
      });
      return;
    }
    if (err instanceof StorageConfigurationError || err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Upload Session Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ফাইল আপলোড সম্পন্ন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/resources/finalize
 * Verifies uploaded object existence, byte limit & magic bytes, then atomically creates CourseResource.
 */
router.post('/courses/:id/resources/finalize', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    assertStorageReady();
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const rawToken = typeof req.body?.uploadToken === 'string' ? req.body.uploadToken.trim() : '';
    if (!rawToken) {
      res.status(400).json({ success: false, error: 'আপলোড টোকেন প্রদান করা আবশ্যক।', code: 'MISSING_UPLOAD_TOKEN' });
      return;
    }

    const tokenHash = hashRawUploadToken(rawToken);
    const session = await db.getResourceUploadSessionByTokenHash(tokenHash);
    if (!session || session.mode !== 'create') {
      res.status(404).json({ success: false, error: 'বৈধ আপলোড সেশন খুঁজে পাওয়া যায়নি।', code: 'INVALID_UPLOAD_SESSION' });
      return;
    }
    if (session.courseId !== course.id) {
      res.status(409).json({ success: false, error: 'আপলোড সেশনটি এই কোর্সের সাথে মেলে না।', code: 'COURSE_ID_MISMATCH' });
      return;
    }
    if (session.consumedAt) {
      res.status(409).json({ success: false, error: 'এই আপলোড সেশনটি ইতিমধ্যেই সম্পন্ন হয়েছে।', code: 'UPLOAD_TOKEN_USED' });
      return;
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      await resourceStorage.deleteObjectSafely(session.storagePath);
      res.status(410).json({ success: false, error: 'আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।', code: 'UPLOAD_SESSION_EXPIRED' });
      return;
    }

    const lessonOverrideProvided = req.body && 'lessonId' in req.body;
    let resolvedLessonId = session.lessonId ?? null;
    let resolvedLessonTitle = session.lessonTitleSnapshot ?? null;
    if (lessonOverrideProvided) {
      const lessonCheck = await resolveValidCourseLesson(course.id, req.body.lessonId);
      if (!lessonCheck.ok) {
        res.status(400).json({
          success: false,
          errors: { lessonId: lessonCheck.error || 'অকার্যকর লেসন আইডি।' },
          error: lessonCheck.error || 'অকার্যকর লেসন আইডি।',
          code: 'INVALID_LESSON_ID',
        });
        return;
      }
      resolvedLessonId = lessonCheck.lessonId;
      resolvedLessonTitle = lessonCheck.lessonTitleSnapshot;
    }

    const metaVal = validateCourseResourceMetadataInput({
      courseId: course.id,
      title: req.body?.title ?? session.title,
      description: req.body?.description ?? session.description,
      resourceType: req.body?.resourceType ?? session.resourceType,
      sortOrder: req.body?.sortOrder ?? session.sortOrder,
      isPublished:
        req.body && 'isPublished' in req.body ? req.body.isPublished : session.isPublished,
      isArchived: false,
    });
    if (!metaVal.isValid || !metaVal.data) {
      res.status(400).json({
        success: false,
        errors: metaVal.errors,
        error: Object.values(metaVal.errors)[0] || 'রিসোর্সের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const inspected = await resourceStorage.inspectUploadedObject(session.storagePath);
    if (!inspected.exists) {
      res.status(400).json({
        success: false,
        error: 'স্টোরেজে আপলোডকৃত ফাইলটি পাওয়া যায়নি। দয়া করে পুনরায় আপলোড করুন।',
        code: 'UPLOAD_OBJECT_MISSING',
      });
      return;
    }
    if (inspected.size <= 0 || inspected.size > session.maxAllowedBytes) {
      await resourceStorage.deleteObjectSafely(session.storagePath);
      res.status(400).json({
        success: false,
        error: 'আপলোডকৃত ফাইলের আকার অনুমোদিত সীমার মধ্যে নয়।',
        code: 'INVALID_FILE_SIZE',
      });
      return;
    }

    const magicCheck = validateUploadedFileMagicBytes(session.expectedExtension, inspected.headBytes);
    if (!magicCheck.isValid) {
      await resourceStorage.deleteObjectSafely(session.storagePath);
      res.status(400).json({
        success: false,
        error: magicCheck.error || 'ফাইলের প্রকৃত কনটেন্ট নিরাপদ বা সামঞ্জস্যপূর্ণ নয়।',
        code: 'INVALID_FILE_CONTENT',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const created = await db.finalizeCreateCourseResource({
      tokenHash,
      courseId: course.id,
      lessonId: resolvedLessonId,
      lessonTitleSnapshot: resolvedLessonTitle,
      title: metaVal.data.title,
      description: metaVal.data.description,
      resourceType: metaVal.data.resourceType,
      sortOrder: metaVal.data.sortOrder,
      isPublished: metaVal.data.isPublished,
      actualFileSize: inspected.size,
      mimeType: session.expectedMimeType || inspected.contentType,
      actorEmail,
    });

    res.status(201).json({
      success: true,
      resource: toAdminSafeResource(created),
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof StorageConfigurationError || err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Finalize Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'আপলোডকৃত রিসোর্স সংরক্ষণ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/courses/:id/resources/reorder & PUT alias
 */
const handleReorderResources = async (req: Request, res: Response) => {
  try {
    const course = await db.getCourseByIdOrSlug(req.params.id);
    if (!course) {
      res.status(404).json({ success: false, error: 'কোর্সটি খুঁজে পাওয়া যায়নি।', code: 'COURSE_NOT_FOUND' });
      return;
    }

    const rawIds = req.body?.orderedResourceIds ?? req.body?.resourceIds;
    if (!Array.isArray(rawIds) || rawIds.some((id) => typeof id !== 'string' || !id.trim())) {
      res.status(400).json({
        success: false,
        error: 'পুনঃক্রম করার জন্য বৈধ রিসোর্স আইডি তালিকা প্রদান করুন।',
        code: 'INVALID_REORDER_PAYLOAD',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const reordered = await db.reorderCourseResources(
      course.id,
      rawIds.map((id) => id.trim()),
      actorEmail
    );
    res.json({ success: true, resources: reordered.map(toAdminSafeResource) });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Reorder Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স ক্রম পরিবর্তন করতে ব্যর্থ হয়েছে।' });
  }
};

router.post('/courses/:id/resources/reorder', requireAdminAuth, handleReorderResources);
router.put('/courses/:id/resources/reorder', requireAdminAuth, handleReorderResources);

/**
 * PUT /api/admin/resources/:resourceId
 * Update metadata, optional lesson attachment, and (for external link resources) externalUrl.
 */
router.put('/resources/:resourceId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    if (
      req.body &&
      typeof req.body.courseId === 'string' &&
      req.body.courseId.trim() &&
      req.body.courseId.trim() !== existing.courseId
    ) {
      res.status(400).json({
        success: false,
        errors: { courseId: 'রিসোর্সের কোর্স আইডি পরিবর্তন অনুমোদিত নয়।' },
        error: 'রিসোর্সের কোর্স আইডি পরিবর্তন অনুমোদিত নয়।',
        code: 'INVALID_COURSE_ID',
      });
      return;
    }

    let nextLessonId = existing.lessonId ?? null;
    let nextLessonTitle = existing.lessonTitleSnapshot ?? null;
    if (req.body && 'lessonId' in req.body) {
      const lessonCheck = await resolveValidCourseLesson(existing.courseId, req.body.lessonId);
      if (!lessonCheck.ok) {
        res.status(400).json({
          success: false,
          errors: { lessonId: lessonCheck.error || 'অকার্যকর লেসন আইডি।' },
          error: lessonCheck.error || 'অকার্যকর লেসন আইডি।',
          code: 'INVALID_LESSON_ID',
        });
        return;
      }
      nextLessonId = lessonCheck.lessonId;
      nextLessonTitle = lessonCheck.lessonTitleSnapshot;
    }

    const metaVal = validateCourseResourceMetadataInput({
      courseId: existing.courseId,
      title: req.body?.title ?? existing.title,
      description: req.body?.description ?? existing.description,
      resourceType: req.body?.resourceType ?? existing.resourceType,
      sortOrder: req.body?.sortOrder ?? existing.sortOrder,
      isPublished:
        req.body && 'isPublished' in req.body ? req.body.isPublished : existing.isPublished,
      isArchived:
        req.body && 'isArchived' in req.body ? req.body.isArchived : existing.isArchived,
    });

    const combinedErrors: Record<string, string> = { ...metaVal.errors };
    const isStoredFileResource = Boolean(existing.storagePath);
    const hasExplicitExternalUrl =
      req.body && 'externalUrl' in req.body && String(req.body.externalUrl || '').trim() !== '';

    let resolvedExternalUrl = existing.externalUrl || '';
    if (!isStoredFileResource || hasExplicitExternalUrl) {
      const candidateUrl =
        req.body && 'externalUrl' in req.body ? req.body.externalUrl : existing.externalUrl;
      const urlCheck = validateExternalResourceUrl(candidateUrl, config.resources.allowedExternalHosts);
      if (!urlCheck.isValid) {
        combinedErrors.externalUrl =
          urlCheck.error || 'বৈধ Google Drive HTTPS রিসোর্স লিংক প্রদান করুন।';
      } else {
        resolvedExternalUrl = urlCheck.value;
      }
    }

    if (!metaVal.isValid || !metaVal.data || Object.keys(combinedErrors).length > 0) {
      res.status(400).json({
        success: false,
        errors: combinedErrors,
        error: Object.values(combinedErrors)[0] || 'রিসোর্সের তথ্য সঠিক নয়।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const updated = await db.updateCourseResourceMetadata(
      existing.id,
      {
        ...metaVal.data,
        externalUrl: isStoredFileResource && !hasExplicitExternalUrl ? '' : resolvedExternalUrl,
        lessonId: nextLessonId,
        lessonTitleSnapshot: nextLessonTitle,
      },
      actorEmail
    );
    res.json({ success: true, resource: updated ? toAdminSafeResource(updated) : null });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Update Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স আপডেট করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/resources/:resourceId/replace-authorize
 * Authorizes a private file upload to replace an existing resource's file.
 */
router.post('/resources/:resourceId/replace-authorize', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    assertStorageReady();
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const targetType = (req.body?.resourceType || existing.resourceType) as CourseResource['resourceType'];
    const metaVal = validateCourseResourceMetadataInput({
      courseId: existing.courseId,
      title: existing.title,
      description: existing.description,
      resourceType: targetType,
      sortOrder: existing.sortOrder,
      isPublished: existing.isPublished,
      isArchived: existing.isArchived,
    });
    if (!metaVal.isValid || !metaVal.data) {
      res.status(400).json({
        success: false,
        errors: metaVal.errors,
        error: Object.values(metaVal.errors)[0] || 'অকার্যকর রিসোর্স ধরন।',
        code: 'VALIDATION_FAILED',
      });
      return;
    }

    const fileVal = validateFileAgainstPolicy({
      fileName: req.body?.fileName,
      mimeType: req.body?.mimeType,
      fileSize: req.body?.fileSize,
      resourceType: metaVal.data.resourceType,
    });
    if (!fileVal.isValid) {
      res.status(400).json({
        success: false,
        errors: { file: fileVal.error || 'অনুমোদিত ফাইল নির্বাচন করুন।' },
        error: fileVal.error || 'অনুমোদিত ফাইল নির্বাচন করুন।',
        code: 'INVALID_FILE_POLICY',
      });
      return;
    }

    const safeFileName = generateSafeStorageFileName(fileVal.safeBaseName, fileVal.extension);
    const storagePath = buildResourceStoragePath(existing.courseId, existing.id, safeFileName);
    const { rawToken, tokenHash } = generateUploadTokenPair();
    const now = new Date().toISOString();

    const uploadTarget = await resourceStorage.createSignedUploadTarget({
      storagePath,
      mimeType: fileVal.canonicalMimeType,
      rawUploadToken: rawToken,
    });

    const session: ResourceUploadSession = {
      sessionId: `UPS-${crypto.randomBytes(6).toString('hex').toUpperCase()}-${Date.now()}`,
      tokenHash,
      mode: 'replace',
      courseId: existing.courseId,
      lessonId: existing.lessonId ?? null,
      lessonTitleSnapshot: existing.lessonTitleSnapshot ?? null,
      resourceId: existing.id,
      targetResourceId: existing.id,
      safeFileName,
      originalFileName: fileVal.originalFileName,
      storagePath,
      resourceType: metaVal.data.resourceType,
      expectedExtension: fileVal.extension,
      expectedMimeType: fileVal.canonicalMimeType,
      declaredSize: fileVal.fileSize,
      maxAllowedBytes: fileVal.maxAllowedBytes,
      title: existing.title,
      description: existing.description,
      sortOrder: existing.sortOrder,
      isPublished: existing.isPublished,
      actorEmail: req.adminUser?.email || 'admin',
      expiresAt: uploadTarget.expiresAt,
      consumedAt: null,
      createdAt: now,
    };

    await db.createResourceUploadSession(session);

    res.json({
      success: true,
      uploadToken: rawToken,
      uploadTarget,
      proxyUploadUrl: `/api/admin/resources/upload-session/${encodeURIComponent(rawToken)}`,
      session: {
        sessionId: session.sessionId,
        resourceId: existing.id,
        courseId: existing.courseId,
        safeFileName: session.safeFileName,
        resourceType: session.resourceType,
        canonicalMimeType: session.expectedMimeType,
        maxAllowedBytes: session.maxAllowedBytes,
        expiresAt: session.expiresAt,
        mode: uploadTarget.mode,
      },
    });
  } catch (err) {
    if (err instanceof StorageConfigurationError || err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Replace Authorize Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'ফাইল প্রতিস্থাপনের অনুমোদন তৈরি করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PUT /api/admin/resources/:resourceId/replace
 * Finalizes replacing an existing resource file after validating the uploaded object.
 */
const handleFinalizeReplaceResourceFile = async (req: Request, res: Response) => {
  try {
    assertStorageReady();
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const rawToken = typeof req.body?.uploadToken === 'string' ? req.body.uploadToken.trim() : '';
    if (!rawToken) {
      res.status(400).json({ success: false, error: 'আপলোড টোকেন প্রদান করা আবশ্যক।', code: 'MISSING_UPLOAD_TOKEN' });
      return;
    }

    const tokenHash = hashRawUploadToken(rawToken);
    const session = await db.getResourceUploadSessionByTokenHash(tokenHash);
    if (!session || session.mode !== 'replace' || session.targetResourceId !== existing.id) {
      res.status(404).json({ success: false, error: 'বৈধ প্রতিস্থাপন আপলোড সেশন পাওয়া যায়নি।', code: 'INVALID_UPLOAD_SESSION' });
      return;
    }
    if (session.consumedAt) {
      res.status(409).json({ success: false, error: 'এই আপলোড টোকেনটি ইতিমধ্যেই ব্যবহৃত হয়েছে।', code: 'UPLOAD_TOKEN_USED' });
      return;
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      await resourceStorage.deleteObjectSafely(session.storagePath);
      res.status(410).json({ success: false, error: 'আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।', code: 'UPLOAD_SESSION_EXPIRED' });
      return;
    }

    const inspected = await resourceStorage.inspectUploadedObject(session.storagePath);
    if (!inspected.exists) {
      res.status(400).json({
        success: false,
        error: 'স্টোরেজে প্রতিস্থাপন ফাইলটি পাওয়া যায়নি। দয়া করে পুনরায় আপলোড করুন।',
        code: 'UPLOAD_OBJECT_MISSING',
      });
      return;
    }
    if (inspected.size <= 0 || inspected.size > session.maxAllowedBytes) {
      await resourceStorage.deleteObjectSafely(session.storagePath);
      res.status(400).json({
        success: false,
        error: 'ফাইলের আকার অনুমোদিত সীমার মধ্যে নয়।',
        code: 'INVALID_FILE_SIZE',
      });
      return;
    }

    const magicCheck = validateUploadedFileMagicBytes(session.expectedExtension, inspected.headBytes);
    if (!magicCheck.isValid) {
      await resourceStorage.deleteObjectSafely(session.storagePath);
      res.status(400).json({
        success: false,
        error: magicCheck.error || 'ফাইলের প্রকৃত কনটেন্ট নিরাপদ বা সামঞ্জস্যপূর্ণ নয়।',
        code: 'INVALID_FILE_CONTENT',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const { updated, oldStoragePath } = await db.finalizeReplaceCourseResourceFile({
      tokenHash,
      resourceId: existing.id,
      actualFileSize: inspected.size,
      mimeType: session.expectedMimeType || inspected.contentType,
      resourceType: session.resourceType,
      actorEmail,
    });

    if (oldStoragePath && oldStoragePath !== updated.storagePath) {
      await resourceStorage.deleteObjectSafely(oldStoragePath);
    }

    res.json({ success: true, resource: toAdminSafeResource(updated) });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof StorageConfigurationError || err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Replace Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স ফাইল প্রতিস্থাপন করতে ব্যর্থ হয়েছে।' });
  }
};

router.put('/resources/:resourceId/replace', requireAdminAuth, handleFinalizeReplaceResourceFile);
router.post('/resources/:resourceId/replace-finalize', requireAdminAuth, handleFinalizeReplaceResourceFile);

/**
 * DELETE /api/admin/resources/:resourceId
 * Permanently deletes a course resource record and cleans up any backing Cloud Storage object.
 */
router.delete('/resources/:resourceId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const actorEmail = req.adminUser?.email || 'admin';
    const result = await db.deleteCourseResource(req.params.resourceId, actorEmail);
    if (!result) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    if (result.deleted.storagePath) {
      await resourceStorage.deleteObjectSafely(result.deleted.storagePath);
    }

    res.json({
      success: true,
      deletedId: result.deleted.id,
      resource: toAdminSafeResource(result.deleted),
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Delete Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স মুছে ফেলতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PATCH /api/admin/resources/:resourceId/publish
 */
router.patch('/resources/:resourceId/publish', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const nextPublished =
      req.body && typeof req.body.isPublished === 'boolean' ? req.body.isPublished : true;
    const actorEmail = req.adminUser?.email || 'admin';
    const updated = await db.setCourseResourcePublishState(existing.id, nextPublished, actorEmail);
    res.json({ success: true, resource: updated ? toAdminSafeResource(updated) : null });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({ success: false, error: err.message, code: err.code });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Publish Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স পাবলিশ স্ট্যাটাস পরিবর্তন করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * PATCH /api/admin/resources/:resourceId/unpublish
 */
router.patch('/resources/:resourceId/unpublish', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const updated = await db.setCourseResourcePublishState(existing.id, false, actorEmail);
    res.json({ success: true, resource: updated ? toAdminSafeResource(updated) : null });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Unpublish Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স আনপাবলিশ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/resources/:resourceId/archive
 */
router.post('/resources/:resourceId/archive', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const archived = await db.archiveCourseResource(existing.id, actorEmail);
    res.json({ success: true, resource: archived ? toAdminSafeResource(archived) : null });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Archive Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স আর্কাইভ করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * POST /api/admin/resources/:resourceId/restore
 */
router.post('/resources/:resourceId/restore', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const existing = await db.getCourseResourceById(req.params.resourceId);
    if (!existing) {
      res.status(404).json({ success: false, error: 'রিসোর্সটি খুঁজে পাওয়া যায়নি।' });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const restored = await db.restoreCourseResource(existing.id, actorEmail);
    res.json({ success: true, resource: restored ? toAdminSafeResource(restored) : null });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Resource Restore Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'রিসোর্স রিস্টোর করতে ব্যর্থ হয়েছে।' });
  }
});

/**
 * GET /api/admin/support-box
 */
router.get('/support-box', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const [settings, integration] = await Promise.all([
      db.getSupportBoxSettings(),
      db.getSupportBoxIntegrationStatus(),
    ]);
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({
      success: true,
      url: settings?.url || '',
      updatedAt: settings?.updatedAt || null,
      updatedBy: settings?.updatedBy || null,
      integration,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Get Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'সাপোর্ট বক্স লিংক লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * PUT /api/admin/support-box
 */
router.put('/support-box', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (!req.body || typeof req.body !== 'object' || !('url' in req.body)) {
      res.status(400).json({
        success: false,
        error: 'অনুরোধে সাপোর্ট বক্স লিংক (url) প্রদান করা আবশ্যক।',
      });
      return;
    }

    const validation = validateExternalSupportBoxUrl((req.body as { url?: unknown }).url);
    if (!validation.isValid) {
      res.status(400).json({
        success: false,
        error: validation.error || 'অকার্যকর সাপোর্ট বক্স লিংক।',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const saved = await db.setSupportBoxSettings(validation.value, actorEmail);
    res.json({
      success: true,
      url: saved.url,
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy,
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Save Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'সাপোর্ট বক্স লিংক সেভ করতে সমস্যা হয়েছে।' });
  }
});

/**
 * DELETE /api/admin/support-box
 */
router.delete('/support-box', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const actorEmail = req.adminUser?.email || 'admin';
    const saved = await db.setSupportBoxSettings('', actorEmail);
    res.json({
      success: true,
      url: saved.url,
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Delete Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'সাপোর্ট বক্স লিংক মুছতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/admin/support-box/rotate-verification-key
 * Generates a fresh STUDENT_VERIFICATION_API_KEY, stores only its SHA-256 hash,
 * and returns the plaintext key ONCE for copying into Support Box & Netlify env vars.
 */
router.post('/support-box/rotate-verification-key', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const result = await db.rotateSupportBoxVerificationKey(req.adminUser?.email || 'admin');
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({
      success: true,
      plainKey: result.plainKey,
      integration: result.integration,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Verification Key Rotate Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'Verification API Key তৈরি করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/admin/support-box/rotate-webhook-secret
 * Generates a fresh COURSE_WEBHOOK_SECRET, stores encrypted copy + SHA-256 hash,
 * and returns the plaintext secret ONCE for copying into Support Box & Netlify env vars.
 */
router.post('/support-box/rotate-webhook-secret', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const result = await db.rotateSupportBoxWebhookSecret(req.adminUser?.email || 'admin');
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({
      success: true,
      plainSecret: result.plainSecret,
      integration: result.integration,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Webhook Secret Rotate Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'Course Webhook Secret তৈরি করতে সমস্যা হয়েছে।' });
  }
});

/**
 * PUT /api/admin/support-box/webhook-url
 */
router.put('/support-box/webhook-url', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (!req.body || typeof req.body !== 'object' || !('webhookUrl' in req.body)) {
      res.status(400).json({
        success: false,
        error: 'অনুরোধে webhookUrl ফিল্ড প্রদান করা আবশ্যক।',
      });
      return;
    }

    const rawUrl = (req.body as { webhookUrl?: unknown }).webhookUrl;
    const integration = await db.setSupportBoxOutboundWebhookUrl(
      typeof rawUrl === 'string' ? rawUrl : '',
      req.adminUser?.email || 'admin'
    );
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({ success: true, integration });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Webhook URL Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'Support Box Webhook URL সেভ করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/admin/support-box/test-webhook
 * Sends a signed test event to the configured external Support Box webhook URL.
 */
router.post('/support-box/test-webhook', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { webhookUrl, secret } = await db.getSupportBoxWebhookSigningConfig();
    if (!webhookUrl) {
      res.status(400).json({
        success: false,
        error: 'প্রথমে Support Box Webhook URL সেভ করুন।',
      });
      return;
    }
    if (!secret) {
      res.status(400).json({
        success: false,
        error: 'প্রথমে COURSE_WEBHOOK_SECRET জেনারেট বা এনভায়রনমেন্টে সেট করুন।',
      });
      return;
    }

    const result = await sendSignedSupportBoxPayload({
      webhookUrl,
      secret,
      event: 'support_box.test',
      payload: {
        message: 'Haidar Bhai 1 Digital Network Support Box Webhook Test',
        triggeredBy: req.adminUser?.email || 'admin',
      },
    });

    if (!result.delivered) {
      res.status(502).json({
        success: false,
        delivered: false,
        statusCode: result.statusCode || null,
        error: result.error || 'Support Box Webhook-এ টেস্ট সিগনাল পৌঁছায়নি।',
      });
      return;
    }

    res.json({
      success: true,
      delivered: true,
      statusCode: result.statusCode || 200,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Support Box Test Webhook Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'টেস্ট ওয়েবহুক পাঠাতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/admin/hero-media
 */
router.get('/hero-media', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const settings = await db.getHeroMediaSettings();
    res.json({
      success: true,
      bannerImageUrl: settings.bannerImageUrl,
      youtubeUrl: settings.youtubeUrl,
      youtubeEmbedUrl: settings.youtubeEmbedUrl,
      youtubeVideoId: settings.youtubeVideoId,
      displayMode: settings.displayMode,
      updatedAt: settings.updatedAt || null,
      updatedBy: settings.updatedBy || null,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Hero Media Get Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'হিরো ব্যানার ও ভিডিও সেটিংস লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * PUT /api/admin/hero-media
 */
router.put('/hero-media', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({
        success: false,
        error: 'অনুরোধের বডি সঠিক নয়।',
      });
      return;
    }

    const body = req.body as {
      bannerImageUrl?: unknown;
      youtubeUrl?: unknown;
      displayMode?: unknown;
    };

    const bannerCheck = validateHeroBannerImageUrl(body.bannerImageUrl);
    if (!bannerCheck.isValid) {
      res.status(400).json({
        success: false,
        error: bannerCheck.error || 'অকার্যকর ব্যানার ইমেজ URL।',
      });
      return;
    }

    const ytCheck = parseHeroYouTubeUrl(body.youtubeUrl);
    if (!ytCheck.ok) {
      res.status(400).json({
        success: false,
        error: ytCheck.error || 'অকার্যকর YouTube ভিডিও URL।',
      });
      return;
    }

    const modeCheck = validateHeroDisplayMode(body.displayMode);
    if (!modeCheck.isValid) {
      res.status(400).json({
        success: false,
        error: modeCheck.error || 'অকার্যকর হিরো ডিসপ্লে মোড।',
      });
      return;
    }

    const actorEmail = req.adminUser?.email || 'admin';
    const saved = await db.setHeroMediaSettings(
      {
        bannerImageUrl: bannerCheck.value,
        youtubeUrl: ytCheck.youtubeUrl,
        displayMode: modeCheck.value,
      },
      actorEmail
    );

    res.json({
      success: true,
      bannerImageUrl: saved.bannerImageUrl,
      youtubeUrl: saved.youtubeUrl,
      youtubeEmbedUrl: saved.youtubeEmbedUrl,
      youtubeVideoId: saved.youtubeVideoId,
      displayMode: saved.displayMode,
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy,
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(400).json({ success: false, error: err.message });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Hero Media Save Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'হিরো ব্যানার ও ভিডিও সেটিংস সেভ করতে সমস্যা হয়েছে।' });
  }
});

/**
 * DELETE /api/admin/hero-media
 */
router.delete('/hero-media', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const actorEmail = req.adminUser?.email || 'admin';
    const saved = await db.setHeroMediaSettings(
      {
        bannerImageUrl: '',
        youtubeUrl: '',
        displayMode: 'split_video',
      },
      actorEmail
    );
    res.json({
      success: true,
      bannerImageUrl: saved.bannerImageUrl,
      youtubeUrl: saved.youtubeUrl,
      youtubeEmbedUrl: saved.youtubeEmbedUrl,
      youtubeVideoId: saved.youtubeVideoId,
      displayMode: saved.displayMode,
      updatedAt: saved.updatedAt,
      updatedBy: saved.updatedBy,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin Hero Media Reset Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'হিরো মিডিয়া রিসেট করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/admin/bkash-settings
 */
router.get('/bkash-settings', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const settings = await db.getBkashSettings();
    res.json({ success: true, settings });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin bKash Settings Load Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'বিকাশ সেটিংস লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * PUT /api/admin/bkash-settings
 */
router.put('/bkash-settings', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const val = validateBkashSettingsInput(req.body || {});
    if (!val.isValid || !val.data) {
      res.status(400).json({
        success: false,
        errors: val.errors,
        error: Object.values(val.errors)[0] || 'বিকাশ সেটিংসের তথ্য সঠিক নয়।',
      });
      return;
    }

    const saved = await db.setBkashSettings(
      val.data,
      req.adminUser?.email || 'admin'
    );
    res.json({ success: true, settings: saved });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin bKash Settings Save Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'বিকাশ সেটিংস সেভ করতে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/admin/bkash-sms-settings
 */
router.get('/bkash-sms-settings', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const [settings, receipts] = await Promise.all([
      db.getBkashSmsWebhookStatus(),
      db.listBkashSmsReceipts(30),
    ]);
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({ success: true, settings, receipts });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin bKash SMS Settings Get Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'bKash SMS অটো-ম্যাচিং সেটিংস লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * PUT /api/admin/bkash-sms-settings
 */
router.put('/bkash-sms-settings', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (!req.body || typeof req.body.autoVerifyEnabled !== 'boolean') {
      res.status(400).json({
        success: false,
        error: 'autoVerifyEnabled অবশ্যই true অথবা false হতে হবে।',
      });
      return;
    }

    const settings = await db.setBkashSmsAutoVerifyEnabled(
      req.body.autoVerifyEnabled,
      req.adminUser?.email || 'admin'
    );
    res.json({ success: true, settings });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin bKash SMS Settings Save Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'bKash SMS অটো-ভেরিফিকেশন সেটিংস সেভ করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/admin/bkash-sms/rotate-secret
 * Generates a fresh webhook secret key, stores only its SHA-256 hash in Firestore,
 * and returns the plaintext secret ONCE so Admin can paste it into their SMS Forwarder app.
 */
router.post('/bkash-sms/rotate-secret', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const result = await db.rotateBkashSmsSecret(req.adminUser?.email || 'admin');
    res.setHeader('Cache-Control', 'no-store, private');
    res.json({
      success: true,
      plainSecret: result.plainSecret,
      settings: result.status,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin bKash SMS Rotate Secret Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'Webhook Secret Key তৈরি করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/admin/bkash-sms/sync-batch
 * Admin Offline Catch-up Bulk SMS Sync: parses pasted bKash SMS messages,
 * automatically matches & unlocks waiting Pending orders, and flags short payments.
 */
router.post('/bkash-sms/sync-batch', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';
    if (!rawText.trim()) {
      res.status(400).json({
        success: false,
        error: 'অফলাইন ক্যাচ-আপের জন্য কমপক্ষে একটি বিকাশ SMS টেক্সট পেস্ট করুন।',
      });
      return;
    }
    if (rawText.length > 40000) {
      res.status(400).json({
        success: false,
        error: 'একসাথে ৪০,০০০ অক্ষরের বেশি টেক্সট পাঠানো যাবে না। অনুগ্রহ করে ছোট অংশে সিঙ্ক করুন।',
      });
      return;
    }

    const { parsed } = parseMultipleBkashSmsMessages(rawText);
    if (parsed.length === 0) {
      res.status(400).json({
        success: false,
        error: 'পেস্ট করা টেক্সট থেকে কোনো SMS শনাক্ত করা যায়নি।',
      });
      return;
    }

    let matchedPaid = 0;
    let alreadyMatchedOrPaid = 0;
    let storedUnmatched = 0;
    let shortPayments = 0;
    let reviewRequired = 0;
    let ignored = 0;
    let invalid = 0;

    const results: Array<{
      index: number;
      status: string;
      trxId?: string;
      amount?: number;
      matchedTranId?: string;
      message: string;
    }> = [];

    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item.ok && item.ignored) {
        ignored++;
        results.push({
          index: i + 1,
          status: 'ignored',
          message: item.ignoreReason || 'নন-পেমেন্ট SMS উপেক্ষা করা হয়েছে।',
        });
        continue;
      }
      if (!item.ok || !item.data) {
        invalid++;
        results.push({
          index: i + 1,
          status: 'invalid',
          message: item.error || 'অকার্যকর SMS ফরম্যাট।',
        });
        continue;
      }

      const processed = await db.processIncomingBkashSmsReceipt({
        ...item.data,
        source: 'admin_batch_sync',
      });

      if (processed.outcome === 'matched_paid') {
        matchedPaid++;
        if (processed.order?.courseId) {
          void dispatchSupportBoxCourseWebhook({
            event: 'enrollment.activated',
            student: {
              email: processed.order.customerEmail,
              fullName: processed.order.customerName,
            },
            course: {
              courseId: processed.order.courseId,
              title: processed.order.courseTitleSnapshot,
            },
            enrollmentStatus: 'active',
            tranId: processed.order.tranId,
          });
        }
      } else if (processed.outcome === 'already_matched' || processed.outcome === 'already_paid') {
        alreadyMatchedOrPaid++;
      } else if (processed.outcome === 'stored_unmatched') {
        storedUnmatched++;
      } else if (processed.outcome === 'short_payment') {
        shortPayments++;
      } else {
        reviewRequired++;
      }

      results.push({
        index: i + 1,
        status: processed.outcome,
        trxId: processed.receipt.trxId,
        amount: processed.receipt.amount,
        matchedTranId: processed.receipt.matchedTranId,
        message: processed.receipt.note || processed.outcome,
      });
    }

    const receipts = await db.listBkashSmsReceipts(30);
    res.json({
      success: true,
      summary: {
        totalBlocks: parsed.length,
        matchedPaid,
        alreadyMatchedOrPaid,
        storedUnmatched,
        shortPayments,
        reviewRequired,
        ignored,
        invalid,
      },
      results,
      receipts,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ success: false, error: err.message, code: err.code });
      return;
    }
    console.error('[Admin bKash SMS Batch Sync Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ success: false, error: 'বাল্ক SMS সিঙ্ক প্রক্রিয়াকরণে সমস্যা হয়েছে।' });
  }
});

/**
 * GET /api/admin/config-status
 */
router.get('/config-status', requireAdminAuth, async (_req: Request, res: Response) => {
  const status = getSanitizedConfigStatus();
  const firestoreHealth = await db.probeFirestoreHealth();
  res.json({
    ...status,
    isUsingFirestore: db.isFirestore(),
    isDatabaseReady: db.isReady(),
    firestoreHealth,
    isCloudStorageActive: resourceStorage.isCloudStorage(),
    isStorageReady: resourceStorage.isReady(),
    resourceSource: 'hybrid_cloud_storage_and_links',
  });
});

export default router;
