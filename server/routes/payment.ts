/**
 * Payment API Routes
 * Haidar Bhai 1 Digital Network
 *
 * Strictly server-authoritative manual bKash & SMS auto-matching payment lifecycle handlers.
 * Enforces strict validation, authoritative Firestore course pricing, currency checks,
 * decimal-safe amounts, single-device binding, and idempotent course purchase records.
 */

import { Router, Request, Response } from 'express';
import { db, buildPurchaseId, DatabaseConfigurationError, ConflictError } from '../db.js';
import { config, getSanitizedConfigStatus } from '../config.js';
import {
  validateManualBkashCheckoutInput,
  validateAmount,
  generateTransactionId,
  checkRateLimit,
  resolveAuthoritativeCoursePrice,
  parseBkashReceiveSms,
} from '../validation.js';
import { requireAdminAuth } from '../auth.js';
import { dispatchSupportBoxCourseWebhook } from '../supportBoxWebhook.js';
import {
  PaymentOrder,
  CoursePurchase,
  EnrollmentStatus,
  BkashAccountType,
} from '../types.js';

const router = Router();

function applyPaymentNoStoreHeaders(res: Response): void {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
}

/**
 * Public endpoint to check payment gateway status and public limits
 */
router.get('/mode', async (_req: Request, res: Response) => {
  const isDatabaseReady = db.isReady();
  const isManualBkashEnabled = isDatabaseReady;

  let configWarning: string | null = null;
  if (!isDatabaseReady) {
    configWarning =
      'Firebase Firestore ডাটাবেজ ক্রেডেনশিয়াল (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) কনফিগার করা হয়নি। প্রোডাকশন/Netlify-তে পেমেন্ট সংরক্ষণের জন্য Firestore আবশ্যক।';
  }

  let manualBkash: {
    receiveNumber: string;
    accountType: BkashAccountType;
    instructionNote: string;
    updatedAt: string;
  } = {
    receiveNumber: '01738138857',
    accountType: 'personal',
    instructionNote:
      'উপরের বিকাশ নম্বরে নির্ধারিত কোর্স ফি Send Money করে Transaction ID (TrxID) নিচে সাবমিট করুন। আপনার Device ID স্বয়ংক্রিয়ভাবে সংযুক্ত হয়েছে।',
    updatedAt: new Date().toISOString(),
  };
  try {
    const settings = await db.getBkashSettings();
    manualBkash = {
      receiveNumber: settings.receiveNumber,
      accountType: settings.accountType,
      instructionNote: settings.instructionNote,
      updatedAt: settings.updatedAt,
    };
  } catch {
    // Fallback to default display info when Firestore is unavailable
  }

  res.json({
    mode: config.mode,
    isSandbox: !config.isProductionRuntime,
    isNetlify: config.isNetlify,
    isGatewayConfigured: isManualBkashEnabled,
    isAppBaseUrlConfigured: config.isAppBaseUrlConfigured,
    isDatabaseReady,
    isFirestoreConfigured: config.firebase.isConfigured,
    isPaymentInitiationEnabled: isManualBkashEnabled,
    isManualBkashEnabled,
    manualBkash,
    configWarning,
    minAmount: config.limits.minAmountBdt,
    maxAmount: config.limits.maxAmountBdt,
    currency: 'BDT',
  });
});

/**
 * GET /api/payment/bkash-info
 * Public endpoint returning configurable bKash receiver number, account type, and limits.
 */
