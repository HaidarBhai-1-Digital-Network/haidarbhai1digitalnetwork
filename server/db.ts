/**
 * Firebase Firestore Database Service (Production Authoritative)
 * Haidar Bhai 1 Digital Network
 *
 * Production / Netlify Policy:
 * - Strictly requires Firebase Admin SDK (Firestore) for all orders, courses,
 *   coursePurchases, status changes, and immutable event history.
 * - NEVER uses temporary JSON files (.orders_storage.json) or silent fallback in production.
 * - Fails safely with DatabaseConfigurationError if Firebase credentials are missing or invalid.
 *
 * Local Non-Production Development / Automated Tests ONLY:
 * - Uses an ephemeral in-memory Map when Firestore credentials are not yet configured
 *   outside production/Netlify so local test suites and UI previews remain operable.
 */

import crypto from 'crypto';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, Firestore, Query, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { config } from './config.js';
import {
  PaymentOrder,
  PaymentStatus,
  PaymentEvent,
  Course,
  CourseLesson,
  CourseLessonAuditAction,
  CourseLessonAuditEvent,
  LessonVideoProvider,
  CoursePurchase,
  CoursePurchaseEvent,
  PurchasePaymentStatus,
  EnrollmentStatus,
  StudentAccount,
  StudentEnrollment,
  StudentSetupTokenRecord,
  CourseResource,
  CourseResourceType,
  CourseResourceAuditAction,
  CourseResourceAuditEvent,
  ResourceUploadSession,
  AdminResourceCustomName,
  SupportBoxSettings,
  SupportBoxIntegrationSettings,
  HeroDisplayMode,
  HeroMediaSettings,
  AdminCredentialOverride,
  AdminPasswordResetChallenge,
  BkashSettings,
  BkashAccountType,
  BkashSmsReceipt,
  BkashSmsReceiptStatus,
  BkashSmsSettingsRecord,
  BkashSmsWebhookStatus,
} from './types.js';
import { INITIAL_SEED_COURSES } from './seedCourses.js';
import { resolveCourseSeoFields } from './seo.js';
import {
  slugifyCourseTitle,
  normalizeStudentEmail,
  maskEmailAddress,
  validateExternalSupportBoxUrl,
  validateHeroBannerImageUrl,
  validateHeroDisplayMode,
  validateBkashSettingsInput,
  validateBkashTrxId,
  validateDeviceId,
} from './validation.js';
import { parseHeroYouTubeUrl } from './videoEmbed.js';
import { generateRawSetupToken, hashSetupToken } from './auth.js';
import { getOrCreateAppSecret } from './appSecrets.js';

export class DatabaseConfigurationError extends Error {
  public readonly code: 'FIREBASE_NOT_CONFIGURED' | 'FIRESTORE_UNAVAILABLE';

  constructor(
    message: string,
    code: 'FIREBASE_NOT_CONFIGURED' | 'FIRESTORE_UNAVAILABLE' = 'FIREBASE_NOT_CONFIGURED'
  ) {
    super(message);
    this.name = 'DatabaseConfigurationError';
    this.code = code;
  }
}

export class ConflictError extends Error {
  public readonly code: string = 'CONFLICT';

  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

export class ShortPaymentError extends ConflictError {
  public override readonly code = 'SHORT_PAYMENT_BLOCKED';
  public readonly expectedAmount: number;
  public readonly receivedAmount: number;
  public readonly shortAmount: number;

  constructor(message: string, expectedAmount: number, receivedAmount: number, shortAmount: number) {
    super(message);
    this.name = 'ShortPaymentError';
    this.expectedAmount = expectedAmount;
    this.receivedAmount = receivedAmount;
    this.shortAmount = shortAmount;
  }
}

let firestoreDb: Firestore | null = null;
let isUsingFirestore = false;
let firestoreInitError: string | null = null;

// Attempt to initialize Firebase Admin if valid project credentials exist
if (config.firebase.isConfigured && !(!config.isProductionRuntime && config.firebase.projectMismatchWarning)) {
  try {
    if (!getApps().length) {
      initializeApp({
        credential: cert({
          projectId: config.firebase.projectId,
          clientEmail: config.firebase.clientEmail,
          privateKey: config.firebase.privateKey,
        }),
        ...(config.firebase.storageBucket ? { storageBucket: config.firebase.storageBucket } : {}),
      });
    }
    firestoreDb = getFirestore();
    isUsingFirestore = true;
    console.log('[Database] Connected securely to Google Cloud Firestore.');
    void firestoreDb
      .collection('siteSettings')
      .doc('bkash_payment')
      .get()
      .then(() => {
        console.log('[Database Live Check] Firestore read verified successfully.');
      })
      .catch((probeErr: unknown) => {
        const msg = probeErr instanceof Error ? probeErr.message : String(probeErr);
        const code =
          typeof (probeErr as { code?: unknown })?.code !== 'undefined'
            ? String((probeErr as { code?: unknown }).code)
            : '';
        if (!config.isProductionRuntime) {
          firestoreInitError = `Firestore সংযোগ ব্যর্থ (${code || 'ERROR'}): ${msg}`;
          firestoreDb = null;
          isUsingFirestore = false;
          console.warn(
            `[Database Dev Warning] Firestore live check failed (${code || 'ERROR'}): ${msg} Falling back to ephemeral in-memory store in local dev.`
          );
        } else {
          console.error('[Database Live Check ERROR]', msg);
        }
      });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    firestoreInitError = msg;
    firestoreDb = null;
    isUsingFirestore = false;
    console.error('[Database Critical] Firebase Admin initialization failed:', msg);
  }
} else if (!config.isProductionRuntime && config.firebase.projectMismatchWarning) {
  firestoreInitError = config.firebase.projectMismatchWarning;
  firestoreDb = null;
  isUsingFirestore = false;
  console.warn(
    `[Database Dev Warning] ${config.firebase.projectMismatchWarning} Falling back to ephemeral in-memory store in local dev.`
  );
} else if (config.isProductionRuntime) {
  firestoreInitError =
    config.firebase.privateKeyError ||
    'Firebase Firestore credentials are missing in production/Netlify environment.';
  console.error(
    `[Database Critical] ${firestoreInitError} Writes are safely disabled.`
  );
} else {
  firestoreInitError = config.firebase.privateKeyError || null;
  if (config.firebase.privateKeyError) {
    console.warn(
      `[Database Dev Warning] ${config.firebase.privateKeyError} Falling back to ephemeral in-memory store in local dev.`
    );
  } else {
    console.warn(
      '[Database Dev Notice] Firestore credentials not set in local dev/test; using ephemeral in-memory store (orders_storage.json removed; production requires Firestore).'
    );
  }
}

// Ephemeral in-memory stores ONLY for local non-production tests and AI Studio UI preview
const devMemoryOrders = new Map<string, PaymentOrder>();
const devMemoryCourses = new Map<string, Course>();
const devMemoryPurchases = new Map<string, CoursePurchase>();
const devMemoryLessons = new Map<string, CourseLesson>();
const devMemoryLessonAuditEvents: CourseLessonAuditEvent[] = [];
const devMemoryStudents = new Map<string, StudentAccount>();
const devMemoryEnrollments = new Map<string, StudentEnrollment>();
const devMemorySetupTokens = new Map<string, StudentSetupTokenRecord>();
const devMemoryResources = new Map<string, CourseResource>();
const devMemoryResourceAuditEvents: CourseResourceAuditEvent[] = [];
const devMemoryUploadSessions = new Map<string, ResourceUploadSession>();
const devMemoryResourceCustomNames = new Map<string, AdminResourceCustomName>();
const devMemoryCourseSectionConfigs = new Map<
  string,
  { courseId: string; activeCustomNameId: string | null; updatedAt: string }
>();
let devMemorySupportBoxSettings: SupportBoxSettings | null = null;

interface SupportBoxIntegrationRecord {
  verificationKeyHash: string;
  verificationKeyPreview: string;
  webhookSecretEncrypted: string;
  webhookSecretHash: string;
  webhookSecretPreview: string;
  outboundWebhookUrl: string;
  updatedAt: string;
  updatedBy: string;
}

let devMemorySupportBoxIntegration: SupportBoxIntegrationRecord | null = null;

function deriveSupportBoxSigningEncryptionKey(): Buffer {
  const baseSecret =
    (config.admin.jwtSecret && config.admin.jwtSecret.trim()) ||
    getOrCreateAppSecret('sessionSecret');
  return crypto.createHash('sha256').update(`hbn-sb-seal:${baseSecret}`).digest();
}

function encryptSupportBoxSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveSupportBoxSigningEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

function decryptSupportBoxSecret(sealed: string): string {
  if (!sealed || typeof sealed !== 'string') return '';
  const parts = sealed.split('.');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, cipherHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const ciphertext = Buffer.from(cipherHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveSupportBoxSigningEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

let devMemoryHeroMediaSettings: HeroMediaSettings | null = null;
let devMemoryBkashSettings: BkashSettings | null = null;
const devMemoryUsedBkashTrxIds = new Set<string>();
let devMemoryBkashSmsSettings: BkashSmsSettingsRecord | null = null;
const devMemoryBkashSmsReceipts = new Map<string, BkashSmsReceipt>();
let devMemoryAdminCredentialOverride: AdminCredentialOverride | null = null;
const devMemoryAdminResetChallenges = new Map<string, AdminPasswordResetChallenge>();
let devCoursesSeeded = false;
let seedFlightPromise: Promise<void> | null = null;

const DEFAULT_BKASH_SETTINGS: BkashSettings = {
  receiveNumber: '01738138857',
  accountType: 'personal',
  instructionNote:
    'বিকাশে নির্ধারিত টাকা Send Money করে নিচের ফর্মে আপনার নাম, ইমেইল, বিকাশ নম্বর ও TrxID সাবমিট করুন। অ্যাডমিন যাচাইয়ের পর অ্যাকাউন্ট সক্রিয় হবে।',
  updatedAt: '',
  updatedBy: '',
};

function generateLessonId(): string {
  const timeHex = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const randomHex = crypto.randomBytes(6).toString('hex');
  return `LSN-${timeHex}${randomHex}`.toUpperCase();
}

export function generateResourceId(): string {
  const timeHex = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const randomHex = crypto.randomBytes(6).toString('hex');
  return `RSC-${timeHex}${randomHex}`.toUpperCase();
}

function generateStudentId(): string {
  const timeHex = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const randomHex = crypto.randomBytes(6).toString('hex');
  return `STU-${timeHex}${randomHex}`.toUpperCase();
}

function generateAuditEventId(): string {
  const timeHex = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const randomHex = crypto.randomBytes(8).toString('hex');
  return `EVT-${timeHex}${randomHex}`.toUpperCase();
}

export function buildEnrollmentId(email: string, courseId: string): string {
  const emailHash = crypto
    .createHash('sha256')
    .update(normalizeStudentEmail(email))
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
  return `ENR-${emailHash}__${courseId}`;
}

function normalizeCourse(raw: Course): Course {
  const regularPrice =
    typeof raw.regularPrice === 'number' && Number.isFinite(raw.regularPrice) && raw.regularPrice > 0
      ? raw.regularPrice
      : raw.price;
  const discountPrice =
    typeof raw.discountPrice === 'number' && Number.isFinite(raw.discountPrice) && raw.discountPrice > 0
      ? raw.discountPrice
      : null;
  const discountEnabled = Boolean(raw.discountEnabled);
  const offerStartAt =
    typeof raw.offerStartAt === 'string' && raw.offerStartAt.trim() ? raw.offerStartAt.trim() : null;
  const offerEndAt =
    typeof raw.offerEndAt === 'string' && raw.offerEndAt.trim() ? raw.offerEndAt.trim() : null;
  const offerLabel =
    typeof raw.offerLabel === 'string' && raw.offerLabel.trim()
      ? raw.offerLabel.trim()
      : discountEnabled
      ? 'অফার চলছে'
      : null;

  const resolvedSeo = resolveCourseSeoFields(raw);

  return {
    ...raw,
    regularPrice,
    discountPrice,
    discountEnabled,
    offerStartAt,
    offerEndAt,
    offerLabel,
    currency: 'BDT',
    seoTitle: resolvedSeo.seoTitle,
    seoDescription: resolvedSeo.seoDescription,
    seoKeywords: resolvedSeo.seoKeywords,
    seoImageAlt: resolvedSeo.seoImageAlt,
  };
}

/**
 * Verifies database availability according to strict production rules:
 * - Production / Netlify: MUST have active Firestore connection (no silent fallback)
 * - Local dev / test: Firestore if configured, otherwise explicit ephemeral dev memory
 */
export function assertDatabaseReady(forProduction = config.isProductionRuntime): void {
  if (isUsingFirestore && firestoreDb) {
    return;
  }

  if (forProduction) {
    throw new DatabaseConfigurationError(
      'প্রোডাকশন ডাটাবেজ (Firebase Firestore) কনফিগার করা হয়নি। অনুগ্রহ করে সার্ভার এনভায়রনমেন্টে FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL এবং FIREBASE_PRIVATE_KEY সেট করুন।',
      config.firebase.isConfigured ? 'FIRESTORE_UNAVAILABLE' : 'FIREBASE_NOT_CONFIGURED'
    );
  }
}

export function buildPurchaseId(tranId: string): string {
  return `PUR-${tranId}`;
}

export const db = {
  isFirestore: () => isUsingFirestore,
  isReady: () => (config.isProductionRuntime ? Boolean(isUsingFirestore && firestoreDb) : true),
  getInitError: () => firestoreInitError,

  async probeFirestoreHealth(): Promise<{
    ok: boolean;
    mode: 'firestore' | 'memory';
    error: string | null;
    rawCode?: string | null;
  }> {
    if (!isUsingFirestore || !firestoreDb) {
      return {
        ok: false,
        mode: 'memory',
        error: firestoreInitError || 'Firestore ক্রেডেনশিয়াল এখনো কনফিগার করা হয়নি।',
      };
    }

    if (config.firebase.projectMismatchWarning) {
      return {
        ok: false,
        mode: 'firestore',
        error: config.firebase.projectMismatchWarning,
        rawCode: 'PROJECT_MISMATCH',
      };
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore connection timed out (5000ms)')), 5000)
      );
      await Promise.race([
        firestoreDb.collection('siteSettings').doc('bkash_payment').get(),
        timeoutPromise,
      ]);
      return { ok: true, mode: 'firestore', error: null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const code =
        typeof (err as { code?: unknown })?.code !== 'undefined'
          ? String((err as { code?: unknown }).code)
          : '';
      const lower = `${code} ${msg}`.toLowerCase();

      if (code === '5' || lower.includes('not_found') || lower.includes('database (default) does not exist')) {
        return {
          ok: false,
          mode: 'firestore',
          rawCode: 'NOT_FOUND',
          error:
            "Cloud Firestore ডাটাবেজ '(default)' পাওয়া যায়নি (NOT_FOUND)। Firebase Console > Firestore Database থেকে ডাটাবেজ তৈরি আছে কি না এবং FIREBASE_PROJECT_ID সঠিক প্রজেক্টের কি না যাচাই করুন।",
        };
      }
      if (lower.includes('invalid_grant') || code === '16' || lower.includes('unauthenticated')) {
        return {
          ok: false,
          mode: 'firestore',
          rawCode: 'UNAUTHENTICATED',
          error:
            'FIREBASE_CLIENT_EMAIL এবং FIREBASE_PRIVATE_KEY মিলছে না বা কী-টি বাতিল হয়ে গেছে (invalid_grant)। নতুন প্রজেক্টের JSON থেকে ইমেইল ও প্রাইভেট কী দুটোই দিন।',
        };
      }
      if (code === '7' || lower.includes('permission_denied')) {
        return {
          ok: false,
          mode: 'firestore',
          rawCode: 'PERMISSION_DENIED',
          error:
            'Service Account-টির Firestore অ্যাক্সেস অনুমতি নেই (PERMISSION_DENIED)। FIREBASE_PROJECT_ID ও FIREBASE_CLIENT_EMAIL একই প্রজেক্টের কি না দেখুন।',
        };
      }

      return {
        ok: false,
        mode: 'firestore',
        rawCode: code || 'FIRESTORE_ERROR',
        error: `Firestore সংযোগ ত্রুটি: ${msg}`,
      };
    }
  },

  // =========================================================================
  // PAYMENT ORDERS (`orders/{tranId}`)
  // =========================================================================

  async createOrder(order: PaymentOrder): Promise<PaymentOrder> {
    assertDatabaseReady();

    const cleanOrder: PaymentOrder = {
      ...order,
      createdAt: order.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      events: order.events || [],
    };

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('orders').doc(cleanOrder.tranId).set(cleanOrder);
      return cleanOrder;
    }

    devMemoryOrders.set(cleanOrder.tranId, cleanOrder);
    return cleanOrder;
  },

  async getOrder(tranId: string): Promise<PaymentOrder | null> {
    if (!tranId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('orders').doc(tranId).get();
      if (snap.exists) {
        return snap.data() as PaymentOrder;
      }
      return null;
    }

    return devMemoryOrders.get(tranId) || null;
  },

  async updateOrderStatus(
    tranId: string,
    newStatus: PaymentStatus,
    event: PaymentEvent,
    additionalData: Partial<PaymentOrder> = {}
  ): Promise<PaymentOrder | null> {
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const docRef = firestoreDb.collection('orders').doc(tranId);
      const updatedOrder = await firestoreDb.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as PaymentOrder;
        // Strict invariant: NEVER downgrade a paid order, and never duplicate paid transitions
        if (existing.status === 'paid') {
          if (newStatus !== 'paid' || event.source !== 'admin_action') {
            return existing;
          }
        }

        const now = new Date().toISOString();
        const safeEvent: PaymentEvent = {
          ...event,
          fromStatus: existing.status,
        };
        const updated: PaymentOrder = {
          ...existing,
          ...additionalData,
          status: newStatus,
          updatedAt: now,
          events: [...(existing.events || []), safeEvent],
        };

        if (newStatus === 'paid' && !updated.paidAt) {
          updated.paidAt = now;
        } else if (newStatus === 'failed' && !updated.failedAt) {
          updated.failedAt = now;
        }

        tx.set(docRef, updated);
        return updated;
      });
      return updatedOrder;
    }

    const existing = devMemoryOrders.get(tranId) || null;
    if (!existing) return null;

    if (existing.status === 'paid') {
      if (newStatus !== 'paid' || event.source !== 'admin_action') {
        return existing;
      }
    }

    const now = new Date().toISOString();
    const safeEvent: PaymentEvent = {
      ...event,
      fromStatus: existing.status,
    };
    const updated: PaymentOrder = {
      ...existing,
      ...additionalData,
      status: newStatus,
      updatedAt: now,
      events: [...(existing.events || []), safeEvent],
    };

    if (newStatus === 'paid' && !updated.paidAt) {
      updated.paidAt = now;
    } else if (newStatus === 'failed' && !updated.failedAt) {
      updated.failedAt = now;
    }