router.get('/bkash-info', async (_req: Request, res: Response) => {
  try {
    applyPaymentNoStoreHeaders(res);
    const settings = await db.getBkashSettings();
    res.json({
      receiveNumber: settings.receiveNumber,
      accountType: settings.accountType,
      instructionNote: settings.instructionNote,
      updatedAt: settings.updatedAt,
      isDatabaseReady: db.isReady(),
      currency: 'BDT',
      minAmount: config.limits.minAmountBdt,
      maxAmount: config.limits.maxAmountBdt,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[bKash Info Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'বিকাশ তথ্য লোড করতে সমস্যা হয়েছে।' });
  }
});

/**
 * POST /api/payment/manual-bkash/submit
 * Submits a manual bKash TrxID + Device ID payment request for admin verification.
 * Strictly keeps payment pending until admin approves in Admin Panel.
 */
router.post('/manual-bkash/submit', async (req: Request, res: Response) => {
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const rateLimit = checkRateLimit(
    `manual-bkash-${clientIp}`,
    config.limits.rateLimitMaxRequests,
    config.limits.rateLimitWindowMs
  );
  if (!rateLimit.allowed) {
    res.status(429).json({
      success: false,
      error: 'অতিরিক্ত অনুরোধ করা হয়েছে। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
      code: 'RATE_LIMIT_EXCEEDED',
    });
    return;
  }

  if (!db.isReady()) {
    res.status(503).json({
      success: false,
      code: 'FIREBASE_NOT_CONFIGURED',
      error:
        'প্রোডাকশন ডাটাবেজ (Firebase Firestore) কনফিগার করা হয়নি। পেমেন্ট অর্ডার সংরক্ষণের জন্য সার্ভার এনভায়রনমেন্টে Firebase ক্রেডেনশিয়াল সেট করুন।',
    });
    return;
  }

  const rawBody = req.body && typeof req.body === 'object' ? req.body : {};
  const rawCourseId = typeof rawBody.courseId === 'string' ? rawBody.courseId.trim() : '';
  const isCoursePurchase = rawCourseId.length > 0;

  const val = validateManualBkashCheckoutInput(rawBody);
  const serviceAmtCheck = !isCoursePurchase ? validateAmount(rawBody.amount) : null;

  if (!val.isValid || !val.data || (serviceAmtCheck && !serviceAmtCheck.isValid)) {
    const mergedErrors: Record<string, string> = { ...(val.errors || {}) };
    if (serviceAmtCheck && !serviceAmtCheck.isValid && serviceAmtCheck.error) {
      mergedErrors.amount = serviceAmtCheck.error;
    }
    res.status(400).json({
      success: false,
      errors: mergedErrors,
      code: 'VALIDATION_FAILED',
    });
    return;
  }

  let amount = serviceAmtCheck ? serviceAmtCheck.amount : 0;
  let amountFormatted = serviceAmtCheck ? serviceAmtCheck.formatted : '';
  let description = val.data.description || 'Digital Network Service Fee';
  let courseId: string | undefined;
  let courseSlugSnapshot: string | undefined;
  let courseTitleSnapshot: string | undefined;
  let purchaseId: string | undefined;

  if (isCoursePurchase) {
    let course;
    try {
      course = await db.getCourseByIdOrSlug(rawCourseId);
    } catch (err) {
      if (err instanceof DatabaseConfigurationError) {
        res.status(503).json({ success: false, code: err.code, error: err.message });
        return;
      }
      throw err;
    }

    if (!course) {
      res.status(404).json({
        success: false,
        code: 'COURSE_NOT_FOUND',
        error: 'নির্বাচিত কোর্সটি খুঁজে পাওয়া যায়নি।',
      });
      return;
    }

    if (!course.isPublished || course.isArchived) {
      res.status(400).json({
        success: false,
        code: 'COURSE_UNAVAILABLE',
        error: 'এই কোর্সটি বর্তমানে ক্রয়ের জন্য উন্মুক্ত নয়।',
      });
      return;
    }

    const authoritativePrice = resolveAuthoritativeCoursePrice(course);
    const coursePriceCheck = validateAmount(authoritativePrice);
    if (!coursePriceCheck.isValid) {
      res.status(400).json({
        success: false,
        code: 'INVALID_COURSE_PRICE',
        error: 'কোর্সের মূল্য সঠিক নয়। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন।',
      });
      return;
    }

    amount = coursePriceCheck.amount;
    amountFormatted = coursePriceCheck.formatted;
    courseId = course.id;
    courseSlugSnapshot = course.slug;
    courseTitleSnapshot = course.title;
    description = `Course Purchase: ${course.title}`.slice(0, 250);
  }

  const tranId = generateTransactionId();
  const now = new Date().toISOString();
  if (courseId) {
    purchaseId = buildPurchaseId(tranId);
  }

  try {
    const bkashSettings = await db.getBkashSettings();

    const newOrder: PaymentOrder = {
      tranId,
      amount,
      amountFormatted,
      currency: 'BDT',
      description,
      orderType: courseId ? 'course' : 'service',
      ...(courseId ? { courseId, courseSlugSnapshot, courseTitleSnapshot, purchaseId } : {}),
      customerName: val.data.fullName,
      customerEmail: val.data.email,
      customerPhone: val.data.phone,
      status: 'pending',
      gateway: 'manual_bkash',
      gatewayMode: config.mode,
      paymentMethod: 'bKash Manual',
      bkashTrxId: val.data.bkashTrxId,
      bkashAccountTarget: bkashSettings.receiveNumber,
      deviceId: val.data.deviceId,
      createdAt: now,
      updatedAt: now,
      events: [
        {
          timestamp: now,
          fromStatus: 'none',
          toStatus: 'pending',
          source: 'customer_checkout',
          note: courseId
            ? `Manual bKash TrxID (${val.data.bkashTrxId}) submitted for "${courseTitleSnapshot}" from Device ${val.data.deviceId} — pending admin verification`
            : `Manual bKash TrxID (${val.data.bkashTrxId}) submitted for service BDT ${amountFormatted} from Device ${val.data.deviceId}`,
        },
      ],
      clientIp,
      userAgent: req.headers['user-agent']?.slice(0, 200),
    };

    const purchaseRecord: CoursePurchase | undefined =
      courseId && purchaseId
        ? {
            purchaseId,
            courseId,
            courseTitleSnapshot: courseTitleSnapshot || description,
            customerName: val.data.fullName,
            customerEmail: val.data.email,
            customerPhone: val.data.phone,
            verifiedAmount: amount,
            currency: 'BDT' as const,
            tranId,
            gateway: 'manual_bkash' as const,
            bkashTrxId: val.data.bkashTrxId,
            deviceId: val.data.deviceId,
            paymentStatus: 'pending' as const,
            enrollmentStatus: 'not_enrolled' as const,
            createdAt: now,
            updatedAt: now,
            events: [
              {
                timestamp: now,
                type: 'payment_status' as const,
                fromStatus: 'none',
                toStatus: 'pending',
                source: 'customer_checkout',
                note: `Manual bKash TrxID (${val.data.bkashTrxId}) submitted from Device ${val.data.deviceId}; awaiting admin verification`,
              },
            ],
          }
        : undefined;

    const result = await db.createManualBkashOrderAndPurchase(newOrder, purchaseRecord);
    const smsCheck = await db.tryAutoVerifyManualBkashOrder(result.order.tranId);
    const finalOrder = smsCheck.order || result.order;

    if (smsCheck.autoVerified && finalOrder.status === 'paid' && finalOrder.courseId) {
      void dispatchSupportBoxCourseWebhook({
        event: 'enrollment.activated',
        student: {
          email: finalOrder.customerEmail,
          fullName: finalOrder.customerName,
        },
        course: {
          courseId: finalOrder.courseId,
          title: finalOrder.courseTitleSnapshot,
        },
        enrollmentStatus: 'active',
        tranId: finalOrder.tranId,
      });
    }

    applyPaymentNoStoreHeaders(res);
    res.status(201).json({
      success: true,
      tranId: finalOrder.tranId,
      purchaseId: result.purchase?.purchaseId,
      status: finalOrder.status,
      autoVerified: smsCheck.autoVerified,
      isShortPayment: Boolean(finalOrder.isShortPayment),
      ...(typeof finalOrder.manualReceivedAmount === 'number'
        ? { manualReceivedAmount: finalOrder.manualReceivedAmount }
        : {}),
      ...(typeof finalOrder.shortPaymentAmount === 'number'
        ? { shortPaymentAmount: finalOrder.shortPaymentAmount }
        : {}),
      gateway: 'manual_bkash',
      amount: finalOrder.amount,
      currency: 'BDT',
      bkashTrxId: finalOrder.bkashTrxId,
      deviceId: finalOrder.deviceId,
    });
  } catch (err) {
    if (err instanceof ConflictError) {
      res.status(409).json({
        success: false,
        code: 'DUPLICATE_BKASH_TRX_ID',
        error: err.message,
        errors: {
          bkashTrxId: err.message,
        },
      });
      return;
    }
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({
        success: false,
        code: err.code,
        error: err.message,
      });
      return;
    }
    console.error(
      '[Manual bKash Submit Error]',
      err instanceof Error ? err.message : 'Unknown error'
    );
    res.status(500).json({
      success: false,
      code: 'DATABASE_ERROR',
      error: 'ডাটাবেজে পেমেন্ট রিকোয়েস্ট সংরক্ষণ করতে ব্যর্থ হয়েছে। দয়া করে পুনরায় চেষ্টা করুন।',
    });
  }
});