    devMemoryOrders.set(tranId, updated);
    return updated;
  },

  /**
   * Atomically transitions an order ONLY if its current status is in `allowedFromStatuses`.
   * Strictly prevents concurrent race overwrites and never downgrades `paid` orders.
   */
  async transitionOrderStatusConditional(
    tranId: string,
    allowedFromStatuses: PaymentStatus[],
    newStatus: PaymentStatus,
    event: PaymentEvent,
    additionalData: Partial<PaymentOrder> = {}
  ): Promise<{
    order: PaymentOrder | null;
    transitioned: boolean;
    reason?: 'not_found' | 'already_paid' | 'already_in_target_status' | 'invalid_state';
  }> {
    assertDatabaseReady();

    const applyConditional = (existing: PaymentOrder | null) => {
      if (!existing) {
        return { order: null, transitioned: false, reason: 'not_found' as const };
      }
      if (existing.status === 'paid') {
        return { order: existing, transitioned: false, reason: 'already_paid' as const };
      }
      if (existing.status === newStatus) {
        return { order: existing, transitioned: false, reason: 'already_in_target_status' as const };
      }
      if (!allowedFromStatuses.includes(existing.status)) {
        return { order: existing, transitioned: false, reason: 'invalid_state' as const };
      }

      const now = new Date().toISOString();
      const safeEvent: PaymentEvent = {
        ...event,
        fromStatus: existing.status,
        toStatus: newStatus,
      };
      const merged: PaymentOrder = {
        ...existing,
        ...additionalData,
        status: newStatus,
        updatedAt: now,
        events: [...(existing.events || []), safeEvent],
      };

      if (newStatus === 'paid' && !merged.paidAt) {
        merged.paidAt = now;
      } else if (newStatus === 'failed' && !merged.failedAt) {
        merged.failedAt = now;
      }

      const updated = Object.fromEntries(
        Object.entries(merged).filter(([, value]) => value !== undefined)
      ) as PaymentOrder;

      return { order: updated, transitioned: true };
    };

    if (isUsingFirestore && firestoreDb) {
      const docRef = firestoreDb.collection('orders').doc(tranId);
      return firestoreDb.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const existing = snap.exists ? (snap.data() as PaymentOrder) : null;
        const result = applyConditional(existing);
        if (result.transitioned && result.order) {
          tx.set(docRef, result.order);
        }
        return result;
      });
    }

    const existing = devMemoryOrders.get(tranId) || null;
    const result = applyConditional(existing);
    if (result.transitioned && result.order) {
      devMemoryOrders.set(tranId, result.order);
    }
    return result;
  },

  async listOrders(options: {
    page?: number;
    limit?: number;
    status?: PaymentStatus;
    search?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{ orders: PaymentOrder[]; total: number; page: number; totalPages: number }> {
    assertDatabaseReady();

    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));

    let allOrders: PaymentOrder[] = [];

    if (isUsingFirestore && firestoreDb) {
      let query: Query = firestoreDb.collection('orders');
      if (options.status) {
        query = query.where('status', '==', options.status);
      }
      const snap = await query.get();
      allOrders = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as PaymentOrder);
    } else {
      allOrders = Array.from(devMemoryOrders.values());
    }

    if (options.status) {
      allOrders = allOrders.filter((o) => o.status === options.status);
    }

    if (options.search) {
      const q = options.search.trim().toLowerCase();
      allOrders = allOrders.filter(
        (o) =>
          o.tranId.toLowerCase().includes(q) ||
          o.customerEmail.toLowerCase().includes(q) ||
          o.customerPhone.includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          (o.courseTitleSnapshot || '').toLowerCase().includes(q) ||
          (o.bkashTrxId || '').toLowerCase().includes(q) ||
          (o.bankTrxId || '').toLowerCase().includes(q) ||
          (o.deviceId || '').toLowerCase().includes(q)
      );
    }

    if (options.startDate) {
      const startMs = new Date(options.startDate).getTime();
      if (!Number.isNaN(startMs)) {
        allOrders = allOrders.filter((o) => new Date(o.createdAt).getTime() >= startMs);
      }
    }
    if (options.endDate) {
      const endMs = new Date(`${options.endDate}T23:59:59.999Z`).getTime();
      if (!Number.isNaN(endMs)) {
        allOrders = allOrders.filter((o) => new Date(o.createdAt).getTime() <= endMs);
      }
    }

    allOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = allOrders.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const start = (page - 1) * limit;
    const paginated = allOrders.slice(start, start + limit);

    return {
      orders: paginated,
      total,
      page,
      totalPages,
    };
  },

  async getStats(): Promise<{
    totalRevenue: number;
    totalCount: number;
    paidCount: number;
    pendingCount: number;
    failedCount: number;
    cancelledCount: number;
    reviewRequiredCount: number;
  }> {
    assertDatabaseReady();

    let allOrders: PaymentOrder[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('orders').get();
      allOrders = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as PaymentOrder);
    } else {
      allOrders = Array.from(devMemoryOrders.values());
    }

    let totalRevenue = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let cancelledCount = 0;
    let reviewRequiredCount = 0;

    for (const o of allOrders) {
      if (o.status === 'paid') {
        paidCount++;
        totalRevenue += o.amount;
      } else if (o.status === 'pending' || o.status === 'redirected') {
        pendingCount++;
      } else if (o.status === 'failed') {
        failedCount++;
      } else if (o.status === 'cancelled') {
        cancelledCount++;
      } else if (o.status === 'review_required') {
        reviewRequiredCount++;
      }
    }

    return {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalCount: allOrders.length,
      paidCount,
      pendingCount,
      failedCount,
      cancelledCount,
      reviewRequiredCount,
    };
  },

  // =========================================================================
  // COURSES (`courses/{courseId}`)
  // =========================================================================

  /**
   * Idempotently seeds the 5 initial courses into Firestore (or dev memory)
   * ONLY if they do not already exist. Safe against concurrent calls and
   * never duplicates existing courses or overwrites admin edits.
   */
  async ensureInitialCoursesSeeded(): Promise<void> {
    assertDatabaseReady();

    if (seedFlightPromise) {
      await seedFlightPromise;
      return;
    }

    seedFlightPromise = (async () => {
      const now = new Date().toISOString();

      if (isUsingFirestore && firestoreDb) {
        const fs = firestoreDb;
        const metaRef = fs.collection('system_meta').doc('courses_seed_v4');

        await fs.runTransaction(async (tx) => {
          const metaSnap = await tx.get(metaRef);
          if (metaSnap.exists) {
            return;
          }

          const coursesSnap = await tx.get(fs.collection('courses'));
          const existingIds = new Set<string>();
          const existingSlugs = new Set<string>();
          const seedById = new Map(INITIAL_SEED_COURSES.map((s) => [s.id, s]));

          for (const d of coursesSnap.docs) {
            const data = d.data() as Course;
            existingIds.add(d.id);
            if (data.slug) existingSlugs.add(data.slug.toLowerCase());

            const seedDef = seedById.get(d.id);
            const isLegacySeedWithoutDiscount =
              seedDef &&
              seedDef.discountEnabled &&
              (data.discountEnabled === undefined ||
                (data.discountEnabled === false && data.discountPrice == null && data.offerEndAt == null));

            if (isLegacySeedWithoutDiscount) {
              tx.set(
                d.ref,
                {
                  regularPrice: seedDef.regularPrice,
                  discountPrice: seedDef.discountPrice,
                  discountEnabled: seedDef.discountEnabled,
                  offerStartAt: seedDef.offerStartAt,
                  offerEndAt: seedDef.offerEndAt,
                  offerLabel: seedDef.offerLabel,
                },
                { merge: true }
              );
            }
          }

          for (const seed of INITIAL_SEED_COURSES) {
            if (!existingIds.has(seed.id) && !existingSlugs.has(seed.slug.toLowerCase())) {
              const docData: Course = {
                ...seed,
                createdAt: now,
                updatedAt: now,
              };
              tx.set(fs.collection('courses').doc(seed.id), docData);
              existingIds.add(seed.id);
              existingSlugs.add(seed.slug.toLowerCase());
            }
          }

          tx.set(metaRef, {
            seededAt: now,
            seedVersion: 4,
            initialIds: INITIAL_SEED_COURSES.map((c) => c.id),
          });
        });
        return;
      }

      // Ephemeral local dev/test memory seeding (idempotent)
      if (!devCoursesSeeded) {
        const existingSlugs = new Set(
          Array.from(devMemoryCourses.values()).map((c) => c.slug.toLowerCase())
        );

        for (const seed of INITIAL_SEED_COURSES) {
          if (!devMemoryCourses.has(seed.id) && !existingSlugs.has(seed.slug.toLowerCase())) {
            devMemoryCourses.set(seed.id, {
              ...seed,
              createdAt: now,
              updatedAt: now,
            });
            existingSlugs.add(seed.slug.toLowerCase());
          }
        }
        devCoursesSeeded = true;
      }
    })();

    try {
      await seedFlightPromise;
    } finally {
      seedFlightPromise = null;
    }
  },

  async listAllCoursesRaw(): Promise<Course[]> {
    await db.ensureInitialCoursesSeeded();

    let courses: Course[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('courses').get();
      courses = snap.docs.map((d: QueryDocumentSnapshot) => normalizeCourse(d.data() as Course));
    } else {
      courses = Array.from(devMemoryCourses.values()).map(normalizeCourse);
    }

    courses.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    return courses;
  },

  async listPublicCourses(): Promise<Course[]> {
    const all = await db.listAllCoursesRaw();
    return all.filter((c) => c.isPublished === true && c.isArchived === false);
  },

  async getCourseById(id: string): Promise<Course | null> {
    if (!id) return null;
    await db.ensureInitialCoursesSeeded();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('courses').doc(id).get();
      return snap.exists ? normalizeCourse(snap.data() as Course) : null;
    }

    const found = devMemoryCourses.get(id);
    return found ? normalizeCourse(found) : null;
  },

  async getCourseByIdOrSlug(idOrSlug: string): Promise<Course | null> {
    if (!idOrSlug) return null;
    const cleaned = idOrSlug.trim();
    const byId = await db.getCourseById(cleaned);
    if (byId) return byId;

    const lowerSlug = cleaned.toLowerCase();
    const all = await db.listAllCoursesRaw();
    return all.find((c) => c.slug.toLowerCase() === lowerSlug) || null;
  },

  async getPublicCourse(idOrSlug: string): Promise<Course | null> {
    const course = await db.getCourseByIdOrSlug(idOrSlug);
    if (!course || !course.isPublished || course.isArchived) {
      return null;
    }
    return course;
  },

  async listAdminCourses(options: {
    filter?: 'all' | 'published' | 'unpublished' | 'archived';
    search?: string;
  } = {}): Promise<Course[]> {
    let courses = await db.listAllCoursesRaw();

    if (options.filter === 'published') {
      courses = courses.filter((c) => c.isPublished && !c.isArchived);
    } else if (options.filter === 'unpublished') {
      courses = courses.filter((c) => !c.isPublished && !c.isArchived);
    } else if (options.filter === 'archived') {
      courses = courses.filter((c) => c.isArchived);
    }

    if (options.search) {
      const q = options.search.trim().toLowerCase();
      courses = courses.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.slug.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.shortDescription.toLowerCase().includes(q)
      );
    }

    return courses;
  },

  async createCourse(input: {
    id?: string;
    slug: string;
    title: string;
    shortDescription: string;
    fullDescription: string;
    imageUrl: string;
    category: string;
    features: string[];
    price: number;
    regularPrice?: number;
    discountPrice?: number | null;
    discountEnabled?: boolean;
    offerStartAt?: string | null;
    offerEndAt?: string | null;
    offerLabel?: string | null;
    isPublished: boolean;
    isArchived: boolean;
    sortOrder: number;
    seoTitle?: string;
    seoDescription?: string;
    seoKeywords?: string[];
    seoImageAlt?: string;
  }): Promise<Course> {
    await db.ensureInitialCoursesSeeded();
    const now = new Date().toISOString();
    const cleanSlug = slugifyCourseTitle(input.slug);
    const courseId = input.id ? slugifyCourseTitle(input.id) : cleanSlug;

    if (!courseId || !cleanSlug) {
      throw new ConflictError('কোর্সের বৈধ আইডি ও স্লাগ নির্ধারণ করা যায়নি।');
    }

    const normalizedPrice = Math.round(input.price * 100) / 100;
    const normalizedRegular =
      typeof input.regularPrice === 'number' && Number.isFinite(input.regularPrice) && input.regularPrice > 0
        ? Math.round(input.regularPrice * 100) / 100
        : normalizedPrice;
    const normalizedDiscount =
      typeof input.discountPrice === 'number' && Number.isFinite(input.discountPrice) && input.discountPrice > 0
        ? Math.round(input.discountPrice * 100) / 100
        : null;
    const discountEnabled = Boolean(input.discountEnabled);
    const cleanOfferLabel =
      typeof input.offerLabel === 'string' && input.offerLabel.trim()
        ? input.offerLabel.trim()
        : discountEnabled
        ? 'অফার চলছে'
        : null;

    const resolvedSeo = resolveCourseSeoFields({
      id: courseId,
      slug: cleanSlug,
      title: input.title,
      category: input.category,
      shortDescription: input.shortDescription,
      fullDescription: input.fullDescription,
      features: input.features,
      seoTitle: input.seoTitle,
      seoDescription: input.seoDescription,
      seoKeywords: input.seoKeywords,
      seoImageAlt: input.seoImageAlt,
    });

    const newCourse: Course = {
      id: courseId,
      slug: cleanSlug,
      title: input.title,
      shortDescription: input.shortDescription,
      fullDescription: input.fullDescription,
      imageUrl: input.imageUrl,
      category: input.category,
      features: input.features,
      price: normalizedPrice,
      regularPrice: normalizedRegular,
      discountPrice: normalizedDiscount,
      discountEnabled,
      offerStartAt: input.offerStartAt || null,
      offerEndAt: input.offerEndAt || null,
      offerLabel: cleanOfferLabel,
      currency: 'BDT',
      isPublished: input.isArchived ? false : Boolean(input.isPublished),
      isArchived: Boolean(input.isArchived),
      sortOrder: input.sortOrder,
      seoTitle: resolvedSeo.seoTitle,
      seoDescription: resolvedSeo.seoDescription,
      seoKeywords: resolvedSeo.seoKeywords,
      seoImageAlt: resolvedSeo.seoImageAlt,
      createdAt: now,
      updatedAt: now,
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        const allSnap = await tx.get(fs.collection('courses'));
        for (const docSnap of allSnap.docs) {
          const existing = docSnap.data() as Course;
          if (docSnap.id === courseId) {
            throw new ConflictError('এই কোর্স আইডি বা স্লাগ ইতিমধ্যেই বিদ্যমান। ভিন্ন স্লাগ ব্যবহার করুন।');
          }
          if (existing.slug.toLowerCase() === cleanSlug.toLowerCase()) {
            throw new ConflictError('এই স্লাগ (slug) ইতিমধ্যেই অন্য একটি কোর্সে ব্যবহৃত হচ্ছে।');
          }
        }
        tx.set(fs.collection('courses').doc(courseId), newCourse);
      });
      return newCourse;
    }

    // Ephemeral dev/test memory uniqueness check
    if (devMemoryCourses.has(courseId)) {
      throw new ConflictError('এই কোর্স আইডি বা স্লাগ ইতিমধ্যেই বিদ্যমান। ভিন্ন স্লাগ ব্যবহার করুন।');
    }
    for (const existing of devMemoryCourses.values()) {
      if (existing.slug.toLowerCase() === cleanSlug.toLowerCase()) {
        throw new ConflictError('এই স্লাগ (slug) ইতিমধ্যেই অন্য একটি কোর্সে ব্যবহৃত হচ্ছে।');
      }
    }

    devMemoryCourses.set(courseId, newCourse);
    return newCourse;
  },

  async updateCourse(
    id: string,
    patch: {
      slug?: string;
      title?: string;
      shortDescription?: string;
      fullDescription?: string;
      imageUrl?: string;
      category?: string;
      features?: string[];
      price?: number;
      regularPrice?: number;
      discountPrice?: number | null;
      discountEnabled?: boolean;
      offerStartAt?: string | null;
      offerEndAt?: string | null;
      offerLabel?: string | null;
      isPublished?: boolean;
      isArchived?: boolean;
      sortOrder?: number;
      seoTitle?: string;
      seoDescription?: string;
      seoKeywords?: string[];
      seoImageAlt?: string;
    }
  ): Promise<Course | null> {
    await db.ensureInitialCoursesSeeded();
    const now = new Date().toISOString();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      const updated = await fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courses').doc(id);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as Course;
        const nextSlug = patch.slug ? slugifyCourseTitle(patch.slug) : existing.slug;

        if (nextSlug.toLowerCase() !== existing.slug.toLowerCase()) {
          const allSnap = await tx.get(fs.collection('courses'));
          for (const d of allSnap.docs) {
            if (d.id !== id) {
              const other = d.data() as Course;
              if (other.slug.toLowerCase() === nextSlug.toLowerCase()) {
                throw new ConflictError('এই স্লাগ (slug) ইতিমধ্যেই অন্য একটি কোর্সে ব্যবহৃত হচ্ছে।');
              }
            }
          }
        }

        const nextArchived = patch.isArchived !== undefined ? Boolean(patch.isArchived) : existing.isArchived;
        const nextPublished = nextArchived
          ? false
          : patch.isPublished !== undefined
          ? Boolean(patch.isPublished)
          : existing.isPublished;

        const nextPrice = patch.price !== undefined ? Math.round(patch.price * 100) / 100 : existing.price;
        const normalizedExisting = normalizeCourse(existing);
        const nextRegular =
          patch.regularPrice !== undefined
            ? Math.round(patch.regularPrice * 100) / 100
            : patch.price !== undefined && !normalizedExisting.discountEnabled
            ? nextPrice
            : normalizedExisting.regularPrice;

        const nextDiscountEnabled =
          patch.discountEnabled !== undefined
            ? Boolean(patch.discountEnabled)
            : normalizedExisting.discountEnabled;

        const nextOfferLabel =
          patch.offerLabel !== undefined
            ? patch.offerLabel && patch.offerLabel.trim()
              ? patch.offerLabel.trim()
              : nextDiscountEnabled
              ? 'অফার চলছে'
              : null
            : normalizedExisting.offerLabel;

        const resolvedSeo = resolveCourseSeoFields({
          id: existing.id,
          slug: nextSlug,
          title: patch.title !== undefined ? patch.title : normalizedExisting.title,
          category: patch.category !== undefined ? patch.category : normalizedExisting.category,
          shortDescription:
            patch.shortDescription !== undefined
              ? patch.shortDescription
              : normalizedExisting.shortDescription,
          fullDescription:
            patch.fullDescription !== undefined
              ? patch.fullDescription
              : normalizedExisting.fullDescription,
          features: patch.features !== undefined ? patch.features : normalizedExisting.features,
          seoTitle: patch.seoTitle !== undefined ? patch.seoTitle : normalizedExisting.seoTitle,
          seoDescription:
            patch.seoDescription !== undefined
              ? patch.seoDescription
              : normalizedExisting.seoDescription,
          seoKeywords:
            patch.seoKeywords !== undefined ? patch.seoKeywords : normalizedExisting.seoKeywords,
          seoImageAlt:
            patch.seoImageAlt !== undefined ? patch.seoImageAlt : normalizedExisting.seoImageAlt,
        });

        const nextCourse: Course = {
          ...normalizedExisting,
          ...patch,
          id: existing.id,
          slug: nextSlug,
          price: nextPrice,
          regularPrice: nextRegular,
          discountPrice:
            patch.discountPrice !== undefined
              ? patch.discountPrice === null
                ? null
                : Math.round(patch.discountPrice * 100) / 100
              : normalizedExisting.discountPrice,
          discountEnabled: nextDiscountEnabled,
          offerStartAt:
            patch.offerStartAt !== undefined ? patch.offerStartAt : normalizedExisting.offerStartAt,
          offerEndAt:
            patch.offerEndAt !== undefined ? patch.offerEndAt : normalizedExisting.offerEndAt,
          offerLabel: nextOfferLabel,
          currency: 'BDT',
          isArchived: nextArchived,
          isPublished: nextPublished,
          seoTitle: resolvedSeo.seoTitle,
          seoDescription: resolvedSeo.seoDescription,
          seoKeywords: resolvedSeo.seoKeywords,
          seoImageAlt: resolvedSeo.seoImageAlt,
          updatedAt: now,
        };

        tx.set(docRef, nextCourse);
        return nextCourse;
      });
      return updated;
    }

    const existing = devMemoryCourses.get(id);
    if (!existing) return null;

    const nextSlug = patch.slug ? slugifyCourseTitle(patch.slug) : existing.slug;
    if (nextSlug.toLowerCase() !== existing.slug.toLowerCase()) {
      for (const other of devMemoryCourses.values()) {
        if (other.id !== id && other.slug.toLowerCase() === nextSlug.toLowerCase()) {
          throw new ConflictError('এই স্লাগ (slug) ইতিমধ্যেই অন্য একটি কোর্সে ব্যবহৃত হচ্ছে।');
        }
      }
    }

    const nextArchived = patch.isArchived !== undefined ? Boolean(patch.isArchived) : existing.isArchived;
    const nextPublished = nextArchived
      ? false
      : patch.isPublished !== undefined
      ? Boolean(patch.isPublished)
      : existing.isPublished;

    const nextPrice = patch.price !== undefined ? Math.round(patch.price * 100) / 100 : existing.price;
    const normalizedExisting = normalizeCourse(existing);
    const nextRegular =
      patch.regularPrice !== undefined
        ? Math.round(patch.regularPrice * 100) / 100
        : patch.price !== undefined && !normalizedExisting.discountEnabled
        ? nextPrice
        : normalizedExisting.regularPrice;

    const nextDiscountEnabled =
      patch.discountEnabled !== undefined
        ? Boolean(patch.discountEnabled)
        : normalizedExisting.discountEnabled;

    const nextOfferLabel =
      patch.offerLabel !== undefined
        ? patch.offerLabel && patch.offerLabel.trim()
          ? patch.offerLabel.trim()
          : nextDiscountEnabled
          ? 'অফার চলছে'
          : null
        : normalizedExisting.offerLabel;

    const resolvedSeo = resolveCourseSeoFields({
      id: existing.id,
      slug: nextSlug,
      title: patch.title !== undefined ? patch.title : normalizedExisting.title,
      category: patch.category !== undefined ? patch.category : normalizedExisting.category,
      shortDescription:
        patch.shortDescription !== undefined
          ? patch.shortDescription
          : normalizedExisting.shortDescription,
      fullDescription:
        patch.fullDescription !== undefined
          ? patch.fullDescription
          : normalizedExisting.fullDescription,
      features: patch.features !== undefined ? patch.features : normalizedExisting.features,
      seoTitle: patch.seoTitle !== undefined ? patch.seoTitle : normalizedExisting.seoTitle,
      seoDescription:
        patch.seoDescription !== undefined
          ? patch.seoDescription
          : normalizedExisting.seoDescription,
      seoKeywords:
        patch.seoKeywords !== undefined ? patch.seoKeywords : normalizedExisting.seoKeywords,
      seoImageAlt:
        patch.seoImageAlt !== undefined ? patch.seoImageAlt : normalizedExisting.seoImageAlt,
    });

    const nextCourse: Course = {
      ...normalizedExisting,
      ...patch,
      id: existing.id,
      slug: nextSlug,
      price: nextPrice,
      regularPrice: nextRegular,
      discountPrice:
        patch.discountPrice !== undefined
          ? patch.discountPrice === null
            ? null
            : Math.round(patch.discountPrice * 100) / 100
          : normalizedExisting.discountPrice,
      discountEnabled: nextDiscountEnabled,
      offerStartAt:
        patch.offerStartAt !== undefined ? patch.offerStartAt : normalizedExisting.offerStartAt,
      offerEndAt:
        patch.offerEndAt !== undefined ? patch.offerEndAt : normalizedExisting.offerEndAt,
      offerLabel: nextOfferLabel,
      currency: 'BDT',
      isArchived: nextArchived,
      isPublished: nextPublished,
      seoTitle: resolvedSeo.seoTitle,
      seoDescription: resolvedSeo.seoDescription,
      seoKeywords: resolvedSeo.seoKeywords,
      seoImageAlt: resolvedSeo.seoImageAlt,
      updatedAt: now,
    };

    devMemoryCourses.set(id, nextCourse);
    return nextCourse;
  },

  async archiveCourse(id: string): Promise<Course | null> {
    return db.updateCourse(id, { isArchived: true, isPublished: false });
  },

  async restoreCourse(id: string): Promise<Course | null> {
    return db.updateCourse(id, { isArchived: false });
  },

  async setCoursePublishState(id: string, isPublished: boolean): Promise<Course | null> {
    const existing = await db.getCourseById(id);
    if (!existing) return null;
    if (existing.isArchived && isPublished) {
      throw new ConflictError('আর্কাইভ করা কোর্স সরাসরি প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
    }
    return db.updateCourse(id, { isPublished });
  },

  // =========================================================================
  // COURSE PURCHASES (`coursePurchases/{purchaseId}`)
  // =========================================================================

  async createCoursePurchase(purchase: CoursePurchase): Promise<CoursePurchase> {
    assertDatabaseReady();

    const clean: CoursePurchase = {
      ...purchase,
      createdAt: purchase.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      events: purchase.events || [],
    };

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('coursePurchases').doc(clean.purchaseId).set(clean);
      return clean;
    }

    devMemoryPurchases.set(clean.purchaseId, clean);
    return clean;
  },

  async getCoursePurchase(purchaseId: string): Promise<CoursePurchase | null> {
    if (!purchaseId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('coursePurchases').doc(purchaseId).get();
      return snap.exists ? (snap.data() as CoursePurchase) : null;
    }

    return devMemoryPurchases.get(purchaseId) || null;
  },

  async getCoursePurchaseByTranId(tranId: string): Promise<CoursePurchase | null> {
    if (!tranId) return null;
    return db.getCoursePurchase(buildPurchaseId(tranId));
  },

  /**
   * Idempotently creates or updates the CoursePurchase record corresponding to a PaymentOrder.
   * Never creates duplicate purchase records on repeated callbacks and never auto-activates
   * unimplemented course portal access (`enrollmentStatus` remains `not_enrolled`).
   */
  async syncCoursePurchaseWithOrder(
    order: PaymentOrder,
    newPaymentStatus: PurchasePaymentStatus,
    event: CoursePurchaseEvent,
    additional: Partial<Pick<CoursePurchase, 'paymentMethod' | 'bankTrxId' | 'gatewayTrackId'>> = {}
  ): Promise<CoursePurchase | null> {
    if (!order.courseId) return null;
    assertDatabaseReady();

    const purchaseId = order.purchaseId || buildPurchaseId(order.tranId);
    const now = new Date().toISOString();

    if (isUsingFirestore && firestoreDb) {
      const docRef = firestoreDb.collection('coursePurchases').doc(purchaseId);
      const result = await firestoreDb.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) {
          const created: CoursePurchase = {
            purchaseId,
            courseId: order.courseId!,
            courseTitleSnapshot: order.courseTitleSnapshot || order.description || 'Course',
            customerName: order.customerName,
            customerEmail: order.customerEmail,
            customerPhone: order.customerPhone,
            verifiedAmount: order.amount,
            currency: 'BDT',
            tranId: order.tranId,
            paymentStatus: newPaymentStatus,
            enrollmentStatus: 'not_enrolled',
            paymentMethod: additional.paymentMethod || order.paymentMethod,
            bankTrxId: additional.bankTrxId || order.bankTrxId,
            gatewayTrackId: additional.gatewayTrackId || order.gatewayTrackId,
            createdAt: order.createdAt || now,
            updatedAt: now,
            ...(newPaymentStatus === 'paid' ? { paidAt: order.paidAt || now } : {}),
            events: [event],
          };
          tx.set(docRef, created);
          return created;
        }

        const existing = snap.data() as CoursePurchase;
        // Strict idempotency guard: if already paid, never downgrade or duplicate paid event.
        // Also avoid duplicating identical status transitions or flipping terminal non-paid states.
        if (existing.paymentStatus === 'paid') {
          return existing;
        }
        if (existing.paymentStatus === newPaymentStatus) {
          return existing;
        }
        if (
          (existing.paymentStatus === 'failed' ||
            existing.paymentStatus === 'cancelled' ||
            existing.paymentStatus === 'review_required') &&
          newPaymentStatus !== 'paid'
        ) {
          return existing;
        }

        const updated: CoursePurchase = {
          ...existing,
          ...additional,
          paymentStatus: newPaymentStatus,
          updatedAt: now,
          events: [...(existing.events || []), event],
        };
        if (newPaymentStatus === 'paid' && !updated.paidAt) {
          updated.paidAt = order.paidAt || now;
        }
        tx.set(docRef, updated);
        return updated;
      });
      return result;
    }

    const existing = devMemoryPurchases.get(purchaseId);
    if (!existing) {
      const created: CoursePurchase = {
        purchaseId,
        courseId: order.courseId,
        courseTitleSnapshot: order.courseTitleSnapshot || order.description || 'Course',
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        verifiedAmount: order.amount,
        currency: 'BDT',
        tranId: order.tranId,
        paymentStatus: newPaymentStatus,
        enrollmentStatus: 'not_enrolled',
        paymentMethod: additional.paymentMethod || order.paymentMethod,
        bankTrxId: additional.bankTrxId || order.bankTrxId,
        gatewayTrackId: additional.gatewayTrackId || order.gatewayTrackId,
        createdAt: order.createdAt || now,
        updatedAt: now,
        ...(newPaymentStatus === 'paid' ? { paidAt: order.paidAt || now } : {}),
        events: [event],
      };
      devMemoryPurchases.set(purchaseId, created);
      return created;
    }

    if (existing.paymentStatus === 'paid') {
      return existing;
    }
    if (existing.paymentStatus === newPaymentStatus) {
      return existing;
    }
    if (
      (existing.paymentStatus === 'failed' ||
        existing.paymentStatus === 'cancelled' ||
        existing.paymentStatus === 'review_required') &&
      newPaymentStatus !== 'paid'
    ) {
      return existing;
    }

    const updated: CoursePurchase = {
      ...existing,
      ...additional,
      paymentStatus: newPaymentStatus,
      updatedAt: now,
      events: [...(existing.events || []), event],
    };
    if (newPaymentStatus === 'paid' && !updated.paidAt) {
      updated.paidAt = order.paidAt || now;
    }
    devMemoryPurchases.set(purchaseId, updated);
    return updated;
  },

  /**
   * Admin-only API operation: updates ONLY enrollmentStatus with an audit event.
   * Never modifies paymentStatus or verifiedAmount.
   */
  async updateCoursePurchaseEnrollment(
    purchaseId: string,
    enrollmentStatus: EnrollmentStatus,
    adminEmail: string,
    note?: string
  ): Promise<CoursePurchase | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();

    const makeEvent = (fromStatus: string): CoursePurchaseEvent => ({
      timestamp: now,
      type: 'enrollment_status',
      fromStatus,
      toStatus: enrollmentStatus,
      source: 'admin_action',
      note:
        note?.trim() ||
        `Enrollment status updated from ${fromStatus} to ${enrollmentStatus} by ${adminEmail}`,
    });

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('coursePurchases').doc(purchaseId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CoursePurchase;
        const enrollId = buildEnrollmentId(existing.customerEmail, existing.courseId);
        const enrollRef = fs.collection('studentEnrollments').doc(enrollId);
        const enrollSnap = await tx.get(enrollRef);

        const updated: CoursePurchase = {
          ...existing,
          enrollmentStatus,
          updatedAt: now,
          events: [...(existing.events || []), makeEvent(existing.enrollmentStatus)],
        };
        tx.set(docRef, updated);

        if (enrollSnap.exists) {
          const enrollData = enrollSnap.data() as StudentEnrollment;
          tx.set(enrollRef, {
            ...enrollData,
            enrollmentStatus,
            updatedAt: now,
          });
        }
        return updated;
      });
    }

    const existing = devMemoryPurchases.get(purchaseId);
    if (!existing) return null;

    const updated: CoursePurchase = {
      ...existing,
      enrollmentStatus,
      updatedAt: now,
      events: [...(existing.events || []), makeEvent(existing.enrollmentStatus)],
    };
    devMemoryPurchases.set(purchaseId, updated);

    const enrollId = buildEnrollmentId(existing.customerEmail, existing.courseId);
    const existingEnrollment = devMemoryEnrollments.get(enrollId);
    if (existingEnrollment) {
      devMemoryEnrollments.set(enrollId, {
        ...existingEnrollment,
        enrollmentStatus,
        updatedAt: now,
      });
    }
    return updated;
  },

  async listCoursePurchases(options: {
    page?: number;
    limit?: number;
    courseId?: string;
    paymentStatus?: PurchasePaymentStatus;
    enrollmentStatus?: EnrollmentStatus;
    search?: string;
    startDate?: string;
    endDate?: string;
  } = {}): Promise<{ purchases: CoursePurchase[]; total: number; page: number; totalPages: number }> {
    assertDatabaseReady();

    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));

    let all: CoursePurchase[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('coursePurchases').get();
      all = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as CoursePurchase);
    } else {
      all = Array.from(devMemoryPurchases.values());
    }

    if (options.courseId) {
      all = all.filter((p) => p.courseId === options.courseId);
    }
    if (options.paymentStatus) {
      all = all.filter((p) => p.paymentStatus === options.paymentStatus);
    }
    if (options.enrollmentStatus) {
      all = all.filter((p) => p.enrollmentStatus === options.enrollmentStatus);
    }
    if (options.search) {
      const q = options.search.trim().toLowerCase();
      all = all.filter(
        (p) =>
          p.purchaseId.toLowerCase().includes(q) ||
          p.tranId.toLowerCase().includes(q) ||
          p.customerName.toLowerCase().includes(q) ||
          p.customerEmail.toLowerCase().includes(q) ||
          p.customerPhone.includes(q) ||
          p.courseTitleSnapshot.toLowerCase().includes(q) ||
          p.courseId.toLowerCase().includes(q) ||
          (p.bkashTrxId || '').toLowerCase().includes(q) ||
          (p.bankTrxId || '').toLowerCase().includes(q) ||
          (p.deviceId || '').toLowerCase().includes(q)
      );
    }
    if (options.startDate) {
      const startMs = new Date(options.startDate).getTime();
      if (!Number.isNaN(startMs)) {
        all = all.filter((p) => new Date(p.createdAt).getTime() >= startMs);
      }
    }
    if (options.endDate) {
      const endMs = new Date(`${options.endDate}T23:59:59.999Z`).getTime();
      if (!Number.isNaN(endMs)) {
        all = all.filter((p) => new Date(p.createdAt).getTime() <= endMs);
      }
    }

    all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = all.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const start = (page - 1) * limit;

    return {
      purchases: all.slice(start, start + limit),
      total,
      page,
      totalPages,
    };
  },

  async getCoursePurchaseStats(): Promise<{
    totalCourseSales: number;
    totalRevenue: number;
    pendingPurchases: number;
    paidPurchases: number;
    failedPurchases: number;
    reviewRequiredPurchases: number;
    totalCount: number;
    courseSummary: Array<{
      courseId: string;
      courseTitle: string;
      totalCount: number;
      paidCount: number;
      pendingCount: number;
      failedCount: number;
      reviewRequiredCount: number;
      revenue: number;
    }>;
  }> {
    assertDatabaseReady();

    let all: CoursePurchase[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('coursePurchases').get();
      all = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as CoursePurchase);
    } else {
      all = Array.from(devMemoryPurchases.values());
    }

    let totalRevenue = 0;
    let paidPurchases = 0;
    let pendingPurchases = 0;
    let failedPurchases = 0;
    let reviewRequiredPurchases = 0;

    const byCourse = new Map<
      string,
      {
        courseId: string;
        courseTitle: string;
        totalCount: number;
        paidCount: number;
        pendingCount: number;
        failedCount: number;
        reviewRequiredCount: number;
        revenue: number;
      }
    >();

    for (const p of all) {
      let bucket = byCourse.get(p.courseId);
      if (!bucket) {
        bucket = {
          courseId: p.courseId,
          courseTitle: p.courseTitleSnapshot,
          totalCount: 0,
          paidCount: 0,
          pendingCount: 0,
          failedCount: 0,
          reviewRequiredCount: 0,
          revenue: 0,
        };
        byCourse.set(p.courseId, bucket);
      }
      bucket.totalCount++;

      if (p.paymentStatus === 'paid') {
        paidPurchases++;
        totalRevenue += p.verifiedAmount;
        bucket.paidCount++;
        bucket.revenue += p.verifiedAmount;
      } else if (p.paymentStatus === 'pending' || p.paymentStatus === 'redirected') {
        pendingPurchases++;
        bucket.pendingCount++;
      } else if (p.paymentStatus === 'failed' || p.paymentStatus === 'cancelled') {
        failedPurchases++;
        bucket.failedCount++;
      } else if (p.paymentStatus === 'review_required') {
        reviewRequiredPurchases++;
        bucket.reviewRequiredCount++;
      }
    }

    const courseSummary = Array.from(byCourse.values())
      .map((item) => ({
        ...item,
        revenue: Math.round(item.revenue * 100) / 100,
      }))
      .sort((a, b) => b.revenue - a.revenue || b.paidCount - a.paidCount);

    return {
      totalCourseSales: paidPurchases,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      pendingPurchases,
      paidPurchases,
      failedPurchases,
      reviewRequiredPurchases,
      totalCount: all.length,
      courseSummary,
    };
  },

  // =========================================================================
  // COURSE LESSONS (`courseLessons/{lessonId}`) & IMMUTABLE AUDIT EVENTS
  // =========================================================================

  async listCourseLessons(
    courseId: string,
    options: { archivedOnly?: boolean } = {}
  ): Promise<CourseLesson[]> {
    assertDatabaseReady();
    if (!courseId) return [];

    let lessons: CourseLesson[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('courseLessons')
        .where('courseId', '==', courseId)
        .get();
      lessons = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as CourseLesson);
    } else {
      lessons = Array.from(devMemoryLessons.values()).filter((l) => l.courseId === courseId);
    }

    const filtered = options.archivedOnly
      ? lessons.filter((l) => l.isArchived === true)
      : lessons.filter((l) => l.isArchived !== true);

    filtered.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    return filtered;
  },

  async getCourseLessonById(lessonId: string): Promise<CourseLesson | null> {
    if (!lessonId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('courseLessons').doc(lessonId).get();
      return snap.exists ? (snap.data() as CourseLesson) : null;
    }

    return devMemoryLessons.get(lessonId) || null;
  },

  async createCourseLesson(
    input: {
      courseId: string;
      title: string;
      description: string;
      videoProvider: LessonVideoProvider;
      videoUrl: string;
      sortOrder: number;
      isPublished: boolean;
      isArchived: boolean;
    },
    actorEmail: string
  ): Promise<CourseLesson> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const lessonId = generateLessonId();
    const eventId = generateAuditEventId();

    const resolvedPublished = input.isArchived ? false : Boolean(input.isPublished);
    const lesson: CourseLesson = {
      id: lessonId,
      courseId: input.courseId,
      title: input.title,
      description: input.description,
      videoProvider: input.videoProvider,
      videoUrl: input.videoUrl,
      sortOrder: input.sortOrder,
      isPublished: resolvedPublished,
      isArchived: Boolean(input.isArchived),
      publishedAt: resolvedPublished ? now : null,
      createdAt: now,
      updatedAt: now,
    };

    const auditEvent: CourseLessonAuditEvent = {
      id: eventId,
      entityType: 'course_lesson',
      lessonId,
      courseId: input.courseId,
      action: 'lesson_created',
      actorEmail,
      timestamp: now,
      details: {
        title: lesson.title,
        videoProvider: lesson.videoProvider,
        sortOrder: lesson.sortOrder,
        isPublished: lesson.isPublished,
      },
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        tx.set(fs.collection('courseLessons').doc(lessonId), lesson);
        tx.create(fs.collection('courseLessonAuditEvents').doc(eventId), auditEvent);
      });
      return lesson;
    }

    devMemoryLessons.set(lessonId, lesson);
    devMemoryLessonAuditEvents.push(auditEvent);
    return lesson;
  },

  async updateCourseLesson(
    lessonId: string,
    patch: {
      title: string;
      description: string;
      videoProvider: LessonVideoProvider;
      videoUrl: string;
      sortOrder: number;
      isPublished: boolean;
      isArchived: boolean;
    },
    actorEmail: string
  ): Promise<CourseLesson | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseLessons').doc(lessonId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseLesson;
        const nextArchived = Boolean(patch.isArchived);
        if (nextArchived && patch.isPublished) {
          throw new ConflictError('আর্কাইভ করা লেসন প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
        }

        const resolvedPublished = nextArchived ? false : Boolean(patch.isPublished);
        const updated: CourseLesson = {
          ...existing,
          title: patch.title,
          description: patch.description,
          videoProvider: patch.videoProvider,
          videoUrl: patch.videoUrl,
          sortOrder: patch.sortOrder,
          isArchived: nextArchived,
          isPublished: resolvedPublished,
          publishedAt: resolvedPublished ? existing.publishedAt || now : null,
          updatedAt: now,
        };

        const auditEvent: CourseLessonAuditEvent = {
          id: eventId,
          entityType: 'course_lesson',
          lessonId,
          courseId: existing.courseId,
          action: 'lesson_updated',
          actorEmail,
          timestamp: now,
          details: {
            title: updated.title,
            videoProvider: updated.videoProvider,
            sortOrder: updated.sortOrder,
            isPublished: updated.isPublished,
          },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseLessonAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryLessons.get(lessonId);
    if (!existing) return null;
    const nextArchived = Boolean(patch.isArchived);
    if (nextArchived && patch.isPublished) {
      throw new ConflictError('আর্কাইভ করা লেসন প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
    }

    const resolvedPublished = nextArchived ? false : Boolean(patch.isPublished);
    const updated: CourseLesson = {
      ...existing,
      title: patch.title,
      description: patch.description,
      videoProvider: patch.videoProvider,
      videoUrl: patch.videoUrl,
      sortOrder: patch.sortOrder,
      isArchived: nextArchived,
      isPublished: resolvedPublished,
      publishedAt: resolvedPublished ? existing.publishedAt || now : null,
      updatedAt: now,
    };

    const auditEvent: CourseLessonAuditEvent = {
      id: eventId,
      entityType: 'course_lesson',
      lessonId,
      courseId: existing.courseId,
      action: 'lesson_updated',
      actorEmail,
      timestamp: now,
      details: {
        title: updated.title,
        videoProvider: updated.videoProvider,
        sortOrder: updated.sortOrder,
        isPublished: updated.isPublished,
      },
    };

    devMemoryLessons.set(lessonId, updated);
    devMemoryLessonAuditEvents.push(auditEvent);
    return updated;
  },

  async setCourseLessonPublishState(
    lessonId: string,
    isPublished: boolean,
    actorEmail: string
  ): Promise<CourseLesson | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();
    const action: CourseLessonAuditAction = isPublished ? 'lesson_published' : 'lesson_unpublished';

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseLessons').doc(lessonId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseLesson;
        if (existing.isArchived && isPublished) {
          throw new ConflictError('আর্কাইভ করা লেসন সরাসরি প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
        }

        const resolvedPublished = existing.isArchived ? false : isPublished;
        const updated: CourseLesson = {
          ...existing,
          isPublished: resolvedPublished,
          publishedAt: resolvedPublished ? existing.publishedAt || now : null,
          updatedAt: now,
        };

        const auditEvent: CourseLessonAuditEvent = {
          id: eventId,
          entityType: 'course_lesson',
          lessonId,
          courseId: existing.courseId,
          action,
          actorEmail,
          timestamp: now,
          details: { title: existing.title, isPublished: updated.isPublished },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseLessonAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryLessons.get(lessonId);
    if (!existing) return null;
    if (existing.isArchived && isPublished) {
      throw new ConflictError('আর্কাইভ করা লেসন সরাসরি প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
    }

    const resolvedPublished = existing.isArchived ? false : isPublished;
    const updated: CourseLesson = {
      ...existing,
      isPublished: resolvedPublished,
      publishedAt: resolvedPublished ? existing.publishedAt || now : null,
      updatedAt: now,
    };

    const auditEvent: CourseLessonAuditEvent = {
      id: eventId,
      entityType: 'course_lesson',
      lessonId,
      courseId: existing.courseId,
      action,
      actorEmail,
      timestamp: now,
      details: { title: existing.title, isPublished: updated.isPublished },
    };

    devMemoryLessons.set(lessonId, updated);
    devMemoryLessonAuditEvents.push(auditEvent);
    return updated;
  },

  async archiveCourseLesson(lessonId: string, actorEmail: string): Promise<CourseLesson | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseLessons').doc(lessonId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseLesson;
        const updated: CourseLesson = {
          ...existing,
          isArchived: true,
          isPublished: false,
          publishedAt: null,
          updatedAt: now,
        };

        const auditEvent: CourseLessonAuditEvent = {
          id: eventId,
          entityType: 'course_lesson',
          lessonId,
          courseId: existing.courseId,
          action: 'lesson_archived',
          actorEmail,
          timestamp: now,
          details: { title: existing.title },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseLessonAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryLessons.get(lessonId);
    if (!existing) return null;

    const updated: CourseLesson = {
      ...existing,
      isArchived: true,
      isPublished: false,
      publishedAt: null,
      updatedAt: now,
    };

    const auditEvent: CourseLessonAuditEvent = {
      id: eventId,
      entityType: 'course_lesson',
      lessonId,
      courseId: existing.courseId,
      action: 'lesson_archived',
      actorEmail,
      timestamp: now,
      details: { title: existing.title },
    };

    devMemoryLessons.set(lessonId, updated);
    devMemoryLessonAuditEvents.push(auditEvent);
    return updated;
  },

  async restoreCourseLesson(lessonId: string, actorEmail: string): Promise<CourseLesson | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseLessons').doc(lessonId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseLesson;
        const updated: CourseLesson = {
          ...existing,
          isArchived: false,
          updatedAt: now,
        };

        const auditEvent: CourseLessonAuditEvent = {
          id: eventId,
          entityType: 'course_lesson',
          lessonId,
          courseId: existing.courseId,
          action: 'lesson_restored',
          actorEmail,
          timestamp: now,
          details: { title: existing.title },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseLessonAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryLessons.get(lessonId);
    if (!existing) return null;

    const updated: CourseLesson = {
      ...existing,
      isArchived: false,
      updatedAt: now,
    };

    const auditEvent: CourseLessonAuditEvent = {
      id: eventId,
      entityType: 'course_lesson',
      lessonId,
      courseId: existing.courseId,
      action: 'lesson_restored',
      actorEmail,
      timestamp: now,
      details: { title: existing.title },
    };

    devMemoryLessons.set(lessonId, updated);
    devMemoryLessonAuditEvents.push(auditEvent);
    return updated;
  },

  async reorderCourseLessons(
    courseId: string,
    orderedLessonIds: string[],
    actorEmail: string
  ): Promise<CourseLesson[]> {
    assertDatabaseReady();
    if (!Array.isArray(orderedLessonIds) || orderedLessonIds.length === 0) {
      throw new ConflictError('পুনঃক্রম করার জন্য বৈধ লেসন তালিকা প্রদান করুন।');
    }

    const uniqueIds = new Set(orderedLessonIds);
    if (uniqueIds.size !== orderedLessonIds.length) {
      throw new ConflictError('লেসন ক্রম তালিকায় ডুপ্লিকেট আইডি থাকতে পারবে না।');
    }

    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const snap = await tx.get(
          fs.collection('courseLessons').where('courseId', '==', courseId)
        );
        const activeDocs = new Map<string, { ref: FirebaseFirestore.DocumentReference; data: CourseLesson }>();
        for (const d of snap.docs) {
          const data = d.data() as CourseLesson;
          if (!data.isArchived) {
            activeDocs.set(data.id, { ref: d.ref, data });
          }
        }

        if (activeDocs.size !== orderedLessonIds.length) {
          throw new ConflictError('এই কোর্সের সকল সক্রিয় লেসনের সম্পূর্ণ তালিকা প্রদান করুন।');
        }

        const reordered: CourseLesson[] = [];
        orderedLessonIds.forEach((lid, idx) => {
          const entry = activeDocs.get(lid);
          if (!entry) {
            throw new ConflictError('অকার্যকর বা আর্কাইভ করা লেসন ক্রম তালিকায় অন্তর্ভুক্ত রয়েছে।');
          }
          const updated: CourseLesson = {
            ...entry.data,
            sortOrder: idx + 1,
            updatedAt: now,
          };
          tx.set(entry.ref, updated);
          reordered.push(updated);
        });

        const auditEvent: CourseLessonAuditEvent = {
          id: eventId,
          entityType: 'course_lesson',
          lessonId: orderedLessonIds[0],
          courseId,
          action: 'lesson_reordered',
          actorEmail,
          timestamp: now,
          details: { orderedLessonIds },
        };
        tx.create(fs.collection('courseLessonAuditEvents').doc(eventId), auditEvent);
        return reordered;
      });
    }

    const activeById = new Map<string, CourseLesson>();
    for (const lesson of devMemoryLessons.values()) {
      if (lesson.courseId === courseId && !lesson.isArchived) {
        activeById.set(lesson.id, lesson);
      }
    }

    if (activeById.size !== orderedLessonIds.length) {
      throw new ConflictError('এই কোর্সের সকল সক্রিয় লেসনের সম্পূর্ণ তালিকা প্রদান করুন।');
    }

    const reordered: CourseLesson[] = [];
    for (const lid of orderedLessonIds) {
      const existing = activeById.get(lid);
      if (!existing) {
        throw new ConflictError('অকার্যকর বা আর্কাইভ করা লেসন ক্রম তালিকায় অন্তর্ভুক্ত রয়েছে।');
      }
    }

    orderedLessonIds.forEach((lid, idx) => {
      const existing = activeById.get(lid)!;
      const updated: CourseLesson = {
        ...existing,
        sortOrder: idx + 1,
        updatedAt: now,
      };
      devMemoryLessons.set(lid, updated);
      reordered.push(updated);
    });

    const auditEvent: CourseLessonAuditEvent = {
      id: eventId,
      entityType: 'course_lesson',
      lessonId: orderedLessonIds[0],
      courseId,
      action: 'lesson_reordered',
      actorEmail,
      timestamp: now,
      details: { orderedLessonIds },
    };
    devMemoryLessonAuditEvents.push(auditEvent);

    return reordered;
  },

  async listCourseLessonAuditEvents(courseId: string): Promise<CourseLessonAuditEvent[]> {
    assertDatabaseReady();
    if (!courseId) return [];

    let events: CourseLessonAuditEvent[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('courseLessonAuditEvents')
        .where('courseId', '==', courseId)
        .get();
      events = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as CourseLessonAuditEvent);
    } else {
      events = devMemoryLessonAuditEvents.filter((e) => e.courseId === courseId);
    }

    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return events;
  },

  async listPublishedCourseLessons(courseId: string): Promise<CourseLesson[]> {
    const active = await db.listCourseLessons(courseId, { archivedOnly: false });
    return active.filter((l) => l.isPublished === true && l.isArchived !== true);
  },

  // =========================================================================
  // STUDENT ACCOUNTS, ENROLLMENTS & ONE-TIME POST-PAYMENT SETUP TOKENS
  // =========================================================================

  async getStudentById(studentId: string): Promise<StudentAccount | null> {
    if (!studentId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('studentAccounts').doc(studentId).get();
      return snap.exists ? (snap.data() as StudentAccount) : null;
    }

    return devMemoryStudents.get(studentId) || null;
  },

  async getStudentByEmail(email: string): Promise<StudentAccount | null> {
    const normalized = normalizeStudentEmail(email);
    if (!normalized) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('studentAccounts')
        .where('email', '==', normalized)
        .limit(1)
        .get();
      if (snap.empty) return null;
      return snap.docs[0].data() as StudentAccount;
    }

    for (const st of devMemoryStudents.values()) {
      if (st.email.toLowerCase() === normalized) {
        return st;
      }
    }
    return null;
  },

  async listStudentEnrollments(studentId: string): Promise<StudentEnrollment[]> {
    if (!studentId) return [];
    assertDatabaseReady();

    let items: StudentEnrollment[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('studentEnrollments')
        .where('studentId', '==', studentId)
        .get();
      items = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as StudentEnrollment);
    } else {
      items = Array.from(devMemoryEnrollments.values()).filter((e) => e.studentId === studentId);
    }

    items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return items;
  },

  async getStudentCourseEnrollment(studentId: string, courseId: string): Promise<StudentEnrollment | null> {
    if (!studentId || !courseId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('studentEnrollments')
        .where('studentId', '==', studentId)
        .where('courseId', '==', courseId)
        .limit(1)
        .get();
      if (snap.empty) return null;
      return snap.docs[0].data() as StudentEnrollment;
    }

    for (const enr of devMemoryEnrollments.values()) {
      if (enr.studentId === studentId && enr.courseId === courseId) {
        return enr;
      }
    }
    return null;
  },

  /**
   * Authoritatively unlocks a paid course enrollment after gateway verification.
   * - Never activates unpaid/failed/cancelled/review_required purchases.
   * - Attaches immediately to existing studentAccount (same email) without creating duplicates.
   * - For first-time buyers without an account, mints a 2-hour one-time setup token
   *   storing ONLY its SHA-256 hash.
   */
  async activateVerifiedCoursePurchaseAccess(order: PaymentOrder): Promise<{
    requiresAccountSetup: boolean;
    hasExistingAccount: boolean;
    rawSetupToken: string | null;
  }> {
    if (!order.courseId || order.status !== 'paid') {
      throw new ConflictError('পেমেন্ট সফলভাবে যাচাই না হওয়া পর্যন্ত কোর্স আনলক করা যাবে না।');
    }
    assertDatabaseReady();

    const normalizedEmail = normalizeStudentEmail(order.customerEmail);
    const purchaseId = order.purchaseId || buildPurchaseId(order.tranId);
    const enrollmentId = buildEnrollmentId(normalizedEmail, order.courseId);
    const now = new Date().toISOString();
    const tokenTtlMs =
      order.gateway === 'manual_bkash' ? 7 * 24 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + tokenTtlMs).toISOString();
    const orderDeviceId =
      typeof order.deviceId === 'string' && order.deviceId.trim()
        ? order.deviceId.trim().toUpperCase()
        : null;

    const existingStudent = await db.getStudentByEmail(normalizedEmail);
    const rawSetupToken = existingStudent ? null : generateRawSetupToken();
    const tokenHash = rawSetupToken ? hashSetupToken(rawSetupToken) : null;

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        const purchaseRef = fs.collection('coursePurchases').doc(purchaseId);
        const purchaseSnap = await tx.get(purchaseRef);
        const enrollRef = fs.collection('studentEnrollments').doc(enrollmentId);
        const enrollSnap = await tx.get(enrollRef);
        const studentRef = existingStudent
          ? fs.collection('studentAccounts').doc(existingStudent.id)
          : null;
        const studentSnap = studentRef ? await tx.get(studentRef) : null;

        if (purchaseSnap.exists) {
          const pData = purchaseSnap.data() as CoursePurchase;
          if (pData.paymentStatus === 'paid' && pData.enrollmentStatus === 'not_enrolled') {
            tx.set(purchaseRef, {
              ...pData,
              enrollmentStatus: 'active',
              updatedAt: now,
              events: [
                ...(pData.events || []),
                {
                  timestamp: now,
                  type: 'enrollment_status',
                  fromStatus: pData.enrollmentStatus,
                  toStatus: 'active',
                  source: order.autoVerifiedViaSms ? 'system_sms_auto' : 'admin_action',
                  note: order.autoVerifiedViaSms
                    ? 'Course enrollment automatically unlocked after bKash SMS verification.'
                    : 'Course enrollment unlocked after Admin manual bKash TrxID verification.',
                },
              ],
            });
          }
        }

        if (studentSnap && studentSnap.exists && orderDeviceId) {
          const stuData = studentSnap.data() as StudentAccount;
          if (!stuData.boundDeviceId) {
            tx.set(studentRef!, {
              ...stuData,
              boundDeviceId: orderDeviceId,
              deviceBoundAt: now,
              updatedAt: now,
            });
          }
        }

        const existingEnroll = enrollSnap.exists ? (enrollSnap.data() as StudentEnrollment) : null;
        const nextEnrollStatus: EnrollmentStatus =
          existingEnroll && (existingEnroll.enrollmentStatus === 'suspended' || existingEnroll.enrollmentStatus === 'completed')
            ? existingEnroll.enrollmentStatus
            : 'active';

        const enrollmentRecord: StudentEnrollment = {
          id: enrollmentId,
          studentId: existingStudent ? existingStudent.id : existingEnroll?.studentId || null,
          studentEmail: normalizedEmail,
          courseId: order.courseId!,
          purchaseId,
          tranId: order.tranId,
          paymentStatus: 'paid',
          enrollmentStatus: nextEnrollStatus,
          createdAt: existingEnroll?.createdAt || now,
          updatedAt: now,
        };
        tx.set(enrollRef, enrollmentRecord);

        if (tokenHash && !existingStudent) {
          const tokenRecord: StudentSetupTokenRecord = {
            tokenHash,
            purchaseId,
            tranId: order.tranId,
            studentEmail: normalizedEmail,
            studentName: order.customerName,
            studentPhone: order.customerPhone,
            courseId: order.courseId!,
            deviceId: orderDeviceId,
            usedAt: null,
            expiresAt,
            createdAt: now,
          };
          tx.set(fs.collection('studentSetupTokens').doc(tokenHash), tokenRecord);
        }
      });

      return {
        requiresAccountSetup: !existingStudent,
        hasExistingAccount: Boolean(existingStudent),
        rawSetupToken,
      };
    }

    // Ephemeral dev/test store
    const purchase = devMemoryPurchases.get(purchaseId);
    if (purchase && purchase.paymentStatus === 'paid' && purchase.enrollmentStatus === 'not_enrolled') {
      devMemoryPurchases.set(purchaseId, {
        ...purchase,
        enrollmentStatus: 'active',
        updatedAt: now,
        events: [
          ...(purchase.events || []),
          {
            timestamp: now,
            type: 'enrollment_status',
            fromStatus: purchase.enrollmentStatus,
            toStatus: 'active',
            source: order.autoVerifiedViaSms ? 'system_sms_auto' : 'admin_action',
            note: order.autoVerifiedViaSms
              ? 'Course enrollment automatically unlocked after bKash SMS verification.'
              : 'Course enrollment unlocked after Admin manual bKash TrxID verification.',
          },
        ],
      });
    }

    if (existingStudent && orderDeviceId && !existingStudent.boundDeviceId) {
      devMemoryStudents.set(existingStudent.id, {
        ...existingStudent,
        boundDeviceId: orderDeviceId,
        deviceBoundAt: now,
        updatedAt: now,
      });
    }

    const existingEnroll = devMemoryEnrollments.get(enrollmentId) || null;
    const nextEnrollStatus: EnrollmentStatus =
      existingEnroll && (existingEnroll.enrollmentStatus === 'suspended' || existingEnroll.enrollmentStatus === 'completed')
        ? existingEnroll.enrollmentStatus
        : 'active';

    devMemoryEnrollments.set(enrollmentId, {
      id: enrollmentId,
      studentId: existingStudent ? existingStudent.id : existingEnroll?.studentId || null,
      studentEmail: normalizedEmail,
      courseId: order.courseId,
      purchaseId,
      tranId: order.tranId,
      paymentStatus: 'paid',
      enrollmentStatus: nextEnrollStatus,
      createdAt: existingEnroll?.createdAt || now,
      updatedAt: now,
    });

    if (tokenHash && !existingStudent) {
      devMemorySetupTokens.set(tokenHash, {
        tokenHash,
        purchaseId,
        tranId: order.tranId,
        studentEmail: normalizedEmail,
        studentName: order.customerName,
        studentPhone: order.customerPhone,
        courseId: order.courseId,
        deviceId: orderDeviceId,
        usedAt: null,
        expiresAt,
        createdAt: now,
      });
    }

    return {
      requiresAccountSetup: !existingStudent,
      hasExistingAccount: Boolean(existingStudent),
      rawSetupToken,
    };
  },

  async hasExistingStudentAccountByEmail(email: string): Promise<boolean> {
    const existing = await db.getStudentByEmail(email);
    return Boolean(existing);
  },

  async getSetupContext(options: { rawToken?: string; tranId?: string }): Promise<{
    valid: boolean;
    alreadyHasAccount: boolean;
    reason?: string;
    tranId?: string;
    courseId?: string;
    courseTitle?: string;
    emailMasked?: string;
    studentName?: string;
    expiresAt?: string;
    error?: string;
  }> {
    assertDatabaseReady();

    if (options.rawToken && options.rawToken.trim()) {
      const tokenHash = hashSetupToken(options.rawToken.trim());
      let record: StudentSetupTokenRecord | null = null;
      if (isUsingFirestore && firestoreDb) {
        const snap = await firestoreDb.collection('studentSetupTokens').doc(tokenHash).get();
        record = snap.exists ? (snap.data() as StudentSetupTokenRecord) : null;
      } else {
        record = devMemorySetupTokens.get(tokenHash) || null;
      }

      if (!record) {
        return {
          valid: false,
          alreadyHasAccount: false,
          reason: 'TOKEN_INVALID',
          error: 'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।',
        };
      }

      if (options.tranId && options.tranId.trim() && record.tranId !== options.tranId.trim()) {
        return {
          valid: false,
          alreadyHasAccount: false,
          reason: 'TOKEN_INVALID',
          error: 'সেটআপ টোকেনটি এই লেনদেনের সাথে সামঞ্জস্যপূর্ণ নয়।',
        };
      }

      const existingStudent = await db.getStudentByEmail(record.studentEmail);
      const course = await db.getCourseById(record.courseId);

      if (existingStudent) {
        return {
          valid: false,
          alreadyHasAccount: true,
          reason: 'ACCOUNT_ALREADY_EXISTS',
          courseId: record.courseId,
          courseTitle: course?.title,
          emailMasked: maskEmailAddress(record.studentEmail),
          error: 'এই ইমেইল দিয়ে ইতিমধ্যেই আপনার স্টুডেন্ট অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে লগইন করুন।',
        };
      }

      if (record.usedAt) {
        return {
          valid: false,
          alreadyHasAccount: false,
          reason: 'TOKEN_ALREADY_USED',
          error: 'এই অ্যাকাউন্ট সেটআপ লিংকটি ইতিমধ্যেই একবার ব্যবহৃত হয়েছে।',
        };
      }

      if (Date.parse(record.expiresAt) <= Date.now()) {
        return {
          valid: false,
          alreadyHasAccount: false,
          reason: 'TOKEN_EXPIRED',
          error: 'অ্যাকাউন্ট সেটআপ লিংকটির মেয়াদ শেষ হয়ে গেছে।',
        };
      }

      const purchase = await db.getCoursePurchase(record.purchaseId);
      if (!purchase || purchase.paymentStatus !== 'paid') {
        return {
          valid: false,
          alreadyHasAccount: false,
          reason: 'PAYMENT_NOT_VERIFIED',
          error: 'কোর্সের পেমেন্ট এখনো যাচাইকৃত হয়নি।',
        };
      }

      return {
        valid: true,
        alreadyHasAccount: false,
        tranId: record.tranId,
        courseId: record.courseId,
        courseTitle: course?.title || purchase.courseTitleSnapshot,
        emailMasked: maskEmailAddress(record.studentEmail),
        studentName: record.studentName,
        expiresAt: record.expiresAt,
      };
    }

    if (options.tranId && options.tranId.trim()) {
      const order = await db.getOrder(options.tranId.trim());
      if (!order || !order.courseId || order.status !== 'paid') {
        return {
          valid: false,
          alreadyHasAccount: false,
          reason: 'PAYMENT_NOT_VERIFIED',
          error: 'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।',
        };
      }

      const existingStudent = await db.getStudentByEmail(order.customerEmail);
      return {
        valid: false,
        alreadyHasAccount: Boolean(existingStudent),
        reason: existingStudent ? 'ACCOUNT_ALREADY_EXISTS' : 'TOKEN_REQUIRED',
        courseId: order.courseId,
        courseTitle: order.courseTitleSnapshot,
        error: existingStudent
          ? 'এই কোর্সের জন্য আপনার স্টুডেন্ট অ্যাকাউন্ট ইতিমধ্যেই তৈরি রয়েছে। অনুগ্রহ করে লগইন করুন।'
          : 'নিরাপত্তার স্বার্থে অ্যাকাউন্ট সেটআপের জন্য পেমেন্ট সফল হওয়ার পর প্রাপ্ত এককালীন সেটআপ টোকেন প্রয়োজন।',
      };
    }

    return {
      valid: false,
      alreadyHasAccount: false,
      reason: 'TOKEN_REQUIRED',
      error: 'স্যার, প্রথমে আপনি যে কোর্সটি করতে চান সেটি নির্বাচন করুন। কোর্সের পেমেন্ট সফল হওয়ার পরে আপনি সাইন আপ অথবা লগইন করে Student Dashboard-এ যেতে পারবেন।',
    };
  },

  async consumeSetupTokenAndCreateStudent(input: {
    rawToken: string;
    passwordSalt: string;
    passwordDigest: string;
    fullName?: string;
    expectedTranId?: string;
    deviceId?: string | null;
  }): Promise<{ student: StudentAccount; courseId: string }> {
    assertDatabaseReady();

    const cleanedToken = (input.rawToken || '').trim();
    if (!cleanedToken) {
      throw new ConflictError('অ্যাকাউন্ট সেটআপ টোকেন অনুপস্থিত।');
    }

    const normalizedRequestDeviceId =
      typeof input.deviceId === 'string' && input.deviceId.trim()
        ? input.deviceId.trim().toUpperCase()
        : null;

    const tokenHash = hashSetupToken(cleanedToken);
    const now = new Date().toISOString();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const tokenRef = fs.collection('studentSetupTokens').doc(tokenHash);
        const tokenSnap = await tx.get(tokenRef);
        if (!tokenSnap.exists) {
          throw new ConflictError('অকার্যকর বা অবৈধ অ্যাকাউন্ট সেটআপ টোকেন।');
        }

        const record = tokenSnap.data() as StudentSetupTokenRecord;
        if (input.expectedTranId && record.tranId !== input.expectedTranId.trim()) {
          throw new ConflictError('অ্যাকাউন্ট সেটআপ টোকেনটি এই লেনদেনের সাথে মেলে না।');
        }
        if (record.usedAt) {
          throw new ConflictError('এই সেটআপ টোকেনটি ইতিমধ্যেই ব্যবহার করা হয়েছে। অনুগ্রহ করে লগইন করুন।');
        }
        if (Date.parse(record.expiresAt) <= Date.now()) {
          throw new ConflictError('সেটআপ টোকেনটির মেয়াদ শেষ হয়ে গেছে।');
        }
        if (record.deviceId && normalizedRequestDeviceId && record.deviceId !== normalizedRequestDeviceId) {
          throw new ConflictError('এই ডিভাইসটি পেমেন্টের সময় ব্যবহৃত ডিভাইস আইডির সাথে মিলছে না।');
        }

        const purchaseRef = fs.collection('coursePurchases').doc(record.purchaseId);
        const purchaseSnap = await tx.get(purchaseRef);
        if (!purchaseSnap.exists) {
          throw new ConflictError('সংশ্লিষ্ট কোর্স ক্রয়ের তথ্য পাওয়া যায়নি।');
        }
        const purchase = purchaseSnap.data() as CoursePurchase;
        if (purchase.paymentStatus !== 'paid') {
          throw new ConflictError('পেমেন্ট যাচাই নিশ্চিত না হওয়া পর্যন্ত অ্যাকাউন্ট তৈরি করা যাবে না।');
        }

        const normalizedEmail = normalizeStudentEmail(record.studentEmail);
        const existingStudentSnap = await tx.get(
          fs.collection('studentAccounts').where('email', '==', normalizedEmail).limit(1)
        );
        if (!existingStudentSnap.empty) {
          throw new ConflictError('এই ইমেইলে ইতিমধ্যেই স্টুডেন্ট অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে লগইন করুন।');
        }

        // Read all paid enrollments for this customer email before performing any writes
        const emailEnrollSnap = await tx.get(
          fs.collection('studentEnrollments').where('studentEmail', '==', normalizedEmail)
        );

        const resolvedBoundDeviceId = record.deviceId || normalizedRequestDeviceId || null;
        const studentId = generateStudentId();
        const student: StudentAccount = {
          id: studentId,
          email: normalizedEmail,
          fullName: (input.fullName || '').trim() || record.studentName,
          phone: record.studentPhone,
          passwordSalt: input.passwordSalt,
          passwordDigest: input.passwordDigest,
          status: 'active',
          boundDeviceId: resolvedBoundDeviceId,
          deviceBoundAt: resolvedBoundDeviceId ? now : null,
          deviceResetCount: 0,
          createdAt: now,
          updatedAt: now,
        };

        // Mark token as single-use consumed
        tx.set(tokenRef, { ...record, usedAt: now });
        tx.set(fs.collection('studentAccounts').doc(studentId), student);

        // Link all verified paid enrollments for this email to the new studentId
        let linkedPrimary = false;
        for (const enrDoc of emailEnrollSnap.docs) {
          const enr = enrDoc.data() as StudentEnrollment;
          if (enr.paymentStatus === 'paid') {
            if (enr.courseId === record.courseId) linkedPrimary = true;
            tx.set(enrDoc.ref, {
              ...enr,
              studentId,
              enrollmentStatus:
                enr.enrollmentStatus === 'suspended' || enr.enrollmentStatus === 'completed'
                  ? enr.enrollmentStatus
                  : 'active',
              updatedAt: now,
            });
          }
        }

        if (!linkedPrimary) {
          const enrollId = buildEnrollmentId(normalizedEmail, record.courseId);
          tx.set(fs.collection('studentEnrollments').doc(enrollId), {
            id: enrollId,
            studentId,
            studentEmail: normalizedEmail,
            courseId: record.courseId,
            purchaseId: record.purchaseId,
            tranId: record.tranId,
            paymentStatus: 'paid',
            enrollmentStatus: 'active',
            createdAt: now,
            updatedAt: now,
          });
        }

        if (purchase.enrollmentStatus === 'not_enrolled') {
          tx.set(purchaseRef, {
            ...purchase,
            enrollmentStatus: 'active',
            updatedAt: now,
          });
        }

        return { student, courseId: record.courseId };
      });
    }

    // Ephemeral dev/test store (atomic JS turn)
    const record = devMemorySetupTokens.get(tokenHash);
    if (!record) {
      throw new ConflictError('অকার্যকর বা অবৈধ অ্যাকাউন্ট সেটআপ টোকেন।');
    }
    if (input.expectedTranId && record.tranId !== input.expectedTranId.trim()) {
      throw new ConflictError('অ্যাকাউন্ট সেটআপ টোকেনটি এই লেনদেনের সাথে মেলে না।');
    }
    if (record.usedAt) {
      throw new ConflictError('এই সেটআপ টোকেনটি ইতিমধ্যেই ব্যবহার করা হয়েছে। অনুগ্রহ করে লগইন করুন।');
    }
    if (Date.parse(record.expiresAt) <= Date.now()) {
      throw new ConflictError('সেটআপ টোকেনটির মেয়াদ শেষ হয়ে গেছে।');
    }
    if (record.deviceId && normalizedRequestDeviceId && record.deviceId !== normalizedRequestDeviceId) {
      throw new ConflictError('এই ডিভাইসটি পেমেন্টের সময় ব্যবহৃত ডিভাইস আইডির সাথে মিলছে না।');
    }

    const purchase = devMemoryPurchases.get(record.purchaseId);
    if (!purchase || purchase.paymentStatus !== 'paid') {
      throw new ConflictError('পেমেন্ট যাচাই নিশ্চিত না হওয়া পর্যন্ত অ্যাকাউন্ট তৈরি করা যাবে না।');
    }

    const normalizedEmail = normalizeStudentEmail(record.studentEmail);
    for (const existing of devMemoryStudents.values()) {
      if (existing.email.toLowerCase() === normalizedEmail) {
        throw new ConflictError('এই ইমেইলে ইতিমধ্যেই স্টুডেন্ট অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে লগইন করুন।');
      }
    }

    const resolvedBoundDeviceId = record.deviceId || normalizedRequestDeviceId || null;
    const studentId = generateStudentId();
    const student: StudentAccount = {
      id: studentId,
      email: normalizedEmail,
      fullName: (input.fullName || '').trim() || record.studentName,
      phone: record.studentPhone,
      passwordSalt: input.passwordSalt,
      passwordDigest: input.passwordDigest,
      status: 'active',
      boundDeviceId: resolvedBoundDeviceId,
      deviceBoundAt: resolvedBoundDeviceId ? now : null,
      deviceResetCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    devMemorySetupTokens.set(tokenHash, { ...record, usedAt: now });
    devMemoryStudents.set(studentId, student);

    let linkedPrimary = false;
    for (const [eid, enr] of devMemoryEnrollments.entries()) {
      if (enr.studentEmail.toLowerCase() === normalizedEmail && enr.paymentStatus === 'paid') {
        if (enr.courseId === record.courseId) linkedPrimary = true;
        devMemoryEnrollments.set(eid, {
          ...enr,
          studentId,
          enrollmentStatus:
            enr.enrollmentStatus === 'suspended' || enr.enrollmentStatus === 'completed'
              ? enr.enrollmentStatus
              : 'active',
          updatedAt: now,
        });
      }
    }

    if (!linkedPrimary) {
      const enrollId = buildEnrollmentId(normalizedEmail, record.courseId);
      devMemoryEnrollments.set(enrollId, {
        id: enrollId,
        studentId,
        studentEmail: normalizedEmail,
        courseId: record.courseId,
        purchaseId: record.purchaseId,
        tranId: record.tranId,
        paymentStatus: 'paid',
        enrollmentStatus: 'active',
        createdAt: now,
        updatedAt: now,
      });
    }

    if (purchase.enrollmentStatus === 'not_enrolled') {
      devMemoryPurchases.set(record.purchaseId, {
        ...purchase,
        enrollmentStatus: 'active',
        updatedAt: now,
      });
    }

    return { student, courseId: record.courseId };
  },

  /**
   * Test-only helper for deterministic expiry testing in ephemeral dev memory.
   */
  forceExpireSetupTokenByTranIdForTest(tranId: string): number {
    if (config.isProductionRuntime || isUsingFirestore) {
      throw new Error('forceExpireSetupTokenByTranIdForTest is strictly disabled outside local test mode');
    }
    const pastIso = new Date(Date.now() - 60 * 1000).toISOString();
    let count = 0;
    for (const [hash, rec] of devMemorySetupTokens.entries()) {
      if (rec.tranId === tranId) {
        devMemorySetupTokens.set(hash, { ...rec, expiresAt: pastIso });
        count++;
      }
    }
    return count;
  },

  // =========================================================================
  // COURSE RESOURCES (`courseResources/{resourceId}`) & UPLOAD SESSIONS / AUDIT
  // =========================================================================

  async listCourseResources(
    courseId: string,
    options: { archivedOnly?: boolean } = {}
  ): Promise<CourseResource[]> {
    assertDatabaseReady();
    if (!courseId) return [];

    let resources: CourseResource[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('courseResources')
        .where('courseId', '==', courseId)
        .get();
      resources = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as CourseResource);
    } else {
      resources = Array.from(devMemoryResources.values()).filter((r) => r.courseId === courseId);
    }

    const filtered = options.archivedOnly
      ? resources.filter((r) => r.isArchived === true)
      : resources.filter((r) => r.isArchived !== true);

    filtered.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

    return filtered;
  },

  async listPublishedCourseResources(courseId: string): Promise<CourseResource[]> {
    const active = await db.listCourseResources(courseId, { archivedOnly: false });
    return active.filter((r) => r.isPublished === true && r.isArchived !== true);
  },

  async getCourseResourceById(resourceId: string): Promise<CourseResource | null> {
    if (!resourceId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('courseResources').doc(resourceId).get();
      return snap.exists ? (snap.data() as CourseResource) : null;
    }

    return devMemoryResources.get(resourceId) || null;
  },

  async createResourceUploadSession(session: ResourceUploadSession): Promise<ResourceUploadSession> {
    assertDatabaseReady();
    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('resourceUploadSessions').doc(session.tokenHash).set(session);
      return session;
    }
    devMemoryUploadSessions.set(session.tokenHash, session);
    return session;
  },

  async getResourceUploadSessionByTokenHash(tokenHash: string): Promise<ResourceUploadSession | null> {
    if (!tokenHash) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('resourceUploadSessions').doc(tokenHash).get();
      return snap.exists ? (snap.data() as ResourceUploadSession) : null;
    }
    return devMemoryUploadSessions.get(tokenHash) || null;
  },

  async finalizeCreateCourseResource(input: {
    tokenHash: string;
    courseId: string;
    lessonId?: string | null;
    lessonTitleSnapshot?: string | null;
    title: string;
    description: string;
    resourceType: CourseResourceType;
    sortOrder: number;
    isPublished: boolean;
    actualFileSize: number;
    mimeType: string;
    actorEmail: string;
  }): Promise<CourseResource> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const sessionRef = fs.collection('resourceUploadSessions').doc(input.tokenHash);
        const sessionSnap = await tx.get(sessionRef);
        if (!sessionSnap.exists) {
          throw new ConflictError('অকার্যকর বা মেয়াদোত্তীর্ণ আপলোড সেশন।');
        }
        const session = sessionSnap.data() as ResourceUploadSession;
        if (session.mode !== 'create') {
          throw new ConflictError('এই আপলোড সেশনটি নতুন ফাইল তৈরির জন্য নয়।');
        }
        if (session.courseId !== input.courseId) {
          throw new ConflictError('আপলোড সেশনটি এই কোর্সের সাথে মেলে না।');
        }
        if (session.consumedAt) {
          throw new ConflictError('এই আপলোড টোকেনটি ইতিমধ্যেই ব্যবহৃত হয়েছে।');
        }
        if (Date.parse(session.expiresAt) <= Date.now()) {
          throw new ConflictError('আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।');
        }

        const resolvedPublished = Boolean(input.isPublished);
        const resolvedLessonId =
          input.lessonId !== undefined ? input.lessonId : (session.lessonId ?? null);
        const resolvedLessonTitle =
          resolvedLessonId
            ? (input.lessonTitleSnapshot !== undefined
                ? input.lessonTitleSnapshot
                : (session.lessonTitleSnapshot ?? null))
            : null;
        const resource: CourseResource = {
          id: session.resourceId,
          courseId: session.courseId,
          lessonId: resolvedLessonId || null,
          lessonTitleSnapshot: resolvedLessonTitle || null,
          sourceKind: 'uploaded_file',
          title: input.title,
          description: input.description,
          resourceType: input.resourceType,
          externalUrl: '',
          originalFileName: session.originalFileName,
          safeFileName: session.safeFileName,
          storagePath: session.storagePath,
          fileSize: input.actualFileSize,
          mimeType: input.mimeType,
          fileExtension: session.expectedExtension,
          sortOrder: input.sortOrder,
          isPublished: resolvedPublished,
          isArchived: false,
          isFreePreview: false,
          publishedAt: resolvedPublished ? now : null,
          createdAt: now,
          updatedAt: now,
          createdBy: input.actorEmail,
          updatedBy: input.actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId: resource.id,
          courseId: resource.courseId,
          action: 'resource_created',
          actorType: 'admin',
          actorId: input.actorEmail,
          timestamp: now,
          metadata: {
            title: resource.title,
            resourceType: resource.resourceType,
            sourceKind: 'uploaded_file',
            lessonId: resource.lessonId,
            originalFileName: resource.originalFileName,
            fileSize: resource.fileSize,
            sortOrder: resource.sortOrder,
            isPublished: resource.isPublished,
          },
        };

        tx.set(sessionRef, { ...session, consumedAt: now });
        tx.set(fs.collection('courseResources').doc(resource.id), resource);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return resource;
      });
    }

    const session = devMemoryUploadSessions.get(input.tokenHash);
    if (!session) {
      throw new ConflictError('অকার্যকর বা মেয়াদোত্তীর্ণ আপলোড সেশন।');
    }
    if (session.mode !== 'create') {
      throw new ConflictError('এই আপলোড সেশনটি নতুন ফাইল তৈরির জন্য নয়।');
    }
    if (session.courseId !== input.courseId) {
      throw new ConflictError('আপলোড সেশনটি এই কোর্সের সাথে মেলে না।');
    }
    if (session.consumedAt) {
      throw new ConflictError('এই আপলোড টোকেনটি ইতিমধ্যেই ব্যবহৃত হয়েছে।');
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      throw new ConflictError('আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।');
    }

    const resolvedPublished = Boolean(input.isPublished);
    const resolvedLessonId =
      input.lessonId !== undefined ? input.lessonId : (session.lessonId ?? null);
    const resolvedLessonTitle =
      resolvedLessonId
        ? (input.lessonTitleSnapshot !== undefined
            ? input.lessonTitleSnapshot
            : (session.lessonTitleSnapshot ?? null))
        : null;
    const resource: CourseResource = {
      id: session.resourceId,
      courseId: session.courseId,
      lessonId: resolvedLessonId || null,
      lessonTitleSnapshot: resolvedLessonTitle || null,
      sourceKind: 'uploaded_file',
      title: input.title,
      description: input.description,
      resourceType: input.resourceType,
      externalUrl: '',
      originalFileName: session.originalFileName,
      safeFileName: session.safeFileName,
      storagePath: session.storagePath,
      fileSize: input.actualFileSize,
      mimeType: input.mimeType,
      fileExtension: session.expectedExtension,
      sortOrder: input.sortOrder,
      isPublished: resolvedPublished,
      isArchived: false,
      isFreePreview: false,
      publishedAt: resolvedPublished ? now : null,
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorEmail,
      updatedBy: input.actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId: resource.id,
      courseId: resource.courseId,
      action: 'resource_created',
      actorType: 'admin',
      actorId: input.actorEmail,
      timestamp: now,
      metadata: {
        title: resource.title,
        resourceType: resource.resourceType,
        sourceKind: 'uploaded_file',
        lessonId: resource.lessonId,
        originalFileName: resource.originalFileName,
        fileSize: resource.fileSize,
        sortOrder: resource.sortOrder,
        isPublished: resource.isPublished,
      },
    };

    devMemoryUploadSessions.set(input.tokenHash, { ...session, consumedAt: now });
    devMemoryResources.set(resource.id, resource);
    devMemoryResourceAuditEvents.push(auditEvent);
    return resource;
  },

  async createExternalCourseResource(input: {
    courseId: string;
    lessonId?: string | null;
    lessonTitleSnapshot?: string | null;
    title: string;
    description: string;
    resourceType: CourseResourceType;
    externalUrl: string;
    sortOrder: number;
    isPublished: boolean;
    actorEmail: string;
  }): Promise<CourseResource> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const resourceId = generateResourceId();
    const eventId = generateAuditEventId();
    const resolvedPublished = Boolean(input.isPublished);

    const resource: CourseResource = {
      id: resourceId,
      courseId: input.courseId,
      lessonId: input.lessonId || null,
      lessonTitleSnapshot: input.lessonId ? (input.lessonTitleSnapshot || null) : null,
      sourceKind: 'external_link',
      title: input.title,
      description: input.description,
      resourceType: input.resourceType,
      externalUrl: input.externalUrl,
      originalFileName: '',
      safeFileName: '',
      storagePath: '',
      fileSize: 0,
      mimeType: '',
      fileExtension: '',
      sortOrder: input.sortOrder,
      isPublished: resolvedPublished,
      isArchived: false,
      isFreePreview: false,
      publishedAt: resolvedPublished ? now : null,
      createdAt: now,
      updatedAt: now,
      createdBy: input.actorEmail,
      updatedBy: input.actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId: resource.id,
      courseId: resource.courseId,
      action: 'resource_created',
      actorType: 'admin',
      actorId: input.actorEmail,
      timestamp: now,
      metadata: {
        title: resource.title,
        resourceType: resource.resourceType,
        sourceKind: 'external_link',
        lessonId: resource.lessonId,
        hasExternalUrl: true,
        sortOrder: resource.sortOrder,
        isPublished: resource.isPublished,
      },
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        tx.set(fs.collection('courseResources').doc(resource.id), resource);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
      });
      return resource;
    }

    devMemoryResources.set(resource.id, resource);
    devMemoryResourceAuditEvents.push(auditEvent);
    return resource;
  },

  async createExternalCourseResourcesBatch(
    courseId: string,
    items: Array<{
      lessonId?: string | null;
      lessonTitleSnapshot?: string | null;
      title: string;
      description: string;
      resourceType: CourseResourceType;
      externalUrl: string;
      sortOrder: number;
      isPublished: boolean;
    }>,
    actorEmail: string
  ): Promise<CourseResource[]> {
    assertDatabaseReady();
    const created: CourseResource[] = [];
    for (const item of items) {
      const resItem = await db.createExternalCourseResource({
        courseId,
        ...item,
        actorEmail,
      });
      created.push(resItem);
    }
    return created;
  },

  async finalizeReplaceCourseResourceFile(input: {
    tokenHash: string;
    resourceId: string;
    actualFileSize: number;
    mimeType: string;
    resourceType?: CourseResourceType;
    actorEmail: string;
  }): Promise<{ updated: CourseResource; oldStoragePath: string }> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const sessionRef = fs.collection('resourceUploadSessions').doc(input.tokenHash);
        const resRef = fs.collection('courseResources').doc(input.resourceId);
        const [sessionSnap, resSnap] = await Promise.all([tx.get(sessionRef), tx.get(resRef)]);

        if (!sessionSnap.exists) {
          throw new ConflictError('অকার্যকর বা মেয়াদোত্তীর্ণ আপলোড সেশন।');
        }
        if (!resSnap.exists) {
          throw new ConflictError('রিসোর্সটি খুঁজে পাওয়া যায়নি।');
        }

        const session = sessionSnap.data() as ResourceUploadSession;
        const existing = resSnap.data() as CourseResource;

        if (session.mode !== 'replace' || session.targetResourceId !== existing.id) {
          throw new ConflictError('এই আপলোড সেশনটি নির্ধারিত রিসোর্স প্রতিস্থাপনের জন্য নয়।');
        }
        if (session.courseId !== existing.courseId) {
          throw new ConflictError('রিসোর্সের কোর্স আইডি সেশনের সাথে মেলে না।');
        }
        if (session.consumedAt) {
          throw new ConflictError('এই আপলোড টোকেনটি ইতিমধ্যেই ব্যবহৃত হয়েছে।');
        }
        if (Date.parse(session.expiresAt) <= Date.now()) {
          throw new ConflictError('আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।');
        }

        const oldStoragePath = existing.storagePath;
        const updated: CourseResource = {
          ...existing,
          sourceKind: 'uploaded_file',
          externalUrl: '',
          resourceType: input.resourceType || session.resourceType,
          originalFileName: session.originalFileName,
          safeFileName: session.safeFileName,
          storagePath: session.storagePath,
          fileSize: input.actualFileSize,
          mimeType: input.mimeType,
          fileExtension: session.expectedExtension,
          updatedAt: now,
          updatedBy: input.actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId: existing.id,
          courseId: existing.courseId,
          action: 'resource_file_replaced',
          actorType: 'admin',
          actorId: input.actorEmail,
          timestamp: now,
          metadata: {
            previousFileName: existing.originalFileName,
            newFileName: updated.originalFileName,
            fileSize: updated.fileSize,
            resourceType: updated.resourceType,
          },
        };

        tx.set(sessionRef, { ...session, consumedAt: now });
        tx.set(resRef, updated);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return { updated, oldStoragePath };
      });
    }

    const session = devMemoryUploadSessions.get(input.tokenHash);
    const existing = devMemoryResources.get(input.resourceId);
    if (!session) {
      throw new ConflictError('অকার্যকর বা মেয়াদোত্তীর্ণ আপলোড সেশন।');
    }
    if (!existing) {
      throw new ConflictError('রিসোর্সটি খুঁজে পাওয়া যায়নি।');
    }
    if (session.mode !== 'replace' || session.targetResourceId !== existing.id) {
      throw new ConflictError('এই আপলোড সেশনটি নির্ধারিত রিসোর্স প্রতিস্থাপনের জন্য নয়।');
    }
    if (session.courseId !== existing.courseId) {
      throw new ConflictError('রিসোর্সের কোর্স আইডি সেশনের সাথে মেলে না।');
    }
    if (session.consumedAt) {
      throw new ConflictError('এই আপলোড টোকেনটি ইতিমধ্যেই ব্যবহৃত হয়েছে।');
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      throw new ConflictError('আপলোড সেশনটির মেয়াদ শেষ হয়ে গেছে।');
    }

    const oldStoragePath = existing.storagePath;
    const updated: CourseResource = {
      ...existing,
      sourceKind: 'uploaded_file',
      externalUrl: '',
      resourceType: input.resourceType || session.resourceType,
      originalFileName: session.originalFileName,
      safeFileName: session.safeFileName,
      storagePath: session.storagePath,
      fileSize: input.actualFileSize,
      mimeType: input.mimeType,
      fileExtension: session.expectedExtension,
      updatedAt: now,
      updatedBy: input.actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId: existing.id,
      courseId: existing.courseId,
      action: 'resource_file_replaced',
      actorType: 'admin',
      actorId: input.actorEmail,
      timestamp: now,
      metadata: {
        previousFileName: existing.originalFileName,
        newFileName: updated.originalFileName,
        fileSize: updated.fileSize,
        resourceType: updated.resourceType,
      },
    };

    devMemoryUploadSessions.set(input.tokenHash, { ...session, consumedAt: now });
    devMemoryResources.set(existing.id, updated);
    devMemoryResourceAuditEvents.push(auditEvent);
    return { updated, oldStoragePath };
  },

  async replaceCourseResourceFileDirect(input: {
    resourceId: string;
    originalFileName: string;
    safeFileName: string;
    storagePath: string;
    fileSize: number;
    mimeType: string;
    fileExtension: string;
    resourceType: CourseResourceType;
    actorEmail: string;
  }): Promise<{ updated: CourseResource; oldStoragePath: string } | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const resRef = fs.collection('courseResources').doc(input.resourceId);
        const snap = await tx.get(resRef);
        if (!snap.exists) return null;
        const existing = snap.data() as CourseResource;

        const oldStoragePath = existing.storagePath;
        const updated: CourseResource = {
          ...existing,
          resourceType: input.resourceType,
          originalFileName: input.originalFileName,
          safeFileName: input.safeFileName,
          storagePath: input.storagePath,
          fileSize: input.fileSize,
          mimeType: input.mimeType,
          fileExtension: input.fileExtension,
          updatedAt: now,
          updatedBy: input.actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId: existing.id,
          courseId: existing.courseId,
          action: 'resource_file_replaced',
          actorType: 'admin',
          actorId: input.actorEmail,
          timestamp: now,
          metadata: {
            previousFileName: existing.originalFileName,
            newFileName: updated.originalFileName,
            fileSize: updated.fileSize,
            resourceType: updated.resourceType,
          },
        };

        tx.set(resRef, updated);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return { updated, oldStoragePath };
      });
    }

    const existing = devMemoryResources.get(input.resourceId);
    if (!existing) return null;

    const oldStoragePath = existing.storagePath;
    const updated: CourseResource = {
      ...existing,
      resourceType: input.resourceType,
      originalFileName: input.originalFileName,
      safeFileName: input.safeFileName,
      storagePath: input.storagePath,
      fileSize: input.fileSize,
      mimeType: input.mimeType,
      fileExtension: input.fileExtension,
      updatedAt: now,
      updatedBy: input.actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId: existing.id,
      courseId: existing.courseId,
      action: 'resource_file_replaced',
      actorType: 'admin',
      actorId: input.actorEmail,
      timestamp: now,
      metadata: {
        previousFileName: existing.originalFileName,
        newFileName: updated.originalFileName,
        fileSize: updated.fileSize,
        resourceType: updated.resourceType,
      },
    };

    devMemoryResources.set(existing.id, updated);
    devMemoryResourceAuditEvents.push(auditEvent);
    return { updated, oldStoragePath };
  },

  async updateCourseResourceMetadata(
    resourceId: string,
    patch: {
      title: string;
      description: string;
      resourceType: CourseResourceType;
      externalUrl?: string;
      lessonId?: string | null;
      lessonTitleSnapshot?: string | null;
      sortOrder: number;
      isPublished: boolean;
      isArchived: boolean;
    },
    actorEmail: string
  ): Promise<CourseResource | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseResources').doc(resourceId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseResource;
        const nextArchived = Boolean(patch.isArchived);
        if (nextArchived && patch.isPublished) {
          throw new ConflictError('আর্কাইভ করা রিসোর্স প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
        }

        const resolvedPublished = nextArchived ? false : Boolean(patch.isPublished);
        const nextExternalUrl =
          patch.externalUrl !== undefined ? patch.externalUrl : existing.externalUrl || '';
        const nextLessonId =
          patch.lessonId !== undefined ? (patch.lessonId || null) : (existing.lessonId ?? null);
        const nextLessonTitle =
          nextLessonId
            ? (patch.lessonId !== undefined
                ? (patch.lessonTitleSnapshot || null)
                : (existing.lessonTitleSnapshot ?? null))
            : null;

        const updated: CourseResource = {
          ...existing,
          lessonId: nextLessonId,
          lessonTitleSnapshot: nextLessonTitle,
          title: patch.title,
          description: patch.description,
          resourceType: patch.resourceType,
          externalUrl: nextExternalUrl,
          sortOrder: patch.sortOrder,
          isArchived: nextArchived,
          isPublished: resolvedPublished,
          publishedAt: resolvedPublished ? existing.publishedAt || now : null,
          updatedAt: now,
          updatedBy: actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId,
          courseId: existing.courseId,
          action: 'resource_updated',
          actorType: 'admin',
          actorId: actorEmail,
          timestamp: now,
          metadata: {
            title: updated.title,
            resourceType: updated.resourceType,
            lessonId: updated.lessonId,
            hasExternalUrl: Boolean(updated.externalUrl),
            sortOrder: updated.sortOrder,
            isPublished: updated.isPublished,
          },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryResources.get(resourceId);
    if (!existing) return null;

    const nextArchived = Boolean(patch.isArchived);
    if (nextArchived && patch.isPublished) {
      throw new ConflictError('আর্কাইভ করা রিসোর্স প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
    }

    const resolvedPublished = nextArchived ? false : Boolean(patch.isPublished);
    const nextExternalUrl =
      patch.externalUrl !== undefined ? patch.externalUrl : existing.externalUrl || '';
    const nextLessonId =
      patch.lessonId !== undefined ? (patch.lessonId || null) : (existing.lessonId ?? null);
    const nextLessonTitle =
      nextLessonId
        ? (patch.lessonId !== undefined
            ? (patch.lessonTitleSnapshot || null)
            : (existing.lessonTitleSnapshot ?? null))
        : null;

    const updated: CourseResource = {
      ...existing,
      lessonId: nextLessonId,
      lessonTitleSnapshot: nextLessonTitle,
      title: patch.title,
      description: patch.description,
      resourceType: patch.resourceType,
      externalUrl: nextExternalUrl,
      sortOrder: patch.sortOrder,
      isArchived: nextArchived,
      isPublished: resolvedPublished,
      publishedAt: resolvedPublished ? existing.publishedAt || now : null,
      updatedAt: now,
      updatedBy: actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId,
      courseId: existing.courseId,
      action: 'resource_updated',
      actorType: 'admin',
      actorId: actorEmail,
      timestamp: now,
      metadata: {
        title: updated.title,
        resourceType: updated.resourceType,
        lessonId: updated.lessonId,
        hasExternalUrl: Boolean(updated.externalUrl),
        sortOrder: updated.sortOrder,
        isPublished: updated.isPublished,
      },
    };

    devMemoryResources.set(resourceId, updated);
    devMemoryResourceAuditEvents.push(auditEvent);
    return updated;
  },

  async deleteCourseResource(
    resourceId: string,
    actorEmail: string
  ): Promise<{ deleted: CourseResource } | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseResources').doc(resourceId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseResource;
        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId: existing.id,
          courseId: existing.courseId,
          action: 'resource_deleted',
          actorType: 'admin',
          actorId: actorEmail,
          timestamp: now,
          metadata: {
            title: existing.title,
            resourceType: existing.resourceType,
            originalFileName: existing.originalFileName || '',
            hasExternalUrl: Boolean(existing.externalUrl),
          },
        };

        tx.delete(docRef);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return { deleted: existing };
      });
    }

    const existing = devMemoryResources.get(resourceId);
    if (!existing) return null;

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId: existing.id,
      courseId: existing.courseId,
      action: 'resource_deleted',
      actorType: 'admin',
      actorId: actorEmail,
      timestamp: now,
      metadata: {
        title: existing.title,
        resourceType: existing.resourceType,
        originalFileName: existing.originalFileName || '',
        hasExternalUrl: Boolean(existing.externalUrl),
      },
    };

    devMemoryResources.delete(resourceId);
    devMemoryResourceAuditEvents.push(auditEvent);
    return { deleted: existing };
  },

  async setCourseResourcePublishState(
    resourceId: string,
    isPublished: boolean,
    actorEmail: string
  ): Promise<CourseResource | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();
    const action: CourseResourceAuditAction = isPublished ? 'resource_published' : 'resource_unpublished';

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseResources').doc(resourceId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseResource;
        if (existing.isArchived && isPublished) {
          throw new ConflictError('আর্কাইভ করা রিসোর্স সরাসরি প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
        }

        const resolvedPublished = existing.isArchived ? false : isPublished;
        const updated: CourseResource = {
          ...existing,
          isPublished: resolvedPublished,
          publishedAt: resolvedPublished ? existing.publishedAt || now : null,
          updatedAt: now,
          updatedBy: actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId,
          courseId: existing.courseId,
          action,
          actorType: 'admin',
          actorId: actorEmail,
          timestamp: now,
          metadata: { title: existing.title, isPublished: updated.isPublished },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryResources.get(resourceId);
    if (!existing) return null;
    if (existing.isArchived && isPublished) {
      throw new ConflictError('আর্কাইভ করা রিসোর্স সরাসরি প্রকাশ করা যাবে না। প্রথমে রিস্টোর করুন।');
    }

    const resolvedPublished = existing.isArchived ? false : isPublished;
    const updated: CourseResource = {
      ...existing,
      isPublished: resolvedPublished,
      publishedAt: resolvedPublished ? existing.publishedAt || now : null,
      updatedAt: now,
      updatedBy: actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId,
      courseId: existing.courseId,
      action,
      actorType: 'admin',
      actorId: actorEmail,
      timestamp: now,
      metadata: { title: existing.title, isPublished: updated.isPublished },
    };

    devMemoryResources.set(resourceId, updated);
    devMemoryResourceAuditEvents.push(auditEvent);
    return updated;
  },

  async archiveCourseResource(resourceId: string, actorEmail: string): Promise<CourseResource | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseResources').doc(resourceId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseResource;
        const updated: CourseResource = {
          ...existing,
          isArchived: true,
          isPublished: false,
          publishedAt: null,
          updatedAt: now,
          updatedBy: actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId,
          courseId: existing.courseId,
          action: 'resource_archived',
          actorType: 'admin',
          actorId: actorEmail,
          timestamp: now,
          metadata: { title: existing.title },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryResources.get(resourceId);
    if (!existing) return null;

    const updated: CourseResource = {
      ...existing,
      isArchived: true,
      isPublished: false,
      publishedAt: null,
      updatedAt: now,
      updatedBy: actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId,
      courseId: existing.courseId,
      action: 'resource_archived',
      actorType: 'admin',
      actorId: actorEmail,
      timestamp: now,
      metadata: { title: existing.title },
    };

    devMemoryResources.set(resourceId, updated);
    devMemoryResourceAuditEvents.push(auditEvent);
    return updated;
  },

  async restoreCourseResource(resourceId: string, actorEmail: string): Promise<CourseResource | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const docRef = fs.collection('courseResources').doc(resourceId);
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;

        const existing = snap.data() as CourseResource;
        const updated: CourseResource = {
          ...existing,
          isArchived: false,
          updatedAt: now,
          updatedBy: actorEmail,
        };

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId,
          courseId: existing.courseId,
          action: 'resource_restored',
          actorType: 'admin',
          actorId: actorEmail,
          timestamp: now,
          metadata: { title: existing.title },
        };

        tx.set(docRef, updated);
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return updated;
      });
    }

    const existing = devMemoryResources.get(resourceId);
    if (!existing) return null;

    const updated: CourseResource = {
      ...existing,
      isArchived: false,
      updatedAt: now,
      updatedBy: actorEmail,
    };

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId,
      courseId: existing.courseId,
      action: 'resource_restored',
      actorType: 'admin',
      actorId: actorEmail,
      timestamp: now,
      metadata: { title: existing.title },
    };

    devMemoryResources.set(resourceId, updated);
    devMemoryResourceAuditEvents.push(auditEvent);
    return updated;
  },

  async reorderCourseResources(
    courseId: string,
    orderedResourceIds: string[],
    actorEmail: string
  ): Promise<CourseResource[]> {
    assertDatabaseReady();
    if (!Array.isArray(orderedResourceIds) || orderedResourceIds.length === 0) {
      throw new ConflictError('পুনঃক্রম করার জন্য বৈধ রিসোর্স তালিকা প্রদান করুন।');
    }

    const uniqueIds = new Set(orderedResourceIds);
    if (uniqueIds.size !== orderedResourceIds.length) {
      throw new ConflictError('রিসোর্স ক্রম তালিকায় ডুপ্লিকেট আইডি থাকতে পারবে না।');
    }

    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      return fs.runTransaction(async (tx) => {
        const snap = await tx.get(
          fs.collection('courseResources').where('courseId', '==', courseId)
        );
        const activeDocs = new Map<string, { ref: FirebaseFirestore.DocumentReference; data: CourseResource }>();
        for (const d of snap.docs) {
          const data = d.data() as CourseResource;
          if (!data.isArchived) {
            activeDocs.set(data.id, { ref: d.ref, data });
          }
        }

        if (activeDocs.size !== orderedResourceIds.length) {
          throw new ConflictError('এই কোর্সের সকল সক্রিয় রিসোর্সের সম্পূর্ণ তালিকা প্রদান করুন।');
        }

        const reordered: CourseResource[] = [];
        orderedResourceIds.forEach((rid, idx) => {
          const entry = activeDocs.get(rid);
          if (!entry) {
            throw new ConflictError('অকার্যকর বা আর্কাইভ করা রিসোর্স ক্রম তালিকায় অন্তর্ভুক্ত রয়েছে।');
          }
          const updated: CourseResource = {
            ...entry.data,
            sortOrder: idx + 1,
            updatedAt: now,
            updatedBy: actorEmail,
          };
          tx.set(entry.ref, updated);
          reordered.push(updated);
        });

        const auditEvent: CourseResourceAuditEvent = {
          eventId,
          resourceId: orderedResourceIds[0],
          courseId,
          action: 'resource_reordered',
          actorType: 'admin',
          actorId: actorEmail,
          timestamp: now,
          metadata: { orderedResourceIds },
        };
        tx.create(fs.collection('courseResourceAuditEvents').doc(eventId), auditEvent);
        return reordered;
      });
    }

    const activeById = new Map<string, CourseResource>();
    for (const res of devMemoryResources.values()) {
      if (res.courseId === courseId && !res.isArchived) {
        activeById.set(res.id, res);
      }
    }

    if (activeById.size !== orderedResourceIds.length) {
      throw new ConflictError('এই কোর্সের সকল সক্রিয় রিসোর্সের সম্পূর্ণ তালিকা প্রদান করুন।');
    }

    const reordered: CourseResource[] = [];
    for (const rid of orderedResourceIds) {
      if (!activeById.has(rid)) {
        throw new ConflictError('অকার্যকর বা আর্কাইভ করা রিসোর্স ক্রম তালিকায় অন্তর্ভুক্ত রয়েছে।');
      }
    }

    orderedResourceIds.forEach((rid, idx) => {
      const existing = activeById.get(rid)!;
      const updated: CourseResource = {
        ...existing,
        sortOrder: idx + 1,
        updatedAt: now,
        updatedBy: actorEmail,
      };
      devMemoryResources.set(rid, updated);
      reordered.push(updated);
    });

    const auditEvent: CourseResourceAuditEvent = {
      eventId,
      resourceId: orderedResourceIds[0],
      courseId,
      action: 'resource_reordered',
      actorType: 'admin',
      actorId: actorEmail,
      timestamp: now,
      metadata: { orderedResourceIds },
    };
    devMemoryResourceAuditEvents.push(auditEvent);

    return reordered;
  },

  async recordCourseResourceAuditEvent(input: {
    resourceId: string;
    courseId: string;
    action: CourseResourceAuditAction;
    actorType: 'admin' | 'student';
    actorId: string;
    metadata?: Record<string, unknown>;
  }): Promise<CourseResourceAuditEvent> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const eventId = generateAuditEventId();

    const event: CourseResourceAuditEvent = {
      eventId,
      resourceId: input.resourceId,
      courseId: input.courseId,
      action: input.action,
      actorType: input.actorType,
      actorId: input.actorId,
      timestamp: now,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    };

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('courseResourceAuditEvents').doc(eventId).create(event);
      return event;
    }

    devMemoryResourceAuditEvents.push(event);
    return event;
  },

  async listCourseResourceAuditEvents(courseId: string): Promise<CourseResourceAuditEvent[]> {
    assertDatabaseReady();
    if (!courseId) return [];

    let events: CourseResourceAuditEvent[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('courseResourceAuditEvents')
        .where('courseId', '==', courseId)
        .get();
      events = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as CourseResourceAuditEvent);
    } else {
      events = devMemoryResourceAuditEvents.filter((e) => e.courseId === courseId);
    }

    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return events;
  },

  // =========================================================================
  // ADMIN RESOURCE CUSTOM DISPLAY NAMES (`adminResourceCustomNames` & section selection)
  // =========================================================================

  async listAdminResourceCustomNames(): Promise<AdminResourceCustomName[]> {
    assertDatabaseReady();

    let list: AdminResourceCustomName[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('adminResourceCustomNames').get();
      list = snap.docs.map((d: QueryDocumentSnapshot) => d.data() as AdminResourceCustomName);
    } else {
      list = Array.from(devMemoryResourceCustomNames.values());
    }

    list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return list;
  },

  async getAdminResourceCustomNameById(customNameId: string): Promise<AdminResourceCustomName | null> {
    if (!customNameId) return null;
    assertDatabaseReady();

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('adminResourceCustomNames').doc(customNameId).get();
      return snap.exists ? (snap.data() as AdminResourceCustomName) : null;
    }

    return devMemoryResourceCustomNames.get(customNameId) || null;
  },

  async getCourseResourceActiveCustomName(courseId: string): Promise<AdminResourceCustomName | null> {
    if (!courseId) return null;
    assertDatabaseReady();

    let activeId: string | null = null;
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('courseResourceSectionConfigs').doc(courseId).get();
      if (snap.exists) {
        const data = snap.data() as { activeCustomNameId?: string | null };
        activeId = typeof data.activeCustomNameId === 'string' ? data.activeCustomNameId : null;
      }
    } else {
      activeId = devMemoryCourseSectionConfigs.get(courseId)?.activeCustomNameId || null;
    }

    if (!activeId) return null;
    return db.getAdminResourceCustomNameById(activeId);
  },

  async createAdminResourceCustomName(courseId: string, name: string): Promise<AdminResourceCustomName> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const id = `CRN-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const record: AdminResourceCustomName = {
      id,
      name,
      createdAt: now,
      updatedAt: now,
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        tx.set(fs.collection('adminResourceCustomNames').doc(id), record);
        tx.set(fs.collection('courseResourceSectionConfigs').doc(courseId), {
          courseId,
          activeCustomNameId: id,
          updatedAt: now,
        });
      });
      return record;
    }

    devMemoryResourceCustomNames.set(id, record);
    devMemoryCourseSectionConfigs.set(courseId, {
      courseId,
      activeCustomNameId: id,
      updatedAt: now,
    });
    return record;
  },

  async updateAdminResourceCustomName(
    customNameId: string,
    name: string
  ): Promise<AdminResourceCustomName | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      const docRef = fs.collection('adminResourceCustomNames').doc(customNameId);
      return fs.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;
        const existing = snap.data() as AdminResourceCustomName;
        const updated: AdminResourceCustomName = {
          ...existing,
          name,
          updatedAt: now,
        };
        tx.set(docRef, updated);
        return updated;
      });
    }

    const existing = devMemoryResourceCustomNames.get(customNameId);
    if (!existing) return null;
    const updated: AdminResourceCustomName = {
      ...existing,
      name,
      updatedAt: now,
    };
    devMemoryResourceCustomNames.set(customNameId, updated);
    return updated;
  },

  async setCourseResourceActiveCustomName(
    courseId: string,
    customNameId: string | null
  ): Promise<AdminResourceCustomName | null> {
    assertDatabaseReady();
    const now = new Date().toISOString();

    let selected: AdminResourceCustomName | null = null;
    if (customNameId !== null) {
      selected = await db.getAdminResourceCustomNameById(customNameId);
      if (!selected) {
        throw new ConflictError('নির্বাচিত কাস্টম নামটি খুঁজে পাওয়া যায়নি।');
      }
    }

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('courseResourceSectionConfigs').doc(courseId).set({
        courseId,
        activeCustomNameId: selected ? selected.id : null,
        updatedAt: now,
      });
      return selected;
    }

    devMemoryCourseSectionConfigs.set(courseId, {
      courseId,
      activeCustomNameId: selected ? selected.id : null,
      updatedAt: now,
    });
    return selected;
  },

  async getSupportBoxSettings(): Promise<SupportBoxSettings | null> {
    assertDatabaseReady();
    let raw: SupportBoxSettings | null = null;

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('support_box').get();
      if (!snap.exists) return null;
      const data = snap.data() as Partial<SupportBoxSettings>;
      raw = {
        url: typeof data.url === 'string' ? data.url : '',
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
      };
    } else {
      raw = devMemorySupportBoxSettings ? { ...devMemorySupportBoxSettings } : null;
    }

    if (!raw) return null;
    if (!raw.url) return raw;

    const validated = validateExternalSupportBoxUrl(raw.url);
    return {
      url: validated.isValid ? validated.value : '',
      updatedAt: raw.updatedAt,
      updatedBy: raw.updatedBy,
    };
  },

  async setSupportBoxSettings(url: string, actorEmail: string): Promise<SupportBoxSettings> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const validated = validateExternalSupportBoxUrl(url);
    if (!validated.isValid) {
      throw new ConflictError(validated.error || 'অকার্যকর সাপোর্ট বক্স URL।');
    }

    const record: SupportBoxSettings = {
      url: validated.value,
      updatedAt: now,
      updatedBy: actorEmail || 'admin',
    };

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('siteSettings').doc('support_box').set(record);
      return record;
    }

    devMemorySupportBoxSettings = record;
    return { ...record };
  },

  async getHeroMediaSettings(): Promise<HeroMediaSettings> {
    assertDatabaseReady();
    let raw: Partial<HeroMediaSettings> | null = null;

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('hero_media').get();
      raw = snap.exists ? (snap.data() as Partial<HeroMediaSettings>) : null;
    } else {
      raw = devMemoryHeroMediaSettings ? { ...devMemoryHeroMediaSettings } : null;
    }

    if (!raw) {
      return {
        bannerImageUrl: '',
        youtubeUrl: '',
        youtubeEmbedUrl: '',
        youtubeVideoId: '',
        displayMode: 'split_video',
        updatedAt: '',
        updatedBy: '',
      };
    }

    const bannerCheck = validateHeroBannerImageUrl(raw.bannerImageUrl);
    const ytCheck = parseHeroYouTubeUrl(raw.youtubeUrl);
    const modeCheck = validateHeroDisplayMode(raw.displayMode);

    return {
      bannerImageUrl: bannerCheck.isValid ? bannerCheck.value : '',
      youtubeUrl: ytCheck.ok ? ytCheck.youtubeUrl : '',
      youtubeEmbedUrl: ytCheck.ok ? ytCheck.youtubeEmbedUrl : '',
      youtubeVideoId: ytCheck.ok ? ytCheck.youtubeVideoId : '',
      displayMode: modeCheck.isValid ? modeCheck.value : 'split_video',
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
    };
  },

  async setHeroMediaSettings(
    input: {
      bannerImageUrl?: unknown;
      youtubeUrl?: unknown;
      displayMode?: unknown;
    },
    actorEmail: string
  ): Promise<HeroMediaSettings> {
    assertDatabaseReady();
    const now = new Date().toISOString();

    const bannerCheck = validateHeroBannerImageUrl(input.bannerImageUrl);
    if (!bannerCheck.isValid) {
      throw new ConflictError(bannerCheck.error || 'অকার্যকর ব্যানার ইমেজ URL।');
    }

    const ytCheck = parseHeroYouTubeUrl(input.youtubeUrl);
    if (!ytCheck.ok) {
      throw new ConflictError(ytCheck.error || 'অকার্যকর YouTube ভিডিও URL।');
    }

    const modeCheck = validateHeroDisplayMode(input.displayMode);
    if (!modeCheck.isValid) {
      throw new ConflictError(modeCheck.error || 'অকার্যকর হিরো ডিসপ্লে মোড।');
    }

    const record: HeroMediaSettings = {
      bannerImageUrl: bannerCheck.value,
      youtubeUrl: ytCheck.youtubeUrl,
      youtubeEmbedUrl: ytCheck.youtubeEmbedUrl,
      youtubeVideoId: ytCheck.youtubeVideoId,
      displayMode: modeCheck.value as HeroDisplayMode,
      updatedAt: now,
      updatedBy: actorEmail || 'admin',
    };

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('siteSettings').doc('hero_media').set(record);
      return record;
    }

    devMemoryHeroMediaSettings = record;
    return { ...record };
  },

  // =========================================================================
  // ADMIN PASSWORD RESET & DUAL-OTP CHALLENGES
  // =========================================================================

  async getAdminCredentialOverride(): Promise<AdminCredentialOverride | null> {
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('admin_auth').get();
      if (!snap.exists) return null;
      const data = snap.data() as Partial<AdminCredentialOverride>;
      if (
        typeof data.email !== 'string' ||
        typeof data.passwordSalt !== 'string' ||
        typeof data.passwordDigest !== 'string' ||
        typeof data.envPasswordFingerprint !== 'string'
      ) {
        return null;
      }
      return {
        email: data.email,
        passwordSalt: data.passwordSalt,
        passwordDigest: data.passwordDigest,
        envPasswordFingerprint: data.envPasswordFingerprint,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : 'dual_otp_reset',
      };
    }

    return devMemoryAdminCredentialOverride ? { ...devMemoryAdminCredentialOverride } : null;
  },

  async saveAdminCredentialOverride(
    override: AdminCredentialOverride
  ): Promise<AdminCredentialOverride> {
    assertDatabaseReady();
    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('siteSettings').doc('admin_auth').set(override);
      return override;
    }
    devMemoryAdminCredentialOverride = { ...override };
    return { ...override };
  },

  async clearAdminCredentialOverride(): Promise<void> {
    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('siteSettings').doc('admin_auth').delete();
      return;
    }
    devMemoryAdminCredentialOverride = null;
  },

  async createAdminPasswordResetChallenge(
    challenge: AdminPasswordResetChallenge
  ): Promise<AdminPasswordResetChallenge> {
    assertDatabaseReady();
    if (isUsingFirestore && firestoreDb) {
      await firestoreDb
        .collection('adminPasswordResetChallenges')
        .doc(challenge.challengeId)
        .set(challenge);
      return challenge;
    }

    devMemoryAdminResetChallenges.set(challenge.challengeId, { ...challenge });
    return { ...challenge };
  },

  async invalidateAdminPasswordResetChallenge(challengeId: string): Promise<void> {
    const now = new Date().toISOString();
    if (isUsingFirestore && firestoreDb) {
      const docRef = firestoreDb.collection('adminPasswordResetChallenges').doc(challengeId);
      const snap = await docRef.get();
      if (snap.exists) {
        await docRef.set({ consumedAt: now }, { merge: true });
      }
      return;
    }

    const existing = devMemoryAdminResetChallenges.get(challengeId);
    if (existing) {
      devMemoryAdminResetChallenges.set(challengeId, { ...existing, consumedAt: now });
    }
  },

  async verifyAndConsumeAdminPasswordResetChallenge(params: {
    challengeId: string;
    computeExpectedEmailOtpHash: (salt: string) => string;
    newOverride: AdminCredentialOverride;
  }): Promise<{
    ok: boolean;
    code: string;
    error: string;
    attemptsRemaining?: number;
  }> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const nowMs = Date.now();

    const safeHexCompare = (a: string, b: string): boolean => {
      try {
        const bufA = Buffer.from(a, 'hex');
        const bufB = Buffer.from(b, 'hex');
        if (bufA.length === 0 || bufA.length !== bufB.length) return false;
        return crypto.timingSafeEqual(bufA, bufB);
      } catch {
        return false;
      }
    };

    const evaluateChallenge = (
      existing: AdminPasswordResetChallenge | null | undefined
    ): {
      result: { ok: boolean; code: string; error: string; attemptsRemaining?: number };
      updatedChallenge?: AdminPasswordResetChallenge;
      commitOverride?: boolean;
    } => {
      if (!existing) {
        return {
          result: {
            ok: false,
            code: 'CHALLENGE_NOT_FOUND',
            error: 'OTP ভেরিফিকেশন সেশনটি খুঁজে পাওয়া যায়নি। অনুগ্রহ করে নতুন OTP অনুরোধ করুন।',
          },
        };
      }

      if (existing.consumedAt) {
        return {
          result: {
            ok: false,
            code: 'CHALLENGE_CONSUMED',
            error: 'এই OTP কোডটি ইতোমধ্যে ব্যবহৃত বা বাতিল হয়েছে। নতুন OTP নিন।',
          },
        };
      }

      const expiresMs = Date.parse(existing.expiresAt);
      if (!Number.isFinite(expiresMs) || nowMs > expiresMs) {
        return {
          result: {
            ok: false,
            code: 'CHALLENGE_EXPIRED',
            error: 'OTP-এর মেয়াদ (১০ মিনিট) শেষ হয়ে গেছে। অনুগ্রহ করে নতুন করে OTP নিন।',
          },
          updatedChallenge: { ...existing, consumedAt: now },
        };
      }

      if (existing.attempts >= existing.maxAttempts) {
        return {
          result: {
            ok: false,
            code: 'CHALLENGE_LOCKED',
            error: 'অতিরিক্ত ভুল OTP চেষ্টার কারণে সেশনটি বাতিল হয়েছে। নতুন OTP নিন।',
          },
          updatedChallenge: { ...existing, consumedAt: now },
        };
      }

      const expectedEmailOtpHash = params.computeExpectedEmailOtpHash(existing.salt);
      const emailMatch = safeHexCompare(existing.emailOtpHash, expectedEmailOtpHash);

      if (!emailMatch) {
        const nextAttempts = existing.attempts + 1;
        const attemptsRemaining = Math.max(0, existing.maxAttempts - nextAttempts);
        const exhausted = attemptsRemaining === 0;
        return {
          result: {
            ok: false,
            code: exhausted ? 'CHALLENGE_LOCKED' : 'INVALID_OTP',
            error: exhausted
              ? 'সর্বোচ্চ সংখ্যক ভুল OTP দেওয়া হয়েছে। নিরাপত্তার জন্য অনুগ্রহ করে নতুন OTP অনুরোধ করুন।'
              : `ইমেইল OTP সঠিক নয়। আর ${attemptsRemaining} বার চেষ্টা করতে পারবেন।`,
            attemptsRemaining,
          },
          updatedChallenge: {
            ...existing,
            attempts: nextAttempts,
            ...(exhausted ? { consumedAt: now } : {}),
          },
        };
      }

      return {
        result: {
          ok: true,
          code: 'OTP_VERIFIED',
          error: '',
        },
        updatedChallenge: {
          ...existing,
          consumedAt: now,
        },
        commitOverride: true,
      };
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      const challengeRef = fs.collection('adminPasswordResetChallenges').doc(params.challengeId);
      const authOverrideRef = fs.collection('siteSettings').doc('admin_auth');

      return fs.runTransaction(async (tx) => {
        const snap = await tx.get(challengeRef);
        const existing = snap.exists ? (snap.data() as AdminPasswordResetChallenge) : null;
        const evaluation = evaluateChallenge(existing);
        if (evaluation.updatedChallenge) {
          tx.set(challengeRef, evaluation.updatedChallenge);
        }
        if (evaluation.commitOverride) {
          tx.set(authOverrideRef, params.newOverride);
        }
        return evaluation.result;
      });
    }

    const existing = devMemoryAdminResetChallenges.get(params.challengeId) || null;
    const evaluation = evaluateChallenge(existing);
    if (evaluation.updatedChallenge) {
      devMemoryAdminResetChallenges.set(params.challengeId, evaluation.updatedChallenge);
    }
    if (evaluation.commitOverride) {
      devMemoryAdminCredentialOverride = { ...params.newOverride };
    }
    return evaluation.result;
  },

  // =========================================================================
  // MANUAL bKASH SETTINGS, ORDERS, ADMIN APPROVAL/REJECTION & DEVICE LOCK
  // =========================================================================

  async getBkashSettings(): Promise<BkashSettings> {
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('bkash_payment').get();
      if (!snap.exists) {
        return { ...DEFAULT_BKASH_SETTINGS };
      }
      const data = snap.data() as Partial<BkashSettings>;
      const accountType: BkashAccountType =
        data.accountType === 'merchant' || data.accountType === 'agent' || data.accountType === 'personal'
          ? data.accountType
          : DEFAULT_BKASH_SETTINGS.accountType;
      return {
        receiveNumber:
          typeof data.receiveNumber === 'string' && data.receiveNumber.trim()
            ? data.receiveNumber.trim()
            : DEFAULT_BKASH_SETTINGS.receiveNumber,
        accountType,
        instructionNote:
          typeof data.instructionNote === 'string' && data.instructionNote.trim()
            ? data.instructionNote.trim()
            : DEFAULT_BKASH_SETTINGS.instructionNote,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
      };
    }

    return devMemoryBkashSettings
      ? { ...devMemoryBkashSettings }
      : { ...DEFAULT_BKASH_SETTINGS };
  },

  async setBkashSettings(
    input: {
      receiveNumber?: unknown;
      accountType?: unknown;
      instructionNote?: unknown;
    },
    actorEmail: string
  ): Promise<BkashSettings> {
    assertDatabaseReady();
    const check = validateBkashSettingsInput(input);
    if (!check.isValid || !check.data) {
      const firstErr = Object.values(check.errors)[0] || 'বিকাশ সেটিংস সঠিক নয়।';
      throw new ConflictError(firstErr);
    }

    const now = new Date().toISOString();
    const record: BkashSettings = {
      receiveNumber: check.data.receiveNumber,
      accountType: check.data.accountType,
      instructionNote: check.data.instructionNote,
      updatedAt: now,
      updatedBy: actorEmail || 'admin',
    };

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('siteSettings').doc('bkash_payment').set(record);
      return record;
    }

    devMemoryBkashSettings = { ...record };
    return { ...record };
  },

  async createManualBkashOrderAndPurchase(
    order: PaymentOrder,
    purchase?: CoursePurchase | null
  ): Promise<{ order: PaymentOrder; purchase: CoursePurchase | null }> {
    assertDatabaseReady();
    const trxCheck = validateBkashTrxId(order.bkashTrxId || order.bankTrxId);
    if (!trxCheck.isValid) {
      throw new ConflictError(trxCheck.error || 'অকার্যকর বিকাশ TrxID।');
    }
    const devCheck = validateDeviceId(order.deviceId);
    if (!devCheck.isValid) {
      throw new ConflictError(devCheck.error || 'অকার্যকর ডিভাইস আইডি।');
    }

    const normalizedTrxId = trxCheck.normalized;
    const normalizedDeviceId = devCheck.normalized;
    const now = new Date().toISOString();

    const cleanOrder: PaymentOrder = {
      ...order,
      gateway: 'manual_bkash',
      paymentMethod: order.paymentMethod || 'bKash Manual',
      verificationStatus: 'pending',
      bankTrxId: normalizedTrxId,
      bkashTrxId: normalizedTrxId,
      deviceId: normalizedDeviceId,
      createdAt: order.createdAt || now,
      updatedAt: now,
      events: order.events || [],
    };

    const cleanPurchase: CoursePurchase | null = purchase
      ? {
          ...purchase,
          gateway: 'manual_bkash',
          paymentMethod: purchase.paymentMethod || 'bKash Manual',
          bankTrxId: normalizedTrxId,
          bkashTrxId: normalizedTrxId,
          deviceId: normalizedDeviceId,
          createdAt: purchase.createdAt || now,
          updatedAt: now,
          events: purchase.events || [],
        }
      : null;

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        const trxLockRef = fs.collection('usedBkashTrxIds').doc(normalizedTrxId);
        const trxLockSnap = await tx.get(trxLockRef);
        if (trxLockSnap.exists) {
          throw new ConflictError(
            'এই বিকাশ ট্রানজেকশন আইডি (TrxID) ইতিমধ্যেই ব্যবহৃত হয়েছে। অনুগ্রহ করে আপনার সঠিক TrxID দিন।'
          );
        }

        const existingOrdersByTrx = await tx.get(
          fs.collection('orders').where('bkashTrxId', '==', normalizedTrxId).limit(5)
        );
        for (const docSnap of existingOrdersByTrx.docs) {
          const existing = docSnap.data() as PaymentOrder;
          if (existing.status !== 'failed' && existing.status !== 'cancelled' && existing.status !== 'expired') {
            throw new ConflictError(
              'এই বিকাশ ট্রানজেকশন আইডি (TrxID) ইতিমধ্যেই ব্যবহৃত হয়েছে। অনুগ্রহ করে আপনার সঠিক TrxID দিন।'
            );
          }
        }

        tx.set(trxLockRef, {
          trxId: normalizedTrxId,
          tranId: cleanOrder.tranId,
          createdAt: now,
        });
        tx.set(fs.collection('orders').doc(cleanOrder.tranId), cleanOrder);
        if (cleanPurchase) {
          tx.set(fs.collection('coursePurchases').doc(cleanPurchase.purchaseId), cleanPurchase);
        }
      });

      return { order: cleanOrder, purchase: cleanPurchase };
    }

    if (devMemoryUsedBkashTrxIds.has(normalizedTrxId)) {
      throw new ConflictError(
        'এই বিকাশ ট্রানজেকশন আইডি (TrxID) ইতিমধ্যেই ব্যবহৃত হয়েছে। অনুগ্রহ করে আপনার সঠিক TrxID দিন।'
      );
    }
    for (const existing of devMemoryOrders.values()) {
      const existingTrx = (existing.bkashTrxId || existing.bankTrxId || '').trim().toUpperCase();
      if (
        existingTrx === normalizedTrxId &&
        existing.status !== 'failed' &&
        existing.status !== 'cancelled' &&
        existing.status !== 'expired'
      ) {
        throw new ConflictError(
          'এই বিকাশ ট্রানজেকশন আইডি (TrxID) ইতিমধ্যেই ব্যবহৃত হয়েছে। অনুগ্রহ করে আপনার সঠিক TrxID দিন।'
        );
      }
    }

    devMemoryUsedBkashTrxIds.add(normalizedTrxId);
    devMemoryOrders.set(cleanOrder.tranId, cleanOrder);
    if (cleanPurchase) {
      devMemoryPurchases.set(cleanPurchase.purchaseId, cleanPurchase);
    }

    return { order: cleanOrder, purchase: cleanPurchase };
  },

  async approveManualBkashOrder(params: {
    tranId: string;
    adminEmail: string;
    note?: string;
    forceRebindDevice?: boolean;
    receivedAmount?: number;
    autoVerifiedViaSms?: boolean;
  }): Promise<{
    order: PaymentOrder;
    purchase: CoursePurchase | null;
    activation: {
      requiresAccountSetup: boolean;
      hasExistingAccount: boolean;
      rawSetupToken: string | null;
    } | null;
  }> {
    assertDatabaseReady();
    const order = await db.getOrder(params.tranId);
    if (!order) {
      throw new ConflictError('পেমেন্ট অর্ডারটি খুঁজে পাওয়া যায়নি।');
    }
    if (order.status === 'paid') {
      const existingPurchase = order.courseId ? await db.getCoursePurchaseByTranId(order.tranId) : null;
      return { order, purchase: existingPurchase, activation: null };
    }
    if (order.gateway !== 'manual_bkash') {
      throw new ConflictError('শুধুমাত্র ম্যানুয়াল বিকাশ (bKash) অর্ডার এখান থেকে ম্যানুয়াল অনুমোদন করা যাবে।');
    }

    const expectedPaisa = Math.round(order.amount * 100);
    const hasExplicitReceived = typeof params.receivedAmount === 'number';
    const resolvedReceived = hasExplicitReceived
      ? Math.round(params.receivedAmount! * 100) / 100
      : order.amount;
    if (hasExplicitReceived) {
      if (!Number.isFinite(resolvedReceived) || resolvedReceived <= 0) {
        throw new ConflictError('বিকাশে প্রাপ্ত টাকার পরিমাণ সঠিক নয়।');
      }
      const receivedPaisa = Math.round(resolvedReceived * 100);
      if (receivedPaisa < expectedPaisa) {
        const shortAmount = Math.max(0.01, Math.round((order.amount - resolvedReceived) * 100) / 100);
        throw new ShortPaymentError(
          `কম টাকা পাঠানো হয়েছে! এই অর্ডারের নির্ধারিত মূল্য ৳${order.amount.toLocaleString('en-US')} কিন্তু প্রাপ্ত টাকা ৳${resolvedReceived.toLocaleString('en-US')} (ঘাটতি ৳${shortAmount.toLocaleString('en-US')})। কম টাকায় অনুমোদন করা যাবে না।`,
          order.amount,
          resolvedReceived,
          shortAmount
        );
      }
    }

    const normalizedEmail = normalizeStudentEmail(order.customerEmail);
    const orderDeviceId = order.deviceId ? order.deviceId.trim().toUpperCase() : null;
    const existingStudent = await db.getStudentByEmail(normalizedEmail);

    if (
      existingStudent &&
      existingStudent.boundDeviceId &&
      orderDeviceId &&
      existingStudent.boundDeviceId !== orderDeviceId &&
      !params.forceRebindDevice
    ) {
      throw new ConflictError(
        `এই শিক্ষার্থীর অ্যাকাউন্ট (${existingStudent.boundDeviceId}) অন্য একটি ডিভাইসের সাথে লক করা আছে। নতুন ডিভাইস (${orderDeviceId}) অনুমোদন করতে "নতুন ডিভাইস রিবাইন্ড" অপশন টিক দিন অথবা আগে ডিভাইস লক রিসেট করুন।`
      );
    }

    const now = new Date().toISOString();
    const isSmsAuto = Boolean(params.autoVerifiedViaSms);
    const cleanNote =
      params.note?.trim() ||
      (isSmsAuto
        ? `bKash SMS Auto-Verified (TrxID: ${order.bkashTrxId || order.bankTrxId || 'N/A'}, Received: BDT ${resolvedReceived.toFixed(2)})`
        : `Manual bKash payment approved by ${params.adminEmail} (TrxID: ${order.bkashTrxId || order.bankTrxId || 'N/A'}, Received: BDT ${resolvedReceived.toFixed(2)})`);

    const transition = await db.transitionOrderStatusConditional(
      order.tranId,
      ['pending', 'redirected', 'review_required', 'failed'],
      'paid',
      {
        timestamp: now,
        fromStatus: order.status,
        toStatus: 'paid',
        source: isSmsAuto ? 'system_sms_auto' : 'admin_action',
        note: cleanNote,
        metadata: {
          bkashTrxId: order.bkashTrxId || order.bankTrxId,
          deviceId: orderDeviceId,
          reviewedBy: params.adminEmail,
          expectedAmount: order.amount,
          receivedAmount: resolvedReceived,
          autoVerifiedViaSms: isSmsAuto,
        },
      },
      {
        verificationStatus: 'verified',
        gatewayStatusCode: isSmsAuto ? 'SMS_AUTO_APPROVED' : 'MANUAL_APPROVED',
        paymentMethod: isSmsAuto ? 'bKash SMS Auto' : order.paymentMethod || 'bKash Manual',
        manualReviewedAt: now,
        manualReviewedBy: params.adminEmail,
        manualReceivedAmount: resolvedReceived,
        shortPaymentAmount: 0,
        isShortPayment: false,
        autoVerifiedViaSms: isSmsAuto,
        paidAt: now,
        failureReasonPublic: undefined,
      }
    );

    if (!transition.order || (!transition.transitioned && transition.reason !== 'already_paid')) {
      throw new ConflictError('পেমেন্ট অর্ডারটি অনুমোদন করা যায়নি। বর্তমান স্ট্যাটাস যাচাই করুন।');
    }

    const paidOrder = transition.order;
    let purchase: CoursePurchase | null = null;
    let activation: {
      requiresAccountSetup: boolean;
      hasExistingAccount: boolean;
      rawSetupToken: string | null;
    } | null = null;

    if (paidOrder.courseId) {
      purchase = await db.syncCoursePurchaseWithOrder(
        paidOrder,
        'paid',
        {
          timestamp: now,
          type: 'payment_status',
          fromStatus: order.status,
          toStatus: 'paid',
          source: isSmsAuto ? 'system_sms_auto' : 'admin_action',
          note: cleanNote,
        },
        {
          paymentMethod: paidOrder.paymentMethod,
          bankTrxId: paidOrder.bankTrxId,
        }
      );

      activation = await db.activateVerifiedCoursePurchaseAccess(paidOrder);

      if (existingStudent && orderDeviceId && (params.forceRebindDevice || !existingStudent.boundDeviceId)) {
        if (isUsingFirestore && firestoreDb) {
          await firestoreDb.collection('studentAccounts').doc(existingStudent.id).set(
            {
              ...existingStudent,
              boundDeviceId: orderDeviceId,
              deviceBoundAt: now,
              updatedAt: now,
            },
            { merge: true }
          );
        } else {
          devMemoryStudents.set(existingStudent.id, {
            ...existingStudent,
            boundDeviceId: orderDeviceId,
            deviceBoundAt: now,
            updatedAt: now,
          });
        }
      }

      if (purchase) {
        const refreshed = await db.getCoursePurchase(purchase.purchaseId);
        if (refreshed) purchase = refreshed;
      }
    }

    return { order: paidOrder, purchase, activation };
  },

  async rejectManualBkashOrder(params: {
    tranId: string;
    adminEmail: string;
    reason?: string;
    receivedAmount?: number;
    isShortPayment?: boolean;
    viaSmsAuto?: boolean;
  }): Promise<{ order: PaymentOrder; purchase: CoursePurchase | null }> {
    assertDatabaseReady();
    const order = await db.getOrder(params.tranId);
    if (!order) {
      throw new ConflictError('পেমেন্ট অর্ডারটি খুঁজে পাওয়া যায়নি।');
    }
    if (order.status === 'paid') {
      throw new ConflictError('ইতিমধ্যেই পরিশোধিত (Paid) অর্ডার বাতিল বা রিজেক্ট করা যাবে না।');
    }
    if (order.gateway !== 'manual_bkash') {
      throw new ConflictError('শুধুমাত্র ম্যানুয়াল বিকাশ অর্ডার এখান থেকে রিজেক্ট করা যাবে।');
    }

    const now = new Date().toISOString();
    const isSmsAuto = Boolean(params.viaSmsAuto);
    const hasReceived = typeof params.receivedAmount === 'number' && Number.isFinite(params.receivedAmount) && params.receivedAmount >= 0;
    const normalizedReceived = hasReceived ? Math.round(params.receivedAmount! * 100) / 100 : undefined;
    const isShort = Boolean(
      params.isShortPayment ||
        (normalizedReceived !== undefined && Math.round(normalizedReceived * 100) < Math.round(order.amount * 100))
    );
    const shortAmount =
      isShort && normalizedReceived !== undefined
        ? Math.max(0, Math.round((order.amount - normalizedReceived) * 100) / 100)
        : undefined;

    const defaultShortReason =
      normalizedReceived !== undefined && shortAmount !== undefined
        ? `কম টাকা পাঠানো হয়েছে! নির্ধারিত ফি ৳${order.amount.toLocaleString('en-US')} এর পরিবর্তে ৳${normalizedReceived.toLocaleString('en-US')} পাঠানো হয়েছে (ঘাটতি ৳${shortAmount.toLocaleString('en-US')})। অনুগ্রহ করে অ্যাডমিনের সাথে যোগাযোগ করুন অথবা সম্পূর্ণ ফি পাঠিয়ে নতুন TrxID দিন।`
        : `নির্ধারিত কোর্স ফি (৳${order.amount.toLocaleString('en-US')}) অপেক্ষা কম টাকা পাঠানো হয়েছে। সম্পূর্ণ টাকা পরিশোধ না করা পর্যন্ত অ্যাকাউন্ট সক্রিয় হবে না।`;

    const reasonText =
      params.reason?.trim() ||
      (isShort
        ? defaultShortReason
        : 'বিকাশ ট্রানজেকশন আইডি (TrxID) বা পেমেন্টের পরিমাণ মেলেনি। সঠিক তথ্য দিয়ে পুনরায় সাবমিট করুন।');

    const extraFields: Partial<PaymentOrder> = {
      verificationStatus: 'mismatch',
      gatewayStatusCode: isShort
        ? isSmsAuto
          ? 'SMS_SHORT_PAYMENT_REJECTED'
          : 'SHORT_PAYMENT_REJECTED'
        : 'MANUAL_REJECTED',
      manualReviewedAt: now,
      manualReviewedBy: params.adminEmail,
      isShortPayment: isShort,
      rejectionReason: reasonText,
      failureReasonPublic: reasonText,
      ...(normalizedReceived !== undefined ? { manualReceivedAmount: normalizedReceived } : {}),
      ...(shortAmount !== undefined ? { shortPaymentAmount: shortAmount } : {}),
    };

    const transition = await db.transitionOrderStatusConditional(
      order.tranId,
      ['pending', 'redirected', 'review_required'],
      'failed',
      {
        timestamp: now,
        fromStatus: order.status,
        toStatus: 'failed',
        source: isSmsAuto ? 'system_sms_auto' : 'admin_action',
        note: isShort
          ? `Short payment rejected by ${params.adminEmail}: ${reasonText}`
          : `Manual bKash payment rejected by ${params.adminEmail}: ${reasonText}`,
        ...(isShort
          ? {
              metadata: {
                isShortPayment: true,
                expectedAmount: order.amount,
                ...(normalizedReceived !== undefined ? { receivedAmount: normalizedReceived } : {}),
                ...(shortAmount !== undefined ? { shortAmount } : {}),
              },
            }
          : {}),
      },
      extraFields
    );

    if (!transition.order) {
      throw new ConflictError('অর্ডার স্ট্যাটাস আপডেট করা যায়নি।');
    }

    // Release TrxID lock ONLY on non-short-payment rejection (so invalid/typo retries work cleanly,
    // while short-paid TrxIDs remain locked against recycling/spamming the same underpaid TrxID).
    const trxNormalized = (order.bkashTrxId || order.bankTrxId || '').trim().toUpperCase();
    if (trxNormalized && !isShort) {
      if (isUsingFirestore && firestoreDb) {
        await firestoreDb.collection('usedBkashTrxIds').doc(trxNormalized).delete().catch(() => {});
      } else {
        devMemoryUsedBkashTrxIds.delete(trxNormalized);
      }
    }

    let purchase: CoursePurchase | null = null;
    if (order.courseId) {
      purchase = await db.syncCoursePurchaseWithOrder(transition.order, 'failed', {
        timestamp: now,
        type: 'payment_status',
        fromStatus: order.status,
        toStatus: 'failed',
        source: isSmsAuto ? 'system_sms_auto' : 'admin_action',
        note: isShort
          ? `Short Payment rejected by ${params.adminEmail}: ${reasonText}`
          : `Rejected by ${params.adminEmail}: ${reasonText}`,
      });
    }

    return { order: transition.order, purchase };
  },

  async claimManualBkashSetupToken(params: {
    tranId: string;
    deviceId: string;
  }): Promise<{ rawToken: string; tranId: string }> {
    assertDatabaseReady();
    const cleanTranId = params.tranId.trim();
    const devCheck = validateDeviceId(params.deviceId);
    if (!devCheck.isValid) {
      throw new ConflictError(devCheck.error || 'সঠিক ডিভাইস আইডি প্রয়োজন।');
    }
    const clientDeviceId = devCheck.normalized;

    const order = await db.getOrder(cleanTranId);
    if (!order || order.gateway !== 'manual_bkash' || order.status !== 'paid' || !order.courseId) {
      throw new ConflictError('এই লেনদেনটি এখনো অ্যাডমিন কর্তৃক অনুমোদিত হয়নি অথবা কোর্স পেমেন্ট নয়।');
    }

    if (order.deviceId && order.deviceId.trim().toUpperCase() !== clientDeviceId) {
      throw new ConflictError(
        'অ্যাকাউন্ট সেটআপ শুধুমাত্র পেমেন্ট করার সময় ব্যবহৃত মূল ডিভাইস থেকেই করা যাবে।'
      );
    }

    const existingStudent = await db.getStudentByEmail(order.customerEmail);
    if (existingStudent) {
      throw new ConflictError('এই ইমেইলের জন্য ইতিমধ্যেই স্টুডেন্ট অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে লগইন করুন।');
    }

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const freshRawToken = generateRawSetupToken();
    const freshTokenHash = hashSetupToken(freshRawToken);
    const normalizedEmail = normalizeStudentEmail(order.customerEmail);
    const purchaseId = order.purchaseId || buildPurchaseId(order.tranId);

    const newRecord: StudentSetupTokenRecord = {
      tokenHash: freshTokenHash,
      purchaseId,
      tranId: order.tranId,
      studentEmail: normalizedEmail,
      studentName: order.customerName,
      studentPhone: order.customerPhone,
      courseId: order.courseId,
      deviceId: order.deviceId ? order.deviceId.trim().toUpperCase() : clientDeviceId,
      usedAt: null,
      expiresAt,
      createdAt: now,
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        const prevSnap = await tx.get(
          fs.collection('studentSetupTokens').where('tranId', '==', order.tranId)
        );
        for (const docSnap of prevSnap.docs) {
          const rec = docSnap.data() as StudentSetupTokenRecord;
          if (!rec.usedAt) {
            tx.set(docSnap.ref, { ...rec, usedAt: now });
          }
        }
        tx.set(fs.collection('studentSetupTokens').doc(freshTokenHash), newRecord);
      });
      return { rawToken: freshRawToken, tranId: order.tranId };
    }

    for (const [hash, rec] of devMemorySetupTokens.entries()) {
      if (rec.tranId === order.tranId && !rec.usedAt) {
        devMemorySetupTokens.set(hash, { ...rec, usedAt: now });
      }
    }
    devMemorySetupTokens.set(freshTokenHash, newRecord);

    return { rawToken: freshRawToken, tranId: order.tranId };
  },

  async getPurchaseDeviceLockInfo(purchase: CoursePurchase): Promise<{
    hasStudentAccount: boolean;
    studentId?: string;
    boundDeviceId: string | null;
    deviceBoundAt: string | null;
    deviceResetCount: number;
    lastDeviceResetAt: string | null;
  }> {
    const student = await db.getStudentByEmail(purchase.customerEmail);
    if (!student) {
      return {
        hasStudentAccount: false,
        boundDeviceId: null,
        deviceBoundAt: null,
        deviceResetCount: 0,
        lastDeviceResetAt: null,
      };
    }
    return {
      hasStudentAccount: true,
      studentId: student.id,
      boundDeviceId: student.boundDeviceId || null,
      deviceBoundAt: student.deviceBoundAt || null,
      deviceResetCount: student.deviceResetCount || 0,
      lastDeviceResetAt: student.lastDeviceResetAt || null,
    };
  },

  async resetStudentDeviceLockByPurchase(
    purchaseId: string,
    adminEmail: string,
    note?: string
  ): Promise<{
    purchase: CoursePurchase;
    deviceLock: {
      hasStudentAccount: boolean;
      studentId?: string;
      boundDeviceId: string | null;
      deviceBoundAt: string | null;
      deviceResetCount: number;
      lastDeviceResetAt: string | null;
    };
  } | null> {
    assertDatabaseReady();
    const purchase = await db.getCoursePurchase(purchaseId);
    if (!purchase) return null;

    const student = await db.getStudentByEmail(purchase.customerEmail);
    if (!student) {
      throw new ConflictError('এই শিক্ষার্থীর এখনো স্টুডেন্ট অ্যাকাউন্ট তৈরি হয়নি।');
    }

    const now = new Date().toISOString();
    const prevDeviceId = student.boundDeviceId || 'NONE';
    const nextResetCount = (student.deviceResetCount || 0) + 1;
    const auditNote =
      note?.trim() ||
      `Device lock reset by ${adminEmail} (previous Device ID: ${prevDeviceId})`;

    const updatedStudent: StudentAccount = {
      ...student,
      boundDeviceId: null,
      deviceBoundAt: null,
      deviceResetCount: nextResetCount,
      lastDeviceResetAt: now,
      lastDeviceResetBy: adminEmail,
      updatedAt: now,
    };

    const auditEvent: CoursePurchaseEvent = {
      timestamp: now,
      type: 'admin_note',
      source: 'admin_action',
      note: auditNote,
      metadata: {
        action: 'device_lock_reset',
        previousDeviceId: prevDeviceId,
        resetCount: nextResetCount,
      },
    };

    const updatedPurchase: CoursePurchase = {
      ...purchase,
      updatedAt: now,
      events: [...(purchase.events || []), auditEvent],
    };

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      await fs.runTransaction(async (tx) => {
        tx.set(fs.collection('studentAccounts').doc(student.id), updatedStudent);
        tx.set(fs.collection('coursePurchases').doc(purchase.purchaseId), updatedPurchase);
      });
    } else {
      devMemoryStudents.set(student.id, updatedStudent);
      devMemoryPurchases.set(purchase.purchaseId, updatedPurchase);
    }

    return {
      purchase: updatedPurchase,
      deviceLock: {
        hasStudentAccount: true,
        studentId: updatedStudent.id,
        boundDeviceId: null,
        deviceBoundAt: null,
        deviceResetCount: nextResetCount,
        lastDeviceResetAt: now,
      },
    };
  },

  async bindStudentDeviceIfUnset(studentId: string, deviceId: string): Promise<StudentAccount | null> {
    assertDatabaseReady();
    const cleanDevice = deviceId.trim().toUpperCase();
    const now = new Date().toISOString();

    if (isUsingFirestore && firestoreDb) {
      const fs = firestoreDb;
      const docRef = fs.collection('studentAccounts').doc(studentId);
      return fs.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        if (!snap.exists) return null;
        const existing = snap.data() as StudentAccount;
        if (existing.boundDeviceId) return existing;
        const updated: StudentAccount = {
          ...existing,
          boundDeviceId: cleanDevice,
          deviceBoundAt: now,
          updatedAt: now,
        };
        tx.set(docRef, updated);
        return updated;
      });
    }

    const existing = devMemoryStudents.get(studentId);
    if (!existing) return null;
    if (existing.boundDeviceId) return existing;
    const updated: StudentAccount = {
      ...existing,
      boundDeviceId: cleanDevice,
      deviceBoundAt: now,
      updatedAt: now,
    };
    devMemoryStudents.set(studentId, updated);
    return updated;
  },

  // =========================================================================
  // bKASH SMS AUTO-MATCHING WEBHOOK & BIDIRECTIONAL RECONCILIATION
  // =========================================================================

  async getBkashSmsWebhookStatus(): Promise<BkashSmsWebhookStatus> {
    let rec: BkashSmsSettingsRecord = {
      autoVerifyEnabled: true,
      secretHash: '',
      secretPreview: '',
      updatedAt: '',
      updatedBy: '',
    };

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('bkash_sms_webhook').get();
      if (snap.exists) {
        const data = snap.data() as Partial<BkashSmsSettingsRecord>;
        rec = {
          autoVerifyEnabled: data.autoVerifyEnabled !== false,
          secretHash: typeof data.secretHash === 'string' ? data.secretHash : '',
          secretPreview: typeof data.secretPreview === 'string' ? data.secretPreview : '',
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
          updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
        };
      }
    } else if (devMemoryBkashSmsSettings) {
      rec = { ...devMemoryBkashSmsSettings };
    }

    const hasAdminSecret = Boolean(rec.secretHash && /^[a-f0-9]{64}$/i.test(rec.secretHash));
    const envSecret = (config.bkashSms.webhookSecret || '').trim();
    const hasEnvSecret = Boolean(config.bkashSms.isConfigured && envSecret.length >= 12);

    const secretSource: BkashSmsWebhookStatus['secretSource'] =
      hasAdminSecret && hasEnvSecret
        ? 'both'
        : hasAdminSecret
        ? 'admin_generated'
        : hasEnvSecret
        ? 'env'
        : 'none';

    const maskedEnvPreview = hasEnvSecret ? `env_${'•'.repeat(6)}${envSecret.slice(-4)}` : '';
    return {
      autoVerifyEnabled: rec.autoVerifyEnabled,
      secretConfigured: hasAdminSecret || hasEnvSecret,
      secretPreview: rec.secretPreview || maskedEnvPreview,
      secretSource,
      updatedAt: rec.updatedAt,
      updatedBy: rec.updatedBy,
    };
  },

  async setBkashSmsAutoVerifyEnabled(
    enabled: boolean,
    adminEmail: string
  ): Promise<BkashSmsWebhookStatus> {
    assertDatabaseReady();
    const now = new Date().toISOString();
    const existing = await db.getBkashSmsWebhookStatus();

    if (isUsingFirestore && firestoreDb) {
      const ref = firestoreDb.collection('siteSettings').doc('bkash_sms_webhook');
      const snap = await ref.get();
      const prev = (snap.exists ? snap.data() : {}) as Partial<BkashSmsSettingsRecord>;
      const record: BkashSmsSettingsRecord = {
        autoVerifyEnabled: Boolean(enabled),
        secretHash: typeof prev.secretHash === 'string' ? prev.secretHash : '',
        secretPreview: typeof prev.secretPreview === 'string' ? prev.secretPreview : '',
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      };
      await ref.set(record);
    } else {
      devMemoryBkashSmsSettings = {
        autoVerifyEnabled: Boolean(enabled),
        secretHash: devMemoryBkashSmsSettings?.secretHash || '',
        secretPreview: devMemoryBkashSmsSettings?.secretPreview || '',
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      };
    }

    return {
      ...existing,
      autoVerifyEnabled: Boolean(enabled),
      updatedAt: now,
      updatedBy: adminEmail || 'admin',
    };
  },

  async rotateBkashSmsSecret(adminEmail: string): Promise<{
    plainSecret: string;
    status: BkashSmsWebhookStatus;
  }> {
    assertDatabaseReady();
    const plainSecret = `hbnsms_${crypto.randomBytes(24).toString('hex')}`;
    const secretHash = crypto.createHash('sha256').update(plainSecret).digest('hex');
    const secretPreview = `hbnsms_••••${plainSecret.slice(-4)}`;
    const now = new Date().toISOString();

    if (isUsingFirestore && firestoreDb) {
      const ref = firestoreDb.collection('siteSettings').doc('bkash_sms_webhook');
      const snap = await ref.get();
      const prev = (snap.exists ? snap.data() : {}) as Partial<BkashSmsSettingsRecord>;
      const record: BkashSmsSettingsRecord = {
        autoVerifyEnabled: prev.autoVerifyEnabled !== false,
        secretHash,
        secretPreview,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      };
      await ref.set(record);
    } else {
      devMemoryBkashSmsSettings = {
        autoVerifyEnabled: devMemoryBkashSmsSettings ? devMemoryBkashSmsSettings.autoVerifyEnabled : true,
        secretHash,
        secretPreview,
        updatedAt: now,
        updatedBy: adminEmail || 'admin',
      };
    }

    const status = await db.getBkashSmsWebhookStatus();
    return { plainSecret, status };
  },

  async verifyBkashSmsWebhookSecret(candidate: string): Promise<boolean> {
    if (!candidate || typeof candidate !== 'string') return false;
    const trimmed = candidate.trim();
    if (trimmed.length < 12 || trimmed.length > 512) return false;

    const candidateDigest = crypto.createHash('sha256').update(trimmed).digest();

    // 1. Check server env secret
    const envSecret = (config.bkashSms.webhookSecret || '').trim();
    if (config.bkashSms.isConfigured && envSecret.length >= 12) {
      const envDigest = crypto.createHash('sha256').update(envSecret).digest();
      if (candidateDigest.length === envDigest.length && crypto.timingSafeEqual(candidateDigest, envDigest)) {
        return true;
      }
    }

    // 2. Check Admin-generated hashed secret in DB
    let storedHashHex = '';
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('bkash_sms_webhook').get();
      if (snap.exists) {
        const data = snap.data() as Partial<BkashSmsSettingsRecord>;
        storedHashHex = typeof data.secretHash === 'string' ? data.secretHash : '';
      }
    } else if (devMemoryBkashSmsSettings?.secretHash) {
      storedHashHex = devMemoryBkashSmsSettings.secretHash;
    }

    if (/^[a-f0-9]{64}$/i.test(storedHashHex)) {
      const storedDigest = Buffer.from(storedHashHex, 'hex');
      if (candidateDigest.length === storedDigest.length && crypto.timingSafeEqual(candidateDigest, storedDigest)) {
        return true;
      }
    }

    return false;
  },

  async getBkashSmsReceipt(trxId: string): Promise<BkashSmsReceipt | null> {
    const cleanTrx = trxId.trim().toUpperCase();
    if (!cleanTrx) return null;

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('bkashSmsReceipts').doc(cleanTrx).get();
      return snap.exists ? (snap.data() as BkashSmsReceipt) : null;
    }

    return devMemoryBkashSmsReceipts.get(cleanTrx) || null;
  },

  async saveBkashSmsReceipt(receipt: BkashSmsReceipt): Promise<BkashSmsReceipt> {
    const clean = Object.fromEntries(
      Object.entries(receipt).filter(([, value]) => value !== undefined)
    ) as BkashSmsReceipt;

    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('bkashSmsReceipts').doc(clean.trxId).set(clean);
      return clean;
    }

    devMemoryBkashSmsReceipts.set(clean.trxId, clean);
    return clean;
  },

  async listBkashSmsReceipts(limit = 30): Promise<BkashSmsReceipt[]> {
    assertDatabaseReady();
    const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 100);

    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('bkashSmsReceipts')
        .orderBy('updatedAt', 'desc')
        .limit(safeLimit)
        .get();
      return snap.docs.map((d) => d.data() as BkashSmsReceipt);
    }

    return Array.from(devMemoryBkashSmsReceipts.values())
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, safeLimit);
  },

  async findManualBkashOrderByTrxId(trxId: string): Promise<PaymentOrder | null> {
    const cleanTrx = trxId.trim().toUpperCase();
    if (!cleanTrx) return null;

    let candidates: PaymentOrder[] = [];
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb
        .collection('orders')
        .where('bkashTrxId', '==', cleanTrx)
        .limit(10)
        .get();
      candidates = snap.docs.map((d) => d.data() as PaymentOrder);
    } else {
      for (const ord of devMemoryOrders.values()) {
        const t = (ord.bkashTrxId || ord.bankTrxId || '').trim().toUpperCase();
        if (t === cleanTrx) {
          candidates.push(ord);
        }
      }
    }

    const manualOrders = candidates.filter((o) => o.gateway === 'manual_bkash');
    if (manualOrders.length === 0) return null;

    const statusPriority = (st: PaymentStatus): number => {
      if (st === 'pending' || st === 'redirected' || st === 'review_required') return 0;
      if (st === 'paid') return 1;
      if (st === 'failed') return 2;
      return 3;
    };

    manualOrders.sort((a, b) => {
      const pDiff = statusPriority(a.status) - statusPriority(b.status);
      if (pDiff !== 0) return pDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return manualOrders[0];
  },

  async reconcileReceiptWithOrder(
    receipt: BkashSmsReceipt,
    order: PaymentOrder,
    autoVerifyEnabled: boolean
  ): Promise<{
    receipt: BkashSmsReceipt;
    outcome:
      | 'matched_paid'
      | 'already_paid'
      | 'short_payment'
      | 'review_required_device_lock'
      | 'auto_verify_disabled';
    order: PaymentOrder;
  }> {
    const now = new Date().toISOString();
    if (order.status === 'paid') {
      const saved = await db.saveBkashSmsReceipt({
        ...receipt,
        status: 'matched_paid',
        matchedTranId: order.tranId,
        expectedAmount: order.amount,
        shortAmount: 0,
        note: 'অর্ডারটি ইতিমধ্যেই পরিশোধিত (Paid) রয়েছে।',
        updatedAt: now,
      });
      return { receipt: saved, outcome: 'already_paid', order };
    }

    if (!autoVerifyEnabled) {
      const saved = await db.saveBkashSmsReceipt({
        ...receipt,
        status: 'review_required',
        matchedTranId: order.tranId,
        expectedAmount: order.amount,
        note: 'অটো-ভেরিফিকেশন বন্ধ থাকায় অ্যাডমিন রিভিউয়ের জন্য সংরক্ষিত।',
        updatedAt: now,
      });
      return { receipt: saved, outcome: 'auto_verify_disabled', order };
    }

    const receivedPaisa = Math.round(receipt.amount * 100);
    const expectedPaisa = Math.round(order.amount * 100);

    if (receivedPaisa >= expectedPaisa) {
      try {
        const approved = await db.approveManualBkashOrder({
          tranId: order.tranId,
          adminEmail: 'system:bkash-sms-auto',
          receivedAmount: receipt.amount,
          autoVerifiedViaSms: true,
          note: `bKash SMS অটো-ভেরিফিকেশন সফল (${receipt.channel}, প্রাপ্ত ৳${receipt.amount.toFixed(2)}, TrxID: ${receipt.trxId})`,
        });

        const saved = await db.saveBkashSmsReceipt({
          ...receipt,
          status: 'matched_paid',
          matchedTranId: approved.order.tranId,
          expectedAmount: order.amount,
          shortAmount: 0,
          note: 'স্বয়ংক্রিয়ভাবে যাচাই সম্পন্ন ও ক্লাস অ্যাক্সেস সক্রিয় হয়েছে।',
          updatedAt: now,
        });
        return { receipt: saved, outcome: 'matched_paid', order: approved.order };
      } catch (err) {
        if (err instanceof ConflictError) {
          // Single-device lock conflict on existing account: keep order pending for admin review
          const saved = await db.saveBkashSmsReceipt({
            ...receipt,
            status: 'review_required',
            matchedTranId: order.tranId,
            expectedAmount: order.amount,
            note: err.message,
            updatedAt: now,
          });
          return { receipt: saved, outcome: 'review_required_device_lock', order };
        }
        throw err;
      }
    }

    // Underpayment / Short Payment detected via bKash SMS!
    const shortAmount = Math.max(0.01, Math.round((order.amount - receipt.amount) * 100) / 100);
    let updatedOrder = order;
    if (order.status === 'pending' || order.status === 'redirected' || order.status === 'review_required') {
      const rejected = await db.rejectManualBkashOrder({
        tranId: order.tranId,
        adminEmail: 'system:bkash-sms-auto',
        receivedAmount: receipt.amount,
        isShortPayment: true,
        viaSmsAuto: true,
      });
      updatedOrder = rejected.order;
    }

    const saved = await db.saveBkashSmsReceipt({
      ...receipt,
      status: 'short_payment',
      matchedTranId: updatedOrder.tranId,
      expectedAmount: order.amount,
      shortAmount,
      note: `কম টাকা পাঠানো হয়েছে (প্রাপ্ত ৳${receipt.amount}, নির্ধারিত ৳${order.amount}, ঘাটতি ৳${shortAmount})।`,
      updatedAt: now,
    });
    return { receipt: saved, outcome: 'short_payment', order: updatedOrder };
  },

  async processIncomingBkashSmsReceipt(params: {
    trxId: string;
    amount: number;
    senderPhone?: string;
    channel: BkashSmsReceipt['channel'];
    source: BkashSmsReceipt['source'];
    rawPreview: string;
  }): Promise<{
    receipt: BkashSmsReceipt;
    outcome:
      | 'already_matched'
      | 'stored_unmatched'
      | 'matched_paid'
      | 'already_paid'
      | 'short_payment'
      | 'review_required_device_lock'
      | 'auto_verify_disabled';
    order: PaymentOrder | null;
  }> {
    assertDatabaseReady();
    const cleanTrx = params.trxId.trim().toUpperCase();
    const existing = await db.getBkashSmsReceipt(cleanTrx);

    if (existing && existing.status === 'matched_paid') {
      const matchedOrder = existing.matchedTranId
        ? await db.getOrder(existing.matchedTranId).catch(() => null)
        : null;
      return { receipt: existing, outcome: 'already_matched', order: matchedOrder };
    }

    const now = new Date().toISOString();
    const baseReceipt: BkashSmsReceipt = {
      trxId: cleanTrx,
      amount: Math.round(params.amount * 100) / 100,
      ...(params.senderPhone ? { senderPhone: params.senderPhone } : {}),
      channel: params.channel,
      source: params.source,
      rawPreview: params.rawPreview.slice(0, 220),
      status: existing?.status || 'unmatched',
      receivedAt: existing?.receivedAt || now,
      updatedAt: now,
    };

    const matchingOrder = await db.findManualBkashOrderByTrxId(cleanTrx);
    if (!matchingOrder) {
      const saved = await db.saveBkashSmsReceipt({
        ...baseReceipt,
        status: 'unmatched',
        note: 'SMS সংরক্ষিত হয়েছে — শিক্ষার্থী এই TrxID দিয়ে অর্ডার সাবমিট করলে সাথে সাথেই অটো-ম্যাচ হবে।',
      });
      return { receipt: saved, outcome: 'stored_unmatched', order: null };
    }

    const webhookSettings = await db.getBkashSmsWebhookStatus();
    const reconciled = await db.reconcileReceiptWithOrder(
      baseReceipt,
      matchingOrder,
      webhookSettings.autoVerifyEnabled
    );
    return reconciled;
  },

  async tryAutoVerifyManualBkashOrder(tranId: string): Promise<{
    autoVerified: boolean;
    isShortPayment: boolean;
    reviewRequired: boolean;
    order: PaymentOrder | null;
  }> {
    assertDatabaseReady();
    const order = await db.getOrder(tranId);
    if (!order || order.gateway !== 'manual_bkash' || !order.bkashTrxId) {
      return { autoVerified: false, isShortPayment: false, reviewRequired: false, order };
    }
    if (order.status === 'paid') {
      return { autoVerified: true, isShortPayment: false, reviewRequired: false, order };
    }

    const receipt = await db.getBkashSmsReceipt(order.bkashTrxId);
    if (!receipt) {
      return { autoVerified: false, isShortPayment: false, reviewRequired: false, order };
    }

    const webhookSettings = await db.getBkashSmsWebhookStatus();
    const reconciled = await db.reconcileReceiptWithOrder(
      receipt,
      order,
      webhookSettings.autoVerifyEnabled
    );

    return {
      autoVerified: reconciled.outcome === 'matched_paid',
      isShortPayment: reconciled.outcome === 'short_payment',
      reviewRequired:
        reconciled.outcome === 'review_required_device_lock' ||
        reconciled.outcome === 'auto_verify_disabled',
      order: reconciled.order,
    };
  },

  async getSupportBoxIntegrationRecordRaw(): Promise<SupportBoxIntegrationRecord | null> {
    assertDatabaseReady();
    if (isUsingFirestore && firestoreDb) {
      const snap = await firestoreDb.collection('siteSettings').doc('support_box_integration').get();
      if (!snap.exists) return null;
      const d = snap.data() as Partial<SupportBoxIntegrationRecord>;
      return {
        verificationKeyHash: typeof d.verificationKeyHash === 'string' ? d.verificationKeyHash : '',
        verificationKeyPreview: typeof d.verificationKeyPreview === 'string' ? d.verificationKeyPreview : '',
        webhookSecretEncrypted: typeof d.webhookSecretEncrypted === 'string' ? d.webhookSecretEncrypted : '',
        webhookSecretHash: typeof d.webhookSecretHash === 'string' ? d.webhookSecretHash : '',
        webhookSecretPreview: typeof d.webhookSecretPreview === 'string' ? d.webhookSecretPreview : '',
        outboundWebhookUrl: typeof d.outboundWebhookUrl === 'string' ? d.outboundWebhookUrl : '',
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
        updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '',
      };
    }

    return devMemorySupportBoxIntegration ? { ...devMemorySupportBoxIntegration } : null;
  },

  async saveSupportBoxIntegrationRecord(
    record: SupportBoxIntegrationRecord
  ): Promise<void> {
    assertDatabaseReady();
    if (isUsingFirestore && firestoreDb) {
      await firestoreDb.collection('siteSettings').doc('support_box_integration').set(record);
      return;
    }
    devMemorySupportBoxIntegration = { ...record };
  },

  async getSupportBoxIntegrationStatus(): Promise<SupportBoxIntegrationSettings> {
    const rec = await db.getSupportBoxIntegrationRecordRaw();

    const hasEnvVerify = config.supportBoxIntegration.isVerificationKeyConfigured;
    const hasDbVerify = Boolean(rec?.verificationKeyHash && /^[a-f0-9]{64}$/i.test(rec.verificationKeyHash));
    const verificationKeySource: SupportBoxIntegrationSettings['verificationKeySource'] =
      hasEnvVerify && hasDbVerify
        ? 'both'
        : hasEnvVerify
          ? 'env'
          : hasDbVerify
            ? 'admin_generated'
            : 'none';
    const envVerify = config.supportBoxIntegration.verificationApiKey;
    const envVerifyPreview = hasEnvVerify ? `••••${envVerify.slice(-4)}` : '';

    const hasEnvWebhook = config.supportBoxIntegration.isWebhookSecretConfigured;
    const hasDbWebhook = Boolean(rec?.webhookSecretHash && /^[a-f0-9]{64}$/i.test(rec.webhookSecretHash));
    const webhookSecretSource: SupportBoxIntegrationSettings['webhookSecretSource'] =
      hasEnvWebhook && hasDbWebhook
        ? 'both'
        : hasEnvWebhook
          ? 'env'
          : hasDbWebhook
            ? 'admin_generated'
            : 'none';
    const envWebhook = config.supportBoxIntegration.courseWebhookSecret;
    const envWebhookPreview = hasEnvWebhook ? `••••${envWebhook.slice(-4)}` : '';

    let outboundWebhookUrl = '';
    const candidateOutbound = rec?.outboundWebhookUrl || config.supportBoxIntegration.outboundWebhookUrl || '';
    if (candidateOutbound) {
      const check = validateExternalSupportBoxUrl(candidateOutbound);
      if (check.isValid) {
        outboundWebhookUrl = check.value;
      }
    }

    return {
      verificationKeyConfigured: hasEnvVerify || hasDbVerify,
      verificationKeyPreview: rec?.verificationKeyPreview || envVerifyPreview,
      verificationKeySource,
      webhookSecretConfigured: hasEnvWebhook || hasDbWebhook,
      webhookSecretPreview: rec?.webhookSecretPreview || envWebhookPreview,
      webhookSecretSource,
      outboundWebhookUrl,
      updatedAt: rec?.updatedAt || '',
      updatedBy: rec?.updatedBy || '',
    };
  },

  async rotateSupportBoxVerificationKey(adminEmail: string): Promise<{
    plainKey: string;
    integration: SupportBoxIntegrationSettings;
  }> {
    assertDatabaseReady();
    const prev = await db.getSupportBoxIntegrationRecordRaw();
    const plainKey = `hbnver_${crypto.randomBytes(24).toString('hex')}`;
    const verificationKeyHash = crypto.createHash('sha256').update(plainKey).digest('hex');
    const verificationKeyPreview = `hbnver_••••${plainKey.slice(-4)}`;
    const now = new Date().toISOString();

    await db.saveSupportBoxIntegrationRecord({
      verificationKeyHash,
      verificationKeyPreview,
      webhookSecretEncrypted: prev?.webhookSecretEncrypted || '',
      webhookSecretHash: prev?.webhookSecretHash || '',
      webhookSecretPreview: prev?.webhookSecretPreview || '',
      outboundWebhookUrl: prev?.outboundWebhookUrl || '',
      updatedAt: now,
      updatedBy: adminEmail || 'admin',
    });

    const integration = await db.getSupportBoxIntegrationStatus();
    return { plainKey, integration };
  },

  async verifySupportBoxVerificationKey(candidate: string): Promise<{
    configured: boolean;
    valid: boolean;
  }> {
    assertDatabaseReady();
    const rec = await db.getSupportBoxIntegrationRecordRaw();
    const hasEnv = config.supportBoxIntegration.isVerificationKeyConfigured;
    const hasDb = Boolean(rec?.verificationKeyHash && /^[a-f0-9]{64}$/i.test(rec.verificationKeyHash));
    if (!hasEnv && !hasDb) {
      return { configured: false, valid: false };
    }

    if (!candidate || typeof candidate !== 'string') {
      return { configured: true, valid: false };
    }
    const trimmed = candidate.trim();
    if (trimmed.length < 12 || trimmed.length > 512) {
      return { configured: true, valid: false };
    }

    const candidateDigest = crypto.createHash('sha256').update(trimmed).digest();

    if (hasEnv) {
      const envDigest = crypto
        .createHash('sha256')
        .update(config.supportBoxIntegration.verificationApiKey)
        .digest();
      if (candidateDigest.length === envDigest.length && crypto.timingSafeEqual(candidateDigest, envDigest)) {
        return { configured: true, valid: true };
      }
    }

    if (hasDb && rec?.verificationKeyHash) {
      const storedDigest = Buffer.from(rec.verificationKeyHash, 'hex');
      if (candidateDigest.length === storedDigest.length && crypto.timingSafeEqual(candidateDigest, storedDigest)) {
        return { configured: true, valid: true };
      }
    }

    return { configured: true, valid: false };
  },

  async rotateSupportBoxWebhookSecret(adminEmail: string): Promise<{
    plainSecret: string;
    integration: SupportBoxIntegrationSettings;
  }> {
    assertDatabaseReady();
    const prev = await db.getSupportBoxIntegrationRecordRaw();
    const plainSecret = `hbncwhk_${crypto.randomBytes(24).toString('hex')}`;
    const webhookSecretHash = crypto.createHash('sha256').update(plainSecret).digest('hex');
    const webhookSecretEncrypted = encryptSupportBoxSecret(plainSecret);
    const webhookSecretPreview = `hbncwhk_••••${plainSecret.slice(-4)}`;
    const now = new Date().toISOString();

    await db.saveSupportBoxIntegrationRecord({
      verificationKeyHash: prev?.verificationKeyHash || '',
      verificationKeyPreview: prev?.verificationKeyPreview || '',
      webhookSecretEncrypted,
      webhookSecretHash,
      webhookSecretPreview,
      outboundWebhookUrl: prev?.outboundWebhookUrl || '',
      updatedAt: now,
      updatedBy: adminEmail || 'admin',
    });

    const integration = await db.getSupportBoxIntegrationStatus();
    return { plainSecret, integration };
  },

  async setSupportBoxOutboundWebhookUrl(
    webhookUrl: string,
    adminEmail: string
  ): Promise<SupportBoxIntegrationSettings> {
    assertDatabaseReady();
    const validated = validateExternalSupportBoxUrl(webhookUrl);
    if (!validated.isValid) {
      throw new ConflictError(validated.error || 'অকার্যকর Webhook URL।');
    }

    const prev = await db.getSupportBoxIntegrationRecordRaw();
    const now = new Date().toISOString();
    await db.saveSupportBoxIntegrationRecord({
      verificationKeyHash: prev?.verificationKeyHash || '',
      verificationKeyPreview: prev?.verificationKeyPreview || '',
      webhookSecretEncrypted: prev?.webhookSecretEncrypted || '',
      webhookSecretHash: prev?.webhookSecretHash || '',
      webhookSecretPreview: prev?.webhookSecretPreview || '',
      outboundWebhookUrl: validated.value,
      updatedAt: now,
      updatedBy: adminEmail || 'admin',
    });

    return db.getSupportBoxIntegrationStatus();
  },

  async getSupportBoxWebhookSigningConfig(): Promise<{
    webhookUrl: string;
    secret: string;
  }> {
    assertDatabaseReady();
    const rec = await db.getSupportBoxIntegrationRecordRaw();

    let webhookUrl = '';
    const rawUrl = rec?.outboundWebhookUrl || config.supportBoxIntegration.outboundWebhookUrl || '';
    if (rawUrl) {
      const check = validateExternalSupportBoxUrl(rawUrl);
      if (check.isValid) {
        webhookUrl = check.value;
      }
    }

    const envSecret = config.supportBoxIntegration.courseWebhookSecret;
    const dbSecret = rec?.webhookSecretEncrypted
      ? decryptSupportBoxSecret(rec.webhookSecretEncrypted)
      : '';
    const secret = envSecret || dbSecret || '';

    return { webhookUrl, secret };
  },
};