/**
 * POST /api/payment/bkash-sms-webhook
 * Receives forwarded bKash SMS notifications from Admin's Android SMS Forwarder app,
 * authenticates via timing-safe Webhook Secret, parses incoming payment strictly,
 * and bidirectionally matches & auto-unlocks paid orders (or flags short payments).
 */
router.post('/bkash-sms-webhook', async (req: Request, res: Response) => {
  applyPaymentNoStoreHeaders(res);
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() ||
    req.socket.remoteAddress ||
    'unknown';

  const rateLimit = checkRateLimit(`bkash-sms-webhook-${clientIp}`, 60, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      error: 'অতিরিক্ত ওয়েবহুক অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।',
    });
    return;
  }

  // Strictly forbid query-string secrets to avoid URL/server log leakage
  if (req.query && typeof req.query.secret === 'string') {
    res.status(401).json({
      success: false,
      code: 'QUERY_SECRET_FORBIDDEN',
      error: 'নিরাপত্তার কারণে URL query-তে secret গ্রহণযোগ্য নয়; Header অথবা JSON body ব্যবহার করুন।',
    });
    return;
  }

  const headerSecret =
    typeof req.headers['x-webhook-secret'] === 'string' ? req.headers['x-webhook-secret'] : '';
  const authHeader =
    typeof req.headers.authorization === 'string' &&
    req.headers.authorization.toLowerCase().startsWith('bearer ')
      ? req.headers.authorization.slice(7)
      : '';
  const bodySecret =
    req.body && typeof req.body === 'object' && typeof req.body.secret === 'string'
      ? req.body.secret
      : '';
  const candidateSecret = headerSecret || authHeader || bodySecret;

  try {
    const isAuthorized = await db.verifyBkashSmsWebhookSecret(candidateSecret);
    if (!isAuthorized) {
      res.status(401).json({
        success: false,
        code: 'INVALID_WEBHOOK_SECRET',
        error: 'অবৈধ বা অনুপস্থিত Webhook Secret Key।',
      });
      return;
    }

    const parsed = parseBkashReceiveSms((req.body || {}) as Record<string, unknown>);
    if (!parsed.ok && parsed.ignored) {
      res.status(200).json({
        success: true,
        ignored: true,
        reason: parsed.ignoreReason || 'নন-পেমেন্ট SMS উপেক্ষা করা হয়েছে।',
      });
      return;
    }

    if (!parsed.ok || !parsed.data) {
      res.status(400).json({
        success: false,
        code: 'INVALID_SMS_PAYLOAD',
        error: parsed.error || 'সঠিক বিকাশ SMS অথবা ট্রানজেকশন তথ্য পাওয়া যায়নি।',
      });
      return;
    }

    const processed = await db.processIncomingBkashSmsReceipt({
      ...parsed.data,
      source: 'android_webhook',
    });

    if (processed.outcome === 'matched_paid' && processed.order?.courseId) {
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

    res.status(200).json({
      success: true,
      ignored: false,
      outcome: processed.outcome,
      trxId: processed.receipt.trxId,
      amount: processed.receipt.amount,
      receiptStatus: processed.receipt.status,
      matchedTranId: processed.receipt.matchedTranId || null,
      orderStatus: processed.order?.status || null,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({
        success: false,
        code: err.code,
        error: err.message,
      });
      return;
    }
    console.error(
      '[bKash SMS Webhook Error]',
      err instanceof Error ? err.message : 'Unknown error'
    );
    res.status(500).json({
      success: false,
      code: 'DATABASE_ERROR',
      error: 'বিকাশ SMS প্রসেস করতে সার্ভার ত্রুটি হয়েছে।',
    });
  }
});

/**
 * GET /api/payment/config-status
 * Administrator-only safe configuration diagnostics endpoint
 */
router.get('/config-status', requireAdminAuth, async (_req: Request, res: Response) => {
  const firestoreHealth = await db.probeFirestoreHealth();
  res.json({
    ...getSanitizedConfigStatus(),
    isUsingFirestore: db.isFirestore(),
    isDatabaseReady: db.isReady(),
    firestoreHealth,
  });
});

/**
 * GET /api/payment/status/:tranId
 * Customer-Safe Public Status Endpoint (Read-Only)
 */
router.get('/status/:tranId', async (req: Request, res: Response) => {
  const tranId = (req.params.tranId || '').trim();
  const clientIp =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  const rateLimit = checkRateLimit(`status-${clientIp}`, 60, 60000);
  if (!rateLimit.allowed) {
    res.status(429).json({ error: 'অতিরিক্ত অনুরোধ করা হয়েছে।' });
    return;
  }

  if (!tranId || !/^HBN-[A-Za-z0-9]+$/i.test(tranId)) {
    res.status(400).json({ error: 'অকার্যকর ট্রানজেকশন আইডি' });
    return;
  }

  try {
    applyPaymentNoStoreHeaders(res);
    const order = await db.getOrder(tranId);
    if (!order) {
      res.status(404).json({ error: 'পেমেন্ট তথ্য খুঁজে পাওয়া যায়নি' });
      return;
    }

    const parts = order.customerName.split(' ');
    const maskedName = parts
      .map((p, idx) => (idx === 0 || idx === parts.length - 1 ? p : '***'))
      .join(' ');

    let enrollmentStatus: EnrollmentStatus | undefined;
    let hasStudentAccount: boolean | undefined;
    let requiresAccountSetup: boolean | undefined;
    if (order.courseId) {
      const purchase = await db.getCoursePurchaseByTranId(order.tranId);
      if (purchase) {
        enrollmentStatus = purchase.enrollmentStatus;
      }
      if (order.status === 'paid') {
        hasStudentAccount = await db.hasExistingStudentAccountByEmail(order.customerEmail);
        requiresAccountSetup = !hasStudentAccount;
      }
    }

    res.json({
      tranId: order.tranId,
      amount: order.amount,
      currency: order.currency,
      status: order.status,
      gateway: order.gateway || 'manual_bkash',
      orderType: order.orderType || (order.courseId ? 'course' : 'service'),
      ...(order.courseId ? { courseId: order.courseId, courseTitleSnapshot: order.courseTitleSnapshot } : {}),
      ...(enrollmentStatus ? { enrollmentStatus } : {}),
      ...(hasStudentAccount !== undefined ? { hasStudentAccount, requiresAccountSetup } : {}),
      ...(order.bkashTrxId ? { bkashTrxId: order.bkashTrxId } : {}),
      ...(order.deviceId ? { deviceId: order.deviceId } : {}),
      ...(order.bkashAccountTarget ? { bkashAccountTarget: order.bkashAccountTarget } : {}),
      ...(order.isShortPayment ? { isShortPayment: true } : {}),
      ...(order.autoVerifiedViaSms ? { autoVerifiedViaSms: true } : {}),
      ...(typeof order.manualReceivedAmount === 'number' ? { manualReceivedAmount: order.manualReceivedAmount } : {}),
      ...(typeof order.shortPaymentAmount === 'number' ? { shortPaymentAmount: order.shortPaymentAmount } : {}),
      description: order.description,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      paidAt: order.paidAt,
      customerNameMasked: maskedName,
      paymentMethod: order.paymentMethod,
      failureReasonPublic: order.failureReasonPublic,
    });
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      res.status(503).json({ error: err.message, code: err.code });
      return;
    }
    console.error('[Payment Status Error]', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'পেমেন্ট স্ট্যাটাস লোড করতে সমস্যা হয়েছে' });
  }
});

export default router;
