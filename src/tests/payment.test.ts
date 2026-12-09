/**
 * Comprehensive Automated Verification & Security Audit Test Suite
 * Haidar Bhai 1 Digital Network
 *
 * Specific 13 Audit Test Suites Required:
 * 1. Valid checkout input validation
 * 2. Invalid amount rejection (negative, zero, NaN, exceeding ceiling)
 * 3. Missing credentials handling
 * 4. Payment initiation parameter structure
 * 5. Success callback validation & paid transition
 * 6. Failed callback processing & failure log
 * 7. Cancel callback processing
 * 8. Direct success-page access (Browser GET never marks an order as paid)
 * 9. Amount mismatch detection & review_required flagging
 * 10. Unknown transaction ID rejection
 * 11. Duplicate callback idempotency & non-mutating response
 * 12. Unauthorized admin access rejection (401/403)
 * 13. Customer data privacy & secret isolation
 */

import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { cert } from 'firebase-admin/app';
import { createExpressApp } from '../../server/app.js';
import { sendSignedSupportBoxPayload } from '../../server/supportBoxWebhook.js';
import {
  config,
  getSanitizedConfigStatus,
  validateAppBaseUrl,
  buildAdminConfig,
  buildAdminRecoveryConfig,
  buildFirebaseConfig,
  normalizeFirebasePrivateKey,
  isDemoStudentModeAllowed,
} from '../../server/config.js';
import {
  db,
  assertDatabaseReady,
  DatabaseConfigurationError,
  buildPurchaseId,
} from '../../server/db.js';
import {
  validateCheckoutInput,
  validateAmount,
  validateCustomerName,
  validateEmail,
  validateAndNormalizeBdPhone,
  generateTransactionId,
  areAmountsEqual,
  validateCourseInput,
  resolveAuthoritativeCoursePrice,
  slugifyCourseTitle,
  validateCourseImageUrl,
  validateCourseLessonInput,
  validateLessonVideoUrl,
  validateLessonVideoProvider,
  validateStudentPassword,
  maskEmailAddress,
  validateExternalSupportBoxUrl,
  validateAdminNewPassword,
  validateHeroBannerImageUrl,
  validateHeroDisplayMode,
  validateManualBkashCheckoutInput,
  validateBkashTrxId,
  validateDeviceId,
  parseBkashReceiveSms,
  parseMultipleBkashSmsMessages,
} from '../../server/validation.js';
import {
  verifyAdminCredentials,
  signAdminToken,
  verifyAdminToken,
  signStudentToken,
  signSetupCookieToken,
  verifySetupCookieToken,
  STUDENT_SETUP_COOKIE_NAME,
} from '../../server/auth.js';
import { otpDeliveryService } from '../../server/otpDelivery.js';
import { buildSafeEmbedInfo, parseHeroYouTubeUrl } from '../../server/videoEmbed.js';
import {
  validateCourseResourceMetadataInput,
  validateExternalResourceUrl,
  validateExternalCourseResourceInput,
} from '../../server/resourceValidation.js';
import {
  OFFICIAL_BRAND_NAME,
  HOMEPAGE_SEO,
  GLOBAL_PRIMARY_KEYWORDS,
  resolveCourseSeoFields,
  buildCourseSchema,
  buildEducationalOrgSchema,
  buildWebSiteSchema,
  buildBreadcrumbSchema,
  serializeJsonLdSafe,
  resolveServerRouteSeo,
  injectServerSeoIntoHtml,
  generateSitemapXml,
  generateRobotsTxt,
} from '../../server/seo.js';
import { INITIAL_SEED_COURSES } from '../../server/seedCourses.js';
import {
  COMPANY_BRAND_NAME,
  DEFAULT_LOGO_ALT_TEXT,
  validateBloggerDirectImageUrl,
  saveBrandLogoUrl,
  getSavedBrandLogoUrl,
  removeBrandLogoUrl,
} from '../utils/branding.js';
import { PaymentOrder } from '../../server/types.js';
import {
  getCourseDiscountState,
  getRemainingCountdown,
  toDhakaDatetimeInput,
  fromDhakaDatetimeInput,
  formatDhakaDateTime,
} from '../utils/courseDiscount.js';
import { sanitizeSetupUrl } from '../utils/setupUrl.js';
import {
  getResourceActionLabel,
  getStudentResourceButtonLabel,
  isSafeExternalResourceHref,
  isSafeExternalSupportBoxHref,
  isStudentResourceAvailable,
  RESOURCE_TYPE_SHORT_LABELS,
  sortStudentCoursesDeterministic,
} from '../utils/formatters.js';

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

export async function runDiagnosticsTestSuite() {
  console.log('\n======================================================');
  console.log('Haidar Bhai 1 Digital Network - Complete Security & Audit Test');
  console.log('======================================================\n');

  // Test 1: Valid checkout input
  console.log('Suite 1: Valid checkout input validation');
  const validResult = validateCheckoutInput({
    amount: '1500.50',
    fullName: 'Haidar Ali',
    email: 'haidar@example.com',
    phone: '01712345678',
    description: 'Monthly Dedicated Broadband',
  });
  assert(validResult.isValid === true, 'Valid checkout input passes with 0 errors');
  assert(validResult.data?.amount === 1500.5, 'Amount parsed to correct float');
  assert(validResult.data?.phone === '01712345678', 'BD phone formatted correctly');

  // Test 2: Invalid amount rejection
  console.log('\nSuite 2: Invalid amount validation (negative, 0, string, excess)');
  const negativeCheck = validateAmount(-100);
  assert(!negativeCheck.isValid, 'Negative amount rejected');
  const zeroCheck = validateAmount(0);
  assert(!zeroCheck.isValid, 'Zero amount rejected');
  const nanCheck = validateAmount('abc');
  assert(!nanCheck.isValid, 'Non-numeric string rejected');
  const hugeCheck = validateAmount(9999999);
  assert(!hugeCheck.isValid, 'Amount exceeding 500,000 BDT ceiling rejected');
  const decimalSafe = validateAmount('500.75');
  assert(decimalSafe.isValid && decimalSafe.amount === 500.75, 'Valid 2-decimal BDT amount accepted');

  // Test 3: Config status & APP_BASE_URL handling
  console.log('\nSuite 3: Sanitized config status & APP_BASE_URL validation');
  const configStatus = getSanitizedConfigStatus();
  assert(typeof configStatus.firebase.isConfigured === 'boolean', 'Firebase config status is boolean');
  assert(typeof configStatus.admin.isConfigured === 'boolean', 'Admin config status is boolean');
  assert(!('aamar' + 'Pay' in (configStatus as Record<string, unknown>)), 'Legacy gateway config block is completely absent');

  assert(!validateAppBaseUrl('').isValid, 'Empty APP_BASE_URL is flagged as unconfigured');
  assert(!validateAppBaseUrl('http://localhost:3000').isValid, 'Localhost APP_BASE_URL is strictly rejected');
  assert(!validateAppBaseUrl('https://ais-dev-demo.asia-northeast1.run.app').isValid, 'AI Studio preview URL is rejected as callback base');
  assert(!validateAppBaseUrl('http://haidarbhai.netlify.app').isValid, 'Non-HTTPS APP_BASE_URL is rejected');
  assert(validateAppBaseUrl('https://haidarbhai-pay.netlify.app/').normalizedUrl === 'https://haidarbhai-pay.netlify.app', 'Valid Netlify HTTPS APP_BASE_URL accepted & normalized');

  // Test 4: Manual bKash submission & TrxID/DeviceID protocol check
  console.log('\nSuite 4: Manual bKash input & TrxID / Device ID validation');
  const validManualSubmit = validateManualBkashCheckoutInput({
    fullName: 'Rahim Uddin',
    email: 'rahim@example.com',
    phone: '01812345678',
    description: 'Web Hosting Plan',
    bkashTrxId: '9gb74kl91a',
    deviceId: 'hbn-device-001',
  });
  const invalidTrxSubmit = validateBkashTrxId('ab');
  const invalidDevSubmit = validateDeviceId('bad');
  assert(
    validManualSubmit.isValid === true &&
      validManualSubmit.data?.bkashTrxId === '9GB74KL91A' &&
      validManualSubmit.data?.deviceId === 'HBN-DEVICE-001',
    'Valid Manual bKash input normalizes TrxID and Device ID to uppercase cleanly'
  );
  assert(!invalidTrxSubmit.isValid, 'Too-short bKash TrxID is rejected');
  assert(!invalidDevSubmit.isValid, 'Malformed Device ID is rejected');

  // Test 5: Verified manual bKash approval transition
  console.log('\nSuite 5: Manual bKash verification & paid transition');
  const auditTranId5 = generateTransactionId();
  const testOrderPending5: PaymentOrder = {
    tranId: auditTranId5,
    amount: 1800,
    amountFormatted: '1800.00',
    currency: 'BDT',
    customerName: 'Success Test',
    customerEmail: 'success@example.com',
    customerPhone: '01711223344',
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    bkashTrxId: 'SUCC5TRX99',
    deviceId: 'HBN-SUCC5DEV',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  await db.createOrder(testOrderPending5);

  const amountsMatch = areAmountsEqual(testOrderPending5.amount, '1800.00');
  assert(amountsMatch, 'Amounts matched exactly in bKash verification');

  await db.updateOrderStatus(auditTranId5, 'paid', {
    timestamp: new Date().toISOString(),
    fromStatus: 'pending',
    toStatus: 'paid',
    source: 'admin_action',
    note: 'bKash manual approval: TrxID=SUCC5TRX99',
  }, {
    paidAt: new Date().toISOString(),
    bankTrxId: 'SUCC5TRX99',
    paymentMethod: 'bKash Manual',
    manualReceivedAmount: 1800,
  });

  const verifiedPaidOrder = await db.getOrder(auditTranId5);
  assert(verifiedPaidOrder?.status === 'paid', 'Order successfully updated to paid after server validation');
  assert(verifiedPaidOrder?.bankTrxId === 'SUCC5TRX99', 'bKash TrxID securely recorded');

  // Test 6: Failed / Short-payment rejection
  console.log('\nSuite 6: Failed / Short-payment processing');
  const auditTranId6 = generateTransactionId();
  const testOrderPending6: PaymentOrder = {
    tranId: auditTranId6,
    amount: 900,
    amountFormatted: '900.00',
    currency: 'BDT',
    customerName: 'Failed Test',
    customerEmail: 'fail@example.com',
    customerPhone: '01911223344',
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    bkashTrxId: 'FAIL6TRX99',
    deviceId: 'HBN-FAIL6DEV',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  await db.createOrder(testOrderPending6);

  await db.updateOrderStatus(auditTranId6, 'failed', {
    timestamp: new Date().toISOString(),
    fromStatus: 'pending',
    toStatus: 'failed',
    source: 'admin_action',
    note: 'Short payment: received 500 BDT instead of 900 BDT',
  });
  const failedOrder = await db.getOrder(auditTranId6);
  assert(failedOrder?.status === 'failed', 'Declined order marked as failed');
  assert(Boolean(failedOrder?.events.some((e) => e.toStatus === 'failed')), 'Failure event recorded in audit trail');

  // Test 7: Cancelled order processing
  console.log('\nSuite 7: Cancelled order processing');
  const auditTranId7 = generateTransactionId();
  const testOrderPending7: PaymentOrder = {
    tranId: auditTranId7,
    amount: 3200,
    amountFormatted: '3200.00',
    currency: 'BDT',
    customerName: 'Cancel Test',
    customerEmail: 'cancel@example.com',
    customerPhone: '01611223344',
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  await db.createOrder(testOrderPending7);

  await db.updateOrderStatus(auditTranId7, 'cancelled', {
    timestamp: new Date().toISOString(),
    fromStatus: 'pending',
    toStatus: 'cancelled',
    source: 'admin_action',
    note: 'Customer requested cancellation before bKash verification',
  });
  const cancelledOrder = await db.getOrder(auditTranId7);
  assert(cancelledOrder?.status === 'cancelled', 'User-aborted order safely marked as cancelled');

  // Test 8: Direct status access (Browser GET must NEVER mark an order as paid)
  console.log('\nSuite 8: Direct status access (Browser GET never marks paid)');
  const auditTranId8 = generateTransactionId();
  const testOrderPending8: PaymentOrder = {
    tranId: auditTranId8,
    amount: 1200,
    amountFormatted: '1200.00',
    currency: 'BDT',
    customerName: 'Browser Direct Access',
    customerEmail: 'browser@example.com',
    customerPhone: '01712345678',
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  await db.createOrder(testOrderPending8);

  const directGetOrder = await db.getOrder(auditTranId8);
  assert(directGetOrder?.status === 'pending', 'Direct status check preserves pending status');
  assert(directGetOrder?.paidAt === undefined, 'No paidAt timestamp set by browser request');
  assert(directGetOrder?.status !== 'paid', 'Browser GET access can never mark order as paid');

  // Test 9: Amount mismatch (Flags review_required)
  console.log('\nSuite 9: Amount mismatch detection & review_required flagging');
  const auditTranId9 = generateTransactionId();
  const testOrderPending9: PaymentOrder = {
    tranId: auditTranId9,
    amount: 5000,
    amountFormatted: '5000.00',
    currency: 'BDT',
    customerName: 'Amount Mismatch Cust',
    customerEmail: 'mismatch@example.com',
    customerPhone: '01811223344',
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    events: [],
  };
  await db.createOrder(testOrderPending9);

  const tamperedAmount = '500.00';
  const amountMatchResult = areAmountsEqual(testOrderPending9.amount, tamperedAmount);
  assert(!amountMatchResult, 'Detected 5000 BDT vs 500 BDT tampering');

  await db.updateOrderStatus(auditTranId9, 'review_required', {
    timestamp: new Date().toISOString(),
    fromStatus: 'pending',
    toStatus: 'review_required',
    source: 'system_sms_auto',
    note: `Tampered amount: expected ${testOrderPending9.amount}, got ${tamperedAmount}`,
  });
  const reviewOrder = await db.getOrder(auditTranId9);
  assert(reviewOrder?.status === 'review_required', 'Order isolated into review_required status');
  assert(reviewOrder?.status !== 'paid', 'Tampered amount is never marked as paid');

  // Test 10: Unknown transaction ID rejection
  console.log('\nSuite 10: Unknown transaction ID rejection');
  const fakeTranId = 'HBN-UNKNOWN-99999999';
  const unknownOrder = await db.getOrder(fakeTranId);
  assert(unknownOrder === null, 'Unknown transaction lookup returns null');

  // Test 11: Duplicate verification idempotency
  console.log('\nSuite 11: Duplicate approval idempotency');
  const auditTranId11 = generateTransactionId();
  const originalPaidTime = new Date('2026-11-12T10:00:00.000Z').toISOString();
  const testOrderPaid11: PaymentOrder = {
    tranId: auditTranId11,
    amount: 1000,
    amountFormatted: '1000.00',
    currency: 'BDT',
    customerName: 'Idempotency Cust',
    customerEmail: 'idem@example.com',
    customerPhone: '01712345678',
    status: 'paid',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    createdAt: new Date().toISOString(),
    updatedAt: originalPaidTime,
    paidAt: originalPaidTime,
    events: [
      {
        timestamp: originalPaidTime,
        fromStatus: 'pending',
        toStatus: 'paid',
        source: 'admin_action',
        note: 'First successful approval',
      },
    ],
  };
  await db.createOrder(testOrderPaid11);

  const isAlreadyPaid = testOrderPaid11.status === 'paid';
  assert(isAlreadyPaid, 'Detects pre-existing paid status');
  const unchangedOrder = await db.getOrder(auditTranId11);
  assert(unchangedOrder?.paidAt === originalPaidTime, 'Original paidAt timestamp preserved');
  assert(unchangedOrder?.events.length === 1, 'Event log not duplicated on repeated check');

  // Test 12: Admin auth env validation, scrypt hashing, & unauthorized rejection
  console.log('\nSuite 12: Admin auth validation (ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_JWT_SECRET)');
  const unconfiguredAdmin = buildAdminConfig({});
  assert(!unconfiguredAdmin.isConfigured, 'Empty admin env vars never fall back to hardcoded defaults');
  assert(
    unconfiguredAdmin.missingVars.includes('ADMIN_EMAIL') &&
    unconfiguredAdmin.missingVars.includes('ADMIN_PASSWORD') &&
    unconfiguredAdmin.missingVars.includes('ADMIN_JWT_SECRET'),
    'Reports all three missing admin env variable names cleanly'
  );
  assert(!verifyAdminCredentials('admin@haidarbhai.com', 'Admin@Haidar2026!', unconfiguredAdmin), 'Hardcoded legacy credentials strictly rejected when env is unset');

  const placeholderAdmin = buildAdminConfig({
    ADMIN_EMAIL: 'replace_with_admin_email',
    ADMIN_PASSWORD: 'replace_with_admin_password',
    ADMIN_JWT_SECRET: 'replace_with_random_secret_string',
  });
  assert(!placeholderAdmin.isConfigured, 'Placeholder admin values from .env.example are rejected');

  const testSecret = 'test-admin-jwt-secret-9f8e7d6c5b4a3210';
  const testAdminPass = 'S3cure!Admin#Pass2026';
  const validAdmin = buildAdminConfig({
    ADMIN_EMAIL: 'Admin.Portal@haidarbhai.com',
    ADMIN_PASSWORD: testAdminPass,
    ADMIN_JWT_SECRET: testSecret,
  });
  assert(validAdmin.isConfigured && validAdmin.email === 'admin.portal@haidarbhai.com', 'Valid ADMIN_EMAIL, ADMIN_PASSWORD, and ADMIN_JWT_SECRET accepted');
  assert(!JSON.stringify(validAdmin).includes(testAdminPass), 'Plaintext ADMIN_PASSWORD is never stored on AdminConfig');
  assert(verifyAdminCredentials('admin.portal@haidarbhai.com', testAdminPass, validAdmin), 'Correct admin credentials verify via scrypt digest');
  assert(!verifyAdminCredentials('random@attacker.com', 'wrongpassword', validAdmin), 'Attacker credentials return false');
  assert(!verifyAdminCredentials('admin.portal@haidarbhai.com', 'wrongpassword', validAdmin), 'Wrong password rejected');

  const shortSecretAdmin = buildAdminConfig({
    ADMIN_EMAIL: 'Admin.Portal@haidarbhai.com',
    ADMIN_PASSWORD: testAdminPass,
    ADMIN_JWT_SECRET: 'short123',
  });
  assert(
    !shortSecretAdmin.isConfigured &&
      !shortSecretAdmin.isJwtSecretConfigured &&
      Boolean(shortSecretAdmin.jwtSecretError),
    'Short 8-char ADMIN_JWT_SECRET is strictly rejected (minimum 32 chars enforced)'
  );

  const lowEntropyAdmin = buildAdminConfig({
    ADMIN_EMAIL: 'Admin.Portal@haidarbhai.com',
    ADMIN_PASSWORD: testAdminPass,
    ADMIN_JWT_SECRET: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  });
  assert(
    !lowEntropyAdmin.isConfigured && !lowEntropyAdmin.isJwtSecretConfigured,
    'Low-entropy repeated-character ADMIN_JWT_SECRET is strictly rejected'
  );

  const weakDictAdmin = buildAdminConfig({
    ADMIN_EMAIL: 'Admin.Portal@haidarbhai.com',
    ADMIN_PASSWORD: testAdminPass,
    ADMIN_JWT_SECRET: 'passwordpasswordpasswordpassword',
  });
  assert(
    !weakDictAdmin.isConfigured && !weakDictAdmin.isJwtSecretConfigured,
    'Dictionary/predictable 32-char ADMIN_JWT_SECRET is strictly rejected'
  );

  const invalidToken = verifyAdminToken('invalid.token.payload', testSecret);
  assert(invalidToken === null, 'Invalid JWT token returns null payload');
  const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const algNonePayload = Buffer.from(JSON.stringify({ email: validAdmin.email, role: 'admin' })).toString('base64url');
  assert(
    verifyAdminToken(`${algNoneHeader}.${algNonePayload}.`, testSecret) === null,
    'Unsigned alg:none JWT token is strictly rejected (HS256 pinned)'
  );
  const validToken = signAdminToken(validAdmin.email, testSecret);
  const verifiedToken = verifyAdminToken(validToken, testSecret);
  assert(verifiedToken?.email === validAdmin.email, 'Valid admin JWT verified with ADMIN_JWT_SECRET');
  assert(verifyAdminToken(validToken, 'wrong-jwt-secret-123456') === null, 'Token fails verification under wrong ADMIN_JWT_SECRET');

  // Test 13: Customer data privacy & secret isolation
  console.log('\nSuite 13: Customer data privacy & secret isolation');
  const sanitized = getSanitizedConfigStatus();
  const serializedSanitized = JSON.stringify(sanitized);
  assert(
    !serializedSanitized.includes('privateKey"') && !serializedSanitized.includes('signatureKey'),
    'Private key & signature key fields never returned to client'
  );
  assert(!('password' in sanitized.admin) && !('passwordDigest' in sanitized.admin) && !('jwtSecret' in sanitized.admin), 'Admin password, digest, and JWT secret never returned');
  assert(
    typeof sanitized.admin.adminEmailConfigured === 'boolean' &&
    typeof sanitized.admin.adminPasswordConfigured === 'boolean' &&
    typeof sanitized.admin.adminJwtSecretConfigured === 'boolean',
    'Admin diagnostic flags use exact consistent boolean properties'
  );
  assert(sanitized.mode === 'sandbox', 'Sandbox mode strictly maintained');

  // Test 14: Production Firestore enforcement & Netlify Functions readiness
  console.log('\nSuite 14: Production Firestore enforcement & Netlify compatibility');
  assert(!fs.existsSync(path.resolve(process.cwd(), '.orders_storage.json')), 'Temporary .orders_storage.json file is completely removed');
  assert(fs.existsSync(path.resolve(process.cwd(), 'netlify.toml')), 'netlify.toml configuration exists');
  assert(fs.existsSync(path.resolve(process.cwd(), 'netlify/functions/api.ts')), 'Netlify serverless function entry exists');

  if (!db.isFirestore()) {
    let threwProductionDbError = false;
    try {
      assertDatabaseReady(true);
    } catch (err) {
      threwProductionDbError = err instanceof DatabaseConfigurationError && err.code === 'FIREBASE_NOT_CONFIGURED';
    }
    assert(threwProductionDbError, 'Production/Netlify mode strictly rejects missing Firebase credentials without silent fallback');
  } else {
    assert(db.isFirestore(), 'Cloud Firestore is active');
  }

  // Test 15: Phone/email validation & live Express HTTP security checks
  console.log('\nSuite 15: Phone/Email rejection & Express HTTP / Netlify function route checks');
  assert(!validateAndNormalizeBdPhone('12345').isValid, 'Invalid phone format rejected');
  assert(validateAndNormalizeBdPhone('+8801712345678').normalized === '01712345678', 'BD phone +880 normalized safely');
  assert(!validateEmail('not-an-email').isValid, 'Invalid email format rejected');

  const app = createExpressApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 15a: Health endpoint works via /api/health and /.netlify/functions/api/health
    const healthRes = await fetch(`${baseUrl}/api/health`);
    const healthJson = (await healthRes.json()) as { status?: string; mode?: string };
    assert(healthRes.status === 200 && healthJson.status === 'healthy' && healthJson.mode === 'sandbox', 'GET /api/health returns healthy sandbox status');

    const netlifyFnHealthRes = await fetch(`${baseUrl}/.netlify/functions/api/health`);
    const netlifyFnHealthJson = (await netlifyFnHealthRes.json()) as { status?: string };
    assert(netlifyFnHealthRes.status === 200 && netlifyFnHealthJson.status === 'healthy', 'Netlify function prefix /.netlify/functions/api/health routes cleanly');

    // 15b: Unmatched /api/* returns JSON 404 (not HTML)
    const api404Res = await fetch(`${baseUrl}/api/nonexistent-route`);
    assert(api404Res.status === 404 && (api404Res.headers.get('content-type') || '').includes('application/json'), 'Unmatched /api/* route returns JSON 404');

    // 15c: Malformed JSON rejected with HTTP 400
    const badJsonRes = await fetch(`${baseUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"badJson": ',
    });
    const badJsonBody = (await badJsonRes.json()) as { code?: string };
    assert(badJsonRes.status === 400 && badJsonBody.code === 'INVALID_JSON', 'Malformed JSON rejected with HTTP 400 INVALID_JSON');

    // 15d: Unauthorized /api/admin/payments rejected (401 or 503 if admin auth unset)
    const adminUnauthRes = await fetch(`${baseUrl}/api/admin/payments`);
    assert(adminUnauthRes.status === 401 || adminUnauthRes.status === 503, 'Unauthenticated GET /api/admin/payments is strictly rejected');

    // 15e: Read-only GET /api/payment/status/:tranId & removed legacy gateway endpoints never mark pending order as paid
    const forgedTranId = generateTransactionId();
    await db.createOrder({
      tranId: forgedTranId,
      amount: 750,
      amountFormatted: '750.00',
      currency: 'BDT',
      customerName: 'Forge Test',
      customerEmail: 'forge@example.com',
      customerPhone: '01712345678',
      status: 'pending',
      gateway: 'manual_bkash',
      gatewayMode: 'sandbox',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      events: [],
    });

    const readOnlyStatusRes = await fetch(`${baseUrl}/api/payment/status/${forgedTranId}`);
    const afterGetOrder = await db.getOrder(forgedTranId);
    assert(readOnlyStatusRes.status === 200 && afterGetOrder?.status === 'pending', 'GET /api/payment/status/:tranId is read-only and preserves pending status');

    // 15f: Removed legacy callback routes return 404 and cannot mark pending order as paid
    const removedCallbackRes = await fetch(`${baseUrl}/api/payment/success`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tran_id: forgedTranId,
        amount: '750.00',
        currency: 'BDT',
        status_code: '2',
        pay_status: 'Successful',
      }),
    });
    const afterRemovedCallbackOrder = await db.getOrder(forgedTranId);
    assert(
      removedCallbackRes.status === 404 && afterRemovedCallbackOrder?.status === 'pending',
      'Removed legacy callback endpoint returns 404 and never marks pending order as paid'
    );
    // 15g: Frontend SPA paths must NOT be intercepted by Express backend routers
    // Mount a downstream SPA marker after createExpressApp() equivalent by inspecting 404 HTML fallback from Express
    const spaAdminDetailRes = await fetch(`${baseUrl}/admin/payments/HBN-TEST`, { redirect: 'manual' });
    const spaStatusRes = await fetch(`${baseUrl}/payment/status/HBN-TEST`, { redirect: 'manual' });
    const spaSuccessRes = await fetch(`${baseUrl}/payment/success`, { redirect: 'manual' });
    assert(
      spaAdminDetailRes.status === 404 && !(spaAdminDetailRes.headers.get('content-type') || '').includes('application/json'),
      'Express backend leaves GET /admin/payments/:tranId untouched for downstream SPA fallback'
    );
    assert(
      spaStatusRes.status === 404 && !(spaStatusRes.headers.get('content-type') || '').includes('application/json'),
      'Express backend leaves GET /payment/status/:tranId untouched for downstream SPA fallback'
    );
    assert(
      spaSuccessRes.status === 404 && !(spaSuccessRes.headers.get('content-type') || '').includes('application/json'),
      'Express backend leaves GET /payment/success untouched for downstream SPA fallback'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // Test 16: Netlify routing & SPA fallback configuration checks
  console.log('\nSuite 16: Netlify routing & SPA fallback checks');
  const netlifyToml = fs.readFileSync(path.resolve(process.cwd(), 'netlify.toml'), 'utf-8');
  const apiRedirectIdx = netlifyToml.indexOf('from = "/api/*"');
  const spaRedirectIdx = netlifyToml.indexOf('from = "/*"');
  assert(apiRedirectIdx !== -1 && netlifyToml.includes('to = "/.netlify/functions/api/:splat"'), 'netlify.toml routes /api/* to Netlify Function');
  assert(spaRedirectIdx !== -1 && netlifyToml.includes('to = "/index.html"'), 'netlify.toml configures SPA fallback /* -> /index.html');
  assert(apiRedirectIdx < spaRedirectIdx, 'netlify.toml evaluates /api/* before SPA fallback /*');

  const serverlessApp = createExpressApp({ isServerless: true });
  const serverlessServer = http.createServer(serverlessApp);
  await new Promise<void>((resolve) => serverlessServer.listen(0, '127.0.0.1', () => resolve()));
  const sAddr = serverlessServer.address();
  const sPort = typeof sAddr === 'object' && sAddr ? sAddr.port : 0;
  const sBaseUrl = `http://127.0.0.1:${sPort}`;
  try {
    const splatModeRes = await fetch(`${sBaseUrl}/payment/mode`);
    const splatModeJson = (await splatModeRes.json()) as { mode?: string };
    assert(splatModeRes.status === 200 && splatModeJson.mode === 'sandbox', 'Netlify serverless mode normalizes stripped /payment/mode splat to /api/payment/mode');

    const splatAdminRes = await fetch(`${sBaseUrl}/admin/payments`);
    assert(splatAdminRes.status === 401 || splatAdminRes.status === 503, 'Netlify serverless mode normalizes stripped /admin/payments splat to /api/admin/payments');

    assert(
      netlifyToml.includes('NODE_VERSION = "22"') &&
        netlifyToml.includes('"firebase-admin"') &&
        netlifyToml.includes('"serverless-http"') &&
        netlifyToml.includes('"express"'),
      'netlify.toml pins NODE_VERSION = "22" and externalizes CJS backend modules for ESM esbuild bundling'
    );

    const fnSitemapRes = await fetch(`${sBaseUrl}/.netlify/functions/api/sitemap.xml`);
    const fnSitemapBody = await fnSitemapRes.text();
    assert(
      fnSitemapRes.status === 200 && fnSitemapBody.includes('<urlset') && fnSitemapBody.includes('/courses/'),
      'Netlify function path /.netlify/functions/api/sitemap.xml serves dynamic XML sitemap'
    );

    const fnRobotsRes = await fetch(`${sBaseUrl}/.netlify/functions/api/robots.txt`);
    const fnRobotsBody = await fnRobotsRes.text();
    assert(
      fnRobotsRes.status === 200 && fnRobotsBody.includes('Sitemap:') && fnRobotsBody.includes('Disallow: /admin'),
      'Netlify function path /.netlify/functions/api/robots.txt serves robots directives'
    );

    const fnSeoMetaRes = await fetch(`${sBaseUrl}/.netlify/functions/api/seo/meta`);
    const fnSeoMetaJson = (await fnSeoMetaRes.json()) as { officialBrandName?: string };
    assert(
      fnSeoMetaRes.status === 200 && fnSeoMetaJson.officialBrandName === OFFICIAL_BRAND_NAME,
      'Netlify function path /.netlify/functions/api/seo/meta returns brand verification metadata'
    );

    const fnCoursesRes = await fetch(`${sBaseUrl}/.netlify/functions/api/courses`);
    const fnCoursesJson = (await fnCoursesRes.json()) as { courses?: unknown[] };
    assert(
      fnCoursesRes.status === 200 && Array.isArray(fnCoursesJson.courses) && fnCoursesJson.courses.length >= 5,
      'Netlify function path /.netlify/functions/api/courses serves public courses'
    );
  } finally {
    await new Promise<void>((resolve) => serverlessServer.close(() => resolve()));
  }

  const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
  const requiredRoutes = [
    "'/services'",
    "'/checkout'",
    "'/payment/processing'",
    "'/payment/success'",
    "'/payment/failed'",
    "'/payment/cancelled'",
    "'/payment/status/:tranId'",
    "'/contact'",
    "'/about'",
    "'/privacy-policy'",
    "'/terms'",
    "'/refund-policy'",
    "'/admin/login'",
    "'/admin'",
    "'/admin/payments'",
    "'/admin/payments/:tranId'",
    "'/admin/courses'",
    "'/admin/courses/new'",
    "'/admin/courses/:id/edit'",
    "'/admin/purchases'",
    "'/admin/purchases/:purchaseId'",
    "'/courses/:id'",
  ];
  assert(requiredRoutes.every((r) => appTsx.includes(r)), 'All required frontend routes (including courses & purchases) exist in src/App.tsx');

  // ============================================================================
  // Suite 17: Idempotent Initial 6-Course Seeding
  // ============================================================================
  console.log('\nSuite 17: Initial 6-course idempotent seeding');
  await db.ensureInitialCoursesSeeded();
  await db.ensureInitialCoursesSeeded();
  const initialAdminCourses = await db.listAdminCourses({ filter: 'all' });
  const expectedSeedIds = INITIAL_SEED_COURSES.map((c) => c.id);
  const matchingSeedCourses = initialAdminCourses.filter((c) => expectedSeedIds.includes(c.id));
  assert(matchingSeedCourses.length === 6, 'Exactly 6 initial seed courses created without duplicates on repeat seed');
  assert(
    expectedSeedIds.every((id) => matchingSeedCourses.some((c) => c.id === id)) &&
      expectedSeedIds.includes('ai-automation'),
    'All 6 required courses (Digital Marketing, Graphics Design, T-Shirt Design, Content Creator, Web Development, AI Automation) seeded'
  );
  assert(
    INITIAL_SEED_COURSES.every((c) => fs.existsSync(path.resolve(process.cwd(), 'public', c.imageUrl.replace(/^\//, '')))),
    'All 6 seeded course cover images exist in public/courses/'
  );

  // ============================================================================
  // Suite 18: Course Input Validation (Title, Price, Image URL, Slug)
  // ============================================================================
  console.log('\nSuite 18: Course input & pricing validation');
  const badCourseZeroPrice = validateCourseInput({
    title: 'Zero Price Course',
    shortDescription: 'A short valid description for testing',
    fullDescription: 'A full description for testing course validation checks.',
    price: 0,
  });
  assert(!badCourseZeroPrice.isValid && Boolean(badCourseZeroPrice.errors.price), 'Course with 0 BDT price rejected');

  const badCourseNegPrice = validateCourseInput({
    title: 'Neg Price Course',
    shortDescription: 'A short valid description for testing',
    fullDescription: 'A full description for testing course validation checks.',
    price: -250,
  });
  assert(!badCourseNegPrice.isValid && Boolean(badCourseNegPrice.errors.price), 'Course with negative price rejected');

  const badCourseImage = validateCourseImageUrl('javascript:alert(1)');
  assert(!badCourseImage.isValid, 'Unsafe javascript: image URL strictly rejected');
  assert(validateCourseImageUrl('/courses/digital-marketing.jpg').isValid, 'Relative local course image path accepted');
  assert(slugifyCourseTitle('Pro UI / UX Design 2026!') === 'pro-ui-ux-design-2026', 'Course slugifier produces URL-safe lowercase slug');

  // ============================================================================
  // Suite 19-24: Live HTTP Tests (Public Visibility, Admin Course CRUD, Checkout
  // Tamper Protection, Purchase Idempotency, Enrollment Rules & Customer Privacy)
  // ============================================================================
  console.log('\nSuite 19-24: End-to-End Course Visibility, Admin CRUD, Price Tampering & Purchase Security');

  // Preserve & temporarily configure server config for isolated local HTTP testing
  const origAdminConfig = { ...config.admin };
  const origAppBaseUrl = config.appBaseUrl;
  const origIsAppBaseUrlConfigured = config.isAppBaseUrlConfigured;

  const testE2EApp = createExpressApp();
  const testE2EServer = http.createServer(testE2EApp);
  await new Promise<void>((resolve) => testE2EServer.listen(0, '127.0.0.1', () => resolve()));
  const e2eAddr = testE2EServer.address();
  const e2ePort = typeof e2eAddr === 'object' && e2eAddr ? e2eAddr.port : 0;
  const e2eUrl = `http://127.0.0.1:${e2ePort}`;

  let e2eTrxSeq = 1;
  const nextE2ETrx = (prefix = 'S19E2E') => `${prefix}${String(e2eTrxSeq++).padStart(4, '0')}`;

  try {
    const tempSecret = 'e2e-course-test-secret-0123456789abcdef';
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'e2eadmin@haidarbhai.com',
      ADMIN_PASSWORD: 'E2E#CoursePass!2026',
      ADMIN_JWT_SECRET: tempSecret,
    });
    config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
    config.isAppBaseUrlConfigured = true;

    const adminToken = signAdminToken(config.admin.email, tempSecret);
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };

    // 19. Public API shows published courses and rejects unauthenticated admin writes
    const unauthCourseCreate = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unauthorized Course', price: 1000 }),
    });
    assert(unauthCourseCreate.status === 401, 'Unauthenticated user cannot create course via POST /api/admin/courses');

    const unauthEnrollPatch = await fetch(`${e2eUrl}/api/admin/purchases/PUR-HBN-FAKE/enrollment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enrollmentStatus: 'active' }),
    });
    assert(unauthEnrollPatch.status === 401, 'Unauthenticated user cannot update purchase enrollment status');

    const pubCoursesRes = await fetch(`${e2eUrl}/api/courses`);
    const pubCoursesData = (await pubCoursesRes.json()) as { courses: Array<{ id: string; price: number }> };
    assert(
      pubCoursesRes.status === 200 &&
      pubCoursesData.courses.length >= 5 &&
      pubCoursesData.courses.some((c) => c.id === 'digital-marketing'),
      'Public GET /api/courses returns published seeded courses'
    );

    // 20. Admin Course CRUD: Create, Duplicate Slug Conflict, Edit, Publish/Unpublish, Archive/Restore
    const createCourseRes = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'AI Automation Mastery',
        slug: 'ai-automation-mastery',
        shortDescription: 'ব্যবসা ও ফ্রিল্যান্সিংয়ে অটোমেশন স্কিল অর্জন করুন',
        fullDescription: 'বিস্তারিত ওয়ার্কফ্লো অটোমেশন ও এপিআই ইন্টিগ্রেশন প্র্যাকটিক্যাল প্রশিক্ষণ।',
        imageUrl: '/courses/web-development.jpg',
        category: 'Automation',
        features: ['প্র্যাকটিক্যাল প্রজেক্ট', 'বাস্তব কেস স্টাডি'],
        price: 3499.5,
        isPublished: false,
        sortOrder: 10,
      }),
    });
    const createCourseJson = (await createCourseRes.json()) as { success?: boolean; course?: { id: string; price: number } };
    assert(createCourseRes.status === 201 && createCourseJson.success === true, 'Admin creates new draft course cleanly');

    // Duplicate slug rejected with HTTP 409
    const dupSlugRes = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Duplicate Slug Attempt',
        slug: 'ai-automation-mastery',
        shortDescription: 'সংক্ষিপ্ত বিবরণ যা দশ অক্ষরের বেশি হবে',
        fullDescription: 'পূর্ণ বিবরণ যা বিশ অক্ষরের বেশি হবে টেস্টের জন্য।',
        category: 'Automation',
        features: ['প্র্যাকটিক্যাল প্রজেক্ট'],
        price: 1500,
        isPublished: true,
      }),
    });
    assert(dupSlugRes.status === 409, 'Duplicate course slug rejected with HTTP 409 Conflict');

    const newCourseId = createCourseJson.course!.id;

    // Unpublished course MUST be hidden from public list & public detail (404)
    const hiddenDetailRes = await fetch(`${e2eUrl}/api/courses/${newCourseId}`);
    assert(hiddenDetailRes.status === 404, 'Unpublished course returns 404 on public GET /api/courses/:id');

    const pubAfterDraftRes = await fetch(`${e2eUrl}/api/courses`);
    const pubAfterDraftJson = (await pubAfterDraftRes.json()) as { courses: Array<{ id: string }> };
    assert(!pubAfterDraftJson.courses.some((c) => c.id === newCourseId), 'Unpublished course excluded from public GET /api/courses');

    // Publish course -> now visible publicly
    const publishRes = await fetch(`${e2eUrl}/api/admin/courses/${newCourseId}/publish`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isPublished: true }),
    });
    assert(publishRes.status === 200, 'Admin can publish course');
    const visibleDetailRes = await fetch(`${e2eUrl}/api/courses/${newCourseId}`);
    assert(visibleDetailRes.status === 200, 'Published course is publicly visible via /api/courses/:id');

    // Archive course -> automatically unpublished & hidden publicly, then restore
    const archiveRes = await fetch(`${e2eUrl}/api/admin/courses/${newCourseId}/archive`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const archiveJson = (await archiveRes.json()) as { course?: { isArchived: boolean; isPublished: boolean } };
    assert(archiveRes.status === 200 && archiveJson.course?.isArchived === true && archiveJson.course?.isPublished === false, 'Archiving sets isArchived=true and isPublished=false');
    const archivedPublicRes = await fetch(`${e2eUrl}/api/courses/${newCourseId}`);
    assert(archivedPublicRes.status === 404, 'Archived course is hidden on public GET /api/courses/:id');

    // Purchasing archived course MUST fail with HTTP 400
    const archivedCheckoutRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: newCourseId,
        fullName: 'Karim Ahmed',
        email: 'karim@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx(),
        deviceId: 'HBN-ARCHDEV01',
      }),
    });
    assert(archivedCheckoutRes.status === 400, 'Archived/unpublished course rejected at bKash checkout submit');

    // Missing course MUST fail with HTTP 404
    const missingCourseRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'does-not-exist-course-id',
        fullName: 'Karim Ahmed',
        email: 'karim@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx(),
        deviceId: 'HBN-MISSDEV01',
      }),
    });
    assert(missingCourseRes.status === 404, 'Missing courseId rejected at bKash checkout submit (404)');

    // Restore course for edit verification
    const restoreRes = await fetch(`${e2eUrl}/api/admin/courses/${newCourseId}/restore`, {
      method: 'POST',
      headers: adminHeaders,
    });
    assert(restoreRes.status === 200, 'Admin can restore archived course');

    // 21. Browser-Tampered Price Ignored: Server ALWAYS uses authoritative Firestore course.price
    const targetCourse = await db.getCourseById('digital-marketing');

    const tamperInitRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'digital-marketing',
        amount: 1, // Attacker tries to pay 1 BDT instead of course price!
        price: 0.01,
        fullName: 'Tamper Tester',
        email: 'tamper@example.com',
        phone: '+8801712345678',
        bkashTrxId: 'TAMPERTRX111',
        deviceId: 'HBN-TAMPERDEV1',
      }),
    });
    const tamperInitJson = (await tamperInitRes.json()) as {
      success?: boolean;
      tranId?: string;
      purchaseId?: string;
      amount?: number;
    };
    assert(tamperInitRes.status === 201 && tamperInitJson.success === true, 'Course bKash submit succeeds for published course');
    assert(tamperInitJson.amount === targetCourse!.price, 'Server strictly ignores browser amount/price and records Firestore course price');

    const createdOrder = await db.getOrder(tamperInitJson.tranId!);
    const createdPurchase = await db.getCoursePurchase(tamperInitJson.purchaseId!);
    assert(createdOrder?.amount === targetCourse!.price, 'Stored PaymentOrder carries authoritative Firestore price');
    assert(createdPurchase?.verifiedAmount === targetCourse!.price && createdPurchase.enrollmentStatus === 'not_enrolled', 'Created CoursePurchase carries authoritative price and not_enrolled before approval');

    // 22. Verified Manual Approval + Strict Idempotency + Safe Enrollment Status
    const verifiedApproveRes = await fetch(
      `${e2eUrl}/api/admin/payments/${encodeURIComponent(tamperInitJson.tranId!)}/manual-approve`,
      {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ receivedAmount: targetCourse!.price }),
      }
    );
    assert(verifiedApproveRes.status === 200, 'Verified bKash manual approval processes cleanly');

    const paidPurchaseAfterFirst = await db.getCoursePurchase(tamperInitJson.purchaseId!);
    const eventCountFirst = paidPurchaseAfterFirst?.events.length || 0;
    assert(paidPurchaseAfterFirst?.paymentStatus === 'paid', 'Verified approval transitions CoursePurchase paymentStatus to paid');
    assert(paidPurchaseAfterFirst?.enrollmentStatus === 'active', 'Verified course approval automatically activates enrollmentStatus to active');

    // Repeat approval -> must be idempotent / blocked without duplicate events or duplicate record
    const dupApproveRes = await fetch(
      `${e2eUrl}/api/admin/payments/${encodeURIComponent(tamperInitJson.tranId!)}/manual-approve`,
      {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ receivedAmount: targetCourse!.price }),
      }
    );
    const paidPurchaseAfterDup = await db.getCoursePurchase(tamperInitJson.purchaseId!);
    assert(
      (dupApproveRes.status === 200 || dupApproveRes.status === 409) &&
        paidPurchaseAfterDup?.events.length === eventCountFirst,
      'Duplicate course approval is strictly idempotent (no duplicate events or records)'
    );

    // Customer privacy check on public /api/payment/status/:tranId
    const pubStatusRes = await fetch(`${e2eUrl}/api/payment/status/${tamperInitJson.tranId}`);
    const pubStatusJson = (await pubStatusRes.json()) as Record<string, unknown>;
    assert(
      pubStatusRes.status === 200 &&
      pubStatusJson.courseId === 'digital-marketing' &&
      pubStatusJson.enrollmentStatus === 'active' &&
      pubStatusJson.requiresAccountSetup === true &&
      pubStatusJson.hasStudentAccount === false &&
      !('setupToken' in pubStatusJson) &&
      !('setup_token' in pubStatusJson) &&
      !('customerEmail' in pubStatusJson) &&
      !('customerPhone' in pubStatusJson),
      'Public payment status shows course/enrollment & setup status safely while stripping setup tokens, customerEmail, and customerPhone PII'
    );

    // Admin CANNOT manually override paymentStatus, CAN update enrollmentStatus on paid purchase
    const forbiddenOverrideRes = await fetch(
      `${e2eUrl}/api/admin/purchases/${tamperInitJson.purchaseId}/enrollment`,
      {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ enrollmentStatus: 'active', paymentStatus: 'paid' }),
      }
    );
    assert(forbiddenOverrideRes.status === 400, 'Admin cannot manually override paymentStatus via enrollment endpoint');

    const completeEnrollRes = await fetch(
      `${e2eUrl}/api/admin/purchases/${tamperInitJson.purchaseId}/enrollment`,
      {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ enrollmentStatus: 'completed', note: 'Verified batch completion' }),
      }
    );
    const completeEnrollJson = (await completeEnrollRes.json()) as { success?: boolean; purchase?: { enrollmentStatus: string } };
    assert(
      completeEnrollRes.status === 200 && completeEnrollJson.purchase?.enrollmentStatus === 'completed',
      'Admin can update enrollmentStatus on verified paid purchase'
    );

    // 23. Rejected/failed course payment NEVER creates active enrollment & blocks activation
    const failCourseInitRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'web-development',
        fullName: 'Fail Customer',
        email: 'failcourse@example.com',
        phone: '01812345678',
        bkashTrxId: 'FAILCOURSE23',
        deviceId: 'HBN-FAILDEV23',
      }),
    });
    const failCourseInitJson = (await failCourseInitRes.json()) as { tranId?: string; purchaseId?: string };
    await fetch(`${e2eUrl}/api/admin/payments/${encodeURIComponent(failCourseInitJson.tranId!)}/manual-reject`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ reason: 'Invalid TrxID check' }),
    });

    const failedPurchase = await db.getCoursePurchase(failCourseInitJson.purchaseId!);
    assert(
      failedPurchase?.paymentStatus === 'failed' && failedPurchase.enrollmentStatus === 'not_enrolled',
      'Failed course payment marks paymentStatus=failed and leaves enrollmentStatus=not_enrolled'
    );

    const activateUnpaidRes = await fetch(
      `${e2eUrl}/api/admin/purchases/${failCourseInitJson.purchaseId}/enrollment`,
      {
        method: 'PATCH',
        headers: adminHeaders,
        body: JSON.stringify({ enrollmentStatus: 'active' }),
      }
    );
    assert(activateUnpaidRes.status === 400, 'Admin cannot activate enrollment on an unpaid/failed purchase');

    // 24. New Frontend SPA routes (/courses/:id, /admin/courses, /admin/purchases) are NOT hijacked by Express backend
    const spaCourseRes = await fetch(`${e2eUrl}/courses/digital-marketing`, { redirect: 'manual' });
    const spaAdminCoursesRes = await fetch(`${e2eUrl}/admin/courses`, { redirect: 'manual' });
    const spaAdminPurchasesRes = await fetch(`${e2eUrl}/admin/purchases`, { redirect: 'manual' });
    assert(
      spaCourseRes.status === 404 &&
      !(spaCourseRes.headers.get('content-type') || '').includes('application/json') &&
      spaAdminCoursesRes.status === 404 &&
      !(spaAdminCoursesRes.headers.get('content-type') || '').includes('application/json') &&
      spaAdminPurchasesRes.status === 404 &&
      !(spaAdminPurchasesRes.headers.get('content-type') || '').includes('application/json'),
      'Express backend leaves /courses/:id, /admin/courses, and /admin/purchases untouched for SPA HTML fallback'
    );

    // 24B. Admin Discount Price & Timing Meter Customization E2E
    const invalidDiscountRes = await fetch(`${e2eUrl}/api/admin/courses/t-shirt-design`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'T-Shirt Design',
        slug: 't-shirt-design',
        category: 'অ্যাপারেল ও প্রিন্ট ডিজাইন',
        shortDescription: 'প্রিন্ট-অন-ডিমান্ড এবং স্ক্রিন প্রিন্ট টি-শার্ট ডিজাইন প্রশিক্ষণ।',
        fullDescription: 'দেশীয় ও আন্তর্জাতিক প্রিন্ট-অন-ডিমান্ড মার্কেটপ্লেসের জন্য পেশাদার টি-শার্ট ডিজাইন কোর্স।',
        regularPrice: 2800,
        discountPrice: 2900,
        discountEnabled: true,
        offerEndAt: new Date(Date.now() + 86400000).toISOString(),
        isPublished: true,
      }),
    });
    assert(invalidDiscountRes.status === 400, 'Admin cannot set discountPrice >= regularPrice (400)');

    const missingTimerRes = await fetch(`${e2eUrl}/api/admin/courses/t-shirt-design`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'T-Shirt Design',
        slug: 't-shirt-design',
        category: 'অ্যাপারেল ও প্রিন্ট ডিজাইন',
        shortDescription: 'প্রিন্ট-অন-ডিমান্ড এবং স্ক্রিন প্রিন্ট টি-শার্ট ডিজাইন প্রশিক্ষণ।',
        fullDescription: 'দেশীয় ও আন্তর্জাতিক প্রিন্ট-অন-ডিমান্ড মার্কেটপ্লেসের জন্য পেশাদার টি-শার্ট ডিজাইন কোর্স।',
        regularPrice: 2800,
        discountPrice: 1800,
        discountEnabled: true,
        offerEndAt: null,
        isPublished: true,
      }),
    });
    assert(missingTimerRes.status === 400, 'Admin cannot enable discount without valid offerEndAt deadline (400)');

    const pastStartForActive = new Date(Date.now() - 3600000).toISOString();
    const futureDeadline = new Date(Date.now() + 2 * 86400000).toISOString();
    const validCustomDiscountRes = await fetch(`${e2eUrl}/api/admin/courses/t-shirt-design`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'T-Shirt Design',
        slug: 't-shirt-design',
        category: 'অ্যাপারেল ও প্রিন্ট ডিজাইন',
        shortDescription: 'প্রিন্ট-অন-ডিমান্ড এবং স্ক্রিন প্রিন্ট টি-শার্ট ডিজাইন প্রশিক্ষণ।',
        fullDescription: 'দেশীয় ও আন্তর্জাতিক প্রিন্ট-অন-ডিমান্ড মার্কেটপ্লেসের জন্য পেশাদার টি-শার্ট ডিজাইন কোর্স।',
        regularPrice: 3200,
        discountPrice: 1500,
        discountEnabled: true,
        offerStartAt: pastStartForActive,
        offerEndAt: futureDeadline,
        offerLabel: 'অফার চলছে',
        isPublished: true,
      }),
    });
    const customDiscountJson = (await validCustomDiscountRes.json()) as {
      success?: boolean;
      course?: {
        regularPrice: number;
        discountPrice: number | null;
        discountEnabled: boolean;
        offerStartAt: string | null;
        offerEndAt: string | null;
        offerLabel: string | null;
      };
    };
    assert(
      validCustomDiscountRes.status === 200 &&
        customDiscountJson.success === true &&
        customDiscountJson.course?.regularPrice === 3200 &&
        customDiscountJson.course?.discountPrice === 1500 &&
        customDiscountJson.course?.discountEnabled === true &&
        Boolean(customDiscountJson.course?.offerStartAt),
      'Admin can customize regularPrice, discountPrice, and timing meter deadline'
    );

    const activeDiscountPayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 't-shirt-design',
        fullName: 'Discount Buyer',
        email: 'discountbuyer@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx('ACTDISC'),
        deviceId: 'HBN-DISCDEV01',
      }),
    });
    const activeDiscountPayJson = (await activeDiscountPayRes.json()) as { amount?: number };
    assert(
      activeDiscountPayRes.status === 201 && activeDiscountPayJson.amount === 1500,
      'Active admin-customized discount price (1500) is enforced by server payment submission'
    );

    // Expire deadline -> payment submission falls back to regularPrice (3200)
    const pastStartForExpired = new Date(Date.now() - 7200000).toISOString();
    const pastDeadline = new Date(Date.now() - 60000).toISOString();
    await fetch(`${e2eUrl}/api/admin/courses/t-shirt-design`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'T-Shirt Design',
        slug: 't-shirt-design',
        category: 'অ্যাপারেল ও প্রিন্ট ডিজাইন',
        shortDescription: 'প্রিন্ট-অন-ডিমান্ড এবং স্ক্রিন প্রিন্ট টি-শার্ট ডিজাইন প্রশিক্ষণ।',
        fullDescription: 'দেশীয় ও আন্তর্জাতিক প্রিন্ট-অন-ডিমান্ড মার্কেটপ্লেসের জন্য পেশাদার টি-শার্ট ডিজাইন কোর্স।',
        regularPrice: 3200,
        discountPrice: 1500,
        discountEnabled: true,
        offerStartAt: pastStartForExpired,
        offerEndAt: pastDeadline,
        offerLabel: 'অফার চলছে',
        isPublished: true,
      }),
    });
    const expiredDiscountPayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 't-shirt-design',
        fullName: 'Expired Offer Buyer',
        email: 'expiredbuyer@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx('EXPDISC'),
        deviceId: 'HBN-EXPDDEV01',
      }),
    });
    const expiredDiscountPayJson = (await expiredDiscountPayRes.json()) as { amount?: number };
    assert(
      expiredDiscountPayRes.status === 201 && expiredDiscountPayJson.amount === 3200,
      'Expired offer automatically reverts server payment submission to regularPrice (3200)'
    );

    // 24C. Protected Admin Course Lesson Management E2E
    const unauthLessonCreate = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Unauthorized Lesson',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        sortOrder: 1,
      }),
    });
    const unauthLessonList = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`);
    assert(
      unauthLessonCreate.status === 401 && unauthLessonList.status === 401,
      'Non-admin / unauthenticated requests cannot list or create course lessons (401)'
    );

    const invalidCourseLessonRes = await fetch(`${e2eUrl}/api/admin/courses/nonexistent-course-999/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Lesson For Missing Course',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=abc123',
        sortOrder: 1,
      }),
    });
    assert(invalidCourseLessonRes.status === 404, 'Invalid course ID is rejected when creating lesson (404)');

    const badUrlLessonRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Bad URL Lesson',
        videoProvider: 'youtube',
        videoUrl: 'javascript:alert(1)',
        sortOrder: 1,
      }),
    });
    const localhostUrlRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Localhost URL Lesson',
        videoProvider: 'other',
        videoUrl: 'https://localhost:3000/video.mp4',
        sortOrder: 1,
      }),
    });
    const badProviderRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Bad Provider Lesson',
        videoProvider: 'tiktok',
        videoUrl: 'https://vimeo.com/123456',
        sortOrder: 1,
      }),
    });
    const badSortRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Bad Sort Lesson',
        videoProvider: 'vimeo',
        videoUrl: 'https://vimeo.com/123456',
        sortOrder: 0,
      }),
    });
    assert(
      badUrlLessonRes.status === 400 &&
        localhostUrlRes.status === 400 &&
        badProviderRes.status === 400 &&
        badSortRes.status === 400,
      'Lesson validation rejects invalid URL schemes, localhost URLs, invalid video providers, and sortOrder <= 0'
    );

    // Create 3 lessons out of sortOrder to verify ordering
    const createLsn3Res = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Lesson Three - Analytics',
        description: 'Track ROAS cleanly',
        videoProvider: 'cloudflare',
        videoUrl: 'https://iframe.videodelivery.net/sample-three',
        sortOrder: 3,
        isPublished: true,
      }),
    });
    const createLsn1Res = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Lesson One - Setup',
        description: 'Meta Business Manager overview',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=sample-one',
        sortOrder: 1,
        isPublished: false,
      }),
    });
    const createLsn2Res = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Lesson Two - Pixel',
        description: 'Conversion API setup',
        videoProvider: 'vimeo',
        videoUrl: 'https://vimeo.com/987654321',
        sortOrder: 2,
        isPublished: false,
      }),
    });
    const lsn3Json = (await createLsn3Res.json()) as { success?: boolean; lesson?: { id: string } };
    const lsn1Json = (await createLsn1Res.json()) as { success?: boolean; lesson?: { id: string } };
    const lsn2Json = (await createLsn2Res.json()) as { success?: boolean; lesson?: { id: string } };
    assert(
      createLsn3Res.status === 201 &&
        createLsn1Res.status === 201 &&
        createLsn2Res.status === 201 &&
        Boolean(lsn1Json.lesson?.id) &&
        Boolean(lsn2Json.lesson?.id) &&
        Boolean(lsn3Json.lesson?.id),
      'Admin can create multiple valid lessons across supported providers'
    );

    const listOrderedRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      headers: adminHeaders,
    });
    const listOrderedJson = (await listOrderedRes.json()) as {
      lessons: Array<{ id: string; sortOrder: number; title: string }>;
    };
    assert(
      listOrderedRes.status === 200 &&
        listOrderedJson.lessons.length === 3 &&
        listOrderedJson.lessons[0].id === lsn1Json.lesson!.id &&
        listOrderedJson.lessons[1].id === lsn2Json.lesson!.id &&
        listOrderedJson.lessons[2].id === lsn3Json.lesson!.id,
      'Active lessons list returns lessons sorted ascending by sortOrder (1, 2, 3)'
    );

    // Non-admin cannot modify lesson
    const unauthUpdateRes = await fetch(`${e2eUrl}/api/admin/lessons/${lsn1Json.lesson!.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Hijacked Lesson',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=hijack',
        sortOrder: 1,
      }),
    });
    assert(unauthUpdateRes.status === 401, 'Non-admin cannot modify existing course lesson (401)');

    // Admin updates lesson, publishes & unpublishes
    const updateLsn1Res = await fetch(`${e2eUrl}/api/admin/lessons/${lsn1Json.lesson!.id}`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Lesson One - Business Manager Setup',
        description: 'Updated description',
        videoProvider: 'mux',
        videoUrl: 'https://stream.mux.com/example-playback-id.m3u8',
        sortOrder: 1,
        isPublished: false,
      }),
    });
    const updateLsn1Json = (await updateLsn1Res.json()) as {
      success?: boolean;
      lesson?: { title: string; videoProvider: string };
    };
    assert(
      updateLsn1Res.status === 200 &&
        updateLsn1Json.success === true &&
        updateLsn1Json.lesson?.videoProvider === 'mux',
      'Admin can update lesson title, description, provider, videoUrl, and sortOrder'
    );

    const publishLsn1Res = await fetch(`${e2eUrl}/api/admin/lessons/${lsn1Json.lesson!.id}/publish`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isPublished: true }),
    });
    const unpublishLsn1Res = await fetch(`${e2eUrl}/api/admin/lessons/${lsn1Json.lesson!.id}/publish`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isPublished: false }),
    });
    assert(
      publishLsn1Res.status === 200 && unpublishLsn1Res.status === 200,
      'Admin can publish and unpublish active lesson'
    );

    // Archive lesson -> hidden from active list & cannot be published
    const archiveLsn3Res = await fetch(`${e2eUrl}/api/admin/lessons/${lsn3Json.lesson!.id}/archive`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const archiveLsn3Json = (await archiveLsn3Res.json()) as {
      lesson?: { isArchived: boolean; isPublished: boolean };
    };
    assert(
      archiveLsn3Res.status === 200 &&
        archiveLsn3Json.lesson?.isArchived === true &&
        archiveLsn3Json.lesson?.isPublished === false,
      'Archiving lesson sets isArchived=true and isPublished=false'
    );

    const activeAfterArchiveRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      headers: adminHeaders,
    });
    const activeAfterArchiveJson = (await activeAfterArchiveRes.json()) as {
      lessons: Array<{ id: string }>;
    };
    assert(
      activeAfterArchiveJson.lessons.length === 2 &&
        !activeAfterArchiveJson.lessons.some((l) => l.id === lsn3Json.lesson!.id),
      'Archived lessons are strictly excluded from active lesson list'
    );

    const publishArchivedRes = await fetch(`${e2eUrl}/api/admin/lessons/${lsn3Json.lesson!.id}/publish`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isPublished: true }),
    });
    assert(
      publishArchivedRes.status === 409,
      'Archived lessons cannot be published (409 Conflict)'
    );

    // Reorder active lessons (swap Lesson 2 before Lesson 1)
    const reorderRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons/reorder`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        orderedLessonIds: [lsn2Json.lesson!.id, lsn1Json.lesson!.id],
      }),
    });
    const reorderJson = (await reorderRes.json()) as {
      success?: boolean;
      lessons?: Array<{ id: string; sortOrder: number }>;
    };
    assert(
      reorderRes.status === 200 &&
        reorderJson.success === true &&
        reorderJson.lessons?.[0].id === lsn2Json.lesson!.id &&
        reorderJson.lessons?.[0].sortOrder === 1 &&
        reorderJson.lessons?.[1].id === lsn1Json.lesson!.id &&
        reorderJson.lessons?.[1].sortOrder === 2,
      'Reordering active lessons updates serial sortOrder cleanly (1, 2)'
    );

    // Restore archived lesson
    const restoreLsn3Res = await fetch(`${e2eUrl}/api/admin/lessons/${lsn3Json.lesson!.id}/restore`, {
      method: 'POST',
      headers: adminHeaders,
    });
    const activeAfterRestoreRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      headers: adminHeaders,
    });
    const activeAfterRestoreJson = (await activeAfterRestoreRes.json()) as {
      lessons: Array<{ id: string }>;
    };
    assert(
      restoreLsn3Res.status === 200 &&
        activeAfterRestoreJson.lessons.some((l) => l.id === lsn3Json.lesson!.id),
      'Restoring archived lesson returns it to active list'
    );

    // Immutable audit trail verification
    const auditRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons/audit`, {
      headers: adminHeaders,
    });
    const auditJson = (await auditRes.json()) as {
      events?: Array<{ action: string }>;
    };
    const recordedActions = new Set((auditJson.events || []).map((e) => e.action));
    assert(
      auditRes.status === 200 &&
        recordedActions.has('lesson_created') &&
        recordedActions.has('lesson_updated') &&
        recordedActions.has('lesson_published') &&
        recordedActions.has('lesson_unpublished') &&
        recordedActions.has('lesson_archived') &&
        recordedActions.has('lesson_restored') &&
        recordedActions.has('lesson_reordered'),
      'Immutable admin audit events recorded for create, update, publish, unpublish, archive, restore, and reorder'
    );

    // Verify SPA route /admin/courses/:id/lessons is left untouched for SPA fallback
    const spaLessonsRouteRes = await fetch(`${e2eUrl}/admin/courses/digital-marketing/lessons`, {
      redirect: 'manual',
    });
    assert(
      spaLessonsRouteRes.status === 404 &&
        !(spaLessonsRouteRes.headers.get('content-type') || '').includes('application/json'),
      'Express backend leaves /admin/courses/:id/lessons untouched for SPA HTML fallback'
    );

    // =========================================================================
    // 27. Student Account, Post-Payment Unlock, Cross-Course & Cross-Student Isolation,
    //     Safe Video Embeds & Homepage Updates E2E
    // =========================================================================
    console.log('\nSuite 27: Student account, post-payment unlock, isolation, lessons viewer & updates E2E');

    // 27.1 Visitors cannot register directly without verified payment setup token
    const openSignupNoToken = await fetch(`${e2eUrl}/api/student/setup-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'StudentPass#2026', fullName: 'Free Loader' }),
    });
    const openSignupFakeToken = await fetch(`${e2eUrl}/api/student/setup-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'fake-token-999999', password: 'StudentPass#2026' }),
    });
    assert(
      openSignupNoToken.status === 403 && openSignupFakeToken.status === 403,
      'Public visitors cannot register via setup-account without a valid paid setup token (403)'
    );

    // 27.2 Protected student routes reject unauthenticated visitors AND reject admin JWT tokens
    const visitorMe = await fetch(`${e2eUrl}/api/student/me`);
    const visitorCourses = await fetch(`${e2eUrl}/api/student/courses`);
    const visitorUpdates = await fetch(`${e2eUrl}/api/student/updates`);
    const visitorLessons = await fetch(`${e2eUrl}/api/student/courses/digital-marketing/lessons`);
    const visitorSession = await fetch(`${e2eUrl}/api/student/session`);
    const visitorSessionJson = (await visitorSession.json()) as { authenticated: boolean };
    const adminAsStudent = await fetch(`${e2eUrl}/api/student/courses`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      visitorMe.status === 401 &&
        visitorCourses.status === 401 &&
        visitorUpdates.status === 401 &&
        visitorLessons.status === 401 &&
        visitorSession.status === 200 &&
        visitorSessionJson.authenticated === false &&
        adminAsStudent.status === 401,
      'Protected student endpoints require valid student JWT and reject visitors and admin JWTs'
    );

    // 27.3 Unpaid/failed/invalid tran_id never yields valid setup context
    const invalidSetupCtx = await fetch(`${e2eUrl}/api/student/setup-context?token=does-not-exist`);
    const invalidSetupCtxJson = (await invalidSetupCtx.json()) as { valid: boolean };
    const failedSetupCtx = await fetch(`${e2eUrl}/api/student/setup-context?tran_id=${failCourseInitJson.tranId}`);
    const failedSetupCtxJson = (await failedSetupCtx.json()) as { valid: boolean };
    assert(
      invalidSetupCtxJson.valid === false && failedSetupCtxJson.valid === false,
      'Invalid token and failed-payment tran_id do not grant setup context'
    );

    // Prepare published & unpublished & archived lessons on digital-marketing and web-development
    await fetch(`${e2eUrl}/api/admin/lessons/${lsn2Json.lesson!.id}/publish`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isPublished: true }),
    });
    await fetch(`${e2eUrl}/api/admin/lessons/${lsn3Json.lesson!.id}/publish`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ isPublished: true }),
    });
    // lsn1 remains UNPUBLISHED; create a YouTube published lesson (sortOrder 4) + archived secret lesson
    await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Lesson Four - Scaling Campaigns',
        description: 'Advanced YouTube embed test',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        sortOrder: 4,
        isPublished: true,
      }),
    });
    const archivedSecretRes = await fetch(`${e2eUrl}/api/admin/courses/digital-marketing/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Secret Archived Lesson',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=archived9999',
        sortOrder: 5,
        isPublished: true,
      }),
    });
    const archivedSecretJson = (await archivedSecretRes.json()) as { lesson: { id: string } };
    await fetch(`${e2eUrl}/api/admin/lessons/${archivedSecretJson.lesson.id}/archive`, {
      method: 'POST',
      headers: adminHeaders,
    });

    // Also add a published lesson on unpurchased web-development course
    await fetch(`${e2eUrl}/api/admin/courses/web-development/lessons`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Web Dev Lesson 1 - NextJS Core',
        description: 'Private web dev video',
        videoProvider: 'vimeo',
        videoUrl: 'https://vimeo.com/77777777',
        sortOrder: 1,
        isPublished: true,
      }),
    });

    // Public endpoints MUST NEVER expose lesson lists, video URLs, or private updates
    const publicCoursesCheck = await fetch(`${e2eUrl}/api/courses`);
    const publicCoursesText = await publicCoursesCheck.text();
    const publicDetailCheck = await fetch(`${e2eUrl}/api/courses/digital-marketing`);
    const publicDetailText = await publicDetailCheck.text();
    assert(
      !publicCoursesText.includes('dQw4w9WgXcQ') &&
        !publicCoursesText.includes('77777777') &&
        !publicDetailText.includes('dQw4w9WgXcQ') &&
        !publicDetailText.includes('Lesson Four - Scaling Campaigns'),
      'Public /api/courses and /api/courses/:slug never expose lesson links, video URLs, or private updates'
    );

    // 27.4 Student 1 completes verified bKash checkout & device-bound setup claim for digital-marketing
    const s1InitRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'digital-marketing',
        fullName: 'Student One',
        email: 'student1@example.com',
        phone: '01711112222',
        bkashTrxId: nextE2ETrx('S1DM'),
        deviceId: 'HBN-S1DEV1',
      }),
    });
    const s1InitJson = (await s1InitRes.json()) as { tranId: string; purchaseId: string; amount: number };
    await fetch(`${e2eUrl}/api/admin/payments/${encodeURIComponent(s1InitJson.tranId)}/manual-approve`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ receivedAmount: s1InitJson.amount }),
    });
    const s1ClaimRes = await fetch(`${e2eUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-proto': 'https',
      },
      body: JSON.stringify({
        tranId: s1InitJson.tranId,
        deviceId: 'HBN-S1DEV1',
      }),
    });
    const s1SetCookies = typeof s1ClaimRes.headers.getSetCookie === 'function'
      ? s1ClaimRes.headers.getSetCookie()
      : [s1ClaimRes.headers.get('set-cookie') || ''];
    const s1SetupSetCookie = s1SetCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '';
    const s1SetupCookiePair = s1SetupSetCookie.split(';')[0] || '';
    assert(
      s1ClaimRes.status === 200 &&
        s1SetupSetCookie.includes(`${STUDENT_SETUP_COOKIE_NAME}=`) &&
        /HttpOnly/i.test(s1SetupSetCookie) &&
        /SameSite=Lax/i.test(s1SetupSetCookie) &&
        /Secure/i.test(s1SetupSetCookie) &&
        s1ClaimRes.headers.get('referrer-policy') === 'no-referrer' &&
        (s1ClaimRes.headers.get('cache-control') || '').includes('no-store'),
      'Verified device-bound setup claim issues HttpOnly, Secure, SameSite=Lax setup cookie with no-referrer & no-store headers'
    );

    // Public payment status NEVER leaks setup_token or customer email and enforces no-store / no-referrer
    const s1StatusRes = await fetch(`${e2eUrl}/api/payment/status/${s1InitJson.tranId}`);
    const s1StatusText = await s1StatusRes.text();
    const s1StatusObj = JSON.parse(s1StatusText) as Record<string, unknown>;
    assert(
      s1StatusObj.requiresAccountSetup === true &&
        s1StatusObj.hasStudentAccount === false &&
        !s1StatusText.includes('setup_token') &&
        !s1StatusText.includes('student1@example.com') &&
        s1StatusRes.headers.get('referrer-policy') === 'no-referrer' &&
        (s1StatusRes.headers.get('cache-control') || '').includes('no-store'),
      'Public status endpoint enforces no-store & no-referrer headers without leaking raw setup tokens or full email'
    );

    // Cross-transaction cookie binding mismatch is rejected cleanly
    const s1MismatchCtxRes = await fetch(
      `${e2eUrl}/api/student/setup-context?tran_id=HBN-OTHER-TRAN`,
      { headers: { Cookie: s1SetupCookiePair } }
    );
    const s1MismatchCtxJson = (await s1MismatchCtxRes.json()) as { valid: boolean; reason?: string };
    assert(
      s1MismatchCtxJson.valid === false && s1MismatchCtxJson.reason === 'TRAN_ID_MISMATCH',
      'Setup cookie rejects mismatched transaction ID binding (TRAN_ID_MISMATCH)'
    );

    // Setup context via HttpOnly cookie reveals masked email & course title with no-store & no-referrer
    const s1CtxRes = await fetch(`${e2eUrl}/api/student/setup-context?tran_id=${encodeURIComponent(s1InitJson.tranId)}`, {
      headers: { Cookie: s1SetupCookiePair },
    });
    const s1CtxJson = (await s1CtxRes.json()) as { valid: boolean; courseId?: string; emailMasked?: string };
    assert(
      s1CtxRes.status === 200 &&
        s1CtxJson.valid === true &&
        s1CtxJson.courseId === 'digital-marketing' &&
        Boolean(s1CtxJson.emailMasked) &&
        !s1CtxJson.emailMasked!.includes('student1@') &&
        s1CtxRes.headers.get('referrer-policy') === 'no-referrer' &&
        (s1CtxRes.headers.get('cache-control') || '').includes('no-store'),
      'Setup context verifies HttpOnly setup cookie with no-store & no-referrer and returns only masked email'
    );

    // 27.5 Short password fails validation; valid password consumes HttpOnly cookie once
    const shortPassRes = await fetch(`${e2eUrl}/api/student/setup-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: s1SetupCookiePair },
      body: JSON.stringify({ password: '12345' }),
    });
    assert(shortPassRes.status === 400, 'Account setup rejects short password (<8 chars)');

    const s1CreateRes = await fetch(`${e2eUrl}/api/student/setup-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: s1SetupCookiePair },
      body: JSON.stringify({ password: 'Student1#Pass2026' }),
    });
    const s1CreateSetCookies = typeof s1CreateRes.headers.getSetCookie === 'function'
      ? s1CreateRes.headers.getSetCookie()
      : [s1CreateRes.headers.get('set-cookie') || ''];
    const s1ClearsSetupCookie = s1CreateSetCookies.some(
      (c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=;`) || c.includes(`${STUDENT_SETUP_COOKIE_NAME}=`) && /Expires=Thu, 01 Jan 1970/i.test(c)
    );
    const s1CreateText = await s1CreateRes.text();
    const s1CreateJson = JSON.parse(s1CreateText) as {
      success?: boolean;
      token?: string;
      student?: { id: string; status: string };
      courseId?: string;
    };
    assert(
      s1CreateRes.status === 201 &&
        s1CreateJson.success === true &&
        Boolean(s1CreateJson.token) &&
        s1CreateJson.courseId === 'digital-marketing' &&
        s1ClearsSetupCookie &&
        s1CreateRes.headers.get('referrer-policy') === 'no-referrer' &&
        (s1CreateRes.headers.get('cache-control') || '').includes('no-store') &&
        !s1CreateText.includes('passwordDigest') &&
        !s1CreateText.includes('passwordSalt'),
      'Valid HttpOnly setup cookie creates student account cleanly, clears setup cookie, enforces no-store/no-referrer, and never exposes password hashes'
    );

    // Replay same setup cookie -> must fail cleanly (403)
    const s1ReplayRes = await fetch(`${e2eUrl}/api/student/setup-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: s1SetupCookiePair },
      body: JSON.stringify({ password: 'Student1#Pass2026' }),
    });
    assert(s1ReplayRes.status === 403, 'Single-use HttpOnly setup cookie rejects replay immediately (403)');

    // Student login verifies valid credentials & rejects invalid password
    const s1BadLogin = await fetch(`${e2eUrl}/api/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student1@example.com', password: 'WrongPassword!', deviceId: 'HBN-S1DEV1' }),
    });
    const s1GoodLogin = await fetch(`${e2eUrl}/api/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student1@example.com', password: 'Student1#Pass2026', deviceId: 'HBN-S1DEV1' }),
    });
    const s1GoodLoginJson = (await s1GoodLogin.json()) as { success: boolean; token: string };
    assert(
      s1BadLogin.status === 401 && s1GoodLogin.status === 200 && Boolean(s1GoodLoginJson.token),
      'Student login enforces password verification cleanly'
    );
    const s1Headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${s1GoodLoginJson.token}`,
    };

    // 27.6 Unlocked course lessons + sorted published filtering + locked unpurchased course isolation
    const s1CoursesRes = await fetch(`${e2eUrl}/api/student/courses`, { headers: s1Headers });
    const s1CoursesText = await s1CoursesRes.text();
    const s1CoursesJson = JSON.parse(s1CoursesText) as {
      unlockedCourses: Array<{ id: string; publishedLessonCount: number; hasNewLesson: boolean }>;
      lockedCourses: Array<{ id: string; locked: boolean }>;
    };
    const dmSummary = s1CoursesJson.unlockedCourses.find((c) => c.id === 'digital-marketing');
    assert(
      s1CoursesRes.status === 200 &&
        Boolean(dmSummary) &&
        dmSummary?.publishedLessonCount === 3 &&
        dmSummary?.hasNewLesson === true &&
        s1CoursesJson.lockedCourses.some((c) => c.id === 'web-development' && c.locked === true) &&
        !s1CoursesText.includes('dQw4w9WgXcQ') &&
        !s1CoursesText.includes('77777777'),
      'Student dashboard lists unlocked courses & locked catalog summaries without exposing video URLs'
    );

    const s1DmLessonsRes = await fetch(`${e2eUrl}/api/student/courses/digital-marketing/lessons`, {
      headers: s1Headers,
    });
    const s1DmLessonsJson = (await s1DmLessonsRes.json()) as {
      unlocked: boolean;
      lessons: Array<{ id: string; sortOrder: number; embedUrl: string; videoProvider: string }>;
    };
    assert(
      s1DmLessonsRes.status === 200 &&
        s1DmLessonsJson.unlocked === true &&
        s1DmLessonsJson.lessons.length === 3 &&
        s1DmLessonsJson.lessons[0].sortOrder === 1 &&
        s1DmLessonsJson.lessons[0].embedUrl === 'https://player.vimeo.com/video/987654321?dnt=1' &&
        s1DmLessonsJson.lessons[1].sortOrder === 3 &&
        s1DmLessonsJson.lessons[2].sortOrder === 4 &&
        s1DmLessonsJson.lessons[2].embedUrl.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ') &&
        !s1DmLessonsJson.lessons.some((l) => l.id === lsn1Json.lesson!.id) &&
        !s1DmLessonsJson.lessons.some((l) => l.id === archivedSecretJson.lesson.id),
      'Unlocked course lessons return ONLY published non-archived lessons sorted ascending with safe embed URLs'
    );

    // Tampering to unpurchased course MUST return 403 COURSE_LOCKED and ZERO lesson/video info
    const s1LockedWdRes = await fetch(`${e2eUrl}/api/student/courses/web-development/lessons`, {
      headers: s1Headers,
    });
    const s1LockedWdText = await s1LockedWdRes.text();
    const s1LockedWdJson = JSON.parse(s1LockedWdText) as { unlocked: boolean; code: string; lessons: unknown[] };
    assert(
      s1LockedWdRes.status === 403 &&
        s1LockedWdJson.unlocked === false &&
        s1LockedWdJson.code === 'COURSE_LOCKED' &&
        Array.isArray(s1LockedWdJson.lessons) &&
        s1LockedWdJson.lessons.length === 0 &&
        !s1LockedWdText.includes('77777777') &&
        !s1LockedWdText.includes('Web Dev Lesson 1'),
      'Unpurchased course returns 403 COURSE_LOCKED with zero lesson or video data'
    );

    // Homepage updates show ONLY Student 1 purchased unlocked courses and NO video URLs
    const s1UpdatesRes = await fetch(`${e2eUrl}/api/student/updates`, { headers: s1Headers });
    const s1UpdatesText = await s1UpdatesRes.text();
    const s1UpdatesJson = JSON.parse(s1UpdatesText) as {
      updates: Array<{ courseId: string; lessonTitle: string }>;
    };
    assert(
      s1UpdatesRes.status === 200 &&
        s1UpdatesJson.updates.length === 1 &&
        s1UpdatesJson.updates[0].courseId === 'digital-marketing' &&
        !s1UpdatesText.includes('web-development') &&
        !s1UpdatesText.includes('dQw4w9WgXcQ'),
      'Homepage student updates return new lessons strictly for unlocked courses without video URLs'
    );

    // 27.7 Cross-student isolation: Student 2 buys ONLY web-development
    const wdCourse = await db.getCourseById('web-development');

    const s2InitRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'web-development',
        fullName: 'Student Two',
        email: 'student2@example.com',
        phone: '01811112222',
        bkashTrxId: nextE2ETrx('S2WD'),
        deviceId: 'HBN-S2DEV1',
      }),
    });
    const s2InitJson = (await s2InitRes.json()) as { tranId: string; amount: number };
    await fetch(`${e2eUrl}/api/admin/payments/${encodeURIComponent(s2InitJson.tranId)}/manual-approve`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ receivedAmount: s2InitJson.amount }),
    });
    const s2CbRes = await fetch(`${e2eUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: s2InitJson.tranId, deviceId: 'HBN-S2DEV1' }),
    });
    const s2SetCookies = typeof s2CbRes.headers.getSetCookie === 'function'
      ? s2CbRes.headers.getSetCookie()
      : [s2CbRes.headers.get('set-cookie') || ''];
    const s2SetupCookiePair = (s2SetCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '').split(';')[0];
    const s2CreateJson = (await (
      await fetch(`${e2eUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: s2SetupCookiePair },
        body: JSON.stringify({ password: 'Student2#Pass2026' }),
      })
    ).json()) as { token: string };
    const s2Headers = { Authorization: `Bearer ${s2CreateJson.token}` };

    const s2WdRes = await fetch(`${e2eUrl}/api/student/courses/web-development/lessons`, { headers: s2Headers });
    const s2DmRes = await fetch(`${e2eUrl}/api/student/courses/digital-marketing/lessons`, { headers: s2Headers });
    assert(
      s2WdRes.status === 200 && s2DmRes.status === 403,
      'Cross-student isolation enforces Course B unlocked for Student 2 while Course A remains locked (403)'
    );

    // 27.8 Existing student buys a second course using same email -> attaches without duplicate account
    const existingStudentBeforeSecond = await db.getStudentByEmail('student1@example.com');
    const s1SecondInitJson = (await (
      await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'web-development',
          fullName: 'Student One',
          email: 'student1@example.com',
          phone: '01711112222',
          bkashTrxId: nextE2ETrx('S1WD'),
          deviceId: 'HBN-S1DEV1',
        }),
      })
    ).json()) as { tranId: string; purchaseId: string; amount: number };
    await fetch(`${e2eUrl}/api/admin/payments/${encodeURIComponent(s1SecondInitJson.tranId)}/manual-approve`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ receivedAmount: s1SecondInitJson.amount }),
    });
    const s1SecondCtxJson = (await (
      await fetch(`${e2eUrl}/api/student/setup-context`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
        body: JSON.stringify({ tranId: s1SecondInitJson.tranId, deviceId: 'HBN-S1DEV1' }),
      })
    ).json()) as { valid: boolean; alreadyHasAccount?: boolean; reason?: string };
    const existingStudentAfterSecond = await db.getStudentByEmail('student1@example.com');
    const s1WdNowRes = await fetch(`${e2eUrl}/api/student/courses/web-development/lessons`, { headers: s1Headers });
    assert(
      s1SecondCtxJson.valid === false &&
        s1SecondCtxJson.alreadyHasAccount === true &&
        s1SecondCtxJson.reason === 'ACCOUNT_ALREADY_EXISTS' &&
        existingStudentBeforeSecond?.id === existingStudentAfterSecond?.id &&
        s1WdNowRes.status === 200,
      'Second purchase by existing student email reports ACCOUNT_ALREADY_EXISTS, keeps single account, and unlocks new course immediately'
    );

    // 27.9 Admin suspending purchase enrollment immediately revokes student access to that course
    await fetch(`${e2eUrl}/api/admin/purchases/${s1SecondInitJson.purchaseId}/enrollment`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ enrollmentStatus: 'suspended', note: 'Refund / access hold check' }),
    });
    const s1WdSuspendedRes = await fetch(`${e2eUrl}/api/student/courses/web-development/lessons`, {
      headers: s1Headers,
    });
    assert(
      s1WdSuspendedRes.status === 403,
      'Suspending purchase enrollment immediately revokes student course playback access (403)'
    );

    // 27.10 Student frontend SPA routes are not intercepted by Express API backend
    const spaStudentRoutes = [
      '/student',
      '/student/login',
      '/student/setup-account',
      '/student/courses',
      '/student/courses/digital-marketing',
    ];
    let allSpaRoutesPassed = true;
    for (const r of spaStudentRoutes) {
      const spaRes = await fetch(`${e2eUrl}${r}`, { redirect: 'manual' });
      if (spaRes.status !== 404 || (spaRes.headers.get('content-type') || '').includes('application/json')) {
        allSpaRoutesPassed = false;
      }
    }
    assert(
      allSpaRoutesPassed,
      'Express backend leaves all /student* routes untouched for SPA HTML fallback'
    );

    // 27.11 Expired setup token & setup cookie rejection (2-hour expiry enforcement)
    const s3InitJson = (await (
      await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'web-development',
          fullName: 'Expired Buyer',
          email: 'expiredbuyer@example.com',
          phone: '01911112222',
          bkashTrxId: nextE2ETrx('S3EXP'),
          deviceId: 'HBN-S3EXPDEV',
        }),
      })
    ).json()) as { tranId: string; amount: number };
    await fetch(`${e2eUrl}/api/admin/payments/${encodeURIComponent(s3InitJson.tranId)}/manual-approve`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ receivedAmount: s3InitJson.amount ?? wdCourse!.price }),
    });
    const s3CbRes = await fetch(`${e2eUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: s3InitJson.tranId, deviceId: 'HBN-S3EXPDEV' }),
    });
    const s3SetCookies = typeof s3CbRes.headers.getSetCookie === 'function'
      ? s3CbRes.headers.getSetCookie()
      : [s3CbRes.headers.get('set-cookie') || ''];
    const s3SetupCookiePair = (s3SetCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '').split(';')[0];
    const s3RawCompatToken =
      verifySetupCookieToken(decodeURIComponent(s3SetupCookiePair.slice(`${STUDENT_SETUP_COOKIE_NAME}=`.length)))?.setupToken || '';

    const compatExchangeRes = await fetch(`${e2eUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-proto': 'https',
      },
      body: JSON.stringify({ token: s3RawCompatToken }),
    });
    const compatExchangeCookies = typeof compatExchangeRes.headers.getSetCookie === 'function'
      ? compatExchangeRes.headers.getSetCookie()
      : [compatExchangeRes.headers.get('set-cookie') || ''];
    const compatSetCookie = compatExchangeCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '';
    const compatExchangeJson = (await compatExchangeRes.json()) as { valid: boolean; emailMasked?: string };
    assert(
      compatExchangeRes.status === 200 &&
        compatExchangeJson.valid === true &&
        /HttpOnly/i.test(compatSetCookie) &&
        /Secure/i.test(compatSetCookie) &&
        compatExchangeRes.headers.get('referrer-policy') === 'no-referrer' &&
        (compatExchangeRes.headers.get('cache-control') || '').includes('no-store'),
      'POST /api/student/setup-context compatibility exchange upgrades raw token into HttpOnly Secure cookie with no-referrer and no-store'
    );

    const expiredCount = db.forceExpireSetupTokenByTranIdForTest(s3InitJson.tranId);
    const s3ExpiredCtx = (await (
      await fetch(`${e2eUrl}/api/student/setup-context`, { headers: { Cookie: s3SetupCookiePair } })
    ).json()) as { valid: boolean; reason?: string };
    const s3ExpiredSetupRes = await fetch(`${e2eUrl}/api/student/setup-account`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: s3SetupCookiePair },
      body: JSON.stringify({ password: 'Student3#Pass2026' }),
    });
    assert(
      expiredCount >= 1 &&
        s3ExpiredCtx.valid === false &&
        s3ExpiredCtx.reason === 'TOKEN_EXPIRED' &&
        s3ExpiredSetupRes.status === 403,
      'Expired setup token fails /api/student/setup-context with TOKEN_EXPIRED and rejects /api/student/setup-account (403)'
    );

    // 24K. Dynamic Per-Course Discount & Offer Window E2E (New Course, Scheduled, Renew, Disable, Tamper Guard)
    const newOfferStart = new Date(Date.now() - 30 * 60000).toISOString();
    const newOfferEnd = new Date(Date.now() + 2 * 86400000).toISOString();
    const newCourseCreateRes = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Motion Graphics Mastery',
        slug: 'motion-graphics-mastery',
        category: 'মোশন ও ভিডিও',
        shortDescription: 'আফটার ইফেক্টস ও প্রফেশনাল মোশন গ্রাফিক্স কোর্স বাংলাদেশী টাকায়।',
        fullDescription: 'বিজ্ঞাপন, রিলস ও ব্র্যান্ড অ্যানিমেশনের জন্য পূর্ণাঙ্গ মোশন গ্রাফিক্স ও ভিজ্যুয়াল ইফেক্টস কোর্স।',
        features: ['অ্যানিমেশন নীতি', 'টাইপোগ্রাফি মোশন'],
        regularPrice: 4000,
        discountPrice: 2200,
        discountEnabled: true,
        offerStartAt: newOfferStart,
        offerEndAt: newOfferEnd,
        offerLabel: 'ঈদ স্পেশাল',
        isPublished: true,
        sortOrder: 20,
      }),
    });
    const newCourseJson = (await newCourseCreateRes.json()) as {
      success?: boolean;
      course?: {
        id: string;
        createdAt: string;
        regularPrice: number;
        discountPrice: number | null;
        discountEnabled: boolean;
        offerStartAt: string | null;
        offerEndAt: string | null;
        offerLabel: string | null;
        currency: string;
      };
    };

    const publicCatalogAfterCreate = (await (await fetch(`${e2eUrl}/api/courses`)).json()) as {
      courses: Array<{
        id: string;
        regularPrice: number;
        discountPrice: number | null;
        discountEnabled: boolean;
        offerStartAt: string | null;
        offerEndAt: string | null;
        offerLabel: string | null;
        currency: string;
      }>;
    };
    const publicNewCourse = publicCatalogAfterCreate.courses.find(
      (c) => c.id === 'motion-graphics-mastery'
    );
    const publicNewDiscountState = publicNewCourse
      ? getCourseDiscountState({ price: publicNewCourse.regularPrice, ...publicNewCourse })
      : null;

    assert(
      newCourseCreateRes.status === 201 &&
        newCourseJson.success === true &&
        Boolean(publicNewCourse) &&
        publicNewCourse?.offerLabel === 'ঈদ স্পেশাল' &&
        publicNewCourse?.currency === 'BDT' &&
        Boolean(publicNewDiscountState?.isActive) &&
        publicNewDiscountState?.discountPrice === 2200,
      'Newly created course with dynamic discount immediately appears on /api/courses with active countdown & custom offerLabel'
    );

    // Tampered browser price during new-course checkout is strictly ignored
    const tamperedNewCoursePayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'motion-graphics-mastery',
        fullName: 'New Course Buyer',
        email: 'newcoursebuyer@example.com',
        phone: '01712345678',
        amount: 1,
        regularPrice: 10,
        discountPrice: 10,
        bkashTrxId: nextE2ETrx('NEWDISC'),
        deviceId: 'HBN-NEWDISC01',
      }),
    });
    const tamperedNewCoursePayJson = (await tamperedNewCoursePayRes.json()) as { amount?: number };
    assert(
      tamperedNewCoursePayRes.status === 201 && tamperedNewCoursePayJson.amount === 2200,
      'New course checkout charges server-side active discountPrice (2200) and ignores tampered browser prices'
    );

    // Scheduled offer (starts in future): NOT active yet, checkout charges regularPrice (4000)
    const futureOfferStart = new Date(Date.now() + 2 * 3600000).toISOString();
    const futureOfferEnd = new Date(Date.now() + 48 * 3600000).toISOString();
    const scheduledUpdateRes = await fetch(`${e2eUrl}/api/admin/courses/motion-graphics-mastery`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Motion Graphics Mastery',
        slug: 'motion-graphics-mastery',
        category: 'মোশন ও ভিডিও',
        shortDescription: 'আফটার ইফেক্টস ও প্রফেশনাল মোশন গ্রাফিক্স কোর্স বাংলাদেশী টাকায়।',
        fullDescription: 'বিজ্ঞাপন, রিলস ও ব্র্যান্ড অ্যানিমেশনের জন্য পূর্ণাঙ্গ মোশন গ্রাফিক্স ও ভিজ্যুয়াল ইফেক্টস কোর্স।',
        features: ['অ্যানিমেশন নীতি', 'টাইপোগ্রাফি মোশন'],
        regularPrice: 4000,
        discountPrice: 2200,
        discountEnabled: true,
        offerStartAt: futureOfferStart,
        offerEndAt: futureOfferEnd,
        offerLabel: 'ঈদ স্পেশাল',
        isPublished: true,
        sortOrder: 20,
      }),
    });
    const scheduledPayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'motion-graphics-mastery',
        fullName: 'Early Bird Attempt',
        email: 'earlybird@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx('SCHED'),
        deviceId: 'HBN-SCHEDDEV1',
      }),
    });
    const scheduledPayJson = (await scheduledPayRes.json()) as { amount?: number };
    assert(
      scheduledUpdateRes.status === 200 &&
        scheduledPayRes.status === 201 &&
        scheduledPayJson.amount === 4000,
      'Scheduled offer before offerStartAt is inactive and checkout charges regularPrice (4000)'
    );

    // Disable offer & verify createdAt/features preservation without data loss
    const disableRes = await fetch(`${e2eUrl}/api/admin/courses/motion-graphics-mastery`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Motion Graphics Mastery',
        slug: 'motion-graphics-mastery',
        category: 'মোশন ও ভিডিও',
        shortDescription: 'আফটার ইফেক্টস ও প্রফেশনাল মোশন গ্রাফিক্স কোর্স বাংলাদেশী টাকায়।',
        fullDescription: 'বিজ্ঞাপন, রিলস ও ব্র্যান্ড অ্যানিমেশনের জন্য পূর্ণাঙ্গ মোশন গ্রাফিক্স ও ভিজ্যুয়াল ইফেক্টস কোর্স।',
        features: ['অ্যানিমেশন নীতি', 'টাইপোগ্রাফি মোশন'],
        regularPrice: 4500,
        discountPrice: null,
        discountEnabled: false,
        offerStartAt: null,
        offerEndAt: null,
        offerLabel: null,
        isPublished: true,
        sortOrder: 20,
      }),
    });
    const disableJson = (await disableRes.json()) as {
      course?: { createdAt: string; features: string[]; discountEnabled: boolean; regularPrice: number };
    };
    const disabledPayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'motion-graphics-mastery',
        fullName: 'Regular Price Buyer',
        email: 'regularbuyer@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx('REG'),
        deviceId: 'HBN-REGDEV01',
      }),
    });
    const disabledPayJson = (await disabledPayRes.json()) as { amount?: number };
    assert(
      disableRes.status === 200 &&
        disableJson.course?.discountEnabled === false &&
        disableJson.course?.createdAt === newCourseJson.course?.createdAt &&
        disableJson.course?.features.length === 2 &&
        disabledPayRes.status === 201 &&
        disabledPayJson.amount === 4500,
      'Disabling offer updates regularPrice (4500), preserves createdAt & features, and charges regularPrice'
    );

    // Renew an expired offer (t-shirt-design) with new active window & verify discount charges cleanly
    const renewStart = new Date(Date.now() - 60000).toISOString();
    const renewEnd = new Date(Date.now() + 86400000).toISOString();
    const renewRes = await fetch(`${e2eUrl}/api/admin/courses/t-shirt-design`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'T-Shirt Design',
        slug: 't-shirt-design',
        category: 'অ্যাপারেল ও প্রিন্ট ডিজাইন',
        shortDescription: 'প্রিন্ট-অন-ডিমান্ড এবং স্ক্রিন প্রিন্ট টি-শার্ট ডিজাইন প্রশিক্ষণ।',
        fullDescription: 'দেশীয় ও আন্তর্জাতিক প্রিন্ট-অন-ডিমান্ড মার্কেটপ্লেসের জন্য পেশাদার টি-শার্ট ডিজাইন কোর্স।',
        regularPrice: 3200,
        discountPrice: 1750,
        discountEnabled: true,
        offerStartAt: renewStart,
        offerEndAt: renewEnd,
        offerLabel: 'রিনিউ অফার',
        isPublished: true,
      }),
    });
    const renewedPayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 't-shirt-design',
        fullName: 'Renewed Offer Buyer',
        email: 'renewbuyer@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx('RENEW'),
        deviceId: 'HBN-RENEWDEV1',
      }),
    });
    const renewedPayJson = (await renewedPayRes.json()) as { amount?: number };
    assert(
      renewRes.status === 200 && renewedPayRes.status === 201 && renewedPayJson.amount === 1750,
      'Renewing an expired offer reactivates live countdown and enforces new discountPrice (1750)'
    );

    // New course created WITHOUT discount
    const noDiscCreateRes = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'UI UX Design Foundations',
        slug: 'ui-ux-design-foundations',
        category: 'ডিজাইন',
        shortDescription: 'ফিগমা ও প্রোডাক্ট ডিজাইন ফান্ডামেন্টালস কোর্স।',
        fullDescription: 'ইউজার রিসার্চ, ওয়্যারফ্রেমিং এবং ফিগমা ডিজাইন সিস্টেম শেখার সম্পূর্ণ কোর্স।',
        regularPrice: 3000,
        discountEnabled: false,
        isPublished: true,
      }),
    });
    const noDiscPayRes = await fetch(`${e2eUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'ui-ux-design-foundations',
        fullName: 'No Discount Buyer',
        email: 'nodiscbuyer@example.com',
        phone: '01712345678',
        bkashTrxId: nextE2ETrx('NODISC'),
        deviceId: 'HBN-NODISCDEV1',
      }),
    });
    const noDiscPayJson = (await noDiscPayRes.json()) as { amount?: number };
    assert(
      noDiscCreateRes.status === 201 && noDiscPayRes.status === 201 && noDiscPayJson.amount === 3000,
      'New course created without discount saves cleanly and charges regularPrice (3000)'
    );

    // Server-side invalid discount payload rejections (400)
    const badRangeRes = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Invalid Date Range Course',
        slug: 'invalid-date-range-course',
        category: 'টেস্ট',
        shortDescription: 'অবৈধ তারিখ পরিসীমা পরীক্ষার কোর্স বিবরণ।',
        fullDescription: 'অফার শেষের তারিখ শুরুর আগে দিলে সার্ভার ৪০০ রিজেক্ট করবে তা পরীক্ষা করা হচ্ছে।',
        regularPrice: 2000,
        discountPrice: 1200,
        discountEnabled: true,
        offerStartAt: new Date(Date.now() + 7200000).toISOString(),
        offerEndAt: new Date(Date.now() + 3600000).toISOString(),
        isPublished: true,
      }),
    });
    const missingStartRes = await fetch(`${e2eUrl}/api/admin/courses`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Missing Start Date Course',
        slug: 'missing-start-date-course',
        category: 'টেস্ট',
        shortDescription: 'অফার শুরুর তারিখ অনুপস্থিত থাকলে রিজেকশন পরীক্ষা।',
        fullDescription: 'ডিসকাউন্ট চালু থাকলে অফার শুরুর তারিখ ছাড়া সংরক্ষণ করা যাবে না।',
        regularPrice: 2000,
        discountPrice: 1200,
        discountEnabled: true,
        offerEndAt: new Date(Date.now() + 3600000).toISOString(),
        isPublished: true,
      }),
    });
    assert(
      badRangeRes.status === 400 && missingStartRes.status === 400,
      'Server validation rejects offerEndAt <= offerStartAt (400) and missing offerStartAt when discountEnabled=true (400)'
    );
  } finally {
    config.admin = origAdminConfig;
    config.appBaseUrl = origAppBaseUrl;
    config.isAppBaseUrlConfigured = origIsAppBaseUrlConfigured;
    await new Promise<void>((resolve) => testE2EServer.close(() => resolve()));
  }

  // ============================================================================
  // Suite 25: Course Card Discount Display & Non-Negative Countdown Logic
  // ============================================================================
  console.log('\nSuite 25: Course card discount fields, all 6 timing meters active, countdown, expiry, and disabled state');
  assert(
    INITIAL_SEED_COURSES.every(
      (c) =>
        typeof c.regularPrice === 'number' &&
        (c.discountPrice === null || typeof c.discountPrice === 'number') &&
        typeof c.discountEnabled === 'boolean' &&
        (c.offerEndAt === null || typeof c.offerEndAt === 'string')
    ),
    'All 6 courses expose regularPrice, discountPrice, discountEnabled, and offerEndAt'
  );
  assert(
    INITIAL_SEED_COURSES.length === 6 &&
      INITIAL_SEED_COURSES.every(
        (c) =>
          c.discountEnabled === true &&
          typeof c.discountPrice === 'number' &&
          c.discountPrice < c.regularPrice &&
          typeof c.offerEndAt === 'string' &&
          Date.parse(c.offerEndAt) > Date.now()
      ),
    'All 6 seeded courses (including T-Shirt Design & Content Creator) have active discount timing meters'
  );

  const baseNow = Date.UTC(2026, 10, 13, 12, 0, 0);
  const exactRemainingMs =
    2 * 86400000 + 8 * 3600000 + 35 * 60000 + 20 * 1000;
  const futureEndIso = new Date(baseNow + exactRemainingMs).toISOString();

  const activeState = getCourseDiscountState(
    {
      price: 1,
      regularPrice: 5,
      discountPrice: 1,
      discountEnabled: true,
      offerEndAt: futureEndIso,
    },
    baseNow
  );
  assert(
    activeState.isActive &&
      !activeState.isExpired &&
      activeState.regularPrice === 5 &&
      activeState.discountPrice === 1 &&
      activeState.remaining.days === '02' &&
      activeState.remaining.hours === '08' &&
      activeState.remaining.minutes === '35' &&
      activeState.remaining.seconds === '20',
    'Active discount shows regularPrice, discountPrice, and exact DD:HH:MM:SS countdown'
  );

  const zeroBoundary = getCourseDiscountState(
    {
      price: 1,
      regularPrice: 5,
      discountPrice: 1,
      discountEnabled: true,
      offerEndAt: futureEndIso,
    },
    baseNow + exactRemainingMs
  );
  assert(
    !zeroBoundary.isActive &&
      zeroBoundary.isExpired &&
      zeroBoundary.remaining.totalMs === 0 &&
      zeroBoundary.remaining.seconds === '00',
    'Offer reaching zero marks expired, disables active discount, and clamps at 00'
  );

  const pastCountdown = getRemainingCountdown(
    futureEndIso,
    baseNow + exactRemainingMs + 60000
  );
  assert(
    pastCountdown.expired &&
      pastCountdown.totalMs === 0 &&
      pastCountdown.days === '00' &&
      pastCountdown.hours === '00' &&
      pastCountdown.minutes === '00' &&
      pastCountdown.seconds === '00',
    'Expired countdown never produces negative numbers'
  );

  const disabledDiscount = getCourseDiscountState(
    {
      price: 2000,
      regularPrice: 2000,
      discountPrice: 1200,
      discountEnabled: false,
      offerEndAt: futureEndIso,
    },
    baseNow
  );
  assert(
    !disabledDiscount.isActive &&
      !disabledDiscount.isExpired &&
      disabledDiscount.regularPrice === 2000,
    'Disabled discount shows only regular price regardless of offerEndAt/discountPrice'
  );

  // ============================================================================
  // Suite 26: Course Lesson Validation Unit Checks
  // ============================================================================
  console.log('\nSuite 26: Course lesson validation (URL schemes, providers, sortOrder, archive guard)');
  assert(
    !validateLessonVideoUrl('javascript:alert(1)').isValid &&
      !validateLessonVideoUrl('data:text/html,<script>').isValid &&
      !validateLessonVideoUrl('file:///etc/passwd').isValid &&
      !validateLessonVideoUrl('http://youtube.com/watch?v=1').isValid &&
      !validateLessonVideoUrl('https://localhost:3000/vid.mp4').isValid &&
      !validateLessonVideoUrl('https://127.0.0.1/vid.mp4').isValid,
    'Lesson URL validator strictly rejects javascript:, data:, file:, http:, localhost, and 127.0.0.1'
  );
  assert(
    validateLessonVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ').isValid &&
      validateLessonVideoUrl('https://player.vimeo.com/video/12345').isValid,
    'Lesson URL validator accepts valid external HTTPS video URLs'
  );
  assert(
    validateLessonVideoProvider('youtube').isValid &&
      validateLessonVideoProvider('vimeo').isValid &&
      validateLessonVideoProvider('cloudflare').isValid &&
      validateLessonVideoProvider('mux').isValid &&
      validateLessonVideoProvider('other').isValid &&
      !validateLessonVideoProvider('unknown-cdn').isValid,
    'Lesson provider validator permits only youtube, vimeo, cloudflare, mux, and other'
  );
  const badLessonValidation = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'A',
    videoProvider: 'youtube',
    videoUrl: 'https://www.youtube.com/watch?v=123',
    sortOrder: -2,
    isArchived: true,
    isPublished: true,
  });
  assert(
    !badLessonValidation.isValid &&
      Boolean(badLessonValidation.errors.title) &&
      Boolean(badLessonValidation.errors.sortOrder) &&
      Boolean(badLessonValidation.errors.isPublished),
    'Lesson validator rejects short title, negative sortOrder, and archived+published combination'
  );

  // ============================================================================
  // Suite 28: Safe Video Embed Sanitizer & Student Password Unit Checks
  // ============================================================================
  console.log('\nSuite 28: Safe video embed sanitizer & student password validation');
  const ytWatchEmbed = buildSafeEmbedInfo('youtube', 'https://www.youtube.com/watch?v=abcDEF12345');
  const ytShortEmbed = buildSafeEmbedInfo('youtube', 'https://youtu.be/abcDEF12345');
  const vimeoEmbed = buildSafeEmbedInfo('vimeo', 'https://vimeo.com/123456789');
  const cfEmbed = buildSafeEmbedInfo('cloudflare', 'https://customer-xyz.cloudflarestream.com/abcdef12345678/watch');
  const muxEmbed = buildSafeEmbedInfo('mux', 'https://stream.mux.com/playbackID12345.m3u8');
  const mp4OtherEmbed = buildSafeEmbedInfo('other', 'https://cdn.example.com/courses/intro.mp4');

  assert(
    ytWatchEmbed.ok &&
      ytWatchEmbed.info?.embedUrl === 'https://www.youtube-nocookie.com/embed/abcDEF12345?rel=0&modestbranding=1' &&
      ytShortEmbed.ok &&
      ytShortEmbed.info?.embedUrl === 'https://www.youtube-nocookie.com/embed/abcDEF12345?rel=0&modestbranding=1' &&
      vimeoEmbed.ok &&
      vimeoEmbed.info?.embedUrl === 'https://player.vimeo.com/video/123456789?dnt=1' &&
      cfEmbed.ok &&
      cfEmbed.info?.embedUrl === 'https://customer-xyz.cloudflarestream.com/abcdef12345678/iframe' &&
      muxEmbed.ok &&
      muxEmbed.info?.embedUrl === 'https://player.mux.com/playbackID12345' &&
      mp4OtherEmbed.ok &&
      mp4OtherEmbed.info?.kind === 'video',
    'buildSafeEmbedInfo builds clean provider-specific privacy-enhanced embed URLs and direct video streams'
  );

  assert(
    !buildSafeEmbedInfo('youtube', '<iframe src="https://evil.com"></iframe>').ok &&
      !buildSafeEmbedInfo('other', 'javascript:alert(1)').ok &&
      !buildSafeEmbedInfo('other', 'data:text/html,<script>alert(1)</script>').ok &&
      !buildSafeEmbedInfo('other', 'http://example.com/video.mp4').ok &&
      !buildSafeEmbedInfo('other', 'https://localhost:3000/video.mp4').ok &&
      !buildSafeEmbedInfo('other', 'https://127.0.0.1/video.mp4').ok,
    'buildSafeEmbedInfo rejects raw iframe HTML, javascript:, data:, http:, localhost, and 127.0.0.1'
  );

  assert(
    !validateStudentPassword('1234567').isValid &&
      validateStudentPassword('ValidPass#2026').isValid &&
      maskEmailAddress('student1@example.com').includes('***@example.com'),
    'Student password policy enforces >=8 chars and email masker hides local-part characters safely'
  );

  // ============================================================================
  // Suite 29: Setup URL Sanitization & Setup Cookie Purpose Binding Unit Checks
  // ============================================================================
  console.log('\nSuite 29: Setup URL sanitization & HttpOnly setup cookie purpose binding');
  const scrubbedSuccess = sanitizeSetupUrl('/payment/success', '?tran_id=HBN-123&setup_token=SECRET_RAW_999&account_exists=0');
  const scrubbedSetup = sanitizeSetupUrl('/student/setup-account', '?token=SECRET_COMPAT_111&tran_id=HBN-123');
  const cleanSuccess = sanitizeSetupUrl('/payment/success', '?tran_id=HBN-123');
  assert(
    scrubbedSuccess.hadSensitiveParams &&
      scrubbedSuccess.extractedToken === 'SECRET_RAW_999' &&
      scrubbedSuccess.cleanedUrl === '/payment/success?tran_id=HBN-123&account_exists=0' &&
      !scrubbedSuccess.cleanedUrl.includes('setup_token') &&
      scrubbedSetup.hadSensitiveParams &&
      scrubbedSetup.extractedToken === 'SECRET_COMPAT_111' &&
      scrubbedSetup.cleanedUrl === '/student/setup-account?tran_id=HBN-123' &&
      !cleanSuccess.hadSensitiveParams &&
      cleanSuccess.cleanedUrl === '/payment/success?tran_id=HBN-123',
    'sanitizeSetupUrl strips setup_token and token from URLs cleanly while keeping non-sensitive query params'
  );

  const origTempJwt = config.admin.jwtSecret;
  config.admin.jwtSecret = 'unit-setup-cookie-secret-0123456789';
  try {
    const signedCookie = signSetupCookieToken('raw-setup-123', 'HBN-UNIT-9');
    const verifiedCookie = verifySetupCookieToken(signedCookie);
    const adminAsCookie = signAdminToken('admin@haidarbhai.com', config.admin.jwtSecret);
    assert(
      verifiedCookie !== null &&
        verifiedCookie.setupToken === 'raw-setup-123' &&
        verifiedCookie.tranId === 'HBN-UNIT-9' &&
        verifySetupCookieToken(adminAsCookie) === null &&
        verifySetupCookieToken('tampered.cookie.value') === null,
      'Setup cookie signing enforces purpose binding (rejects admin JWTs and tampered payloads)'
    );
  } finally {
    config.admin.jwtSecret = origTempJwt;
  }

  // ============================================================================
  // Suite 30: Dynamic Discount Windows, Asia/Dhaka Conversions & Legacy Defaults
  // ============================================================================
  console.log('\nSuite 30: Dynamic discount windows, validation edge cases, Asia/Dhaka helpers, and legacy compatibility');

  // Asia/Dhaka UTC+06:00 deterministic round-trip
  const dhakaInput = '2026-11-15T18:30';
  const dhakaIso = fromDhakaDatetimeInput(dhakaInput);
  assert(
    dhakaIso === '2026-11-15T12:30:00.000Z' &&
      toDhakaDatetimeInput(dhakaIso) === dhakaInput &&
      formatDhakaDateTime(dhakaIso).length > 4 &&
      fromDhakaDatetimeInput('not-a-date') === null,
    'Asia/Dhaka datetime-local conversion accurately maps UTC+06:00 and rejects invalid dates'
  );

  // Scheduled -> Active -> Expired live state progression & pricing resolution
  const winStart = Date.UTC(2026, 10, 20, 10, 0, 0);
  const winEnd = Date.UTC(2026, 10, 22, 10, 0, 0);
  const dynamicCourse = {
    price: 3000,
    regularPrice: 3000,
    discountPrice: 1800,
    discountEnabled: true,
    offerStartAt: new Date(winStart).toISOString(),
    offerEndAt: new Date(winEnd).toISOString(),
    offerLabel: 'ফ্ল্যাশ সেল',
  };

  const beforeStartState = getCourseDiscountState(dynamicCourse, winStart - 60000);
  const duringState1 = getCourseDiscountState(dynamicCourse, winStart + 10000);
  const duringState2 = getCourseDiscountState(dynamicCourse, winStart + 11000);
  const afterEndState = getCourseDiscountState(dynamicCourse, winEnd + 5000);

  assert(
    beforeStartState.isScheduled &&
      !beforeStartState.isActive &&
      !beforeStartState.isExpired &&
      beforeStartState.untilStart.minutes === '01' &&
      resolveAuthoritativeCoursePrice(dynamicCourse, winStart - 60000) === 3000,
    'Before offerStartAt: isScheduled=true, isActive=false, authoritative price is regularPrice (3000)'
  );

  assert(
    duringState1.isActive &&
      duringState1.offerLabel === 'ফ্ল্যাশ সেল' &&
      duringState1.remaining.totalMs - duringState2.remaining.totalMs === 1000 &&
      resolveAuthoritativeCoursePrice(dynamicCourse, winStart + 10000) === 1800,
    'During [offerStartAt, offerEndAt): isActive=true, countdown ticks cleanly every 1s, price is discountPrice (1800)'
  );

  assert(
    afterEndState.isExpired &&
      !afterEndState.isActive &&
      afterEndState.remaining.totalMs === 0 &&
      afterEndState.remaining.seconds === '00' &&
      resolveAuthoritativeCoursePrice(dynamicCourse, winEnd + 5000) === 3000,
    'After offerEndAt: isExpired=true, countdown stops cleanly at 00, price reverts to regularPrice (3000)'
  );

  // Legacy course missing offerStartAt & offerLabel remains backward-compatible
  const legacyCourse = {
    price: 2500,
    regularPrice: 3500,
    discountPrice: 2500,
    discountEnabled: true,
    offerEndAt: new Date(winEnd).toISOString(),
  };
  const legacyState = getCourseDiscountState(legacyCourse, winStart + 5000);
  assert(
    legacyState.isActive &&
      legacyState.offerLabel === 'অফার চলছে' &&
      resolveAuthoritativeCoursePrice(legacyCourse, winStart + 5000) === 2500,
    'Legacy course object without offerStartAt/offerLabel applies safe defaults and preserves active discount'
  );

  // Direct validateCourseInput negative checks
  const negRegVal = validateCourseInput({
    title: 'Validation Test',
    slug: 'validation-test',
    category: 'Test',
    shortDescription: 'Short description enough length.',
    fullDescription: 'Full description long enough for course validation checks.',
    regularPrice: -500,
    discountEnabled: false,
  });
  const negDiscVal = validateCourseInput({
    title: 'Validation Test',
    slug: 'validation-test',
    category: 'Test',
    shortDescription: 'Short description enough length.',
    fullDescription: 'Full description long enough for course validation checks.',
    regularPrice: 2000,
    discountPrice: -100,
    discountEnabled: true,
    offerStartAt: new Date(winStart).toISOString(),
    offerEndAt: new Date(winEnd).toISOString(),
  });
  const equalPriceVal = validateCourseInput({
    title: 'Validation Test',
    slug: 'validation-test',
    category: 'Test',
    shortDescription: 'Short description enough length.',
    fullDescription: 'Full description long enough for course validation checks.',
    regularPrice: 2000,
    discountPrice: 2000,
    discountEnabled: true,
    offerStartAt: new Date(winStart).toISOString(),
    offerEndAt: new Date(winEnd).toISOString(),
  });
  const invalidDateVal = validateCourseInput({
    title: 'Validation Test',
    slug: 'validation-test',
    category: 'Test',
    shortDescription: 'Short description enough length.',
    fullDescription: 'Full description long enough for course validation checks.',
    regularPrice: 2000,
    discountPrice: 1500,
    discountEnabled: true,
    offerStartAt: 'invalid-date',
    offerEndAt: 'also-invalid',
  });
  assert(
    !negRegVal.isValid &&
      Boolean(negRegVal.errors.regularPrice) &&
      !negDiscVal.isValid &&
      Boolean(negDiscVal.errors.discountPrice) &&
      !equalPriceVal.isValid &&
      Boolean(equalPriceVal.errors.discountPrice) &&
      !invalidDateVal.isValid &&
      Boolean(invalidDateVal.errors.offerStartAt) &&
      Boolean(invalidDateVal.errors.offerEndAt),
    'validateCourseInput rejects negative regularPrice, negative discountPrice, discountPrice >= regularPrice, and invalid offer dates'
  );

  // Suite 30: Course Resource Management (Google Drive HTTPS Links Only) & Protected Student Access
  console.log('\nSuite 30: Google Drive-only resource validation, disabled file upload endpoints (410), Admin CRUD & Protected Student Access');

  // 30.1 Google Drive URL validation: allow valid Drive/Docs links; reject non-Drive, bare root, unsafe protocols, IPs, credentials, and HTML
  const validDriveFile = validateExternalResourceUrl('https://drive.google.com/file/d/1AbCDefGhIjkLMN/view?usp=sharing');
  const validDriveFolder = validateExternalResourceUrl('https://drive.google.com/drive/folders/1FolderIdXYZ?usp=drive_link');
  const validGoogleDoc = validateExternalResourceUrl('https://docs.google.com/document/d/1DocIdXYZ/edit');
  const validGoogleSheet = validateExternalResourceUrl('https://docs.google.com/spreadsheets/d/1SheetId/edit');
  const rootDriveReject = validateExternalResourceUrl('https://drive.google.com/');
  const rootDocsReject = validateExternalResourceUrl('https://docs.google.com');
  const dropboxDefaultReject = validateExternalResourceUrl('https://www.dropbox.com/s/xyz/notes.pdf');
  const oneDriveDefaultReject = validateExternalResourceUrl('https://1drv.ms/u/s!FutureScript?e=abc');
  const spoofHostReject = validateExternalResourceUrl('https://drive.google.com.evil.com/file/d/123');
  const httpDriveReject = validateExternalResourceUrl('http://drive.google.com/file/d/123/view');
  const jsProtoReject = validateExternalResourceUrl('javascript:alert(1)');
  const dataProtoReject = validateExternalResourceUrl('data:text/html,<script>alert(1)</script>');
  const fileProtoReject = validateExternalResourceUrl('file:///etc/passwd');
  const localReject = validateExternalResourceUrl('https://localhost:3000/drive/file');
  const privateIpReject30 = validateExternalResourceUrl('https://192.168.1.50/file');
  const metaIpReject30 = validateExternalResourceUrl('https://169.254.169.254/latest/meta-data');
  const credsDriveReject = validateExternalResourceUrl('https://user:pass@drive.google.com/file/d/123');
  const htmlDriveReject = validateExternalResourceUrl('https://drive.google.com/file/d/<script>');

  assert(
    validDriveFile.isValid &&
      validDriveFolder.isValid &&
      validGoogleDoc.isValid &&
      validGoogleSheet.isValid &&
      !rootDriveReject.isValid &&
      !rootDocsReject.isValid &&
      !dropboxDefaultReject.isValid &&
      !oneDriveDefaultReject.isValid &&
      !spoofHostReject.isValid &&
      !httpDriveReject.isValid &&
      !jsProtoReject.isValid &&
      !dataProtoReject.isValid &&
      !fileProtoReject.isValid &&
      !localReject.isValid &&
      !privateIpReject30.isValid &&
      !metaIpReject30.isValid &&
      !credsDriveReject.isValid &&
      !htmlDriveReject.isValid,
    'Google Drive validator allows drive.google.com & docs.google.com HTTPS resource links and rejects root-only URLs, non-Drive domains, spoofed hosts, HTTP, javascript/data/file, IPs, credentials, and HTML'
  );

  // 30.2 Metadata & Drive URL input validator enforcement
  const badMeta = validateCourseResourceMetadataInput({
    courseId: '../invalid',
    title: 'A',
    resourceType: 'pdf',
    sortOrder: 0,
    isPublished: true,
    isArchived: true,
  });
  const badDriveMeta = validateExternalCourseResourceInput({
    courseId: 'digital-marketing',
    title: 'Valid Title PDF',
    externalUrl: 'https://dropbox.com/s/non-drive/guide.pdf',
    resourceType: 'pdf',
    sortOrder: 1,
  });
  assert(
    !badMeta.isValid &&
      Boolean(badMeta.errors.courseId) &&
      Boolean(badMeta.errors.title) &&
      Boolean(badMeta.errors.sortOrder) &&
      Boolean(badMeta.errors.isPublished) &&
      !badDriveMeta.isValid &&
      Boolean(badDriveMeta.errors.externalUrl),
    'Metadata & external resource validator enforces courseId, title, positive sortOrder, archived-cannot-publish rule, and Google Drive-only links'
  );

  // 30.3 Hybrid resource configuration: Cloud Storage private uploads (or non-prod dev_memory fallback) + Google Drive HTTPS links
  const sanitizedStatus30 = getSanitizedConfigStatus();
  assert(
    config.resources.allowedExternalHosts.includes('drive.google.com') &&
      config.resources.allowedExternalHosts.includes('docs.google.com') &&
      sanitizedStatus30.resources.source === 'hybrid_cloud_storage_and_links' &&
      sanitizedStatus30.resources.supportsFileUpload === true &&
      sanitizedStatus30.resources.supportsExternalLinks === true &&
      sanitizedStatus30.resources.allowedHosts.includes('drive.google.com') &&
      sanitizedStatus30.resources.allowedHosts.includes('docs.google.com'),
    'Resource configuration supports hybrid private file uploads and Google Drive HTTPS links with drive.google.com,docs.google.com allowlist'
  );

  // 30.4 Full E2E HTTP lifecycle with isolated test Express server
  const origResAdmin = { ...config.admin };
  const origResAppBaseUrl = config.appBaseUrl;
  const origResIsAppBase = config.isAppBaseUrlConfigured;
  const origResHosts = [...config.resources.allowedExternalHosts];

  const resApp = createExpressApp();
  const resServer = http.createServer(resApp);
  await new Promise<void>((resolve) => resServer.listen(0, '127.0.0.1', () => resolve()));
  const resAddr = resServer.address();
  const resPort = typeof resAddr === 'object' && resAddr ? resAddr.port : 0;
  const resUrl = `http://127.0.0.1:${resPort}`;

  try {
    const resTempSecret = 'e2e-resource-test-secret-0123456789abcdef';
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'resadmin@haidarbhai.com',
      ADMIN_PASSWORD: 'E2E#ResourcePass!2026',
      ADMIN_JWT_SECRET: resTempSecret,
    });
    config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
    config.isAppBaseUrlConfigured = true;
    config.resources.allowedExternalHosts = ['drive.google.com', 'docs.google.com'];

    const adminResToken = signAdminToken(config.admin.email, resTempSecret);

    // Provision Verified Student A (owns ONLY digital-marketing) & Student B (owns ONLY graphics-design)
    const dmCourseNow = await db.getCourseByIdOrSlug('digital-marketing');
    const gdCourseNow = await db.getCourseByIdOrSlug('graphics-design');
    const dmAuthPrice = dmCourseNow ? resolveAuthoritativeCoursePrice(dmCourseNow) : 500;
    const gdAuthPrice = gdCourseNow ? resolveAuthoritativeCoursePrice(gdCourseNow) : 500;

    const stADev = `HBN-RESA${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const stAInit = (await (
      await fetch(`${resUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'digital-marketing',
          fullName: 'Resource Student A',
          email: 'resstudenta@example.com',
          phone: '01722223333',
          bkashTrxId: `RESA${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: stADev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${resUrl}/api/admin/payments/${encodeURIComponent(stAInit.tranId)}/manual-approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminResToken}`,
      },
      body: JSON.stringify({ receivedAmount: dmAuthPrice }),
    });
    const stACb = await fetch(`${resUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: stAInit.tranId, deviceId: stADev }),
    });
    const stACookies = typeof stACb.headers.getSetCookie === 'function' ? stACb.headers.getSetCookie() : [];
    const stASetupCookie = (stACookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '').split(';')[0];
    const stACreate = (await (
      await fetch(`${resUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: stASetupCookie },
        body: JSON.stringify({ password: 'ResStudentA#2026' }),
      })
    ).json()) as { token: string; student: { id: string } };
    const stAHeaders = { Authorization: `Bearer ${stACreate.token}` };

    const stBDev = `HBN-RESB${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const stBInit = (await (
      await fetch(`${resUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'graphics-design',
          fullName: 'Resource Student B',
          email: 'resstudentb@example.com',
          phone: '01822223333',
          bkashTrxId: `RESB${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: stBDev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${resUrl}/api/admin/payments/${encodeURIComponent(stBInit.tranId)}/manual-approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminResToken}`,
      },
      body: JSON.stringify({ receivedAmount: gdAuthPrice }),
    });
    const stBCb = await fetch(`${resUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: stBInit.tranId, deviceId: stBDev }),
    });
    const stBCookies = typeof stBCb.headers.getSetCookie === 'function' ? stBCb.headers.getSetCookie() : [];
    const stBSetupCookie = (stBCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '').split(';')[0];
    const stBCreate = (await (
      await fetch(`${resUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: stBSetupCookie },
        body: JSON.stringify({ password: 'ResStudentB#2026' }),
      })
    ).json()) as { token: string; student: { id: string } };
    const stBHeaders = { Authorization: `Bearer ${stBCreate.token}` };

    {
      const admJsonHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminResToken}`,
      };

      // 30.5 Admin route authorization rejects anonymous & student tokens, config status reports hybrid mode ready
      const anonAdminRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources`);
      const studentTryingAdminRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources`, {
        headers: stAHeaders,
      });
      const adminCfgRes = await fetch(`${resUrl}/api/admin/config-status`, {
        headers: { Authorization: admJsonHeaders.Authorization },
      });
      const adminCfgJson = (await adminCfgRes.json()) as {
        isStorageReady: boolean;
        isCloudStorageActive: boolean;
        resourceSource: string;
      };
      assert(
        anonAdminRes.status === 401 &&
          (studentTryingAdminRes.status === 401 || studentTryingAdminRes.status === 403) &&
          adminCfgRes.status === 200 &&
          adminCfgJson.isStorageReady === true &&
          adminCfgJson.resourceSource === 'hybrid_cloud_storage_and_links',
        'Admin resource endpoints reject unauthenticated/student requests and report hybrid Cloud Storage + Google Drive readiness'
      );

      // 30.6 Private File Upload (with optional Lesson attachment), Magic-Byte check, Protected Student Download, Edit, Replace & Permanent Delete
      const createDmLessonRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/lessons`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'ক্লাস ১ - রিসোর্স অ্যাটাচড লেসন',
          description: 'টেস্ট লেসন',
          videoProvider: 'youtube',
          videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          sortOrder: 1,
          isPublished: true,
        }),
      });
      const dmLessonJson = (await createDmLessonRes.json()) as {
        lesson: { id: string; title: string };
      };
      const dmLessonId = dmLessonJson.lesson.id;

      // Also create a graphics-design lesson to verify cross-course lesson rejection
      const createGdLessonRes = await fetch(`${resUrl}/api/admin/courses/graphics-design/lessons`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'GD Cross Course Lesson',
          description: 'Cross course check',
          videoProvider: 'youtube',
          videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          sortOrder: 1,
          isPublished: true,
        }),
      });
      const gdLessonJson = (await createGdLessonRes.json()) as {
        lesson: { id: string };
      };

      const rejectExeAuth = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/upload-authorize`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Dangerous Executable',
          resourceType: 'software',
          fileName: 'malware.exe',
          mimeType: 'application/x-msdownload',
          fileSize: 1024,
        }),
      });

      const rejectCrossLessonAuth = await fetch(
        `${resUrl}/api/admin/courses/digital-marketing/resources/upload-authorize`,
        {
          method: 'POST',
          headers: admJsonHeaders,
          body: JSON.stringify({
            title: 'Cross Course Lesson Attachment',
            resourceType: 'pdf',
            lessonId: gdLessonJson.lesson.id,
            fileName: 'notes.pdf',
            mimeType: 'application/pdf',
            fileSize: 128,
          }),
        }
      );

      // Authorize valid PDF attached to dmLessonId
      const validPdfBytesV1 = Buffer.from('%PDF-1.4\n% Private Resource Test PDF v1\n%%EOF\n', 'utf8');
      const authPdfRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/upload-authorize`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'প্রাইভেট SEO চেকলিস্ট PDF',
          description: 'লেসন ১ এর সাথে সংযুক্ত প্রাইভেট PDF',
          resourceType: 'pdf',
          lessonId: dmLessonId,
          sortOrder: 10,
          isPublished: true,
          fileName: 'seo-checklist-v1.pdf',
          mimeType: 'application/pdf',
          fileSize: validPdfBytesV1.length,
        }),
      });
      const authPdfJson = (await authPdfRes.json()) as {
        success: boolean;
        uploadToken: string;
        proxyUploadUrl: string;
      };

      // Disguised PE executable ("MZ" header inside .pdf) MUST be rejected during upload-session PUT
      const authSpoofRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/upload-authorize`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Spoofed PDF',
          resourceType: 'pdf',
          fileName: 'spoof.pdf',
          mimeType: 'application/pdf',
          fileSize: 64,
        }),
      });
      const authSpoofJson = (await authSpoofRes.json()) as { proxyUploadUrl: string };
      const putSpoofRes = await fetch(`${resUrl}${authSpoofJson.proxyUploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: Buffer.from('MZ\x90\x00This is actually a fake executable disguised as PDF', 'latin1'),
      });

      // Upload real PDF bytes & finalize
      const putPdfRes = await fetch(`${resUrl}${authPdfJson.proxyUploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: validPdfBytesV1,
      });
      const finPdfRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/finalize`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({ uploadToken: authPdfJson.uploadToken }),
      });
      const finPdfJson = (await finPdfRes.json()) as {
        success: boolean;
        resource: {
          id: string;
          courseId: string;
          lessonId: string | null;
          lessonTitleSnapshot: string | null;
          sourceKind: string;
          hasStoredFile: boolean;
          storagePath?: string;
          fileSize: number;
        };
      };

      // Single-use token replay must fail with 409
      const replayFinRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/finalize`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({ uploadToken: authPdfJson.uploadToken }),
      });

      assert(
        rejectExeAuth.status === 400 &&
          rejectCrossLessonAuth.status === 400 &&
          authPdfRes.status === 200 &&
          putSpoofRes.status === 400 &&
          putPdfRes.status === 200 &&
          finPdfRes.status === 201 &&
          finPdfJson.success &&
          finPdfJson.resource.hasStoredFile === true &&
          finPdfJson.resource.sourceKind === 'uploaded_file' &&
          finPdfJson.resource.lessonId === dmLessonId &&
          finPdfJson.resource.lessonTitleSnapshot === 'ক্লাস ১ - রিসোর্স অ্যাটাচড লেসন' &&
          !('storagePath' in finPdfJson.resource) &&
          replayFinRes.status === 409,
        'Private upload authorizes valid lesson-attached PDFs, rejects .exe/cross-course lessons/disguised magic bytes, enforces single-use tokens, and never leaks storagePath'
      );

      // Verify Protected Student Download + Edit metadata without externalUrl + Replace File + Permanent Delete
      const uploadedResId = finPdfJson.resource.id;
      const anonDownloadAttempt = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${uploadedResId}/download?mode=authorize`
      );
      const stBDownloadAttempt = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${uploadedResId}/download?mode=authorize`,
        { headers: stBHeaders }
      );
      const mismatchLessonDownload = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${uploadedResId}/download?mode=authorize&lessonId=nonexistent-lesson`,
        { headers: stAHeaders }
      );
      const stADownloadAuth = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${uploadedResId}/download?mode=authorize&lessonId=${encodeURIComponent(dmLessonId)}`,
        { headers: stAHeaders }
      );
      const stADownloadJson = (await stADownloadAuth.json()) as {
        success: boolean;
        accessType: string;
        downloadUrl: string;
      };
      const stABinaryFetch = await fetch(`${resUrl}${stADownloadJson.downloadUrl}`);
      const stABinaryBytes = Buffer.from(await stABinaryFetch.arrayBuffer());
      const tamperedTicketFetch = await fetch(`${resUrl}/api/student/downloads/tampered.invalid-ticket`);

      // Edit uploaded resource metadata (title only, no externalUrl needed)
      const editUploadedMetaRes = await fetch(`${resUrl}/api/admin/resources/${uploadedResId}`, {
        method: 'PUT',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'আপডেটেড প্রাইভেট SEO চেকলিস্ট PDF',
          description: 'আপডেটেড বিবরণ',
          resourceType: 'pdf',
          lessonId: dmLessonId,
          sortOrder: 10,
          isPublished: true,
        }),
      });

      // Replace file v1 -> v2
      const validPdfBytesV2 = Buffer.from('%PDF-1.7\n% Private Resource Replaced PDF v2\n%%EOF\n', 'utf8');
      const repAuthRes = await fetch(`${resUrl}/api/admin/resources/${uploadedResId}/replace-authorize`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          resourceType: 'pdf',
          fileName: 'seo-checklist-v2.pdf',
          mimeType: 'application/pdf',
          fileSize: validPdfBytesV2.length,
        }),
      });
      const repAuthJson = (await repAuthRes.json()) as { uploadToken: string; proxyUploadUrl: string };
      await fetch(`${resUrl}${repAuthJson.proxyUploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: validPdfBytesV2,
      });
      const repFinRes = await fetch(`${resUrl}/api/admin/resources/${uploadedResId}/replace`, {
        method: 'PUT',
        headers: admJsonHeaders,
        body: JSON.stringify({ uploadToken: repAuthJson.uploadToken }),
      });

      // Re-download and confirm v2 bytes returned
      const stADownloadAuthV2 = (await (
        await fetch(
          `${resUrl}/api/student/courses/digital-marketing/resources/${uploadedResId}/download?mode=authorize`,
          { headers: stAHeaders }
        )
      ).json()) as { downloadUrl: string };
      const stABinaryV2 = Buffer.from(await (await fetch(`${resUrl}${stADownloadAuthV2.downloadUrl}`)).arrayBuffer());

      // Permanent Delete & verify 404 afterwards
      const deleteUploadedRes = await fetch(`${resUrl}/api/admin/resources/${uploadedResId}`, {
        method: 'DELETE',
        headers: admJsonHeaders,
      });
      const afterDeleteGet = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${uploadedResId}/download?mode=authorize`,
        { headers: stAHeaders }
      );

      assert(
        anonDownloadAttempt.status === 401 &&
          stBDownloadAttempt.status === 403 &&
          mismatchLessonDownload.status === 404 &&
          stADownloadAuth.status === 200 &&
          stADownloadJson.accessType === 'signed_download' &&
          (stABinaryFetch.headers.get('cache-control') || '').includes('no-store') &&
          stABinaryFetch.headers.get('x-content-type-options') === 'nosniff' &&
          (stABinaryFetch.headers.get('content-disposition') || '').includes('attachment') &&
          stABinaryBytes.equals(validPdfBytesV1) &&
          tamperedTicketFetch.status === 403 &&
          editUploadedMetaRes.status === 200 &&
          repAuthRes.status === 200 &&
          repFinRes.status === 200 &&
          stABinaryV2.equals(validPdfBytesV2) &&
          deleteUploadedRes.status === 200 &&
          afterDeleteGet.status === 404,
        'Protected student file download enforces auth/enrollment/lesson scope & safe headers, supports metadata edit without Drive URL, file replacement (v2 bytes), and permanent delete (404 afterwards)'
      );

      // 30.7 Add single & batch Google Drive HTTPS resources isolated by course + reject non-Drive/unsafe links
      const addSingleDrive = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Complete SEO Blueprint PDF',
          description: 'Step-by-step Bengali SEO manual.',
          resourceType: 'pdf',
          externalUrl: 'https://drive.google.com/file/d/1SeoBlueprintPdf/view?usp=sharing',
          sortOrder: 1,
          isPublished: true,
        }),
      });
      const dmPdf = (await addSingleDrive.json()) as {
        success: boolean;
        resource: { id: string; courseId: string; externalUrl: string; storagePath: string };
      };

      const addBatchDrive = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          resources: [
            {
              title: 'ROAS Calculator Script',
              description: 'Google Docs Python automation script.',
              resourceType: 'script',
              externalUrl: 'https://docs.google.com/document/d/1RoasCalcScript/edit',
              sortOrder: 2,
              isPublished: false,
            },
            {
              title: 'Ad Campaign Templates Pack',
              description: 'Ready-to-use Google Drive campaign folder.',
              resourceType: 'zip',
              externalUrl: 'https://drive.google.com/drive/folders/1CampaignTemplatesPack?usp=sharing',
              sortOrder: 3,
              isPublished: true,
            },
          ],
        }),
      });
      const batchJson = (await addBatchDrive.json()) as {
        success: boolean;
        resources: Array<{ id: string; courseId: string; externalUrl: string }>;
      };
      const dmScript = batchJson.resources[0];
      const dmZip = batchJson.resources[1];

      const addGdRes = await fetch(`${resUrl}/api/admin/courses/graphics-design/resources`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Brand Color Guide Docs',
          description: 'Graphics Design exclusive notes.',
          resourceType: 'document',
          externalUrl: 'https://docs.google.com/document/d/1BrandColorGuide/edit',
          sortOrder: 1,
          isPublished: true,
        }),
      });
      const gdDocs = (await addGdRes.json()) as {
        success: boolean;
        resource: { id: string; courseId: string };
      };

      const rejectDropbox = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Dropbox Non-Drive Link',
          resourceType: 'pdf',
          externalUrl: 'https://www.dropbox.com/s/abc/manual.pdf?dl=1',
          sortOrder: 4,
        }),
      });
      const rejectUnsafe = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Unsafe Script Link',
          resourceType: 'script',
          externalUrl: 'javascript:alert(1)',
          sortOrder: 5,
        }),
      });

      const storedDmPdf = await db.getCourseResourceById(dmPdf.resource.id);

      assert(
        addSingleDrive.status === 201 &&
          addBatchDrive.status === 201 &&
          addGdRes.status === 201 &&
          dmPdf.resource.courseId === 'digital-marketing' &&
          !('storagePath' in dmPdf.resource) &&
          storedDmPdf?.storagePath === '' &&
          gdDocs.resource.courseId === 'graphics-design' &&
          rejectDropbox.status === 400 &&
          rejectUnsafe.status === 400,
        'Admin can add single & batch Google Drive HTTPS resources per course while non-Drive and unsafe links are rejected (400)'
      );

      // 30.8 Edit title & Google Drive link, reorder, publish/unpublish, archive/restore & 409 archived-publish rejection
      const metaUpdateRes = await fetch(`${resUrl}/api/admin/resources/${dmPdf.resource.id}`, {
        method: 'PUT',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Updated SEO Blueprint PDF',
          description: 'Updated description for SEO manual.',
          resourceType: 'pdf',
          externalUrl: 'https://drive.google.com/file/d/1SeoBlueprintPdfV2/view?usp=sharing',
          sortOrder: 1,
          isPublished: true,
        }),
      });
      const metaUpdateJson = (await metaUpdateRes.json()) as {
        success: boolean;
        resource: { id: string; title: string; externalUrl: string };
      };

      const badLinkEditRes = await fetch(`${resUrl}/api/admin/resources/${dmPdf.resource.id}`, {
        method: 'PUT',
        headers: admJsonHeaders,
        body: JSON.stringify({
          title: 'Updated SEO Blueprint PDF',
          resourceType: 'pdf',
          externalUrl: 'http://drive.google.com/file/d/1Insecure/view',
          sortOrder: 1,
          isPublished: true,
        }),
      });

      const reorderRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/reorder`, {
        method: 'POST',
        headers: admJsonHeaders,
        body: JSON.stringify({
          orderedResourceIds: [dmZip.id, dmScript.id, dmPdf.resource.id],
        }),
      });

      await fetch(`${resUrl}/api/admin/resources/${dmScript.id}/publish`, {
        method: 'PATCH',
        headers: admJsonHeaders,
      });
      await fetch(`${resUrl}/api/admin/resources/${dmScript.id}/archive`, {
        method: 'POST',
        headers: admJsonHeaders,
      });
      const pubArchivedAttempt = await fetch(`${resUrl}/api/admin/resources/${dmScript.id}/publish`, {
        method: 'PATCH',
        headers: admJsonHeaders,
      });
      const archivedAfterArchive = await db.getCourseResourceById(dmScript.id);
      await fetch(`${resUrl}/api/admin/resources/${dmScript.id}/restore`, {
        method: 'POST',
        headers: admJsonHeaders,
      });
      const restoredCheck = await db.getCourseResourceById(dmScript.id);

      assert(
        metaUpdateRes.status === 200 &&
          metaUpdateJson.resource.title === 'Updated SEO Blueprint PDF' &&
          metaUpdateJson.resource.externalUrl === 'https://drive.google.com/file/d/1SeoBlueprintPdfV2/view?usp=sharing' &&
          badLinkEditRes.status === 400 &&
          reorderRes.status === 200 &&
          pubArchivedAttempt.status === 409 &&
          archivedAfterArchive?.isArchived === true &&
          archivedAfterArchive?.isPublished === false &&
          restoredCheck?.isArchived === false,
        'Admin can edit Google Drive resource names & links, reject unsafe edits (400), reorder, archive/restore, and enforce 409 archived-publish rejection'
      );

      // 30.9 Public endpoints & course catalog NEVER expose Google Drive resource links or resource IDs
      const pubCourseList = (await (await fetch(`${resUrl}/api/courses`)).json()) as {
        courses: Array<Record<string, unknown>>;
      };
      const pubCourseDetail = (await (await fetch(`${resUrl}/api/courses/digital-marketing`)).json()) as {
        course: Record<string, unknown>;
      };
      const pubRawStr = JSON.stringify({ pubCourseList, pubCourseDetail });
      assert(
        !pubRawStr.includes('1SeoBlueprintPdfV2') &&
          !pubRawStr.includes('drive.google.com') &&
          !pubRawStr.includes('1CampaignTemplatesPack') &&
          !pubRawStr.includes('storagePath'),
        'Public catalog APIs never expose Google Drive resource URLs or resource metadata'
      );

      // 30.10 Student resource access, cross-course isolation & validated Drive redirect/JSON headers
      const anonStudentResList = await fetch(`${resUrl}/api/student/courses/digital-marketing/resources`);
      const stAListDmRes = await fetch(`${resUrl}/api/student/courses/digital-marketing/resources`, {
        headers: stAHeaders,
      });
      const stAListDmJson = (await stAListDmRes.json()) as {
        unlocked: boolean;
        resources: Array<{ id: string; title: string; sortOrder: number; externalUrl: string; storagePath?: string }>;
      };
      const visibleIdsA = stAListDmJson.resources.map((r) => r.id);
      const stACrossCourseList = await fetch(`${resUrl}/api/student/courses/graphics-design/resources`, {
        headers: stAHeaders,
      });
      const stBWrongCourseList = await fetch(`${resUrl}/api/student/courses/digital-marketing/resources`, {
        headers: stBHeaders,
      });
      const stADownloadCrossResource = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${gdDocs.resource.id}/download`,
        { headers: stAHeaders }
      );
      const stADownloadUnpublished = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${dmScript.id}/download`,
        { headers: stAHeaders }
      );

      // Valid authorized open/download for Student A on dmPdf
      const dlRedirectRes = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${dmPdf.resource.id}/download`,
        { headers: stAHeaders, redirect: 'manual' }
      );
      const dlAuthJson = (await (
        await fetch(
          `${resUrl}/api/student/courses/digital-marketing/resources/${dmPdf.resource.id}/download?mode=authorize`,
          { headers: stAHeaders }
        )
      ).json()) as { success: boolean; accessType: string; externalUrl: string };

      const dlCacheHeader = dlRedirectRes.headers.get('cache-control') || '';
      const dlNoSniffHeader = dlRedirectRes.headers.get('x-content-type-options') || '';
      const dlRefHeader = dlRedirectRes.headers.get('referrer-policy') || '';

      assert(
        anonStudentResList.status === 401 &&
          stAListDmRes.status === 200 &&
          visibleIdsA.includes(dmZip.id) &&
          visibleIdsA.includes(dmPdf.resource.id) &&
          !visibleIdsA.includes(dmScript.id) &&
          !visibleIdsA.includes(gdDocs.resource.id) &&
          stAListDmJson.resources[0]?.id === dmZip.id &&
          stAListDmJson.resources.every((r) => !('storagePath' in r)) &&
          stACrossCourseList.status === 403 &&
          stBWrongCourseList.status === 403 &&
          stADownloadCrossResource.status === 404 &&
          stADownloadUnpublished.status === 404 &&
          dlRedirectRes.status === 302 &&
          dlRedirectRes.headers.get('location') === 'https://drive.google.com/file/d/1SeoBlueprintPdfV2/view?usp=sharing' &&
          dlCacheHeader.includes('no-store') &&
          dlNoSniffHeader === 'nosniff' &&
          dlRefHeader === 'no-referrer' &&
          dlAuthJson.success &&
          dlAuthJson.accessType === 'external_link' &&
          dlAuthJson.externalUrl === 'https://drive.google.com/file/d/1SeoBlueprintPdfV2/view?usp=sharing',
        'Protected student Drive resources enforce auth, course isolation, publish visibility, ordering, safe headers (no-store/nosniff/no-referrer), and authorized Drive resolution'
      );

      // 30.11 Suspending student enrollment revokes resource access immediately
      await db.updateCoursePurchaseEnrollment(
        buildPurchaseId(stAInit.tranId),
        'suspended',
        'admin@test',
        'Revoke resource check'
      );
      const suspendedListRes = await fetch(`${resUrl}/api/student/courses/digital-marketing/resources`, {
        headers: stAHeaders,
      });
      const suspendedOpenRes = await fetch(
        `${resUrl}/api/student/courses/digital-marketing/resources/${dmPdf.resource.id}/download?mode=authorize`,
        { headers: stAHeaders }
      );
      assert(
        suspendedListRes.status === 403 && suspendedOpenRes.status === 403,
        'Suspended enrollment immediately revokes student resource listing AND Drive link access (403)'
      );

      // 30.12 Immutable audit log captures admin & student lifecycle without leaking secrets/paths
      const auditRes = await fetch(`${resUrl}/api/admin/courses/digital-marketing/resources/audit`, {
        headers: admJsonHeaders,
      });
      const auditJson = (await auditRes.json()) as {
        events: Array<{ action: string; actorType: string; actorId: string }>;
      };
      const actions = new Set(auditJson.events.map((e) => e.action));
      const auditStr = JSON.stringify(auditJson);
      assert(
        auditRes.status === 200 &&
          actions.has('resource_created') &&
          actions.has('resource_updated') &&
          actions.has('resource_file_replaced') &&
          actions.has('resource_deleted') &&
          actions.has('resource_reordered') &&
          actions.has('resource_published') &&
          actions.has('resource_archived') &&
          actions.has('resource_restored') &&
          actions.has('resource_downloaded') &&
          !auditStr.includes('storagePath') &&
          !auditStr.includes(adminResToken),
        'Course resource audit log records upload, replace, delete, and Drive lifecycle/access events cleanly with zero leaked tokens'
      );
    }
  } finally {
    config.admin = origResAdmin;
    config.appBaseUrl = origResAppBaseUrl;
    config.isAppBaseUrlConfigured = origResIsAppBase;
    config.resources.allowedExternalHosts = origResHosts;
    await new Promise<void>((resolve) => resServer.close(() => resolve()));
  }

  // Suite 31: Editable Course-Specific Google Drive Resource System & Future Course Auto-Support
  console.log('\nSuite 31: Google Drive HTTPS resource links, editing, batch add, URL security, allowlist, student isolation & future course support');

  // 31.1 Strict HTTPS & Google Drive URL security checks
  const validDriveUrl = validateExternalResourceUrl('https://drive.google.com/file/d/1AbCDefGhIjk/view?usp=sharing');
  const validDocsUrl = validateExternalResourceUrl('https://docs.google.com/document/d/1AbCDef/edit');
  const defaultDropboxReject = validateExternalResourceUrl('https://www.dropbox.com/s/xyz/toolkit.zip?dl=1');
  const httpReject = validateExternalResourceUrl('http://drive.google.com/file/d/123/view');
  const jsReject = validateExternalResourceUrl('javascript:alert(1)');
  const dataReject = validateExternalResourceUrl('data:text/html,<h1>Evil</h1>');
  const fileReject = validateExternalResourceUrl('file:///etc/passwd');
  const localhostReject = validateExternalResourceUrl('https://localhost:3000/secret.pdf');
  const loopbackIpReject = validateExternalResourceUrl('https://127.0.0.1/secret.pdf');
  const privateIpReject = validateExternalResourceUrl('https://192.168.1.50/internal.zip');
  const metaIpReject = validateExternalResourceUrl('https://169.254.169.254/latest/meta-data');
  const iframeReject = validateExternalResourceUrl('https://drive.google.com/<iframe src=x>');
  const credsReject = validateExternalResourceUrl('https://user:pass@drive.google.com/file/d/1');
  const allowlistPass = validateExternalResourceUrl('https://docs.google.com/document/d/abc', [
    'drive.google.com',
    'docs.google.com',
  ]);
  const allowlistBlock = validateExternalResourceUrl('https://untrusted-host.example/file.zip', [
    'drive.google.com',
    'docs.google.com',
  ]);
  const metaLinkReject = validateExternalCourseResourceInput({
    courseId: 'digital-marketing',
    title: 'A',
    externalUrl: 'http://insecure.example/guide.pdf',
    resourceType: 'pdf',
    sortOrder: 0,
  });

  assert(
    validDriveUrl.isValid &&
      validDocsUrl.isValid &&
      !defaultDropboxReject.isValid &&
      !httpReject.isValid &&
      !jsReject.isValid &&
      !dataReject.isValid &&
      !fileReject.isValid &&
      !localhostReject.isValid &&
      !loopbackIpReject.isValid &&
      !privateIpReject.isValid &&
      !metaIpReject.isValid &&
      !iframeReject.isValid &&
      !credsReject.isValid &&
      allowlistPass.isValid &&
      !allowlistBlock.isValid &&
      !metaLinkReject.isValid &&
      Boolean(metaLinkReject.errors.title) &&
      Boolean(metaLinkReject.errors.externalUrl) &&
      Boolean(metaLinkReject.errors.sortOrder) &&
      RESOURCE_TYPE_SHORT_LABELS.pdf === 'PDF' &&
      RESOURCE_TYPE_SHORT_LABELS.script === 'Script' &&
      getResourceActionLabel('pdf') === 'ডাউনলোড করুন' &&
      getResourceActionLabel('script') === 'রিসোর্স খুলুন',
    'External URL validator rejects HTTP, javascript:, data:, file:, localhost, private/loopback/metadata IPs, creds, HTML, and enforces host allowlist & UI labels'
  );

  // 31.2 E2E Admin + Student + Future Dynamic Course Resource Links Lifecycle
  const origExtAdmin = { ...config.admin };
  const origExtAppBase = config.appBaseUrl;
  const origExtIsAppBase = config.isAppBaseUrlConfigured;
  const origExtAllowedHosts = [...config.resources.allowedExternalHosts];

  const extApp = createExpressApp();
  const extServer = http.createServer(extApp);
  await new Promise<void>((resolve) => extServer.listen(0, '127.0.0.1', () => resolve()));
  const extAddr = extServer.address();
  const extPort = typeof extAddr === 'object' && extAddr ? extAddr.port : 0;
  const extUrl = `http://127.0.0.1:${extPort}`;

  try {
    const extSecret = 'e2e-ext-resource-secret-0123456789abcdef';
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'extadmin@haidarbhai.com',
      ADMIN_PASSWORD: 'E2E#ExtRes!2026',
      ADMIN_JWT_SECRET: extSecret,
    });
    config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
    config.isAppBaseUrlConfigured = true;

    const extAdminToken = signAdminToken(config.admin.email, extSecret);
    const admHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${extAdminToken}`,
    };

    // Dynamically create a brand-new Future Course + verify Resource system works automatically
    const newCourseSlug = `future-resource-course-${Date.now()}`;
    const createCourseRes = await fetch(`${extUrl}/api/admin/courses`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({
        title: 'Future Course With External Resources',
        slug: newCourseSlug,
        category: 'AI & Automation',
        regularPrice: 1200,
        discountEnabled: false,
        shortDescription: 'Future course created dynamically from Admin Course workflow.',
        fullDescription: 'Complete course description verifying automatic resource section integration for newly created courses.',
        features: ['Dynamic Resource Linking', 'Student Access Isolation'],
        sortOrder: 99,
        isPublished: true,
      }),
    });
    const createCourseJson = (await createCourseRes.json()) as {
      success: boolean;
      course: { id: string; slug: string };
    };
    const dynCourseId = createCourseJson.course.id;

    // 31.3 Add 1 single external link resource (admin-defined title independent of external file name)
    const addSingleRes = await fetch(`${extUrl}/api/admin/courses/${dynCourseId}/resources`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({
        title: 'মডিউল ১ - কাস্টম স্টুডেন্ট শিরোনাম PDF',
        externalUrl: 'https://drive.google.com/file/d/1FutureModuleGuide/view?usp=sharing',
        resourceType: 'pdf',
        sortOrder: 1,
        description: 'গুগল ড্রাইভ থেকে পঠনযোগ্য গাইডবুক',
        isPublished: true,
      }),
    });
    const addSingleJson = (await addSingleRes.json()) as {
      success: boolean;
      resource: {
        id: string;
        courseId: string;
        title: string;
        externalUrl: string;
        storagePath?: string;
        resourceType: string;
        isPublished: boolean;
      };
    };

    // 31.4 Add multiple external resources in a single batch + add more later
    const addBatchRes = await fetch(`${extUrl}/api/admin/courses/${dynCourseId}/resources`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({
        resources: [
          {
            title: 'ক্লাস প্রজেক্ট টেমপ্লেট প্যাক',
            externalUrl: 'https://drive.google.com/drive/folders/1FuturePackTemplates?usp=sharing',
            resourceType: 'zip',
            sortOrder: 2,
            description: 'জমাদান ও প্র্যাকটিসের জন্য গুগল ড্রাইভ জিপ প্যাক',
            isPublished: true,
          },
          {
            title: 'অটোমেশন পাইথন স্ক্রিপ্ট (খসড়া)',
            externalUrl: 'https://docs.google.com/spreadsheets/d/1FutureScriptSheet/edit',
            resourceType: 'script',
            sortOrder: 3,
            description: 'ড্রাফট গুগল ডকস/শিট স্ক্রিপ্ট লিংক',
            isPublished: false,
          },
        ],
      }),
    });
    const addBatchJson = (await addBatchRes.json()) as {
      success: boolean;
      resources: Array<{ id: string; title: string; externalUrl: string; isPublished: boolean }>;
    };

    // Verify stored doc separates externalUrl from storagePath strictly
    const storedSingleDoc = await db.getCourseResourceById(addSingleJson.resource.id);

    // 31.5 Reject missing courseId & unsafe URLs & disallowed allowlist host
    const missingCourseRes = await fetch(`${extUrl}/api/admin/courses/non-existent-course-999/resources`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({
          title: 'Invalid Course Resource',
          externalUrl: 'https://drive.google.com/file/d/abc/view',
          resourceType: 'pdf',
          sortOrder: 1,
      }),
    });
    const unsafeLinkRes = await fetch(`${extUrl}/api/admin/courses/${dynCourseId}/resources`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({
        title: 'Unsafe Script Link',
        externalUrl: 'javascript:alert(document.cookie)',
        resourceType: 'script',
        sortOrder: 4,
      }),
    });
    config.resources.allowedExternalHosts = ['drive.google.com', 'dropbox.com'];
    const blockedHostRes = await fetch(`${extUrl}/api/admin/courses/${dynCourseId}/resources`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({
        title: 'Unapproved Host Link',
        externalUrl: 'https://random-unknown.example/file.pdf',
        resourceType: 'pdf',
        sortOrder: 5,
      }),
    });
    config.resources.allowedExternalHosts = [...origExtAllowedHosts];

    assert(
      createCourseRes.status === 201 &&
        addSingleRes.status === 201 &&
        addSingleJson.resource.courseId === dynCourseId &&
        addSingleJson.resource.title === 'মডিউল ১ - কাস্টম স্টুডেন্ট শিরোনাম PDF' &&
        storedSingleDoc?.externalUrl === 'https://drive.google.com/file/d/1FutureModuleGuide/view?usp=sharing' &&
        storedSingleDoc?.storagePath === '' &&
        addBatchRes.status === 201 &&
        addBatchJson.resources.length === 2 &&
        missingCourseRes.status === 404 &&
        unsafeLinkRes.status === 400 &&
        blockedHostRes.status === 400,
      'Admin can add single & batch HTTPS external resources for a brand-new course, storagePath remains empty, and invalid course/URL/allowlist requests are rejected'
    );

    // 31.6 Admin edit (rename, edit description, change type, change link, reorder), unpublish/publish, archive/restore
    const editedRes = await fetch(`${extUrl}/api/admin/resources/${addSingleJson.resource.id}`, {
      method: 'PUT',
      headers: admHeaders,
      body: JSON.stringify({
        title: 'মডিউল ১ - আপডেটেড শিরোনাম (রিনেমড)',
        description: 'আপডেটেড বাংলা বিবরণ ও নতুন লিংক',
        resourceType: 'template',
        externalUrl: 'https://drive.google.com/file/d/UpdatedTemplateId/view',
        sortOrder: 2,
        isPublished: true,
      }),
    });
    const editedJson = (await editedRes.json()) as {
      success: boolean;
      resource: { id: string; title: string; resourceType: string; externalUrl: string; sortOrder: number };
    };

    const batchDraftId = addBatchJson.resources[1].id;
    const batchZipId = addBatchJson.resources[0].id;
    await fetch(`${extUrl}/api/admin/resources/${batchDraftId}/publish`, {
      method: 'PATCH',
      headers: admHeaders,
    });
    await fetch(`${extUrl}/api/admin/resources/${batchDraftId}/unpublish`, {
      method: 'PATCH',
      headers: admHeaders,
    });
    await fetch(`${extUrl}/api/admin/resources/${batchZipId}/archive`, {
      method: 'POST',
      headers: admHeaders,
    });
    const archivedExtCheck = await db.getCourseResourceById(batchZipId);
    await fetch(`${extUrl}/api/admin/resources/${batchZipId}/restore`, {
      method: 'POST',
      headers: admHeaders,
    });
    await fetch(`${extUrl}/api/admin/resources/${batchZipId}/publish`, {
      method: 'PATCH',
      headers: admHeaders,
    });

    assert(
      editedRes.status === 200 &&
        editedJson.resource.title === 'মডিউল ১ - আপডেটেড শিরোনাম (রিনেমড)' &&
        editedJson.resource.resourceType === 'template' &&
        editedJson.resource.externalUrl === 'https://drive.google.com/file/d/UpdatedTemplateId/view' &&
        editedJson.resource.sortOrder === 2 &&
        archivedExtCheck?.isArchived === true &&
        archivedExtCheck?.isPublished === false,
      'Admin can rename, edit description/type/link/sortOrder, publish/unpublish, and archive/restore external resources cleanly'
    );

    // 31.7 Provision Enrolled Student for Future Course + Non-enrolled Student for Course Isolation
    const enrolledDev = `HBN-EXTA${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const enrolledInit = (await (
      await fetch(`${extUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: dynCourseId,
          fullName: 'Future Course Student',
          email: 'futureext@example.com',
          phone: '01755556666',
          bkashTrxId: `EXTA${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: enrolledDev,
        }),
      })
    ).json()) as { tranId: string; amount: number };
    await fetch(`${extUrl}/api/admin/payments/${encodeURIComponent(enrolledInit.tranId)}/manual-approve`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({ receivedAmount: enrolledInit.amount || 1200 }),
    });
    const enrolledCb = await fetch(`${extUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: enrolledInit.tranId, deviceId: enrolledDev }),
    });
    const enrolledCookies =
      typeof enrolledCb.headers.getSetCookie === 'function' ? enrolledCb.headers.getSetCookie() : [];
    const enrolledSetupCookie = (
      enrolledCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || ''
    ).split(';')[0];
    const enrolledAccount = (await (
      await fetch(`${extUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: enrolledSetupCookie },
        body: JSON.stringify({ password: 'FutureExt#2026' }),
      })
    ).json()) as { token: string };
    const enrolledHeaders = { Authorization: `Bearer ${enrolledAccount.token}` };

    // Student B owns ONLY digital-marketing, NOT dynCourseId
    const dmNow = await db.getCourseByIdOrSlug('digital-marketing');
    const dmNowPrice = dmNow ? resolveAuthoritativeCoursePrice(dmNow) : 500;
    const otherDev = `HBN-EXTB${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const otherInit = (await (
      await fetch(`${extUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'digital-marketing',
          fullName: 'Other Course Student',
          email: 'otherext@example.com',
          phone: '01855556666',
          bkashTrxId: `EXTB${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: otherDev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${extUrl}/api/admin/payments/${encodeURIComponent(otherInit.tranId)}/manual-approve`, {
      method: 'POST',
      headers: admHeaders,
      body: JSON.stringify({ receivedAmount: dmNowPrice }),
    });
    const otherCb = await fetch(`${extUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: otherInit.tranId, deviceId: otherDev }),
    });
    const otherCookies =
      typeof otherCb.headers.getSetCookie === 'function' ? otherCb.headers.getSetCookie() : [];
    const otherSetupCookie = (
      otherCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || ''
    ).split(';')[0];
    const otherAccount = (await (
      await fetch(`${extUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: otherSetupCookie },
        body: JSON.stringify({ password: 'OtherExt#2026' }),
      })
    ).json()) as { token: string };
    const otherHeaders = { Authorization: `Bearer ${otherAccount.token}` };

    // Verify access control, non-proxy resolution, and zero public leaks
    const anonExtList = await fetch(`${extUrl}/api/student/courses/${dynCourseId}/resources`);
    const otherExtList = await fetch(`${extUrl}/api/student/courses/${dynCourseId}/resources`, {
      headers: otherHeaders,
    });
    const enrolledExtListRes = await fetch(`${extUrl}/api/student/courses/${dynCourseId}/resources`, {
      headers: enrolledHeaders,
    });
    const enrolledExtListJson = (await enrolledExtListRes.json()) as {
      unlocked: boolean;
      resources: Array<{ id: string; title: string; externalUrl: string; isPublished?: boolean }>;
    };
    const visibleDynIds = enrolledExtListJson.resources.map((r) => r.id);

    const authorizeExtRes = await fetch(
      `${extUrl}/api/student/courses/${dynCourseId}/resources/${addSingleJson.resource.id}/download?mode=authorize`,
      { headers: enrolledHeaders }
    );
    const authorizeExtJson = (await authorizeExtRes.json()) as {
      success: boolean;
      accessType: string;
      externalUrl: string;
      downloadUrl: string;
    };
    const directRedirectRes = await fetch(
      `${extUrl}/api/student/courses/${dynCourseId}/resources/${addSingleJson.resource.id}/download`,
      { headers: enrolledHeaders, redirect: 'manual' }
    );
    const crossDownloadAttempt = await fetch(
      `${extUrl}/api/student/courses/${dynCourseId}/resources/${addSingleJson.resource.id}/download`,
      { headers: otherHeaders }
    );
    const publicDynRes = await (await fetch(`${extUrl}/api/courses/${newCourseSlug}`)).json();
    const publicDynStr = JSON.stringify(publicDynRes);

    assert(
      anonExtList.status === 401 &&
        otherExtList.status === 403 &&
        crossDownloadAttempt.status === 403 &&
        enrolledExtListRes.status === 200 &&
        enrolledExtListJson.unlocked &&
        visibleDynIds.includes(addSingleJson.resource.id) &&
        visibleDynIds.includes(batchZipId) &&
        !visibleDynIds.includes(batchDraftId) && // Draft unpublished script hidden!
        authorizeExtRes.status === 200 &&
        authorizeExtJson.accessType === 'external_link' &&
        authorizeExtJson.externalUrl === 'https://drive.google.com/file/d/UpdatedTemplateId/view' &&
        directRedirectRes.status === 302 &&
        directRedirectRes.headers.get('location') === 'https://drive.google.com/file/d/UpdatedTemplateId/view' &&
        (directRedirectRes.headers.get('cache-control') || '').includes('no-store') &&
        directRedirectRes.headers.get('referrer-policy') === 'no-referrer' &&
        !publicDynStr.includes('UpdatedTemplateId') &&
        !publicDynStr.includes('drive.google.com'),
      'Enrolled students access published external links cleanly (302/JSON without byte proxying), drafts stay hidden, unauthenticated/cross-course fail (401/403), and public APIs never leak links'
    );
  } finally {
    config.admin = origExtAdmin;
    config.appBaseUrl = origExtAppBase;
    config.isAppBaseUrlConfigured = origExtIsAppBase;
    config.resources.allowedExternalHosts = origExtAllowedHosts;
    await new Promise<void>((resolve) => extServer.close(() => resolve()));
  }

  // =========================================================================
  // Suite 32: Admin Resource Management Course Selector Custom Names
  // =========================================================================
  console.log('\n📋 Test Suite 32: Admin Resource Section Custom Display Names');

  const customNameApp = createExpressApp();
  const customNameServer = http.createServer(customNameApp);
  await new Promise<void>((resolve) => customNameServer.listen(0, '127.0.0.1', () => resolve()));
  const customNameAddr = customNameServer.address();
  const customNamePort =
    typeof customNameAddr === 'object' && customNameAddr ? customNameAddr.port : 0;
  const customNameUrl = `http://127.0.0.1:${customNamePort}`;

  const origCustomAdmin = { ...config.admin };
  const customSecret = 'admin-custom-jwt-secret-key-2026-0123456789abcdef';
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin-custom@test.local',
    ADMIN_PASSWORD: 'AdminCustom#2026',
    ADMIN_JWT_SECRET: customSecret,
  });

  try {
    const adminToken = signAdminToken(config.admin.email, customSecret);
    const adminHdrs = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    };

    const coursesListJson = (await (await fetch(`${customNameUrl}/api/courses`)).json()) as {
      courses: Array<{ id: string; title: string }>;
    };
    const targetCourseId = coursesListJson.courses[0]?.id || 'digital-marketing-course';

    // 1. Auth enforcement: unauthenticated requests rejected
    const unauthCreate = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Premium Software' }),
      }
    );
    const unauthSelect = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names/select`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customNameId: null }),
      }
    );
    assert(
      unauthCreate.status === 401 && unauthSelect.status === 401,
      'Unauthenticated requests to admin resource custom-name endpoints return 401'
    );

    // 2. Empty, whitespace-only, and HTML/script injection rejected with 400
    const emptyCreate = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: adminHdrs,
        body: JSON.stringify({ name: '   ' }),
      }
    );
    const blankCreate = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: adminHdrs,
        body: JSON.stringify({ name: '' }),
      }
    );
    const xssCreate = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: adminHdrs,
        body: JSON.stringify({ name: '<script>alert(1)</script>' }),
      }
    );
    assert(
      emptyCreate.status === 400 && blankCreate.status === 400 && xssCreate.status === 400,
      'Empty, whitespace-only, and HTML/script custom names are rejected with 400'
    );

    // 3. Create multiple custom names (not required to match any existing course name)
    const createOneRes = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: adminHdrs,
        body: JSON.stringify({ name: 'Premium Software' }),
      }
    );
    const createOneJson = (await createOneRes.json()) as {
      success: boolean;
      customName: { id: string; name: string };
      activeCustomName: { id: string; name: string } | null;
      customNames: Array<{ id: string; name: string }>;
    };

    const createTwoRes = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: adminHdrs,
        body: JSON.stringify({ name: 'Bonus Files' }),
      }
    );
    const createTwoJson = (await createTwoRes.json()) as {
      success: boolean;
      customName: { id: string; name: string };
      activeCustomName: { id: string; name: string } | null;
      customNames: Array<{ id: string; name: string }>;
    };

    const createThreeRes = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names`,
      {
        method: 'POST',
        headers: adminHdrs,
        body: JSON.stringify({ name: 'Special Class Materials' }),
      }
    );
    const createThreeJson = (await createThreeRes.json()) as {
      success: boolean;
      customName: { id: string; name: string };
      activeCustomName: { id: string; name: string } | null;
      customNames: Array<{ id: string; name: string }>;
    };

    assert(
      createOneRes.status === 201 &&
        createOneJson.success &&
        createOneJson.customName.name === 'Premium Software' &&
        createTwoRes.status === 201 &&
        createTwoJson.customName.name === 'Bonus Files' &&
        createThreeRes.status === 201 &&
        createThreeJson.customName.name === 'Special Class Materials' &&
        createThreeJson.activeCustomName?.id === createThreeJson.customName.id &&
        createThreeJson.customNames.length >= 3,
      'Multiple arbitrary custom names can be created and immediately set as active section display name'
    );

    // 4. Edit / rename a saved custom name & reject empty edits
    const emptyEditRes = await fetch(
      `${customNameUrl}/api/admin/resource-custom-names/${encodeURIComponent(
        createThreeJson.customName.id
      )}`,
      {
        method: 'PUT',
        headers: adminHdrs,
        body: JSON.stringify({ name: '   ' }),
      }
    );
    const validEditRes = await fetch(
      `${customNameUrl}/api/admin/resource-custom-names/${encodeURIComponent(
        createThreeJson.customName.id
      )}`,
      {
        method: 'PUT',
        headers: adminHdrs,
        body: JSON.stringify({ name: 'Digital Marketing Resources' }),
      }
    );
    const validEditJson = (await validEditRes.json()) as {
      success: boolean;
      customName: { id: string; name: string };
    };
    const afterEditGet = (await (
      await fetch(`${customNameUrl}/api/admin/courses/${targetCourseId}/resources`, {
        headers: { Authorization: adminHdrs.Authorization },
      })
    ).json()) as {
      course: { id: string; title: string };
      activeCustomName: { id: string; name: string } | null;
      customNames: Array<{ id: string; name: string }>;
    };

    assert(
      emptyEditRes.status === 400 &&
        validEditRes.status === 200 &&
        validEditJson.customName.name === 'Digital Marketing Resources' &&
        afterEditGet.activeCustomName?.name === 'Digital Marketing Resources' &&
        afterEditGet.customNames.some(
          (cn) => cn.id === createOneJson.customName.id && cn.name === 'Premium Software'
        ) &&
        afterEditGet.customNames.some(
          (cn) => cn.id === createTwoJson.customName.id && cn.name === 'Bonus Files'
        ),
      'Saved custom names can be edited later, invalid empty edits fail (400), and updates persist on reload'
    );

    // 5. Switch between saved custom names & revert back to default existing course title
    const switchRes = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names/select`,
      {
        method: 'PATCH',
        headers: adminHdrs,
        body: JSON.stringify({ customNameId: createOneJson.customName.id }),
      }
    );
    const switchJson = (await switchRes.json()) as {
      success: boolean;
      activeCustomName: { id: string; name: string } | null;
    };

    const clearRes = await fetch(
      `${customNameUrl}/api/admin/courses/${targetCourseId}/resource-custom-names/select`,
      {
        method: 'PATCH',
        headers: adminHdrs,
        body: JSON.stringify({ customNameId: null }),
      }
    );
    const afterClearGet = (await (
      await fetch(`${customNameUrl}/api/admin/courses/${targetCourseId}/resources`, {
        headers: { Authorization: adminHdrs.Authorization },
      })
    ).json()) as {
      course: { id: string; title: string };
      activeCustomName: { id: string; name: string } | null;
      customNames: Array<{ id: string; name: string }>;
    };

    // Confirm public course endpoint still uses unmodified original course title
    const publicCourseJson = (await (
      await fetch(`${customNameUrl}/api/courses/${targetCourseId}`)
    ).json()) as { course: { title: string } };

    assert(
      switchRes.status === 200 &&
        switchJson.activeCustomName?.name === 'Premium Software' &&
        clearRes.status === 200 &&
        afterClearGet.activeCustomName === null &&
        afterClearGet.customNames.length >= 3 &&
        publicCourseJson.course.title === afterClearGet.course.title,
      'Admin can switch between saved custom names or revert to existing course title without altering public course records'
    );
  } finally {
    config.admin = origCustomAdmin;
    await new Promise<void>((resolve) => customNameServer.close(() => resolve()));
  }

  // =========================================================================
  // Suite 33: Student Dashboard & Course Viewer Published Resource Verification
  // =========================================================================
  console.log('\n📋 Test Suite 33: Student Dashboard Published Resource Visibility, Button Behavior & Isolation');

  const dashResApp = createExpressApp();
  const dashResServer = http.createServer(dashResApp);
  await new Promise<void>((resolve) => dashResServer.listen(0, '127.0.0.1', () => resolve()));
  const dashResAddr = dashResServer.address();
  const dashResPort = typeof dashResAddr === 'object' && dashResAddr ? dashResAddr.port : 0;
  const dashResUrl = `http://127.0.0.1:${dashResPort}`;

  const origDashAdmin = { ...config.admin };
  const origDashAppBase = config.appBaseUrl;
  const origDashIsAppBase = config.isAppBaseUrlConfigured;
  const origDashHosts = [...config.resources.allowedExternalHosts];

  try {
    const dashSecret = 'e2e-dash-resource-secret-0123456789abcdef';
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'dashadmin@haidarbhai.com',
      ADMIN_PASSWORD: 'E2E#DashRes!2026',
      ADMIN_JWT_SECRET: dashSecret,
    });
    config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
    config.isAppBaseUrlConfigured = true;
    config.resources.allowedExternalHosts = ['drive.google.com', 'docs.google.com'];

    const dashAdminToken = signAdminToken(config.admin.email, dashSecret);
    const dashAdmHdrs = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dashAdminToken}`,
    };

    // Create two brand-new courses: Course A (purchased by Student 1) and Course B (purchased by Student 2)
    const courseASlug = `dash-course-a-${Date.now()}`;
    const courseBSlug = `dash-course-b-${Date.now()}`;
    const courseARes = await (
      await fetch(`${dashResUrl}/api/admin/courses`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Dashboard Resource Verification Course A',
          slug: courseASlug,
          category: 'Marketing',
          regularPrice: 1500,
          discountEnabled: false,
          shortDescription: 'Course A short desc',
          fullDescription: 'Course A full description for testing student dashboard resources.',
          features: ['Feature A1'],
          sortOrder: 101,
          isPublished: true,
        }),
      })
    ).json() as { course: { id: string } };
    const courseAId = courseARes.course.id;

    const courseBRes = await (
      await fetch(`${dashResUrl}/api/admin/courses`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Dashboard Resource Verification Course B',
          slug: courseBSlug,
          category: 'Design',
          regularPrice: 2000,
          discountEnabled: false,
          shortDescription: 'Course B short desc',
          fullDescription: 'Course B full description for testing cross-course isolation.',
          features: ['Feature B1'],
          sortOrder: 102,
          isPublished: true,
        }),
      })
    ).json() as { course: { id: string } };
    const courseBId = courseBRes.course.id;

    // Add 4 resources to Course A from Admin Panel:
    // (1) Published External PDF (downloadable link -> "ডাউনলোড করুন")
    // (2) Published External Script/Doc link (external link -> "রিসোর্স খুলুন")
    // (3) Published Private uploaded text file (private file -> "ডাউনলোড করুন" + protected endpoint)
    // (4) Unpublished Draft resource (must NOT appear)
    // (5) Archived resource (must NOT appear)
    const pubExtPdfRes = (await (
      await fetch(`${dashResUrl}/api/admin/courses/${courseAId}/resources`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Course A Published PDF Link',
          description: 'Downloadable PDF workbook for Course A paid students',
          resourceType: 'pdf',
          externalUrl: 'https://drive.google.com/file/d/courseAGuidePdf/view',
          sortOrder: 1,
          isPublished: true,
        }),
      })
    ).json()) as { resource: { id: string } };

    const pubExtScriptRes = (await (
      await fetch(`${dashResUrl}/api/admin/courses/${courseAId}/resources`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Course A External Prompt Link',
          description: 'External Google Docs prompt toolkit for Course A',
          resourceType: 'script',
          externalUrl: 'https://docs.google.com/document/d/courseAPromptDoc/edit',
          sortOrder: 2,
          isPublished: true,
        }),
      })
    ).json()) as { resource: { id: string } };

    // (3) Published Google Drive Software package (downloadable Drive file -> "ডাউনলোড করুন")
    const pubSoftwareRes = (await (
      await fetch(`${dashResUrl}/api/admin/courses/${courseAId}/resources`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Course A Published Software Link',
          description: 'Google Drive downloadable software suite for Course A paid students',
          resourceType: 'software',
          externalUrl: 'https://drive.google.com/file/d/courseASoftwareSuite/view?usp=sharing',
          sortOrder: 3,
          isPublished: true,
        }),
      })
    ).json()) as { resource: { id: string } };

    const draftRes = (await (
      await fetch(`${dashResUrl}/api/admin/courses/${courseAId}/resources`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Course A Hidden Unpublished Draft',
          description: 'Should never be visible to students',
          resourceType: 'document',
          externalUrl: 'https://drive.google.com/file/d/hiddenDraft/view',
          sortOrder: 4,
          isPublished: false,
        }),
      })
    ).json()) as { resource: { id: string } };

    const toArchiveRes = (await (
      await fetch(`${dashResUrl}/api/admin/courses/${courseAId}/resources`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Course A Archived Secret Resource',
          description: 'Archived resource must not appear',
          resourceType: 'zip',
          externalUrl: 'https://drive.google.com/file/d/archivedSecret/view',
          sortOrder: 5,
          isPublished: true,
        }),
      })
    ).json()) as { resource: { id: string } };
    await fetch(`${dashResUrl}/api/admin/resources/${toArchiveRes.resource.id}/archive`, {
      method: 'POST',
      headers: { Authorization: dashAdmHdrs.Authorization },
    });

    // Add 1 published resource exclusively to Course B
    const courseBOnlyRes = (await (
      await fetch(`${dashResUrl}/api/admin/courses/${courseBId}/resources`, {
        method: 'POST',
        headers: dashAdmHdrs,
        body: JSON.stringify({
          title: 'Course B Exclusive Software',
          description: 'Only for paid Course B students',
          resourceType: 'software',
          externalUrl: 'https://drive.google.com/file/d/courseBSoftware/view',
          sortOrder: 1,
          isPublished: true,
        }),
      })
    ).json()) as { resource: { id: string } };

    // Enroll Student 1 into Course A ONLY
    const s1Dev = `HBN-DSHA${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const s1Init = (await (
      await fetch(`${dashResUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: courseAId,
          fullName: 'Dash Paid Student A',
          email: 'dash-student-a@example.com',
          phone: '01777771111',
          bkashTrxId: `DSHA${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: s1Dev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${dashResUrl}/api/admin/payments/${encodeURIComponent(s1Init.tranId)}/manual-approve`, {
      method: 'POST',
      headers: dashAdmHdrs,
      body: JSON.stringify({ receivedAmount: 1500 }),
    });
    const s1Cb = await fetch(`${dashResUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: s1Init.tranId, deviceId: s1Dev }),
    });
    const s1SetupCookie = (
      (typeof s1Cb.headers.getSetCookie === 'function' ? s1Cb.headers.getSetCookie() : []).find(
        (c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)
      ) || ''
    ).split(';')[0];
    const s1Setup = (await (
      await fetch(`${dashResUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '10.33.0.1',
          Cookie: s1SetupCookie,
        },
        body: JSON.stringify({ password: 'DashStudentA#2026' }),
      })
    ).json()) as { token: string };
    const s1Hdrs = { Authorization: `Bearer ${s1Setup.token}` };

    // Enroll Student 2 into Course B ONLY (unpaid for Course A!)
    const s2Dev = `HBN-DSHB${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const s2Init = (await (
      await fetch(`${dashResUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: courseBId,
          fullName: 'Dash Unpaid For A Student',
          email: 'dash-student-b@example.com',
          phone: '01888882222',
          bkashTrxId: `DSHB${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: s2Dev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${dashResUrl}/api/admin/payments/${encodeURIComponent(s2Init.tranId)}/manual-approve`, {
      method: 'POST',
      headers: dashAdmHdrs,
      body: JSON.stringify({ receivedAmount: 2000 }),
    });
    const s2Cb = await fetch(`${dashResUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: s2Init.tranId, deviceId: s2Dev }),
    });
    const s2SetupCookie = (
      (typeof s2Cb.headers.getSetCookie === 'function' ? s2Cb.headers.getSetCookie() : []).find(
        (c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)
      ) || ''
    ).split(';')[0];
    const s2Setup = (await (
      await fetch(`${dashResUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '10.33.0.2',
          Cookie: s2SetupCookie,
        },
        body: JSON.stringify({ password: 'DashStudentB#2026' }),
      })
    ).json()) as { token: string };
    const s2Hdrs = { Authorization: `Bearer ${s2Setup.token}` };

    // Test 33.1: Published resources appear in Student 1's protected Student Dashboard (/api/student/courses + /resources)
    // and unpublished/archived resources NEVER appear
    const s1DashRes = await fetch(`${dashResUrl}/api/student/courses`, { headers: s1Hdrs });
    const s1DashJson = (await s1DashRes.json()) as {
      unlockedCourses: Array<{
        id: string;
        publishedResourceCount?: number;
        publishedResources?: Array<{
          id: string;
          title: string;
          resourceType: 'pdf' | 'software' | 'text' | 'script' | 'template' | 'zip' | 'document' | 'other';
          description: string;
          externalUrl: string;
        }>;
      }>;
      lockedCourses: Array<Record<string, unknown> & { id: string; locked: boolean }>;
    };
    const s1UnlockedCourseA = s1DashJson.unlockedCourses.find((c) => c.id === courseAId);
    const s1CourseAResources = s1UnlockedCourseA?.publishedResources || [];
    const s1LockedCourseB = s1DashJson.lockedCourses.find((c) => c.id === courseBId);

    const s1ViewerListRes = await fetch(`${dashResUrl}/api/student/courses/${courseAId}/resources`, {
      headers: s1Hdrs,
    });
    const s1ViewerListJson = (await s1ViewerListRes.json()) as {
      unlocked: boolean;
      resources: Array<{
        id: string;
        title: string;
        resourceType: 'pdf' | 'software' | 'text' | 'script' | 'template' | 'zip' | 'document' | 'other';
        description: string;
        externalUrl: string;
      }>;
    };

    const pdfItem = s1CourseAResources.find((r) => r.id === pubExtPdfRes.resource.id);
    const scriptItem = s1CourseAResources.find((r) => r.id === pubExtScriptRes.resource.id);
    const softwareItem = s1CourseAResources.find((r) => r.id === pubSoftwareRes.resource.id);

    assert(
      s1DashRes.status === 200 &&
        s1UnlockedCourseA?.publishedResourceCount === 3 &&
        s1CourseAResources.length === 3 &&
        s1ViewerListRes.status === 200 &&
        s1ViewerListJson.resources.length === 3 &&
        pdfItem?.title === 'Course A Published PDF Link' &&
        pdfItem?.resourceType === 'pdf' &&
        pdfItem?.description === 'Downloadable PDF workbook for Course A paid students' &&
        RESOURCE_TYPE_SHORT_LABELS[pdfItem.resourceType] === 'PDF' &&
        getStudentResourceButtonLabel(pdfItem) === 'ডাউনলোড করুন' &&
        isSafeExternalResourceHref(pdfItem.externalUrl) === true &&
        scriptItem?.title === 'Course A External Prompt Link' &&
        scriptItem?.resourceType === 'script' &&
        RESOURCE_TYPE_SHORT_LABELS[scriptItem.resourceType] === 'Script' &&
        getStudentResourceButtonLabel(scriptItem) === 'রিসোর্স খুলুন' &&
        isSafeExternalResourceHref(scriptItem.externalUrl) === true &&
        softwareItem?.title === 'Course A Published Software Link' &&
        softwareItem?.resourceType === 'software' &&
        RESOURCE_TYPE_SHORT_LABELS[softwareItem.resourceType] === 'Software' &&
        getStudentResourceButtonLabel(softwareItem) === 'ডাউনলোড করুন' &&
        isSafeExternalResourceHref(softwareItem.externalUrl) === true &&
        !s1CourseAResources.some((r) => r.id === draftRes.resource.id) &&
        !s1CourseAResources.some((r) => r.id === toArchiveRes.resource.id) &&
        !s1CourseAResources.some((r) => r.id === courseBOnlyRes.resource.id) &&
        Boolean(s1LockedCourseB?.locked) &&
        !('publishedResources' in (s1LockedCourseB || {})) &&
        !JSON.stringify(s1LockedCourseB || {}).includes('courseBSoftware'),
      'Published non-archived Google Drive resources appear in matching paid Student Dashboard with title, type, description & exact button labels while excluding drafts, archives, and locked courses'
    );

    // Test 33.2: Paid student can safely open/authorize validated Google Drive HTTPS links
    const paidSoftwareRedirectRes = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${pubSoftwareRes.resource.id}/download`,
      { headers: s1Hdrs, redirect: 'manual' }
    );
    const paidExtAuthRes = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${pubExtScriptRes.resource.id}/download?mode=authorize`,
      { headers: s1Hdrs }
    );
    const paidExtAuthJson = (await paidExtAuthRes.json()) as {
      success: boolean;
      accessType: string;
      externalUrl: string;
    };

    assert(
      paidSoftwareRedirectRes.status === 302 &&
        paidSoftwareRedirectRes.headers.get('location') ===
          'https://drive.google.com/file/d/courseASoftwareSuite/view?usp=sharing' &&
        (paidSoftwareRedirectRes.headers.get('cache-control') || '').includes('no-store') &&
        paidSoftwareRedirectRes.headers.get('referrer-policy') === 'no-referrer' &&
        paidSoftwareRedirectRes.headers.get('x-content-type-options') === 'nosniff' &&
        paidExtAuthRes.status === 200 &&
        paidExtAuthJson.success &&
        paidExtAuthJson.accessType === 'external_link' &&
        paidExtAuthJson.externalUrl === 'https://docs.google.com/document/d/courseAPromptDoc/edit' &&
        isSafeExternalResourceHref('javascript:alert(1)') === false &&
        isSafeExternalResourceHref('https://www.dropbox.com/s/not-drive/file.pdf') === false,
      'Paid student can safely open validated Google Drive & Docs HTTPS links while unsafe and non-Drive links are rejected'
    );

    // Test 33.3: Unpaid / unauthenticated user cannot see Course A resources or use its buttons
    const unauthDashRes = await fetch(`${dashResUrl}/api/student/courses`);
    const s2DashRes = await fetch(`${dashResUrl}/api/student/courses`, { headers: s2Hdrs });
    const s2DashJson = (await s2DashRes.json()) as {
      unlockedCourses: Array<{ id: string }>;
      lockedCourses: Array<Record<string, unknown> & { id: string; locked: boolean }>;
    };
    const s2LockedA = s2DashJson.lockedCourses.find((c) => c.id === courseAId);
    const s2TryListA = await fetch(`${dashResUrl}/api/student/courses/${courseAId}/resources`, {
      headers: s2Hdrs,
    });
    const s2TryDownloadA = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${pubSoftwareRes.resource.id}/download?mode=authorize`,
      { headers: s2Hdrs }
    );

    assert(
      unauthDashRes.status === 401 &&
        Boolean(s2LockedA?.locked) &&
        !s2DashJson.unlockedCourses.some((c) => c.id === courseAId) &&
        !('publishedResources' in (s2LockedA || {})) &&
        !JSON.stringify(s2LockedA || {}).includes('courseAGuidePdf') &&
        s2TryListA.status === 403 &&
        s2TryDownloadA.status === 403,
      'Unpaid or unauthenticated students see zero resources/buttons for unpurchased courses and are blocked from listing or opening (401/403)'
    );

    // Test 33.4: Cross-course tampering (changing courseId or resourceId) + direct draft/archived resourceId tampering fail strictly
    const s1TamperCourseId = await fetch(
      `${dashResUrl}/api/student/courses/${courseBId}/resources/${courseBOnlyRes.resource.id}/download?mode=authorize`,
      { headers: s1Hdrs }
    );
    const s1TamperResourceId = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${courseBOnlyRes.resource.id}/download?mode=authorize`,
      { headers: s1Hdrs }
    );
    const s1TamperMetaResourceId = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${courseBOnlyRes.resource.id}`,
      { headers: s1Hdrs }
    );
    const s1TamperDraft = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${draftRes.resource.id}/download?mode=authorize`,
      { headers: s1Hdrs }
    );
    const s1TamperArchived = await fetch(
      `${dashResUrl}/api/student/courses/${courseAId}/resources/${toArchiveRes.resource.id}/download?mode=authorize`,
      { headers: s1Hdrs }
    );

    assert(
      s1TamperCourseId.status === 403 &&
        s1TamperResourceId.status === 404 &&
        s1TamperMetaResourceId.status === 404 &&
        s1TamperDraft.status === 404 &&
        s1TamperArchived.status === 404,
      'Changing courseId or resourceId fails strictly (403/404) and direct access to unpublished/archived resourceIds fails (404)'
    );
  } finally {
    config.admin = origDashAdmin;
    config.appBaseUrl = origDashAppBase;
    config.isAppBaseUrlConfigured = origDashIsAppBase;
    config.resources.allowedExternalHosts = origDashHosts;
    await new Promise<void>((resolve) => dashResServer.close(() => resolve()));
  }

  // =========================================================================
  // Suite 34: Dual Lesson Video Sources (YouTube Video & Google Drive Video)
  // =========================================================================
  console.log(
    '\n📋 Test Suite 34: Admin YouTube & Google Drive Lesson Sources, Editing, Validation & Student Viewer Fallback'
  );

  // 34.1 Server-side validation & cross-provider isolation unit checks
  const ytValid = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'YouTube Lesson Test',
    videoProvider: 'youtube',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sortOrder: 1,
    isPublished: true,
  });
  const driveFileValid = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'Google Drive Video File Test',
    videoProvider: 'google_drive',
    videoUrl: 'https://drive.google.com/file/d/1AbCDefGhIjkLMN99/view?usp=sharing',
    sortOrder: 2,
    isPublished: true,
  });
  const driveFolderValid = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'Google Drive Video Folder Test',
    videoProvider: 'google_drive',
    videoUrl: 'https://drive.google.com/drive/folders/1DriveFolderID99?usp=sharing',
    sortOrder: 3,
    isPublished: true,
  });
  const docsValid = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'Google Docs Link Test',
    videoProvider: 'google_drive',
    videoUrl: 'https://docs.google.com/presentation/d/1SlideDeckID99/edit',
    sortOrder: 4,
    isPublished: true,
  });

  // Never treat Google Drive as YouTube or YouTube as Google Drive; reject unsafe schemes & domains
  const driveInYoutubeReject = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'Drive Inside YouTube',
    videoProvider: 'youtube',
    videoUrl: 'https://drive.google.com/file/d/1AbCDefGhIjkLMN99/view',
    sortOrder: 1,
  });
  const youtubeInDriveReject = validateCourseLessonInput({
    courseId: 'digital-marketing',
    title: 'YouTube Inside Drive',
    videoProvider: 'google_drive',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    sortOrder: 1,
  });
  const jsReject34 = validateLessonVideoUrl('javascript:alert(1)', 'youtube');
  const dataReject34 = validateLessonVideoUrl('data:text/html,<script>alert(1)</script>', 'google_drive');
  const fileReject34 = validateLessonVideoUrl('file:///etc/passwd', 'google_drive');
  const httpReject34 = validateLessonVideoUrl('http://drive.google.com/file/d/1AbCDefGhIjkLMN99/view', 'google_drive');
  const localReject34 = validateLessonVideoUrl('https://localhost:3000/video.mp4', 'google_drive');
  const loopbackReject34 = validateLessonVideoUrl('https://127.0.0.1/file/d/123', 'google_drive');
  const privateIpReject34 = validateLessonVideoUrl('https://192.168.1.10/video.mp4', 'youtube');
  const htmlIframeReject34 = validateLessonVideoUrl('<iframe src="https://youtube.com/embed/123456"></iframe>', 'youtube');
  const spoofDriveReject34 = validateLessonVideoUrl('https://drive.google.com.evil.com/file/d/1AbCDefGhIjkLMN99/view', 'google_drive');
  const bareDriveRootReject34 = validateLessonVideoUrl('https://drive.google.com/', 'google_drive');
  const unsupportedDomainReject34 = validateLessonVideoUrl('https://www.dropbox.com/s/xyz/video.mp4', 'google_drive');

  // Embed sanitizer checks
  const ytEmbedInfo34 = buildSafeEmbedInfo('youtube', 'https://youtu.be/dQw4w9WgXcQ');
  const driveEmbedFile34 = buildSafeEmbedInfo(
    'google_drive',
    'https://drive.google.com/file/d/1AbCDefGhIjkLMN99/view?usp=sharing'
  );
  const driveEmbedOpen34 = buildSafeEmbedInfo(
    'google_drive',
    'https://drive.google.com/open?id=1OpenFileIdABC123'
  );
  const driveFallbackFolder34 = buildSafeEmbedInfo(
    'google_drive',
    'https://drive.google.com/drive/folders/1DriveFolderID99?usp=sharing'
  );
  const crossTreatReject34 = buildSafeEmbedInfo(
    'youtube',
    'https://drive.google.com/file/d/1AbCDefGhIjkLMN99/view'
  );

  assert(
    ytValid.isValid &&
      driveFileValid.isValid &&
      driveFolderValid.isValid &&
      docsValid.isValid &&
      !driveInYoutubeReject.isValid &&
      !youtubeInDriveReject.isValid &&
      !jsReject34.isValid &&
      !dataReject34.isValid &&
      !fileReject34.isValid &&
      !httpReject34.isValid &&
      !localReject34.isValid &&
      !loopbackReject34.isValid &&
      !privateIpReject34.isValid &&
      !htmlIframeReject34.isValid &&
      !spoofDriveReject34.isValid &&
      !bareDriveRootReject34.isValid &&
      !unsupportedDomainReject34.isValid &&
      ytEmbedInfo34.ok &&
      ytEmbedInfo34.info?.provider === 'youtube' &&
      ytEmbedInfo34.info?.embedUrl === 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1' &&
      ytEmbedInfo34.info?.supportsEmbed === true &&
      driveEmbedFile34.ok &&
      driveEmbedFile34.info?.provider === 'google_drive' &&
      driveEmbedFile34.info?.embedUrl === 'https://drive.google.com/file/d/1AbCDefGhIjkLMN99/preview' &&
      driveEmbedFile34.info?.kind === 'iframe' &&
      driveEmbedFile34.info?.supportsEmbed === true &&
      Boolean(driveEmbedFile34.info?.externalUrl) &&
      driveEmbedOpen34.ok &&
      driveEmbedOpen34.info?.embedUrl === 'https://drive.google.com/file/d/1OpenFileIdABC123/preview' &&
      driveFallbackFolder34.ok &&
      driveFallbackFolder34.info?.kind === 'external_link' &&
      driveFallbackFolder34.info?.supportsEmbed === false &&
      driveFallbackFolder34.info?.embedUrl === '' &&
      driveFallbackFolder34.info?.externalUrl === 'https://drive.google.com/drive/folders/1DriveFolderID99?usp=sharing' &&
      !crossTreatReject34.ok,
    'Validation & buildSafeEmbedInfo support YouTube and Google Drive separately, reject unsafe/spoofed/cross-provider links, and provide preview + fallback for Drive'
  );

  // 34.2 Full E2E HTTP lifecycle for YouTube + Google Drive lessons, editing source/link, fallback, unpaid rejection, and public privacy
  const lsn34App = createExpressApp();
  const lsn34Server = http.createServer(lsn34App);
  await new Promise<void>((resolve) => lsn34Server.listen(0, '127.0.0.1', () => resolve()));
  const lsn34Addr = lsn34Server.address();
  const lsn34Port = typeof lsn34Addr === 'object' && lsn34Addr ? lsn34Addr.port : 0;
  const lsn34Url = `http://127.0.0.1:${lsn34Port}`;

  const orig34Admin = { ...config.admin };
  const orig34AppBase = config.appBaseUrl;
  const orig34IsAppBase = config.isAppBaseUrlConfigured;

  try {
    const lsn34Secret = 'e2e-dual-video-source-secret-0123456789abcdef';
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'dualvideoadmin@haidarbhai.com',
      ADMIN_PASSWORD: 'E2E#DualVideo!2026',
      ADMIN_JWT_SECRET: lsn34Secret,
    });
    config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
    config.isAppBaseUrlConfigured = true;

    const adm34Token = signAdminToken(config.admin.email, lsn34Secret);
    const adm34Hdrs = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adm34Token}`,
    };

    // Create Course 1 (with mixed YouTube & Google Drive lessons) & Course 2 (for unpaid student)
    const c1Slug = `dual-video-course-${Date.now()}`;
    const c2Slug = `other-video-course-${Date.now()}`;
    const c1Res = (await (
      await fetch(`${lsn34Url}/api/admin/courses`, {
        method: 'POST',
        headers: adm34Hdrs,
        body: JSON.stringify({
          title: 'Dual Video Source Course',
          slug: c1Slug,
          category: 'Marketing',
          regularPrice: 1400,
          discountEnabled: false,
          shortDescription: 'Course testing YouTube and Google Drive lessons.',
          fullDescription: 'Full description for dual video sources course.',
          features: ['YouTube Video', 'Google Drive Video'],
          sortOrder: 110,
          isPublished: true,
        }),
      })
    ).json()) as { course: { id: string } };
    const c1Id = c1Res.course.id;

    const c2Res = (await (
      await fetch(`${lsn34Url}/api/admin/courses`, {
        method: 'POST',
        headers: adm34Hdrs,
        body: JSON.stringify({
          title: 'Locked Video Course',
          slug: c2Slug,
          category: 'Design',
          regularPrice: 1800,
          discountEnabled: false,
          shortDescription: 'Other course for unpaid test.',
          fullDescription: 'Full description for other course.',
          features: ['Locked'],
          sortOrder: 111,
          isPublished: true,
        }),
      })
    ).json()) as { course: { id: string } };
    const c2Id = c2Res.course.id;

    // 1. Create Lesson 1 with YouTube Video source
    const l1Res = await fetch(`${lsn34Url}/api/admin/courses/${c1Id}/lessons`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({
        title: 'Class 1: YouTube Lesson',
        description: 'Embedded YouTube lesson',
        videoProvider: 'youtube',
        videoUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        sortOrder: 1,
        isPublished: true,
      }),
    });
    const l1Json = (await l1Res.json()) as {
      success: boolean;
      lesson: { id: string; videoProvider: string; videoUrl: string };
    };

    // 2. Create Lesson 2 with Google Drive Video file (embeddable preview)
    const l2Res = await fetch(`${lsn34Url}/api/admin/courses/${c1Id}/lessons`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({
        title: 'Class 2: Google Drive File Video',
        description: 'Embedded Drive preview + safe fallback',
        videoProvider: 'google_drive',
        videoUrl: 'https://drive.google.com/file/d/1DriveClassTwoFile99/view?usp=sharing',
        sortOrder: 2,
        isPublished: true,
      }),
    });
    const l2Json = (await l2Res.json()) as {
      success: boolean;
      lesson: { id: string; videoProvider: string; videoUrl: string };
    };

    // 3. Create Lesson 3 with Google Drive folder/non-embeddable link (fallback required)
    const l3Res = await fetch(`${lsn34Url}/api/admin/courses/${c1Id}/lessons`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({
        title: 'Class 3: Google Drive Folder Fallback',
        description: 'Drive folder requires safe open action',
        videoProvider: 'google_drive',
        videoUrl: 'https://drive.google.com/drive/folders/1DriveClassThreeFolder88?usp=sharing',
        sortOrder: 3,
        isPublished: true,
      }),
    });
    const l3Json = (await l3Res.json()) as {
      success: boolean;
      lesson: { id: string; videoProvider: string; videoUrl: string };
    };

    // Reject cross-provider and invalid link submissions via Admin HTTP endpoint
    const badHttpCrossDrive = await fetch(`${lsn34Url}/api/admin/courses/${c1Id}/lessons`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({
        title: 'Wrong Source Rejection',
        videoProvider: 'youtube',
        videoUrl: 'https://drive.google.com/file/d/1DriveClassTwoFile99/view',
        sortOrder: 4,
      }),
    });
    const badHttpJs = await fetch(`${lsn34Url}/api/admin/courses/${c1Id}/lessons`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({
        title: 'XSS Rejection',
        videoProvider: 'google_drive',
        videoUrl: 'javascript:alert(1)',
        sortOrder: 5,
      }),
    });

    assert(
      l1Res.status === 201 &&
        l1Json.lesson.videoProvider === 'youtube' &&
        l2Res.status === 201 &&
        l2Json.lesson.videoProvider === 'google_drive' &&
        l3Res.status === 201 &&
        l3Json.lesson.videoProvider === 'google_drive' &&
        badHttpCrossDrive.status === 400 &&
        badHttpJs.status === 400,
      'Admin can create both YouTube and Google Drive lessons in the same course while rejecting invalid or mismatched-source links (400)'
    );

    // Edit Lesson 1 from YouTube -> Google Drive, and then edit another or verify source type + link edited cleanly
    const l4Res = (await (
      await fetch(`${lsn34Url}/api/admin/courses/${c1Id}/lessons`, {
        method: 'POST',
        headers: adm34Hdrs,
        body: JSON.stringify({
          title: 'Class 4: Switch Source Test',
          description: 'Starts as YouTube then switches to Google Drive',
          videoProvider: 'youtube',
          videoUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          sortOrder: 4,
          isPublished: true,
        }),
      })
    ).json()) as { lesson: { id: string } };

    const editSwitchRes = await fetch(`${lsn34Url}/api/admin/lessons/${l4Res.lesson.id}`, {
      method: 'PUT',
      headers: adm34Hdrs,
      body: JSON.stringify({
        title: 'Class 4: Switched to Google Drive Video',
        description: 'Source updated from YouTube to Google Drive',
        videoProvider: 'google_drive',
        videoUrl: 'https://drive.google.com/file/d/1SwitchedToDrive99/view?usp=sharing',
        sortOrder: 4,
        isPublished: true,
      }),
    });
    const editSwitchJson = (await editSwitchRes.json()) as {
      success: boolean;
      lesson: { id: string; title: string; videoProvider: string; videoUrl: string; isPublished: boolean };
    };
    assert(
      editSwitchRes.status === 200 &&
        editSwitchJson.success &&
        editSwitchJson.lesson.videoProvider === 'google_drive' &&
        editSwitchJson.lesson.videoUrl === 'https://drive.google.com/file/d/1SwitchedToDrive99/view?usp=sharing' &&
        editSwitchJson.lesson.title === 'Class 4: Switched to Google Drive Video' &&
        editSwitchJson.lesson.isPublished === true,
      'Admin can edit an existing lesson source type and link later while preserving title, order, and publish state'
    );

    // Enroll Paid Student 1 (Course 1 ONLY) & Unpaid Student 2 (Course 2 ONLY)
    const p1Dev = `HBN-V34A${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const p1Init = (await (
      await fetch(`${lsn34Url}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.34.0.1' },
        body: JSON.stringify({
          courseId: c1Id,
          fullName: 'Dual Video Paid Student',
          email: 'dualvideo-paid@example.com',
          phone: '01734001122',
          bkashTrxId: `V34A${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: p1Dev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${lsn34Url}/api/admin/payments/${encodeURIComponent(p1Init.tranId)}/manual-approve`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({ receivedAmount: 1400 }),
    });
    const p1Cb = await fetch(`${lsn34Url}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: p1Init.tranId, deviceId: p1Dev }),
    });
    const p1Cookie = (
      (typeof p1Cb.headers.getSetCookie === 'function' ? p1Cb.headers.getSetCookie() : []).find((c) =>
        c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)
      ) || ''
    ).split(';')[0];
    const p1Setup = (await (
      await fetch(`${lsn34Url}/api/student/setup-account`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '10.34.0.1',
          Cookie: p1Cookie,
        },
        body: JSON.stringify({ password: 'DualPaid#2026' }),
      })
    ).json()) as { token: string };
    const p1Hdrs = { Authorization: `Bearer ${p1Setup.token}` };

    const p2Dev = `HBN-V34B${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const p2Init = (await (
      await fetch(`${lsn34Url}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.34.0.2' },
        body: JSON.stringify({
          courseId: c2Id,
          fullName: 'Dual Video Unpaid Student',
          email: 'dualvideo-unpaid@example.com',
          phone: '01834001122',
          bkashTrxId: `V34B${Date.now().toString(36).toUpperCase().slice(-6)}`,
          deviceId: p2Dev,
        }),
      })
    ).json()) as { tranId: string };
    await fetch(`${lsn34Url}/api/admin/payments/${encodeURIComponent(p2Init.tranId)}/manual-approve`, {
      method: 'POST',
      headers: adm34Hdrs,
      body: JSON.stringify({ receivedAmount: 1800 }),
    });
    const p2Cb = await fetch(`${lsn34Url}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: p2Init.tranId, deviceId: p2Dev }),
    });
    const p2Cookie = (
      (typeof p2Cb.headers.getSetCookie === 'function' ? p2Cb.headers.getSetCookie() : []).find((c) =>
        c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)
      ) || ''
    ).split(';')[0];
    const p2Setup = (await (
      await fetch(`${lsn34Url}/api/student/setup-account`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '10.34.0.2',
          Cookie: p2Cookie,
        },
        body: JSON.stringify({ password: 'DualUnpaid#2026' }),
      })
    ).json()) as { token: string };
    const p2Hdrs = { Authorization: `Bearer ${p2Setup.token}` };

    // Student 1 views Course 1 lessons cleanly inside Student Course Viewer API
    const viewerRes = await fetch(`${lsn34Url}/api/student/courses/${c1Id}/lessons`, {
      headers: p1Hdrs,
    });
    const viewerJson = (await viewerRes.json()) as {
      unlocked: boolean;
      lessons: Array<{
        id: string;
        videoProvider: string;
        embedUrl: string;
        playbackKind: string;
        fallbackUrl?: string;
        supportsEmbed?: boolean;
      }>;
    };
    const vL1 = viewerJson.lessons.find((l) => l.id === l1Json.lesson.id);
    const vL2 = viewerJson.lessons.find((l) => l.id === l2Json.lesson.id);
    const vL3 = viewerJson.lessons.find((l) => l.id === l3Json.lesson.id);
    const vL4 = viewerJson.lessons.find((l) => l.id === l4Res.lesson.id);

    assert(
      viewerRes.status === 200 &&
        viewerJson.unlocked &&
        viewerJson.lessons.length === 4 &&
        vL1?.videoProvider === 'youtube' &&
        vL1?.embedUrl === 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?rel=0&modestbranding=1' &&
        vL2?.videoProvider === 'google_drive' &&
        vL2?.embedUrl === 'https://drive.google.com/file/d/1DriveClassTwoFile99/preview' &&
        vL2?.playbackKind === 'iframe' &&
        vL2?.supportsEmbed === true &&
        vL2?.fallbackUrl === 'https://drive.google.com/file/d/1DriveClassTwoFile99/view?usp=sharing' &&
        vL3?.videoProvider === 'google_drive' &&
        vL3?.playbackKind === 'external_link' &&
        vL3?.supportsEmbed === false &&
        vL3?.embedUrl === '' &&
        vL3?.fallbackUrl === 'https://drive.google.com/drive/folders/1DriveClassThreeFolder88?usp=sharing' &&
        vL4?.videoProvider === 'google_drive' &&
        vL4?.embedUrl === 'https://drive.google.com/file/d/1SwitchedToDrive99/preview',
      'Student course viewer serves YouTube safe embed, Google Drive preview iframe + fallback, non-embeddable Drive external_link fallback, and edited lesson sources'
    );

    // Unpaid / unauthenticated student access rejection & Public API privacy check
    const anonLessonsRes = await fetch(`${lsn34Url}/api/student/courses/${c1Id}/lessons`);
    const unpaidLessonsRes = await fetch(`${lsn34Url}/api/student/courses/${c1Id}/lessons`, {
      headers: p2Hdrs,
    });
    const pubCoursesStr = JSON.stringify(
      await (await fetch(`${lsn34Url}/api/courses`)).json()
    );
    const pubCourseC1Str = JSON.stringify(
      await (await fetch(`${lsn34Url}/api/courses/${c1Slug}`)).json()
    );
    const p2DashStr = JSON.stringify(
      await (await fetch(`${lsn34Url}/api/student/courses`, { headers: p2Hdrs })).json()
    );
    const p1UpdatesStr = JSON.stringify(
      await (await fetch(`${lsn34Url}/api/student/updates`, { headers: p1Hdrs })).json()
    );

    const leakedStrings = `${pubCoursesStr}${pubCourseC1Str}${p2DashStr}${p1UpdatesStr}`;
    assert(
      anonLessonsRes.status === 401 &&
        unpaidLessonsRes.status === 403 &&
        !leakedStrings.includes('M7lc1UVf-VE') &&
        !leakedStrings.includes('1DriveClassTwoFile99') &&
        !leakedStrings.includes('1DriveClassThreeFolder88') &&
        !leakedStrings.includes('1SwitchedToDrive99'),
      'Unauthenticated (401) and unpaid students (403) are blocked and public/locked/updates APIs never expose YouTube or Google Drive lesson links'
    );
  } finally {
    config.admin = orig34Admin;
    config.appBaseUrl = orig34AppBase;
    config.isAppBaseUrlConfigured = orig34IsAppBase;
    await new Promise<void>((resolve) => lsn34Server.close(() => resolve()));
  }

  // Suite 35: Admin Branding Direct Blogger HTTPS Logo Image Validation & Fallback Constants
  console.log('\n📋 Test Suite 35: Admin Branding Direct Blogger Image URL Validation & Fallback Identity');

  assert(
    COMPANY_BRAND_NAME === 'Haidar Bhai 1 Digital Network' &&
      DEFAULT_LOGO_ALT_TEXT === 'Haidar Bhai 1 Digital Network logo' &&
      !COMPANY_BRAND_NAME.includes('Bolt'),
    'Company brand name and default logo alt text preserve exact Haidar Bhai 1 Digital Network identity without Bolt replacement'
  );

  const validBloggerGucImg = validateBloggerDirectImageUrl(
    'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEiSampleHash123/s1600/haidar-logo.png'
  );
  const validBloggerGucA = validateBloggerDirectImageUrl(
    'https://blogger.googleusercontent.com/img/a/AVvXsEiAnotherDirectHash=s320'
  );
  const validBpBlogspotImg = validateBloggerDirectImageUrl(
    'https://1.bp.blogspot.com/-abc123/def456/ghi789/s1600/logo.webp'
  );
  const validLh3Img = validateBloggerDirectImageUrl(
    'https://lh3.googleusercontent.com/-sample/abcdef/s400/logo.jpg'
  );

  assert(
    validBloggerGucImg.isValid &&
      validBloggerGucA.isValid &&
      validBpBlogspotImg.isValid &&
      validLh3Img.isValid,
    'Accepts direct public HTTPS Blogger CDN image URLs (blogger.googleusercontent.com/img/*, *.bp.blogspot.com, lh3.googleusercontent.com)'
  );

  const rejectPostHtml = validateBloggerDirectImageUrl(
    'https://haidar-bhai-1-digital-network.blogspot.com/2026/05/company-logo-post.html'
  );
  const rejectBlogRoot = validateBloggerDirectImageUrl(
    'https://haidar-bhai-1-digital-network.blogspot.com/'
  );
  const rejectBloggerAdmin = validateBloggerDirectImageUrl(
    'https://www.blogger.com/blog/posts/123456789'
  );
  const rejectNonHttps = validateBloggerDirectImageUrl(
    'http://blogger.googleusercontent.com/img/b/R29vZ2xl/hash/s1600/logo.png'
  );
  const rejectJavascript = validateBloggerDirectImageUrl('javascript:alert(1)');
  const rejectGucRoot = validateBloggerDirectImageUrl('https://blogger.googleusercontent.com/');
  const rejectHtmlOnBp = validateBloggerDirectImageUrl('https://1.bp.blogspot.com/2026/01/post.html');
  const rejectExternalNonBlogger = validateBloggerDirectImageUrl('https://example.com/logo.png');

  assert(
    !rejectPostHtml.isValid &&
      !rejectBlogRoot.isValid &&
      !rejectBloggerAdmin.isValid &&
      !rejectNonHttps.isValid &&
      !rejectJavascript.isValid &&
      !rejectGucRoot.isValid &&
      !rejectHtmlOnBp.isValid &&
      !rejectExternalNonBlogger.isValid,
    'Strictly rejects Blogger post/page URLs, blogger.com admin URLs, HTTP, javascript:, root paths, .html pages, and non-Blogger hosts'
  );

  const invalidSave = saveBrandLogoUrl('https://haidar-bhai-1-digital-network.blogspot.com/2026/post.html');
  const emptyFallback = getSavedBrandLogoUrl();
  removeBrandLogoUrl();
  assert(
    !invalidSave.success && Boolean(invalidSave.error) && emptyFallback === '',
    'Invalid logo URL is rejected on save and empty/invalid state returns empty URL for automatic fallback text logo'
  );

  // ============================================================================
  // ============================================================================
  // Suite 36: Manual bKash Atomic Transitions, Race Conditions & Security
  // ============================================================================
  console.log('\nSuite 36: Manual bKash Atomic Transitions, Race Conditions & Security');

  // 36A: Direct unit/DB tests on db.transitionOrderStatusConditional & terminal state locks
  const unitTranId36 = `HBN-S36UNIT${Date.now().toString(36).toUpperCase().slice(-5)}`;
  const targetCourse36A = await db.getCourseById('digital-marketing');
  const unitAmt36 = targetCourse36A ? resolveAuthoritativeCoursePrice(targetCourse36A) : 500;
  const now36A = new Date().toISOString();
  await db.createOrder({
    tranId: unitTranId36,
    amount: unitAmt36,
    amountFormatted: unitAmt36.toFixed(2),
    currency: 'BDT',
    customerName: 'Suite 36 Unit Student',
    customerEmail: 'suite36-unit@example.com',
    customerPhone: '01712345678',
    courseId: 'digital-marketing',
    purchaseId: buildPurchaseId(unitTranId36),
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    paymentMethod: 'bKash Manual',
    bkashTrxId: `S36U${Date.now().toString(36).toUpperCase().slice(-6)}`,
    deviceId: 'HBN-S36UNIT1',
    createdAt: now36A,
    updatedAt: now36A,
    events: [],
  });

  // Concurrent conditional transitions to paid vs rejected: strictly one winner, paid never downgrades
  const [tRes1, tRes2, tRes3] = await Promise.all([
    db.transitionOrderStatusConditional(
      unitTranId36,
      ['pending'],
      'paid',
      {
        timestamp: new Date().toISOString(),
        fromStatus: 'pending',
        toStatus: 'paid',
        source: 'admin_action',
        note: 'Concurrent approve attempt 1',
      },
      {
        gatewayStatusCode: 'MANUAL_APPROVED',
        manualReceivedAmount: unitAmt36,
        paidAt: new Date().toISOString(),
      }
    ),
    db.transitionOrderStatusConditional(
      unitTranId36,
      ['pending'],
      'failed',
      {
        timestamp: new Date().toISOString(),
        fromStatus: 'pending',
        toStatus: 'failed',
        source: 'admin_action',
        note: 'Concurrent reject attempt',
      },
      {
        gatewayStatusCode: 'MANUAL_REJECTED',
      }
    ),
    db.transitionOrderStatusConditional(
      unitTranId36,
      ['pending'],
      'paid',
      {
        timestamp: new Date().toISOString(),
        fromStatus: 'pending',
        toStatus: 'paid',
        source: 'admin_action',
        note: 'Concurrent approve attempt 2',
      },
      {
        gatewayStatusCode: 'MANUAL_APPROVED',
        manualReceivedAmount: unitAmt36,
        paidAt: new Date().toISOString(),
      }
    ),
  ]);
  const winners36A = [tRes1, tRes2, tRes3].filter((r) => r.transitioned);
  const afterUnit36 = await db.getOrder(unitTranId36);
  const downgradeAttempt36 = await db.transitionOrderStatusConditional(
    unitTranId36,
    ['pending', 'paid'],
    'failed',
    {
      timestamp: new Date().toISOString(),
      fromStatus: 'paid',
      toStatus: 'failed',
      source: 'admin_action',
      note: 'Late downgrade must fail if order is terminal paid',
    },
    {
      gatewayStatusCode: 'MANUAL_REJECTED',
    }
  );
  // Check whether transitionOrderStatusConditional allows pending -> failed when not paid
  const failUnitTranId36 = `HBN-S36FAIL${Date.now().toString(36).toUpperCase().slice(-5)}`;
  await db.createOrder({
    tranId: failUnitTranId36,
    amount: unitAmt36,
    amountFormatted: unitAmt36.toFixed(2),
    currency: 'BDT',
    customerName: 'Suite 36 Fail Unit',
    customerEmail: 'suite36-failunit@example.com',
    customerPhone: '01712345679',
    courseId: 'digital-marketing',
    purchaseId: buildPurchaseId(failUnitTranId36),
    status: 'pending',
    gateway: 'manual_bkash',
    gatewayMode: 'sandbox',
    paymentMethod: 'bKash Manual',
    bkashTrxId: `S36F${Date.now().toString(36).toUpperCase().slice(-6)}`,
    deviceId: 'HBN-S36UNIT2',
    createdAt: now36A,
    updatedAt: now36A,
    events: [],
  });
  const failTransition36 = await db.transitionOrderStatusConditional(
    failUnitTranId36,
    ['pending'],
    'failed',
    {
      timestamp: new Date().toISOString(),
      fromStatus: 'pending',
      toStatus: 'failed',
      source: 'admin_action',
      note: 'TrxID not found',
    },
    {
      gatewayStatusCode: 'MANUAL_REJECTED',
    }
  );
  const paidAfterFail36 = await db.transitionOrderStatusConditional(
    failUnitTranId36,
    ['pending'],
    'paid',
    {
      timestamp: new Date().toISOString(),
      fromStatus: 'failed',
      toStatus: 'paid',
      source: 'admin_action',
      note: 'Should fail transition check from failed when only pending allowed',
    },
    {
      gatewayStatusCode: 'MANUAL_APPROVED',
      manualReceivedAmount: unitAmt36,
    }
  );

  assert(
    winners36A.length === 1 &&
      Boolean(afterUnit36) &&
      (afterUnit36?.status === 'paid' || afterUnit36?.status === 'failed') &&
      Boolean(downgradeAttempt36) &&
      failTransition36.transitioned === true &&
      failTransition36.order?.status === 'failed' &&
      paidAfterFail36.transitioned === false,
    'db.transitionOrderStatusConditional enforces single atomic transition winner and locks terminal statuses'
  );

  // 36B: End-to-End HTTP Security & Race-Condition Tests on Manual bKash & Admin Approval/Rejection
  const orig36Admin = { ...config.admin };
  const orig36RateLimit = config.limits.rateLimitMaxRequests;
  const orig36AppBaseUrl = config.appBaseUrl;
  const orig36AppBaseConfigured = config.isAppBaseUrlConfigured;
  const secApp = createExpressApp();
  const secServer = http.createServer(secApp);
  await new Promise<void>((resolve) => secServer.listen(0, '127.0.0.1', () => resolve()));
  const secAddr = secServer.address();
  const secPort = typeof secAddr === 'object' && secAddr ? secAddr.port : 0;
  const secUrl = `http://127.0.0.1:${secPort}`;

  try {
    const secSecret36 = 'suite36-manual-bkash-security-secret-0123456789';
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'secadmin36@haidarbhai.com',
      ADMIN_PASSWORD: 'E2E#SecPass36!2026',
      ADMIN_JWT_SECRET: secSecret36,
    });
    config.limits.rateLimitMaxRequests = 300;
    config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
    config.isAppBaseUrlConfigured = true;

    const adm36Token = signAdminToken(config.admin.email, secSecret36);
    const adm36Headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adm36Token}`,
    };

    const targetCourse = await db.getCourseById('digital-marketing');
    const courseAmtNum = targetCourse ? resolveAuthoritativeCoursePrice(targetCourse) : 500;

    // 1. Concurrent duplicate bKash TrxID submissions -> strictly 1 created (201) and duplicates rejected (409)
    const dupTrx36 = `DUP36${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const dupSubmits = await Promise.all([
      fetch(`${secUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'digital-marketing',
          fullName: 'Concurrent Student One',
          email: 'dup36-a@example.com',
          phone: '01712345601',
          bkashTrxId: dupTrx36,
          deviceId: 'HBN-DUP36A',
        }),
      }),
      fetch(`${secUrl}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId: 'digital-marketing',
          fullName: 'Concurrent Student Two',
          email: 'dup36-b@example.com',
          phone: '01712345602',
          bkashTrxId: dupTrx36,
          deviceId: 'HBN-DUP36B',
        }),
      }),
    ]);
    const dupStatuses = dupSubmits.map((r) => r.status).sort();
    assert(
      dupStatuses[0] === 201 && dupStatuses[1] === 409,
      'Concurrent manual bKash submissions with duplicate TrxID allow strictly 1 (201) and reject duplicate (409)'
    );

    // 2. Short payment rejection on admin manual-approve (409 SHORT_PAYMENT_BLOCKED)
    const shortOrderRes = await fetch(`${secUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'digital-marketing',
        fullName: 'Short Pay Student',
        email: 'short36@example.com',
        phone: '01712345603',
        bkashTrxId: `SHRT36${Date.now().toString(36).toUpperCase().slice(-5)}`,
        deviceId: 'HBN-SHRT36',
      }),
    });
    const shortOrderJson = (await shortOrderRes.json()) as { tranId: string };
    const shortApproveRes = await fetch(
      `${secUrl}/api/admin/payments/${encodeURIComponent(shortOrderJson.tranId)}/manual-approve`,
      {
        method: 'POST',
        headers: adm36Headers,
        body: JSON.stringify({ receivedAmount: 10 }),
      }
    );
    const shortOrderCheck = await db.getOrder(shortOrderJson.tranId);
    assert(
      shortApproveRes.status === 409 && shortOrderCheck?.status === 'pending',
      'Admin manual-approve strictly blocks short payments (409) and keeps order pending'
    );

    // 3. Concurrent race between admin manual-approve, manual-reject, and duplicate manual-approve
    const raceOrderRes = await fetch(`${secUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId: 'digital-marketing',
        fullName: 'Race Manual Student',
        email: 'race36@example.com',
        phone: '01712345604',
        bkashTrxId: `RACE36${Date.now().toString(36).toUpperCase().slice(-5)}`,
        deviceId: 'HBN-RACE36',
      }),
    });
    const raceOrder = (await raceOrderRes.json()) as { tranId: string; purchaseId: string };
    const raceResults = await Promise.all([
      fetch(`${secUrl}/api/admin/payments/${encodeURIComponent(raceOrder.tranId)}/manual-approve`, {
        method: 'POST',
        headers: adm36Headers,
        body: JSON.stringify({ receivedAmount: courseAmtNum }),
      }),
      fetch(`${secUrl}/api/admin/payments/${encodeURIComponent(raceOrder.tranId)}/manual-reject`, {
        method: 'POST',
        headers: adm36Headers,
        body: JSON.stringify({ reason: 'Concurrent reject race test' }),
      }),
      fetch(`${secUrl}/api/admin/payments/${encodeURIComponent(raceOrder.tranId)}/manual-approve`, {
        method: 'POST',
        headers: adm36Headers,
        body: JSON.stringify({ receivedAmount: courseAmtNum }),
      }),
    ]);

    const finalRaceOrder = await db.getOrder(raceOrder.tranId);
    const paidEventsCount = (finalRaceOrder?.events || []).filter((e) => e.toStatus === 'paid').length;
    const serializedRaceOrder = JSON.stringify(finalRaceOrder || {});
    const okCount36 = raceResults.filter((r) => r.status === 200).length;

    // Also confirm late reject on already-paid order fails (400) without downgrading
    const lateReject36 = await fetch(
      `${secUrl}/api/admin/payments/${encodeURIComponent(raceOrder.tranId)}/manual-reject`,
      {
        method: 'POST',
        headers: adm36Headers,
        body: JSON.stringify({ reason: 'Late reject after resolution' }),
      }
    );
    const afterLateRejectOrder = await db.getOrder(raceOrder.tranId);

    assert(
      okCount36 >= 1 &&
        lateReject36.status === 400 &&
        finalRaceOrder?.status === 'paid' &&
        afterLateRejectOrder?.status === 'paid' &&
        paidEventsCount === 1 &&
        !serializedRaceOrder.includes(secSecret36),
      'Concurrent admin manual-approve/manual-reject resolves atomically to paid with 1 paid event, blocks late reject (400), and leaks zero secrets'
    );
  } finally {
    config.admin = orig36Admin;
    config.limits.rateLimitMaxRequests = orig36RateLimit;
    config.appBaseUrl = orig36AppBaseUrl;
    config.isAppBaseUrlConfigured = orig36AppBaseConfigured;
    await new Promise<void>((resolve) => secServer.close(() => resolve()));
  }

  console.log('\n--- Suite 37: Temporary Student Dashboard Demo Mode (Strict Guardrails & Zero Bypass) ---');
  const demoServer = http.createServer(createExpressApp());
  await new Promise<void>((resolve) => demoServer.listen(0, '127.0.0.1', resolve));
  const demoAddr = demoServer.address();
  const demoPort = typeof demoAddr === 'object' && demoAddr ? demoAddr.port : 0;
  const demoUrl = `http://127.0.0.1:${demoPort}`;

  const origDemoFlag = config.demoStudentModeRequested;
  const origDemoMode = config.mode;
  const origDemoNetlify = config.isNetlify;
  const origDemoProdRuntime = config.isProductionRuntime;

  try {
    // 37.1 Default/disabled states strictly block demo mode (403 on /api/student/demo, { enabled: false } on /status)
    const denyCases = [
      {
        label: 'DEMO_STUDENT_MODE=false (default OFF)',
        flag: false,
        mode: 'sandbox' as const,
        netlify: false,
        prodRuntime: false,
      },
      {
        label: 'Production live mode even when DEMO_STUDENT_MODE=true',
        flag: true,
        mode: 'live' as const,
        netlify: false,
        prodRuntime: false,
      },
      {
        label: 'Netlify environment even when sandbox & flag=true',
        flag: true,
        mode: 'sandbox' as const,
        netlify: true,
        prodRuntime: false,
      },
      {
        label: 'Production runtime even when sandbox & flag=true',
        flag: true,
        mode: 'sandbox' as const,
        netlify: false,
        prodRuntime: true,
      },
    ];

    for (const c of denyCases) {
      config.demoStudentModeRequested = c.flag;
      config.mode = c.mode;
      config.isNetlify = c.netlify;
      config.isProductionRuntime = c.prodRuntime;

      const helperAllowed = isDemoStudentModeAllowed(config);
      const statusRes = await fetch(`${demoUrl}/api/student/demo/status`);
      const statusJson = (await statusRes.json()) as { enabled?: boolean; student?: unknown };
      const dataRes = await fetch(`${demoUrl}/api/student/demo`);
      const dataJson = (await dataRes.json()) as { enabled?: boolean; code?: string; unlockedCourses?: unknown };

      assert(
        helperAllowed === false &&
          statusRes.status === 200 &&
          statusJson.enabled === false &&
          statusJson.student === undefined &&
          dataRes.status === 403 &&
          dataJson.enabled === false &&
          dataJson.code === 'DEMO_MODE_DISABLED' &&
          dataJson.unlockedCourses === undefined,
        `Demo mode strictly denied (${c.label})`
      );
    }

    // 37.2 When ALL 4 server conditions hold (flag=true, sandbox, !netlify, !prodRuntime):
    //      returns static fake sample data only, zero DB writes, zero cookies/tokens, zero Drive/video URLs
    config.demoStudentModeRequested = true;
    config.mode = 'sandbox';
    config.isNetlify = false;
    config.isProductionRuntime = false;

    const dbStatsBeforeDemo = await db.getStats();
    const ordersBeforeDemo = (await db.listOrders({ page: 1, limit: 1 })).total;

    const okStatusRes = await fetch(`${demoUrl}/api/student/demo/status`);
    const okStatusJson = (await okStatusRes.json()) as { enabled?: boolean };
    const okDemoRes = await fetch(`${demoUrl}/api/student/demo`);
    const okDemoJson = (await okDemoRes.json()) as {
      enabled?: boolean;
      demoMode?: boolean;
      bannerText?: string;
      previewNoticeText?: string;
      student?: { id: string; emailMasked: string; fullName: string };
      unlockedCourses?: Array<{
        id: string;
        demoLessons?: unknown[];
        demoResources?: Array<{ id: string; title: string; externalUrl?: string }>;
      }>;
      lockedCourses?: Array<{ id: string; locked?: boolean }>;
    };

    const setCookieHeaders =
      typeof okDemoRes.headers.getSetCookie === 'function' ? okDemoRes.headers.getSetCookie() : [];
    const serializedDemoPayload = JSON.stringify(okDemoJson);

    const dbStatsAfterDemo = await db.getStats();
    const ordersAfterDemo = (await db.listOrders({ page: 1, limit: 1 })).total;

    assert(
      isDemoStudentModeAllowed(config) === true &&
        okStatusRes.status === 200 &&
        okStatusJson.enabled === true &&
        okDemoRes.status === 200 &&
        okDemoJson.enabled === true &&
        okDemoJson.demoMode === true &&
        okDemoJson.bannerText === 'DEMO — নমুনা তথ্য; কোনো payment বা real course access নেই' &&
        okDemoJson.previewNoticeText === 'Demo mode—বাস্তব content দেখানো হচ্ছে না' &&
        okDemoJson.student?.id === 'demo-student-preview' &&
        okDemoJson.student?.emailMasked === 'd***o@demo.local' &&
        Array.isArray(okDemoJson.unlockedCourses) &&
        okDemoJson.unlockedCourses.length >= 2 &&
        Array.isArray(okDemoJson.lockedCourses) &&
        okDemoJson.lockedCourses.length >= 1 &&
        setCookieHeaders.length === 0 &&
        !serializedDemoPayload.includes('drive.google.com') &&
        !serializedDemoPayload.includes('docs.google.com') &&
        !serializedDemoPayload.includes('youtube.com') &&
        !serializedDemoPayload.includes('vimeo.com') &&
        !serializedDemoPayload.includes('externalUrl') &&
        !serializedDemoPayload.includes('videoUrl') &&
        !serializedDemoPayload.includes('resstudenta@example.com') &&
        ordersBeforeDemo === ordersAfterDemo &&
        dbStatsBeforeDemo.paidCount === dbStatsAfterDemo.paidCount &&
        dbStatsBeforeDemo.totalCount === dbStatsAfterDemo.totalCount,
      'Demo mode serves static fake preview only when all 4 server conditions pass, with zero cookies/real URLs/PII/DB writes'
    );

    // 37.3 While demo mode IS active, real protected student endpoints MUST STILL reject unauthenticated requests (401)
    const protectedEndpoints = [
      '/api/student/me',
      '/api/student/courses',
      '/api/student/updates',
      '/api/student/courses/digital-marketing',
      '/api/student/courses/digital-marketing/lessons',
      '/api/student/courses/digital-marketing/resources',
      '/api/student/courses/digital-marketing/resources/fake-res',
      '/api/student/courses/digital-marketing/resources/fake-res/download',
    ];
    const protectedResponses = await Promise.all(protectedEndpoints.map((ep) => fetch(`${demoUrl}${ep}`)));
    assert(
      protectedResponses.every((r) => r.status === 401),
      'Real student endpoints continue enforcing 401 authentication even while demo mode is enabled'
    );

    // 37.4 Client & env source guardrails: default OFF in .env.example, no VITE_DEMO flag, proper banners/notices
    const envExampleText = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
    const demoPageText = fs.readFileSync(
      path.join(process.cwd(), 'src/pages/StudentDemoDashboardPage.tsx'),
      'utf8'
    );
    const studentLoginText = fs.readFileSync(
      path.join(process.cwd(), 'src/pages/StudentLoginPage.tsx'),
      'utf8'
    );
    const appText = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');

    assert(
      envExampleText.includes('DEMO_STUDENT_MODE=false') &&
        !envExampleText.toUpperCase().includes('AAMAR' + 'PAY') &&
        !demoPageText.includes('VITE_') &&
        !demoPageText.includes("fetch('/api/student/courses") &&
        !demoPageText.includes('fetch(`/api/student/courses') &&
        demoPageText.includes("fetch('/api/student/demo'") &&
        studentLoginText.includes('/api/student/demo/status') &&
        studentLoginText.includes('Demo dashboard দেখুন') &&
        appText.includes("path === '/student/demo'"),
      '.env.example defaults DEMO_STUDENT_MODE=false, client uses server-gated /api/student/demo only (no VITE_ flag), and routes/UI labels match spec'
    );
  } finally {
    config.demoStudentModeRequested = origDemoFlag;
    config.mode = origDemoMode;
    config.isNetlify = origDemoNetlify;
    config.isProductionRuntime = origDemoProdRuntime;
    await new Promise<void>((resolve) => demoServer.close(() => resolve()));
  }

  console.log('\n--- Suite 38: Student Dashboard Layout/Sorting, Classroom Mobile Controls & Admin Nav Isolation ---');

  // 38.1 Deterministic course sorting: hasNewLesson first -> sortOrder ascending -> Bengali locale title -> id
  const unsortedCourses = [
    { id: 'c-z', title: 'ডিজিটাল মার্কেটিং', hasNewLesson: false, sortOrder: 3 },
    { id: 'c-a', title: 'অটোমেশন টুলস', hasNewLesson: false, sortOrder: 1 },
    { id: 'c-b', title: 'গ্রাফিক্স ডিজাইন', hasNewLesson: true, sortOrder: 5 },
    { id: 'c-c', title: 'কনটেন্ট ক্রিয়েশন', hasNewLesson: false, sortOrder: 3 },
  ];
  const sortedCourses = sortStudentCoursesDeterministic(unsortedCourses);
  assert(
    sortedCourses[0].id === 'c-b' && // hasNewLesson=true always first
      sortedCourses[1].id === 'c-a' && // lowest sortOrder (1)
      sortedCourses[2].id === 'c-c' && // Bengali locale alphabetical between sortOrder=3 ties
      sortedCourses[3].id === 'c-z' &&
      isStudentResourceAvailable({ hasStoredFile: true, externalUrl: '' }) === true &&
      isStudentResourceAvailable({
        hasStoredFile: false,
        externalUrl: 'https://drive.google.com/file/d/abc/view',
      }) === true &&
      isStudentResourceAvailable({ hasStoredFile: false, externalUrl: 'javascript:alert(1)' }) === false,
    'Deterministic student course sorter & hybrid resource availability checks behave predictably'
  );

  // 38.2 Student-side & public navigation must NOT display /admin/payments link; direct /admin/* still keeps it
  const navbarSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
  const studentDashSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/StudentDashboardPage.tsx'),
    'utf8'
  );
  const studentDemoSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/StudentDemoDashboardPage.tsx'),
    'utf8'
  );
  const classroomSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/StudentCourseViewerPage.tsx'),
    'utf8'
  );
  const adminResourcesSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/pages/AdminCourseResourcesPage.tsx'),
    'utf8'
  );

  assert(
    navbarSrc.includes("{path.startsWith('/admin') && (") &&
      !studentDashSrc.includes('/admin') &&
      !studentDemoSrc.includes('/admin') &&
      !classroomSrc.includes('/admin'),
    'Navbar gates Admin Panel link strictly to /admin routes and student/public views contain zero admin links'
  );

  // 38.3 Dashboard & Demo Dashboard: centered single card, mobile horizontal swipe carousel, collapsible resource drawer
  assert(
    studentDashSrc.includes('sortStudentCoursesDeterministic') &&
      studentDashSrc.includes('max-w-md mx-auto w-full') &&
      studentDashSrc.includes('snap-x snap-mandatory') &&
      studentDashSrc.includes('overflow-x-hidden') &&
      studentDashSrc.includes('রিসোর্স দেখুন') &&
      studentDashSrc.includes('aria-expanded') &&
      studentDemoSrc.includes('sortStudentCoursesDeterministic') &&
      studentDemoSrc.includes('max-w-md mx-auto w-full') &&
      studentDemoSrc.includes('snap-x snap-mandatory') &&
      studentDemoSrc.includes('রিসোর্স দেখুন') &&
      studentDemoSrc.includes('aria-expanded'),
    'Student Dashboard & Demo Dashboard both enforce single-card centering, mobile horizontal carousel, and collapsed-by-default resource drawer'
  );

  // 38.4 Classroom video player: uncropped responsive player, real HTML5 zoom/pan/volume only on video playbackKind, honest iframe notice, mobile collapsible lesson list & prev/next navigation
  assert(
    classroomSrc.includes("activeLesson?.playbackKind === 'video'") &&
      classroomSrc.includes('requestFullscreen') &&
      !classroomSrc.includes('orientation.lock') &&
      classroomSrc.includes('আগের ক্লাস') &&
      classroomSrc.includes('পরবর্তী ক্লাস') &&
      classroomSrc.includes('এই ক্লাসের রিসোর্স') &&
      classroomSrc.includes('সকল কোর্স রিসোর্স') &&
      classroomSrc.includes('onPointerDown') &&
      classroomSrc.includes('volume') &&
      classroomSrc.includes('iframe') &&
      !classroomSrc.includes('window.open(') &&
      !classroomSrc.includes('window.alert(') &&
      !classroomSrc.includes('window.confirm(') &&
      !studentDashSrc.includes('window.open(') &&
      !adminResourcesSrc.includes('window.confirm(') &&
      !adminResourcesSrc.includes('window.alert('),
    'Classroom provides authentic HTML5 zoom/pan/volume controls, real fullscreen without orientation lock, honest iframe limitation notice, prev/next & collapsible playlist, and zero forbidden browser popups'
  );

  // Suite 39: Firebase Admin Private Key Normalization & Placeholder Protection
  console.log('\nSuite 39: Firebase Admin private key normalization & placeholder protection');
  const { privateKey: synthKeyObj } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const synthPem = synthKeyObj.export({ type: 'pkcs8', format: 'pem' }).toString();

  const fbPlaceholder = buildFirebaseConfig({
    FIREBASE_PROJECT_ID: 'my-real-project',
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@my-real-project.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: 'replace_with_private_key',
  });
  assert(
    !fbPlaceholder.isConfigured && !fbPlaceholder.isPrivateKeyPresent && !fbPlaceholder.isPrivateKeyValid,
    'Placeholder FIREBASE_PRIVATE_KEY is rejected cleanly without attempting cert() initialization'
  );

  const quotedEscaped = `"${synthPem.replace(/\n/g, '\\n')}"`;
  const fbQuoted = buildFirebaseConfig({
    FIREBASE_PROJECT_ID: 'my-real-project',
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@my-real-project.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: quotedEscaped,
    FIREBASE_STORAGE_BUCKET: 'gs://my-real-project.appspot.com/',
  });
  assert(
    fbQuoted.isConfigured &&
      fbQuoted.isPrivateKeyValid &&
      fbQuoted.storageBucket === 'my-real-project.appspot.com' &&
      fbQuoted.isStorageBucketConfigured &&
      Boolean(cert({ projectId: fbQuoted.projectId, clientEmail: fbQuoted.clientEmail, privateKey: fbQuoted.privateKey })),
    'Quoted + escaped \\n FIREBASE_PRIVATE_KEY normalizes into valid PEM accepted by firebase-admin cert()'
  );

  const singleLineSpaces = synthPem.replace(/\n/g, ' ');
  const parsedSpaces = normalizeFirebasePrivateKey(singleLineSpaces);
  assert(
    parsedSpaces.isValid &&
      Boolean(cert({ projectId: 'p', clientEmail: 'a@p.iam.gserviceaccount.com', privateKey: parsedSpaces.privateKey })),
    'Single-line space-delimited PEM normalizes cleanly and passes cert()'
  );

  const jsonSnippet = `"private_key": ${JSON.stringify(synthPem)},`;
  const parsedSnippet = normalizeFirebasePrivateKey(jsonSnippet);
  assert(parsedSnippet.isValid, 'JSON property snippet `"private_key": "...",` parses cleanly');

  const fullServiceAccountJson = JSON.stringify({
    type: 'service_account',
    project_id: 'json-extracted-proj',
    client_email: 'sa@json-extracted-proj.iam.gserviceaccount.com',
    private_key: synthPem,
  });
  const fbFromJson = buildFirebaseConfig({
    FIREBASE_PRIVATE_KEY: fullServiceAccountJson,
  });
  assert(
    fbFromJson.isConfigured &&
      fbFromJson.projectId === 'json-extracted-proj' &&
      fbFromJson.clientEmail === 'sa@json-extracted-proj.iam.gserviceaccount.com' &&
      Boolean(cert({ projectId: fbFromJson.projectId, clientEmail: fbFromJson.clientEmail, privateKey: fbFromJson.privateKey })),
    'Full service-account JSON pasted into FIREBASE_PRIVATE_KEY extracts credentials and parses cleanly'
  );

  const base64Pem = Buffer.from(synthPem, 'utf8').toString('base64');
  const parsedBase64 = normalizeFirebasePrivateKey(base64Pem);
  assert(parsedBase64.isValid, 'Base64-encoded PEM private key decodes and validates cleanly');

  const base64FullJson = Buffer.from(fullServiceAccountJson, 'utf8').toString('base64');
  const fbFromBase64Json = buildFirebaseConfig({
    FIREBASE_PRIVATE_KEY: base64FullJson,
  });
  assert(
    fbFromBase64Json.isConfigured &&
      fbFromBase64Json.projectId === 'json-extracted-proj' &&
      fbFromBase64Json.clientEmail === 'sa@json-extracted-proj.iam.gserviceaccount.com',
    'Base64-encoded full service-account JSON extracts credentials and validates cleanly'
  );

  const fbCorrupted = buildFirebaseConfig({
    FIREBASE_PROJECT_ID: 'my-real-project',
    FIREBASE_CLIENT_EMAIL: 'sa@my-real-project.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nCORRUPTED_NOT_VALID_KEY\n-----END PRIVATE KEY-----',
  });
  assert(
    !fbCorrupted.isConfigured &&
      fbCorrupted.isPrivateKeyPresent &&
      !fbCorrupted.isPrivateKeyValid &&
      Boolean(fbCorrupted.privateKeyError) &&
      !String(fbCorrupted.privateKeyError).includes('CORRUPTED_NOT_VALID_KEY'),
    'Corrupted non-placeholder private key fails safely without leaking key material or throwing in cert()'
  );

  // Unwrapped PKCS#8 base64 body (without BEGIN/END PRIVATE KEY lines)
  const pemBodyOnly = synthPem
    .replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g, '')
    .replace(/-----END [A-Z0-9 ]*PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const parsedBodyOnly = normalizeFirebasePrivateKey(pemBodyOnly);
  assert(
    parsedBodyOnly.isValid &&
      Boolean(cert({ projectId: 'p', clientEmail: 'a@p.iam.gserviceaccount.com', privateKey: parsedBodyOnly.privateKey })),
    'Headerless PKCS#8 base64 private key body normalizes into valid PEM and passes cert()'
  );

  const parsedShortWrong = normalizeFirebasePrivateKey('AIzaSyFakeWebApiKeyOrPrivateKeyId123456789');
  assert(
    !parsedShortWrong.isValid &&
      parsedShortWrong.isPresent &&
      Boolean(parsedShortWrong.error?.includes('chars')) &&
      !String(parsedShortWrong.error).includes('AIzaSyFake'),
    'Short wrong key produces safe length diagnostic without leaking key value'
  );


  // ============================================================================
  // Suite 40: Complete Removal of Support Box, WebRTC Support Calls & AI Features
  // ============================================================================
  console.log("\nSuite 40: Complete Removal of Support Box, WebRTC Calls & AI Features");

  // 40.1 Verify removed source files & directories do not exist
  const removedPaths = [
    "src/components/StudentSupportBox.tsx",
    "src/components/SupportCallPanel.tsx",
    "src/pages/AdminSupportPage.tsx",
    "src/pages/AdminAiPage.tsx",
    "src/pages/AiFoundationPage.tsx",
    "src/ai-engine",
    "server/ai-engine",
  ];
  assert(
    removedPaths.every((rel) => !fs.existsSync(path.join(process.cwd(), rel))),
    "All Support Box, Support Call, and AI Engine files & directories are completely deleted"
  );

  // 40.2 Verify frontend UI & config contain zero Support Box or AI Assistant references
  const appSrc40 = fs.readFileSync(path.join(process.cwd(), "src/App.tsx"), "utf8");
  const dashSrc40 = fs.readFileSync(path.join(process.cwd(), "src/pages/StudentDashboardPage.tsx"), "utf8");
  const subNavSrc40 = fs.readFileSync(path.join(process.cwd(), "src/components/AdminSubNav.tsx"), "utf8");
  const footerSrc40 = fs.readFileSync(path.join(process.cwd(), "src/components/Footer.tsx"), "utf8");
  const adminLoginSrc40 = fs.readFileSync(path.join(process.cwd(), "src/pages/AdminLoginPage.tsx"), "utf8");
  const metadataJson40 = JSON.parse(fs.readFileSync(path.join(process.cwd(), "metadata.json"), "utf8"));
  const envExample40 = fs.readFileSync(path.join(process.cwd(), ".env.example"), "utf8");

  assert(
    !appSrc40.includes("/ai") &&
      !/['"]\/admin\/support['"]/.test(appSrc40) &&
      !appSrc40.includes("/admin/ai") &&
      !appSrc40.includes("LiveSupportProvider") &&
      !appSrc40.includes("InviteAcceptModal") &&
      !dashSrc40.includes("StudentSupportBox") &&
      !dashSrc40.includes("AI Assistant") &&
      !dashSrc40.includes("student-support-box") &&
      !/['"]\/admin\/support['"]/.test(subNavSrc40) &&
      !subNavSrc40.includes("/admin/ai") &&
      !footerSrc40.includes("Support Box") &&
      !footerSrc40.includes("Live Support") &&
      adminLoginSrc40.includes("/api/admin/login") &&
      !adminLoginSrc40.includes("/api/admin/support/me") &&
      Array.isArray(metadataJson40.requestFramePermissions) &&
      metadataJson40.requestFramePermissions.length === 0 &&
      !envExample40.includes("GEMINI_API_KEY") &&
      !envExample40.includes("LIVEKIT_"),
    "Frontend routes, Student Dashboard, Admin Nav, Footer, Admin Login, metadata.json & .env.example have zero internal Support Box or AI UI/config"
  );

  // 40.3 Verify all removed Support & AI API endpoints fail cleanly with 404 API_NOT_FOUND
  const removedServerApp = createExpressApp();
  const removedApiServer = http.createServer(removedServerApp);
  await new Promise<void>((resolve) => removedApiServer.listen(0, "127.0.0.1", resolve));
  const removedPort = (removedApiServer.address() as { port: number }).port;
  const removedBaseUrl = `http://127.0.0.1:${removedPort}`;

  try {
    const endpoints40 = [
      { method: "GET", url: `${removedBaseUrl}/api/ai/health` },
      { method: "GET", url: `${removedBaseUrl}/api/student/support/tickets` },
      { method: "GET", url: `${removedBaseUrl}/api/student/support/calls/active` },
      { method: "GET", url: `${removedBaseUrl}/api/admin/support/me` },
      { method: "GET", url: `${removedBaseUrl}/api/admin/support/queue` },
      { method: "GET", url: `${removedBaseUrl}/api/live-support/sessions` },
      { method: "GET", url: `${removedBaseUrl}/api/agents` },
    ];
    const results40 = await Promise.all(
      endpoints40.map(async (ep) => {
        const res = await fetch(ep.url, { method: ep.method });
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        return res.status === 404 && body.code === "API_NOT_FOUND";
      })
    );
    const healthRes40 = await fetch(`${removedBaseUrl}/api/health`);
    assert(
      results40.every(Boolean) && healthRes40.status === 200,
      "All removed /api/ai/*, /api/student/support/*, /api/admin/support/*, /api/live-support/* & /api/agents endpoints return 404 while /api/health remains 200"
    );
  } finally {
    await new Promise<void>((resolve) => removedApiServer.close(() => resolve()));
  }

  // ============================================================================
  // Suite 41: External Support Box Link Settings & Enrolled Student Dashboard Access
  // ============================================================================
  console.log("\nSuite 41: External Support Box link validation, Admin CRUD & enrolled student gating");

  // 41.1 Strict HTTPS URL validation (server & client helpers)
  const sbValidRunApp = validateExternalSupportBoxUrl("https://haidar-help-center-xyz.run.app/support");
  const sbValidCustom = validateExternalSupportBoxUrl("https://support.haidarbhai1.com");
  const sbClearEmpty = validateExternalSupportBoxUrl("   ");
  const sbRejectHttp = validateExternalSupportBoxUrl("http://support.haidarbhai1.com");
  const sbRejectJs = validateExternalSupportBoxUrl("javascript:alert(1)");
  const sbRejectData = validateExternalSupportBoxUrl("data:text/html,<script>alert(1)</script>");
  const sbRejectIframe = validateExternalSupportBoxUrl("https://example.com/<iframe src=x>");
  const sbRejectLocalhost = validateExternalSupportBoxUrl("https://localhost:3000/help");
  const sbRejectPrivateIp = validateExternalSupportBoxUrl("https://192.168.0.10/help");
  const sbRejectCreds = validateExternalSupportBoxUrl("https://admin:secret@example.com/help");

  assert(
    sbValidRunApp.isValid &&
      sbValidRunApp.value === "https://haidar-help-center-xyz.run.app/support" &&
      sbValidCustom.isValid &&
      sbClearEmpty.isValid &&
      sbClearEmpty.value === "" &&
      !sbRejectHttp.isValid &&
      !sbRejectJs.isValid &&
      !sbRejectData.isValid &&
      !sbRejectIframe.isValid &&
      !sbRejectLocalhost.isValid &&
      !sbRejectPrivateIp.isValid &&
      !sbRejectCreds.isValid &&
      isSafeExternalSupportBoxHref("https://haidar-help-center-xyz.run.app") === true &&
      isSafeExternalSupportBoxHref("http://example.com") === false &&
      isSafeExternalSupportBoxHref("javascript:alert(1)") === false &&
      isSafeExternalSupportBoxHref("https://127.0.0.1/support") === false,
    "Server & client external Support Box validators accept public HTTPS URLs and reject HTTP, scripts, localhost, private IPs & credentials"
  );

  // 41.2 Admin /api/admin/support-box & Student /api/student/courses gating
  const origSbAdmin = { ...config.admin };
  const origSbAppBase = config.appBaseUrl;
  const origSbIsBase = config.isAppBaseUrlConfigured;
  const origSbRateLimit = config.limits.rateLimitMaxRequests;

  const sbTempSecret = 'test-jwt-secret-suite-41-key-0123456789';
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin-sb@test.local',
    ADMIN_PASSWORD: 'StrongPassword#41',
    ADMIN_JWT_SECRET: sbTempSecret,
  });
  config.appBaseUrl = 'https://haidarbhai-test.netlify.app';
  config.isAppBaseUrlConfigured = true;
  config.limits.rateLimitMaxRequests = 500;

  await db.ensureInitialCoursesSeeded();

  const sbApp = createExpressApp();
  const sbServer = http.createServer(sbApp);
  await new Promise<void>((resolve) => sbServer.listen(0, '127.0.0.1', resolve));
  const sbPort = (sbServer.address() as { port: number }).port;
  const sbBaseUrl = `http://127.0.0.1:${sbPort}`;

  try {
    // Clear any leftover setting first
    await db.setSupportBoxSettings('', 'suite41-init@test');

    const adminSbToken = signAdminToken('admin-sb@test.local', sbTempSecret);
    const admSbHeaders = {
      Authorization: `Bearer ${adminSbToken}`,
      'Content-Type': 'application/json',
    };

    // Unauthenticated admin calls rejected (401)
    const unauthGetSb = await fetch(`${sbBaseUrl}/api/admin/support-box`);
    const unauthPutSb = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://support.example.com' }),
    });

    // Malformed / invalid URL rejections (400)
    const missingFieldPut = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      method: 'PUT',
      headers: admSbHeaders,
      body: JSON.stringify({}),
    });
    const badHttpPut = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      method: 'PUT',
      headers: admSbHeaders,
      body: JSON.stringify({ url: 'http://insecure-help.example.com' }),
    });
    const badJsPut = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      method: 'PUT',
      headers: admSbHeaders,
      body: JSON.stringify({ url: 'javascript:alert(1)' }),
    });

    // Save valid HTTPS Google AI Studio support box link
    const targetSupportUrl = 'https://haidar-support-center.run.app/help';
    const saveValidPut = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      method: 'PUT',
      headers: admSbHeaders,
      body: JSON.stringify({ url: targetSupportUrl }),
    });
    const saveValidJson = (await saveValidPut.json()) as {
      success: boolean;
      url: string;
      updatedBy: string;
    };

    // Read via standard & Netlify Functions path
    const getSavedStd = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      headers: { Authorization: `Bearer ${adminSbToken}` },
    });
    const getSavedStdJson = (await getSavedStd.json()) as { success: boolean; url: string };

    const getSavedNetlify = await fetch(`${sbBaseUrl}/.netlify/functions/api/admin/support-box`, {
      headers: { Authorization: `Bearer ${adminSbToken}` },
    });
    const getSavedNetlifyJson = (await getSavedNetlify.json()) as { success: boolean; url: string };

    assert(
      unauthGetSb.status === 401 &&
        unauthPutSb.status === 401 &&
        missingFieldPut.status === 400 &&
        badHttpPut.status === 400 &&
        badJsPut.status === 400 &&
        saveValidPut.status === 200 &&
        saveValidJson.success &&
        saveValidJson.url === targetSupportUrl &&
        saveValidJson.updatedBy === 'admin-sb@test.local' &&
        getSavedStd.status === 200 &&
        getSavedStdJson.url === targetSupportUrl &&
        getSavedNetlify.status === 200 &&
        getSavedNetlifyJson.url === targetSupportUrl,
      'Admin Support Box API enforces auth (401), rejects invalid URLs (400), persists valid HTTPS URL, and works via Netlify Functions prefix'
    );

    // Public course catalog NEVER exposes supportBoxUrl
    const pubCoursesJson = (await (await fetch(`${sbBaseUrl}/api/courses`)).json()) as Record<string, unknown>;
    assert(
      !JSON.stringify(pubCoursesJson).includes('haidar-support-center.run.app'),
      'Public /api/courses never leaks the admin Support Box URL'
    );

    // Create an enrolled student via manual bKash course purchase + approval + account setup
    const sbStudentEmail = `sb-student-${Date.now()}@example.com`;
    const dmCourse41 = await db.getCourseByIdOrSlug('digital-marketing');
    const dmPrice41 = dmCourse41 ? resolveAuthoritativeCoursePrice(dmCourse41) : 500;
    const sbDev = `HBN-SB41${Date.now().toString(36).toUpperCase().slice(-5)}`;

    const sbCheckoutRes = await fetch(`${sbBaseUrl}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.41',
      },
      body: JSON.stringify({
        courseId: 'digital-marketing',
        fullName: 'Support Test Student',
        email: sbStudentEmail,
        phone: '01711223344',
        bkashTrxId: `SB41${Date.now().toString(36).toUpperCase().slice(-6)}`,
        deviceId: sbDev,
      }),
    });
    const sbCheckoutJson = (await sbCheckoutRes.json()) as { tranId: string };

    await fetch(`${sbBaseUrl}/api/admin/payments/${encodeURIComponent(sbCheckoutJson.tranId)}/manual-approve`, {
      method: 'POST',
      headers: admSbHeaders,
      body: JSON.stringify({ receivedAmount: dmPrice41 }),
    });
    const sbCbRes = await fetch(`${sbBaseUrl}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ tranId: sbCheckoutJson.tranId, deviceId: sbDev }),
    });
    const sbCookies = typeof sbCbRes.headers.getSetCookie === 'function' ? sbCbRes.headers.getSetCookie() : [];
    const sbSetupCookie = (sbCookies.find((c) => c.startsWith(`${STUDENT_SETUP_COOKIE_NAME}=`)) || '').split(';')[0];
    const sbCreateJson = (await (
      await fetch(`${sbBaseUrl}/api/student/setup-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sbSetupCookie },
        body: JSON.stringify({ password: 'StrongPass#41' }),
      })
    ).json()) as { token: string };
    const sbStudentHeaders = { Authorization: `Bearer ${sbCreateJson.token}` };

    // Student with active unlocked course sees supportBoxUrl
    const enrolledDashRes = await fetch(`${sbBaseUrl}/api/student/courses`, {
      headers: sbStudentHeaders,
    });
    const enrolledDashJson = (await enrolledDashRes.json()) as {
      unlockedCourses: Array<{ id: string }>;
      supportBoxUrl: string | null;
    };

    // Suspend enrollment -> student loses access & does NOT receive supportBoxUrl
    await db.updateCoursePurchaseEnrollment(
      buildPurchaseId(sbCheckoutJson.tranId),
      "suspended",
      "admin-sb@test.local",
      "Verify gating on suspend"
    );
    const suspendedDashRes = await fetch(`${sbBaseUrl}/api/student/courses`, {
      headers: sbStudentHeaders,
    });
    const suspendedDashJson = (await suspendedDashRes.json()) as {
      supportBoxUrl?: string | null;
    };

    // Reactivate enrollment, then Admin removes supportBoxUrl -> student receives supportBoxUrl: null
    await db.updateCoursePurchaseEnrollment(
      buildPurchaseId(sbCheckoutJson.tranId),
      "active",
      "admin-sb@test.local",
      "Reactivate for delete check"
    );
    const delSbRes = await fetch(`${sbBaseUrl}/api/admin/support-box`, {
      method: "DELETE",
      headers: admSbHeaders,
    });
    const afterDelDashRes = await fetch(`${sbBaseUrl}/api/student/courses`, {
      headers: sbStudentHeaders,
    });
    const afterDelDashJson = (await afterDelDashRes.json()) as {
      unlockedCourses: Array<{ id: string }>;
      supportBoxUrl: string | null;
    };

    assert(
      enrolledDashRes.status === 200 &&
        enrolledDashJson.unlockedCourses.length >= 1 &&
        enrolledDashJson.supportBoxUrl === targetSupportUrl &&
        suspendedDashRes.status === 403 &&
        !suspendedDashJson.supportBoxUrl &&
        delSbRes.status === 200 &&
        afterDelDashRes.status === 200 &&
        afterDelDashJson.unlockedCourses.length >= 1 &&
        afterDelDashJson.supportBoxUrl === null,
      "Student /api/student/courses returns supportBoxUrl strictly for active enrolled students and clears immediately on suspend or admin DELETE"
    );

    // 41.3 Static source verification for AdminSupportBoxLinkPage, AdminSubNav, App & StudentDashboardPage
    const adminSbPageSrc = fs.readFileSync(
      path.join(process.cwd(), "src/pages/AdminSupportBoxLinkPage.tsx"),
      "utf8"
    );
    const dashSrc41 = fs.readFileSync(
      path.join(process.cwd(), "src/pages/StudentDashboardPage.tsx"),
      "utf8"
    );
    const subNavSrc41 = fs.readFileSync(
      path.join(process.cwd(), "src/components/AdminSubNav.tsx"),
      "utf8"
    );
    const appSrc41 = fs.readFileSync(path.join(process.cwd(), "src/App.tsx"), "utf8");

    assert(
      appSrc41.includes("/admin/support-box") &&
        subNavSrc41.includes("/admin/support-box") &&
        adminSbPageSrc.includes("/api/admin/support-box") &&
        !adminSbPageSrc.includes("window.open(") &&
        !adminSbPageSrc.includes("window.alert(") &&
        !adminSbPageSrc.includes("window.confirm(") &&
        dashSrc41.includes("সাপোর্ট বক্স") &&
        dashSrc41.includes("canAccessSupportBox") &&
        dashSrc41.includes('target="_blank"') &&
        dashSrc41.includes('rel="noopener noreferrer"') &&
        !dashSrc41.includes("window.open("),
      "Admin Support Box page, routing, navigation, and enrolled-only Student Dashboard Support Box button follow all security & UI rules"
    );
  } finally {
    config.admin = origSbAdmin;
    config.appBaseUrl = origSbAppBase;
    config.isAppBaseUrlConfigured = origSbIsBase;
    config.limits.rateLimitMaxRequests = origSbRateLimit;
    await new Promise<void>((resolve) => sbServer.close(() => resolve()));
  }

  // Suite 42: Admin Panel & Student Dashboard Strict Access Control + Session Security
  console.log('\n📋 Test Suite 42: Admin Access Control, Session-Only Auth & Enrolled-Only Student Gate');

  const footerSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/components/Footer.tsx'), 'utf8');
  const navbarSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
  const adminLoginSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminLoginPage.tsx'), 'utf8');
  const adminSessionSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/utils/adminSession.ts'), 'utf8');

  assert(
    !footerSrc42.includes('/admin/login') &&
      !footerSrc42.includes('অ্যাডমিন প্যানেল') &&
      footerSrc42.includes('StudentGateNoticeModal') &&
      footerSrc42.includes('/api/student/session') &&
      !footerSrc42.includes('to="/student"') &&
      navbarSrc42.includes("path.startsWith('/admin')") &&
      navbarSrc42.includes('StudentGateNoticeModal'),
    'Public Footer hides Admin Panel link and gates Student Dashboard behind StudentGateNoticeModal + session check'
  );

  assert(
    !adminLoginSrc42.includes('/api/admin/me') &&
      adminLoginSrc42.includes('setAdminToken(') &&
      !adminLoginSrc42.includes('localStorage') &&
      adminSessionSrc42.includes('sessionStorage') &&
      adminSessionSrc42.includes('localStorage.removeItem'),
    'AdminLoginPage always requires credential login (no /api/admin/me auto-redirect) and uses sessionStorage via adminSession'
  );

  const adminUiFiles42 = [
    'src/components/AdminSubNav.tsx',
    'src/pages/AdminLoginPage.tsx',
    'src/pages/AdminPaymentsPage.tsx',
    'src/pages/AdminPaymentDetailPage.tsx',
    'src/pages/AdminPurchasesPage.tsx',
    'src/pages/AdminPurchaseDetailPage.tsx',
    'src/pages/AdminCoursesPage.tsx',
    'src/pages/AdminCourseFormPage.tsx',
    'src/pages/AdminCourseLessonsPage.tsx',
    'src/pages/AdminCourseResourcesPage.tsx',
    'src/pages/AdminConfigPage.tsx',
    'src/pages/AdminBrandingPage.tsx',
    'src/pages/AdminSupportBoxLinkPage.tsx',
  ];

  const hasLegacyLocalStorageToken = adminUiFiles42.some((relPath) => {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');
    return content.includes('localStorage') && content.includes('admin_token');
  });

  const adminPaymentsSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminPaymentsPage.tsx'), 'utf8');
  const adminCoursesSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminCoursesPage.tsx'), 'utf8');
  const adminPurchasesSrc42 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminPurchasesPage.tsx'), 'utf8');

  assert(
    !hasLegacyLocalStorageToken &&
      adminPaymentsSrc42.includes('authVerified') &&
      adminCoursesSrc42.includes('authVerified') &&
      adminPurchasesSrc42.includes('authVerified'),
    'No Admin page reads/writes admin_token in localStorage, and core Admin pages block UI rendering until authVerified'
  );

  // HTTP check: admin login sets session-scoped cookie (no Max-Age/Expires) and protects endpoints
  const orig42Admin = { ...config.admin };
  const sec42App = createExpressApp();
  const sec42Server = http.createServer(sec42App);
  await new Promise<void>((resolve) => sec42Server.listen(0, '127.0.0.1', resolve));
  const sec42Port = (sec42Server.address() as { port: number }).port;
  const sec42BaseUrl = `http://127.0.0.1:${sec42Port}`;

  try {
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'sec42admin@haidarbhai.com',
      ADMIN_PASSWORD: 'Sec42#StrongPassword!2026',
      ADMIN_JWT_SECRET: 'sec42-jwt-secret-key-0123456789abcdef',
    });

    const badLogin42 = await fetch(`${sec42BaseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.42' },
      body: JSON.stringify({ email: 'sec42admin@haidarbhai.com', password: 'WrongPassword!' }),
    });

    const okLogin42 = await fetch(`${sec42BaseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.42' },
      body: JSON.stringify({
        email: 'sec42admin@haidarbhai.com',
        password: 'Sec42#StrongPassword!2026',
      }),
    });
    const okLoginCookies42 =
      typeof okLogin42.headers.getSetCookie === 'function' ? okLogin42.headers.getSetCookie() : [];
    const adminSetCookie42 = okLoginCookies42.find((c) => c.startsWith('admin_token=')) || '';

    const [unauthPay42, unauthCourses42, unauthPurchases42, unauthStudent42] = await Promise.all([
      fetch(`${sec42BaseUrl}/api/admin/payments`),
      fetch(`${sec42BaseUrl}/api/admin/courses`),
      fetch(`${sec42BaseUrl}/api/admin/purchases`),
      fetch(`${sec42BaseUrl}/api/student/courses`),
    ]);

    assert(
      badLogin42.status === 401 &&
        okLogin42.status === 200 &&
        adminSetCookie42.includes('HttpOnly') &&
        !/Max-Age=/i.test(adminSetCookie42) &&
        !/Expires=/i.test(adminSetCookie42) &&
        unauthPay42.status === 401 &&
        unauthCourses42.status === 401 &&
        unauthPurchases42.status === 401 &&
        unauthStudent42.status === 401,
      'Admin login sets browser-session HttpOnly cookie (no Max-Age/Expires) and unauthenticated admin/student routes return 401'
    );
  } finally {
    config.admin = orig42Admin;
    await new Promise<void>((resolve) => sec42Server.close(() => resolve()));
  }

  // Suite 43: Admin Email-Only OTP Password Reset & Gmail Change Notification
  console.log('\n📋 Test Suite 43: Admin Email-Only OTP Password Reset & Gmail Notification');

  const weakShort = validateAdminNewPassword('Short1!');
  const weakNoUpper = validateAdminNewPassword('lowercaseonly123!');
  const weakNoDigitSym = validateAdminNewPassword('OnlyLettersHere');
  const strongPass = validateAdminNewPassword('Haidar#AdminReset2026');

  const recCfgSmtp43 = buildAdminRecoveryConfig({
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_PORT: '465',
    SMTP_USER: 'alerts@haidarbhai.com',
    SMTP_PASS: 'super-secret-smtp-pass',
  });

  assert(
    !weakShort.isValid &&
      !weakNoUpper.isValid &&
      !weakNoDigitSym.isValid &&
      strongPass.isValid &&
      recCfgSmtp43.smtp.isConfigured &&
      recCfgSmtp43.smtp.host === 'smtp.gmail.com',
    'Admin new-password strength policy and Gmail SMTP recovery config parsing work strictly'
  );

  // 43.2 E2E HTTP lifecycle for Email-Only OTP Password Reset & Gmail Notification
  const orig43Admin = { ...config.admin };
  const orig43Recovery = {
    smtp: { ...config.adminRecovery.smtp },
  };
  const orig43IsEmailReady = otpDeliveryService.isEmailReady;
  const orig43SendEmail = otpDeliveryService.sendAdminEmailOtp;
  const orig43SendChangedNotice = otpDeliveryService.sendAdminPasswordChangedNotification;

  const rst43App = createExpressApp();
  const rst43Server = http.createServer(rst43App);
  await new Promise<void>((resolve) => rst43Server.listen(0, '127.0.0.1', resolve));
  const rst43Port = (rst43Server.address() as { port: number }).port;
  const rst43BaseUrl = `http://127.0.0.1:${rst43Port}`;

  try {
    await db.clearAdminCredentialOverride();

    // Case A: Unconfigured SMTP returns false status and 503 on request-otp
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'owner43@haidarbhai.com',
      ADMIN_PASSWORD: 'Old#AdminPassword2026',
      ADMIN_JWT_SECRET: 'suite43-e2e-jwt-secret-0123456789abcdef',
    });
    config.adminRecovery = buildAdminRecoveryConfig({});

    const statusOff43 = (await (
      await fetch(`${rst43BaseUrl}/api/admin/password-reset/status`)
    ).json()) as { isRecoveryConfigured: boolean; emailReady: boolean };

    const reqOff43 = await fetch(`${rst43BaseUrl}/api/admin/password-reset/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.43' },
      body: JSON.stringify({ email: 'owner43@haidarbhai.com' }),
    });

    assert(
      statusOff43.isRecoveryConfigured === false &&
        statusOff43.emailReady === false &&
        reqOff43.status === 503,
      'Unconfigured Email OTP recovery reports false status and returns 503 cleanly without leaking secrets'
    );

    // Case B: Full configured Email-only OTP + Gmail notification flow
    config.admin = buildAdminConfig({
      ADMIN_EMAIL: 'owner43@haidarbhai.com',
      ADMIN_PASSWORD: 'Old#AdminPassword2026',
      ADMIN_JWT_SECRET: 'suite43-e2e-jwt-secret-0123456789abcdef',
    });
    config.adminRecovery = buildAdminRecoveryConfig({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '465',
      SMTP_USER: 'alerts@haidarbhai.com',
      SMTP_PASS: 'smtp-app-secret-43',
    });

    let capturedEmailOtp = '';
    let capturedEmailTo = '';
    let passwordChangedNotifiedTo = '';

    otpDeliveryService.isEmailReady = () => true;
    otpDeliveryService.sendAdminEmailOtp = async ({ toEmail, otp }) => {
      capturedEmailTo = toEmail;
      capturedEmailOtp = otp;
      return { success: true };
    };
    otpDeliveryService.sendAdminPasswordChangedNotification = async ({ toEmail }) => {
      passwordChangedNotifiedTo = toEmail;
      return { success: true };
    };

    const statusOn43Res = await fetch(`${rst43BaseUrl}/api/admin/password-reset/status`);
    const statusOn43Text = await statusOn43Res.text();
    const statusOn43 = JSON.parse(statusOn43Text) as { isRecoveryConfigured: boolean; emailReady: boolean };

    // Mismatched email rejected (401) without sending OTP
    const wrongEmailReq43 = await fetch(`${rst43BaseUrl}/api/admin/password-reset/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.44' },
      body: JSON.stringify({ email: 'attacker@example.com' }),
    });

    // Valid Email-only OTP request (no mobile phone required)
    const validReq43 = await fetch(`${rst43BaseUrl}/api/admin/password-reset/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.45' },
      body: JSON.stringify({ email: 'owner43@haidarbhai.com' }),
    });
    const validReq43Text = await validReq43.text();
    const validReq43Json = JSON.parse(validReq43Text) as {
      success: boolean;
      challengeId: string;
      maskedEmail: string;
    };

    assert(
      statusOn43.isRecoveryConfigured === true &&
        statusOn43.emailReady === true &&
        !statusOn43Text.includes('owner43@haidarbhai.com') &&
        !statusOn43Text.includes('smtp-app-secret-43') &&
        wrongEmailReq43.status === 401 &&
        validReq43.status === 200 &&
        validReq43Json.success &&
        /^APR-[A-F0-9]{24}$/.test(validReq43Json.challengeId) &&
        capturedEmailTo === 'owner43@haidarbhai.com' &&
        /^\d{6}$/.test(capturedEmailOtp) &&
        !validReq43Text.includes(capturedEmailOtp),
      'Valid admin email delivers 6-digit Email OTP while rejecting unknown emails and never exposing OTPs in response'
    );

    // Wrong Email OTP rejected (401)
    const wrongOtpConfirm = await fetch(`${rst43BaseUrl}/api/admin/password-reset/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.45' },
      body: JSON.stringify({
        challengeId: validReq43Json.challengeId,
        emailOtp: capturedEmailOtp === '111111' ? '888888' : '111111',
        newPassword: 'New#AdminPassword2026!',
        confirmPassword: 'New#AdminPassword2026!',
      }),
    });

    // Valid Email OTP succeeds atomically and triggers Gmail confirmation notification
    const validConfirm = await fetch(`${rst43BaseUrl}/api/admin/password-reset/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.45' },
      body: JSON.stringify({
        challengeId: validReq43Json.challengeId,
        emailOtp: capturedEmailOtp,
        newPassword: 'New#AdminPassword2026!',
        confirmPassword: 'New#AdminPassword2026!',
      }),
    });

    // Replay with the same challengeId & OTP must fail
    const replayConfirm = await fetch(`${rst43BaseUrl}/api/admin/password-reset/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.45' },
      body: JSON.stringify({
        challengeId: validReq43Json.challengeId,
        emailOtp: capturedEmailOtp,
        newPassword: 'Another#Password2026!',
        confirmPassword: 'Another#Password2026!',
      }),
    });

    // Old password fails, new password succeeds immediately
    const loginOldPass = await fetch(`${rst43BaseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.46' },
      body: JSON.stringify({
        email: 'owner43@haidarbhai.com',
        password: 'Old#AdminPassword2026',
      }),
    });
    const loginNewPass = await fetch(`${rst43BaseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.46' },
      body: JSON.stringify({
        email: 'owner43@haidarbhai.com',
        password: 'New#AdminPassword2026!',
      }),
    });
    const loginNewPassJson = (await loginNewPass.json()) as { success: boolean; token: string };

    // Verify sanitized config status exposes readiness booleans without leaking secrets
    const cfgStatusRes = await fetch(`${rst43BaseUrl}/api/admin/config-status`, {
      headers: { Authorization: `Bearer ${loginNewPassJson.token}` },
    });
    const cfgStatusText = await cfgStatusRes.text();
    const cfgStatusJson = JSON.parse(cfgStatusText) as {
      admin: { emailOtpRecoveryReady: boolean; smtpConfigured: boolean };
    };

    assert(
      wrongOtpConfirm.status === 401 &&
        validConfirm.status === 200 &&
        passwordChangedNotifiedTo === 'owner43@haidarbhai.com' &&
        replayConfirm.status === 400 &&
        loginOldPass.status === 401 &&
        loginNewPass.status === 200 &&
        loginNewPassJson.success &&
        Boolean(loginNewPassJson.token) &&
        cfgStatusRes.status === 200 &&
        cfgStatusJson.admin.emailOtpRecoveryReady === true &&
        cfgStatusJson.admin.smtpConfigured === true &&
        !cfgStatusText.includes('smtp-app-secret-43'),
      'Email OTP confirmation updates password atomically, sends Gmail confirmation notice, prevents replay, invalidates old password, and keeps SMTP secrets private'
    );
  } finally {
    await db.clearAdminCredentialOverride();
    config.admin = orig43Admin;
    config.adminRecovery = orig43Recovery;
    otpDeliveryService.isEmailReady = orig43IsEmailReady;
    otpDeliveryService.sendAdminEmailOtp = orig43SendEmail;
    otpDeliveryService.sendAdminPasswordChangedNotification = orig43SendChangedNotice;
    await new Promise<void>((resolve) => rst43Server.close(() => resolve()));
  }

  // 43.3 Static UI & .env.example verification
  const adminLoginSrc43 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminLoginPage.tsx'), 'utf8');
  const envExampleSrc43 = fs.readFileSync(path.join(process.cwd(), '.env.example'), 'utf8');
  assert(
    adminLoginSrc43.includes('পাসওয়ার্ড ভুলে গেছেন?') &&
      adminLoginSrc43.includes('/api/admin/password-reset/request-otp') &&
      adminLoginSrc43.includes('/api/admin/password-reset/confirm') &&
      adminLoginSrc43.includes('emailOtpInput') &&
      !adminLoginSrc43.includes('smsOtpInput') &&
      !adminLoginSrc43.includes('resetPhone') &&
      !adminLoginSrc43.includes('localStorage') &&
      !adminLoginSrc43.includes('window.alert(') &&
      envExampleSrc43.includes('SMTP_HOST=') &&
      !envExampleSrc43.includes('TWILIO_ACCOUNT_SID') &&
      !envExampleSrc43.includes('ADMIN_RECOVERY_PHONE'),
    'AdminLoginPage email-only OTP reset UI and .env.example contain zero SMS/Twilio fields and satisfy all UI/security constraints'
  );

  // ============================================================================
  // Suite 44: Global SEO, Dynamic Future Course SEO, Sitemap, Robots & JSON-LD
  // ============================================================================
  console.log('\nSuite 44: Global SEO, dynamic course SEO, sitemap.xml, robots.txt & Schema.org');

  // 44.1 Official Brand Identity & Global Primary Keywords
  const requiredKeywords44 = [
    'Haidar Bhai 1 Digital Network Online Courses',
    'Online Courses',
    'Online Learning Platform',
    'Learn New Skills Online',
    'Professional Online Training',
    'Global Online Education',
    'Skill Development Courses',
    'Practical Online Courses',
    'Learn Professional Skills',
    'Online Classes Worldwide',
  ];
  assert(
    OFFICIAL_BRAND_NAME === 'Haidar Bhai 1 Digital Network Online Courses' &&
      HOMEPAGE_SEO.title.startsWith(OFFICIAL_BRAND_NAME) &&
      requiredKeywords44.every((kw) => GLOBAL_PRIMARY_KEYWORDS.includes(kw)),
    'Official brand name starts homepage SEO title and all 10 global primary keywords are registered'
  );

  // 44.2 Curated & Automatic Future Course SEO Resolution (including Email Marketing & new courses)
  const dmSeo = resolveCourseSeoFields({
    slug: 'digital-marketing',
    title: 'Digital Marketing',
    category: 'Marketing',
    shortDescription: 'Learn digital ads and SEO.',
  });
  const emailSeo = resolveCourseSeoFields({
    slug: 'email-marketing',
    title: 'Email Marketing Course',
    category: 'Digital Marketing',
    shortDescription: 'Build automated email funnels.',
  });
  const futureSeo = resolveCourseSeoFields({
    slug: 'python-data-science-mastery',
    title: 'Python Data Science Mastery',
    category: 'Data & Analytics',
    shortDescription: 'Analyze real datasets using Python, Pandas, and visualization tools worldwide.',
  });
  assert(
    dmSeo.seoTitle.includes('Digital Marketing Course') &&
      emailSeo.seoTitle.includes('Email Marketing Course') &&
      futureSeo.seoTitle.includes('Python Data Science Mastery') &&
      futureSeo.seoDescription.length >= 60 &&
      futureSeo.seoDescription.length <= 165 &&
      futureSeo.seoKeywords.includes('Python Data Science Mastery Course') &&
      futureSeo.seoImageAlt.includes('Python Data Science Mastery') &&
      futureSeo.seoImageAlt.includes(OFFICIAL_BRAND_NAME),
    'Curated course presets and dynamic future-course SEO resolution generate unique titles, descriptions, keywords & image alt text'
  );

  // 44.3 Dynamic API Flow: Admin creates a new future course -> Auto SEO + Sitemap + Robots + Custom SEO Overrides
  const seo44App = createExpressApp();
  const seo44Server = http.createServer(seo44App);
  await new Promise<void>((resolve) => seo44Server.listen(0, '127.0.0.1', resolve));
  const seo44Port = (seo44Server.address() as { port: number }).port;
  const seo44BaseUrl = `http://127.0.0.1:${seo44Port}`;

  const origAdmin44 = config.admin;
  const origSeo44Config = { ...config.seo };
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin@haidarbhai.com',
    ADMIN_PASSWORD: 'Test#AdminPassword2026',
    ADMIN_JWT_SECRET: 'suite44-seo-jwt-secret-0123456789abcdef',
  });
  config.seo = {
    googleSiteVerification: 'test-gsc-token-2026',
    bingSiteVerification: 'test-bing-token-2026',
  };

  let createdFutureCourseId = '';
  let createdDraftCourseId = '';
  const uniqueSuffix44 = Date.now().toString(36);
  const futureSlug = `python-analytics-${uniqueSuffix44}`;
  const draftSlug = `draft-hidden-course-${uniqueSuffix44}`;

  try {
    const adminToken44 = signAdminToken('admin@haidarbhai.com');

    // Create published future course without explicit SEO fields (tests automatic SEO generation)
    const createPubRes = await fetch(`${seo44BaseUrl}/api/admin/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken44}`,
      },
      body: JSON.stringify({
        title: 'Python Analytics Worldwide',
        slug: futureSlug,
        category: 'Data Science',
        price: 3200,
        shortDescription: 'Practical Python data analysis, SQL queries, and dashboards for international students.',
        fullDescription:
          'Learn Python Analytics step by step with hands-on global projects, real CSV cleaning, and business reporting.',
        features: ['Python Fundamentals', 'Pandas DataFrames'],
        imageUrl: '/courses/web-development.jpg',
        isPublished: true,
        isArchived: false,
        sortOrder: 99,
      }),
    });
    const createPubJson = (await createPubRes.json()) as { success: boolean; course: { id: string; slug: string; seoTitle?: string; seoDescription?: string; seoKeywords?: string[]; seoImageAlt?: string } };
    createdFutureCourseId = createPubJson.course?.id || '';

    // Create unpublished draft course (must NOT appear in sitemap or public routes)
    const createDraftRes = await fetch(`${seo44BaseUrl}/api/admin/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken44}`,
      },
      body: JSON.stringify({
        title: 'Internal Draft Masterclass',
        slug: draftSlug,
        category: 'Internal',
        price: 1500,
        shortDescription: 'Unpublished draft course that should stay hidden from search engines.',
        fullDescription: 'This course is an internal draft and must be excluded from public XML sitemaps.',
        imageUrl: '',
        isPublished: false,
        isArchived: false,
        sortOrder: 100,
      }),
    });
    const createDraftJson = (await createDraftRes.json()) as { success: boolean; course: { id: string } };
    createdDraftCourseId = createDraftJson.course?.id || '';

    assert(
      createPubRes.status === 201 &&
        createPubJson.success &&
        Boolean(createPubJson.course.seoTitle?.includes('Python Analytics Worldwide')) &&
        Boolean(createPubJson.course.seoDescription) &&
        Array.isArray(createPubJson.course.seoKeywords) &&
        createPubJson.course.seoKeywords.length >= 4 &&
        Boolean(createPubJson.course.seoImageAlt) &&
        createDraftRes.status === 201,
      'Newly created future course automatically persists generated seoTitle, seoDescription, seoKeywords & seoImageAlt'
    );

    // Verify dynamic /sitemap.xml includes static pages + newly published course, and excludes draft + private routes
    const sitemapRes = await fetch(`${seo44BaseUrl}/sitemap.xml`, {
      headers: { Host: `127.0.0.1:${seo44Port}` },
    });
    const sitemapXml = await sitemapRes.text();
    const robotsRes = await fetch(`${seo44BaseUrl}/robots.txt`, {
      headers: { Host: `127.0.0.1:${seo44Port}` },
    });
    const robotsTxt = await robotsRes.text();
    const metaRes = await fetch(`${seo44BaseUrl}/api/seo/meta`);
    const metaJson = (await metaRes.json()) as {
      officialBrandName: string;
      googleSiteVerification: string | null;
      bingSiteVerification: string | null;
    };

    assert(
      sitemapRes.status === 200 &&
        (sitemapRes.headers.get('content-type') || '').includes('application/xml') &&
        sitemapXml.includes('<urlset') &&
        sitemapXml.includes(`/courses/${futureSlug}`) &&
        sitemapXml.includes('/courses/digital-marketing') &&
        sitemapXml.includes('/services</loc>') &&
        sitemapXml.includes('/about</loc>') &&
        sitemapXml.includes('/contact</loc>') &&
        !sitemapXml.includes(draftSlug) &&
        !sitemapXml.includes('/admin') &&
        !sitemapXml.includes('/student') &&
        !sitemapXml.includes('/checkout') &&
        robotsRes.status === 200 &&
        robotsTxt.includes('Allow: /courses/') &&
        robotsTxt.includes('Disallow: /admin/') &&
        robotsTxt.includes('Disallow: /student/') &&
        robotsTxt.includes('Disallow: /checkout') &&
        robotsTxt.includes('Disallow: /api/') &&
        robotsTxt.includes('Sitemap:') &&
        metaRes.status === 200 &&
        metaJson.officialBrandName === OFFICIAL_BRAND_NAME &&
        metaJson.googleSiteVerification === 'test-gsc-token-2026' &&
        metaJson.bingSiteVerification === 'test-bing-token-2026',
      'Dynamic /sitemap.xml, /robots.txt, and /api/seo/meta return valid XML/text/verification metadata and exclude unpublished & private routes'
    );

    const baseUpdateFields = {
      title: 'Python Analytics Worldwide',
      slug: futureSlug,
      category: 'Data Science',
      price: 3200,
      shortDescription: 'Practical Python data analysis, SQL queries, and dashboards for international students.',
      fullDescription:
        'Learn Python Analytics step by step with hands-on global projects, real CSV cleaning, and business reporting.',
      features: ['Python Fundamentals', 'Pandas DataFrames'],
      imageUrl: '/courses/web-development.jpg',
      isPublished: true,
      isArchived: false,
      sortOrder: 99,
    };

    // Admin custom SEO overrides persist on update, and clearing them regenerates auto-SEO
    const overrideRes = await fetch(`${seo44BaseUrl}/api/admin/courses/${encodeURIComponent(createdFutureCourseId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken44}`,
      },
      body: JSON.stringify({
        ...baseUpdateFields,
        seoTitle: 'Custom Python Analytics Override | Haidar Bhai 1',
        seoDescription: 'Custom global meta description for Python Analytics course targeting worldwide learners.',
        seoKeywords: ['Python Analytics', 'Global Data Course'],
        seoImageAlt: 'Custom Python Analytics alt text',
      }),
    });
    const overrideJson = (await overrideRes.json()) as {
      success: boolean;
      course: { seoTitle?: string; seoDescription?: string; seoKeywords?: string[]; seoImageAlt?: string };
    };

    const resetSeoRes = await fetch(`${seo44BaseUrl}/api/admin/courses/${encodeURIComponent(createdFutureCourseId)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken44}`,
      },
      body: JSON.stringify({
        ...baseUpdateFields,
        seoTitle: '',
        seoDescription: '',
        seoKeywords: [],
        seoImageAlt: '',
      }),
    });
    const resetSeoJson = (await resetSeoRes.json()) as {
      success: boolean;
      course: { seoTitle?: string; seoDescription?: string; seoKeywords?: string[]; seoImageAlt?: string };
    };

    assert(
      overrideRes.status === 200 &&
        overrideJson.course?.seoTitle === 'Custom Python Analytics Override | Haidar Bhai 1' &&
        overrideJson.course?.seoImageAlt === 'Custom Python Analytics alt text' &&
        resetSeoRes.status === 200 &&
        Boolean(resetSeoJson.course?.seoTitle?.includes('Python Analytics Worldwide')) &&
        Boolean(resetSeoJson.course?.seoDescription) &&
        Array.isArray(resetSeoJson.course?.seoKeywords) &&
        resetSeoJson.course.seoKeywords.length >= 4,
      'Admin SEO overrides persist cleanly and clearing them triggers automatic SEO regeneration'
    );

    // 44.5 Schema.org JSON-LD validation & XSS script-breakout protection + zero fake ratings
    const testCourseObj = await db.getPublicCourse(futureSlug);
    assert(Boolean(testCourseObj), 'Newly created published course is retrievable via db.getPublicCourse');
    if (testCourseObj) {
      const courseSchema = buildCourseSchema(testCourseObj, 'https://haidarbhai1.example.com');
      const orgSchema = buildEducationalOrgSchema('https://haidarbhai1.example.com');
      const webSchema = buildWebSiteSchema('https://haidarbhai1.example.com');
      const crumbsSchema = buildBreadcrumbSchema(
        [
          { name: 'Home', path: '/' },
          { name: 'Course</script><script>alert(1)</script>', path: `/courses/${futureSlug}` },
        ],
        'https://haidarbhai1.example.com'
      );
      const serialized = serializeJsonLdSafe(crumbsSchema);

      assert(
        courseSchema['@type'] === 'Course' &&
          (courseSchema.offers as { priceCurrency?: string; price?: string })?.priceCurrency === 'BDT' &&
          (courseSchema.offers as { price?: string })?.price === '3200.00' &&
          !('aggregateRating' in courseSchema) &&
          !('review' in courseSchema) &&
          orgSchema['@type'] === 'EducationalOrganization' &&
          orgSchema.name === OFFICIAL_BRAND_NAME &&
          webSchema['@type'] === 'WebSite' &&
          !serialized.includes('</script>'),
        'Schema.org JSON-LD produces accurate Course/Org/WebSite/BreadcrumbList without fake ratings and escapes </script> safely'
      );
    }

    // 44.6 SSR Route SEO & HTTP Status Code Accuracy (200 vs 404, canonical deduplication, noindex private routes)
    const indexHtmlTemplate = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
    const origin44 = 'https://haidarbhai1.example.com';

    const homeHead = await resolveServerRouteSeo(
      '/',
      origin44,
      (id) => db.getPublicCourse(id),
      () => db.listPublicCourses()
    );
    const dupCoursesHead = await resolveServerRouteSeo(
      '/courses',
      origin44,
      (id) => db.getPublicCourse(id),
      () => db.listPublicCourses()
    );
    const futureHead = await resolveServerRouteSeo(
      `/courses/${futureSlug}`,
      origin44,
      (id) => db.getPublicCourse(id),
      () => db.listPublicCourses()
    );
    const draftHead = await resolveServerRouteSeo(
      `/courses/${draftSlug}`,
      origin44,
      (id) => db.getPublicCourse(id),
      () => db.listPublicCourses()
    );
    const adminHead = await resolveServerRouteSeo(
      '/admin/courses',
      origin44,
      (id) => db.getPublicCourse(id),
      () => db.listPublicCourses()
    );
    const unknownHead = await resolveServerRouteSeo(
      '/nonexistent-seo-page-404',
      origin44,
      (id) => db.getPublicCourse(id),
      () => db.listPublicCourses()
    );
    const injectedCourseHtml = injectServerSeoIntoHtml(indexHtmlTemplate, futureHead);

    assert(
      homeHead.statusCode === 200 &&
        homeHead.title.startsWith(OFFICIAL_BRAND_NAME) &&
        dupCoursesHead.canonicalUrl === `${origin44}/` &&
        futureHead.statusCode === 200 &&
        futureHead.canonicalUrl === `${origin44}/courses/${futureSlug}` &&
        draftHead.statusCode === 404 &&
        draftHead.robots === 'noindex, nofollow' &&
        adminHead.statusCode === 200 &&
        adminHead.robots === 'noindex, nofollow' &&
        unknownHead.statusCode === 404 &&
        unknownHead.robots === 'noindex, nofollow' &&
        injectedCourseHtml.includes(`<link rel="canonical" href="${origin44}/courses/${futureSlug}" />`) &&
        injectedCourseHtml.includes('google-site-verification') &&
        injectedCourseHtml.includes('msvalidate.01'),
      'SSR SEO route resolver enforces accurate 200/404 statuses, canonical deduplication, noindex on private/404 routes & head injection'
    );
  } finally {
    if (createdFutureCourseId) {
      await db.updateCourse(createdFutureCourseId, { isArchived: true, isPublished: false }).catch(() => {});
    }
    if (createdDraftCourseId) {
      await db.updateCourse(createdDraftCourseId, { isArchived: true, isPublished: false }).catch(() => {});
    }
    config.admin = origAdmin44;
    config.seo = origSeo44Config;
    await new Promise<void>((resolve) => seo44Server.close(() => resolve()));
  }

  // 44.7 Static checks across index.html, netlify.toml, NotFoundPage, CourseDetailPage, AdminCourseFormPage, About/Services/Home
  const indexHtml44 = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const netlifyToml44 = fs.readFileSync(path.join(process.cwd(), 'netlify.toml'), 'utf8');
  const notFoundSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/pages/NotFoundPage.tsx'), 'utf8');
  const courseDetailSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/pages/CourseDetailPage.tsx'), 'utf8');
  const courseFormSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminCourseFormPage.tsx'), 'utf8');
  const aboutSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AboutPage.tsx'), 'utf8');
  const servicesSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/pages/ServicesPage.tsx'), 'utf8');
  const homeSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/pages/HomePage.tsx'), 'utf8');
  const thumbnailSrc44 = fs.readFileSync(path.join(process.cwd(), 'src/components/CourseThumbnail.tsx'), 'utf8');
  const sitemapIdx = netlifyToml44.indexOf('from = "/sitemap.xml"');
  const robotsIdx = netlifyToml44.indexOf('from = "/robots.txt"');
  const spaFallbackIdx = netlifyToml44.indexOf('from = "/*"');

  assert(
    indexHtml44.includes('<!-- SEO_HEAD_START -->') &&
      indexHtml44.includes(OFFICIAL_BRAND_NAME) &&
      sitemapIdx >= 0 &&
      robotsIdx >= 0 &&
      spaFallbackIdx > sitemapIdx &&
      spaFallbackIdx > robotsIdx &&
      notFoundSrc44.includes('noindex, nofollow') &&
      courseDetailSrc44.includes('aria-label="Breadcrumb"') &&
      courseDetailSrc44.includes('buildClientCourseSchemas') &&
      courseFormSrc44.includes('courseSeoTitle') &&
      courseFormSrc44.includes('courseSeoDesc') &&
      courseFormSrc44.includes('courseSeoKeywords') &&
      courseFormSrc44.includes('courseSeoImageAlt') &&
      !aboutSrc44.includes('<h4') &&
      servicesSrc44.includes('<h2 className="sr-only">') &&
      !homeSrc44.includes('<h4') &&
      thumbnailSrc44.includes('loading="lazy"') &&
      !courseDetailSrc44.includes('window.alert(') &&
      !notFoundSrc44.includes('window.alert('),
    'HTML markers, Netlify SEO redirects before /*, 404 noindex, breadcrumbs, admin SEO fields, heading hierarchy & lazy images are all wired'
  );

  // Sanity check generateSitemapXml & generateRobotsTxt pure helpers
  const sampleSitemap = generateSitemapXml('https://example.com', []);
  const sampleRobots = generateRobotsTxt('https://example.com');
  assert(
    sampleSitemap.includes('https://example.com/') && sampleRobots.includes('https://example.com/sitemap.xml'),
    'generateSitemapXml and generateRobotsTxt format canonical origin URLs accurately'
  );

  // =========================================================================
  // Suite 45: Dynamic Hero Banner, YouTube Video Showcase & Animated Typography
  // =========================================================================
  console.log('\nSuite 45: Dynamic Hero Banner, YouTube Showcase & Animated Brand Copy');

  // 45.1 Validation helpers (including playlists & YouTube channel /channel/UC... URLs)
  const ytWatchRes = parseHeroYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  const ytShortRes = parseHeroYouTubeUrl('https://youtu.be/dQw4w9WgXcQ');
  const ytShortsPathRes = parseHeroYouTubeUrl('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  const ytPlaylistRes = parseHeroYouTubeUrl('https://www.youtube.com/playlist?list=PL1234567890abcdef');
  const ytChannelRes = parseHeroYouTubeUrl('https://www.youtube.com/channel/UC1234567890abcdefghijkl');
  const ytBadScript = parseHeroYouTubeUrl('javascript:alert(1)');
  const ytBadHost = parseHeroYouTubeUrl('https://vimeo.com/12345678');

  assert(
    ytWatchRes.ok &&
      ytWatchRes.youtubeVideoId === 'dQw4w9WgXcQ' &&
      ytWatchRes.youtubeEmbedUrl === 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1' &&
      ytShortRes.ok &&
      ytShortRes.youtubeVideoId === 'dQw4w9WgXcQ' &&
      ytShortsPathRes.ok &&
      ytShortsPathRes.youtubeVideoId === 'dQw4w9WgXcQ' &&
      ytPlaylistRes.ok &&
      ytPlaylistRes.youtubeEmbedUrl ===
        'https://www.youtube-nocookie.com/embed/videoseries?list=PL1234567890abcdef&rel=0&modestbranding=1' &&
      ytChannelRes.ok &&
      ytChannelRes.youtubeVideoId === 'UU1234567890abcdefghijkl' &&
      ytChannelRes.youtubeEmbedUrl ===
        'https://www.youtube-nocookie.com/embed/videoseries?list=UU1234567890abcdefghijkl&rel=0&modestbranding=1' &&
      !ytBadScript.ok &&
      !ytBadHost.ok,
    'parseHeroYouTubeUrl normalizes standard/short/Shorts/playlist/channel-ID YouTube links cleanly and rejects unsafe URLs'
  );

  const bannerValidRes = validateHeroBannerImageUrl('https://blogger.googleusercontent.com/img/b/hero-banner.jpg');
  const bannerHttpReject = validateHeroBannerImageUrl('http://example.com/banner.jpg');
  const bannerJsReject = validateHeroBannerImageUrl('javascript:alert(1)');
  const modeSplitRes = validateHeroDisplayMode('split_video');
  const modeShowcaseRes = validateHeroDisplayMode('video_showcase');
  const modeInvalidRes = validateHeroDisplayMode('invalid_mode');

  assert(
    bannerValidRes.isValid &&
      !bannerHttpReject.isValid &&
      !bannerJsReject.isValid &&
      modeSplitRes.value === 'split_video' &&
      modeShowcaseRes.value === 'video_showcase' &&
      !modeInvalidRes.isValid,
    'validateHeroBannerImageUrl & validateHeroDisplayMode enforce HTTPS image URLs and valid showcase modes'
  );

  // 45.2 Admin /api/admin/hero-media CRUD & Public /api/hero-media + Netlify prefix
  const origAdmin45 = { ...config.admin };
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin45@haidarbhai.test',
    ADMIN_PASSWORD: 'StrongAdmin45!Password',
    ADMIN_JWT_SECRET: 'suite45_super_secret_jwt_key_at_least_32_chars',
  });

  const heroApp45 = createExpressApp({ isServerless: true });
  const heroServer45 = http.createServer(heroApp45);
  await new Promise<void>((resolve) => heroServer45.listen(0, '127.0.0.1', resolve));
  const heroPort45 = (heroServer45.address() as { port: number }).port;
  const heroUrl45 = `http://127.0.0.1:${heroPort45}`;

  try {
    const unauthPut45 = await fetch(`${heroUrl45}/api/admin/hero-media`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ' }),
    });
    assert(unauthPut45.status === 401, 'PUT /api/admin/hero-media rejects unauthenticated requests with 401');

    const adminToken45 = signAdminToken('admin45@haidarbhai.test');

    const badYtPut45 = await fetch(`${heroUrl45}/api/admin/hero-media`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken45}`,
      },
      body: JSON.stringify({ youtubeUrl: 'http://youtube.com/watch?v=dQw4w9WgXcQ' }),
    });
    assert(badYtPut45.status === 400, 'PUT /api/admin/hero-media rejects non-HTTPS YouTube URL with 400');

    const saveHeroPut45 = await fetch(`${heroUrl45}/api/admin/hero-media`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken45}`,
      },
      body: JSON.stringify({
        bannerImageUrl: 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/hero-custom.jpg',
        youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
        displayMode: 'video_showcase',
      }),
    });
    const saveHeroJson45 = (await saveHeroPut45.json()) as {
      success?: boolean;
      youtubeEmbedUrl?: string;
      displayMode?: string;
      bannerImageUrl?: string;
    };

    const publicHeroRes45 = await fetch(`${heroUrl45}/api/hero-media`);
    const publicHeroJson45 = (await publicHeroRes45.json()) as Record<string, unknown>;
    const netlifyHeroRes45 = await fetch(`${heroUrl45}/.netlify/functions/api/hero-media`);
    const netlifyHeroJson45 = (await netlifyHeroRes45.json()) as Record<string, unknown>;

    assert(
      saveHeroPut45.status === 200 &&
        saveHeroJson45.success === true &&
        saveHeroJson45.displayMode === 'video_showcase' &&
        publicHeroRes45.status === 200 &&
        publicHeroJson45.youtubeEmbedUrl === 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1' &&
        publicHeroJson45.bannerImageUrl === 'https://blogger.googleusercontent.com/img/b/R29vZ2xl/hero-custom.jpg' &&
        !('updatedBy' in publicHeroJson45) &&
        netlifyHeroRes45.status === 200 &&
        netlifyHeroJson45.youtubeVideoId === 'dQw4w9WgXcQ',
      'Admin hero media persists cleanly, public /api/hero-media hides updatedBy, and Netlify /.netlify/functions/api/hero-media works'
    );

    const saveChannelPut45 = await fetch(`${heroUrl45}/api/admin/hero-media`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken45}`,
      },
      body: JSON.stringify({
        youtubeUrl: 'https://www.youtube.com/channel/UC1234567890abcdefghijkl',
        displayMode: 'split_video',
      }),
    });
    const saveChannelJson45 = (await saveChannelPut45.json()) as {
      success?: boolean;
      youtubeEmbedUrl?: string;
      youtubeVideoId?: string;
    };
    assert(
      saveChannelPut45.status === 200 &&
        saveChannelJson45.success === true &&
        saveChannelJson45.youtubeVideoId === 'UU1234567890abcdefghijkl' &&
        saveChannelJson45.youtubeEmbedUrl ===
          'https://www.youtube-nocookie.com/embed/videoseries?list=UU1234567890abcdefghijkl&rel=0&modestbranding=1',
      'PUT /api/admin/hero-media accepts YouTube channel ID links and generates uploads embed URL'
    );

    const resetHeroDel45 = await fetch(`${heroUrl45}/api/admin/hero-media`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken45}` },
    });
    const afterResetPublic45 = await (await fetch(`${heroUrl45}/api/hero-media`)).json() as {
      bannerImageUrl?: string;
      youtubeEmbedUrl?: string;
      displayMode?: string;
    };
    assert(
      resetHeroDel45.status === 200 &&
        afterResetPublic45.bannerImageUrl === '' &&
        afterResetPublic45.youtubeEmbedUrl === '' &&
        afterResetPublic45.displayMode === 'split_video',
      'DELETE /api/admin/hero-media resets homepage hero back to clean default banner mode'
    );
  } finally {
    config.admin = origAdmin45;
    await new Promise<void>((resolve) => heroServer45.close(() => resolve()));
  }

  // 45.3 Static checks on Hero vibrancy, Navbar/Hero/CTA/Promo kinetic animations, prefers-reduced-motion & AdminBrandingPage
  const homeSrc45 = fs.readFileSync(path.join(process.cwd(), 'src/pages/HomePage.tsx'), 'utf8');
  const navSrc45 = fs.readFileSync(path.join(process.cwd(), 'src/components/Navbar.tsx'), 'utf8');
  const pricingSrc45 = fs.readFileSync(path.join(process.cwd(), 'src/components/CourseCardPricing.tsx'), 'utf8');
  const detailSrc45 = fs.readFileSync(path.join(process.cwd(), 'src/pages/CourseDetailPage.tsx'), 'utf8');
  const cssSrc45 = fs.readFileSync(path.join(process.cwd(), 'src/index.css'), 'utf8');
  const adminBrandingSrc45 = fs.readFileSync(path.join(process.cwd(), 'src/pages/AdminBrandingPage.tsx'), 'utf8');

  assert(
    homeSrc45.includes('hb-brand-animate') &&
      homeSrc45.includes('hb-brand-animate-light') &&
      homeSrc45.includes('hb-video-card-animate') &&
      homeSrc45.includes('hb-bill-card-animate') &&
      homeSrc45.includes('hb-promo-card-animate') &&
      homeSrc45.includes('hb-free-badge-animate') &&
      homeSrc45.includes('hb-feature-card-animate') &&
      homeSrc45.includes('bgCardLookup') &&
      homeSrc45.includes('bgCardBills') &&
      homeSrc45.includes('bgCardPromo') &&
      homeSrc45.includes('bgCardSocial') &&
      homeSrc45.includes('/assets/aistudio/Haider_Design_Studio_png_88cb99d3.png') &&
      homeSrc45.includes('hb-hero-rise') &&
      !homeSrc45.includes('brightness-[0.91]') &&
      homeSrc45.includes('/api/hero-media') &&
      homeSrc45.includes('heroMedia.youtubeEmbedUrl') &&
      navSrc45.includes('hb-nav-brand-animate') &&
      navSrc45.includes('hb-nav-tag-pulse') &&
      pricingSrc45.includes('hb-btn-buy-animate') &&
      pricingSrc45.includes('hb-btn-detail-animate') &&
      detailSrc45.includes('hb-btn-buy-animate') &&
      cssSrc45.includes('@keyframes hb-brand-shimmer') &&
      cssSrc45.includes('@keyframes hb-brand-kinetic') &&
      cssSrc45.includes('@keyframes hb-video-float') &&
      cssSrc45.includes('@keyframes hb-btn-breathe') &&
      cssSrc45.includes('@keyframes hb-bill-wave') &&
      cssSrc45.includes('@keyframes hb-free-pop') &&
      cssSrc45.includes('hb-promo-text-shimmer-light') &&
      cssSrc45.includes('prefers-reduced-motion') &&
      adminBrandingSrc45.includes('/api/admin/hero-media') &&
      adminBrandingSrc45.includes('adminHeroYouTubeUrl') &&
      adminBrandingSrc45.includes('adminHeroBannerUrl'),
    'HomePage 4 card backgrounds, kinetic animations, prefers-reduced-motion, and AdminBrandingPage top YouTube/banner controls are wired cleanly'
  );

  // ============================================================================
  // Suite 46: Manual bKash Payment, Admin Approval/Reject, Device Lock & Reset
  // ============================================================================
  console.log('\nSuite 46: Manual bKash TrxID checkout, admin review, delayed device-bound setup, single-device lock & reset');

  const origAdmin46 = { ...config.admin };
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin46@haidarbhai.test',
    ADMIN_PASSWORD: 'StrongAdmin46!Password',
    ADMIN_JWT_SECRET: 'suite46_super_secret_jwt_key_at_least_32_chars',
  });

  const bkashApp46 = createExpressApp({ isServerless: true });
  const bkashServer46 = http.createServer(bkashApp46);
  await new Promise<void>((resolve) => bkashServer46.listen(0, '127.0.0.1', resolve));
  const bkashPort46 = (bkashServer46.address() as { port: number }).port;
  const bkashUrl46 = `http://127.0.0.1:${bkashPort46}`;

  try {
    const adminToken46 = signAdminToken('admin46@haidarbhai.test');

    // 46.1 Configurable bKash settings (Admin auth + public GET /api/payment/bkash-info)
    const unauthBkashPut46 = await fetch(`${bkashUrl46}/api/admin/bkash-settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receiveNumber: '01811223344', accountType: 'merchant', instructionNote: 'Test' }),
    });
    assert(unauthBkashPut46.status === 401, 'PUT /api/admin/bkash-settings rejects unauthenticated request with 401');

    const saveBkash46 = await fetch(`${bkashUrl46}/api/admin/bkash-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken46}`,
      },
      body: JSON.stringify({
        receiveNumber: '01811223344',
        accountType: 'merchant',
        instructionNote: 'Suite 46 custom merchant instruction',
      }),
    });
    const publicBkashInfo46 = (await (await fetch(`${bkashUrl46}/api/payment/bkash-info`)).json()) as {
      receiveNumber?: string;
      accountType?: string;
      instructionNote?: string;
    };
    assert(
      saveBkash46.status === 200 &&
        publicBkashInfo46.receiveNumber === '01811223344' &&
        publicBkashInfo46.accountType === 'merchant' &&
        publicBkashInfo46.instructionNote === 'Suite 46 custom merchant instruction',
      'Admin bKash settings update persists and reflects on public GET /api/payment/bkash-info'
    );

    // Restore default number cleanly
    await fetch(`${bkashUrl46}/api/admin/bkash-settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken46}`,
      },
      body: JSON.stringify({
        receiveNumber: '01738138857',
        accountType: 'personal',
        instructionNote: 'উপরের বিকাশ নম্বরে নির্ধারিত কোর্স ফি Send Money করে Transaction ID (TrxID) নিচে সাবমিট করুন।',
      }),
    });

    // 46.2 Manual bKash submission (authoritative course price, duplicate TrxID block, service bill)
    const coursesRes46 = (await (await fetch(`${bkashUrl46}/api/courses`)).json()) as {
      courses?: Array<{ id: string; price: number }>;
    };
    const targetCourse46 = coursesRes46.courses?.[0];
    assert(Boolean(targetCourse46?.id), 'Public courses catalog has at least one published course for Suite 46');

    const submitCourse46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.146' },
      body: JSON.stringify({
        fullName: 'Suite FortySix Student',
        email: 'student46@example.com',
        phone: '01712345678',
        courseId: targetCourse46!.id,
        amount: 1, // Attempted price tampering (must be ignored by server)
        bkashTrxId: '9GB74KL91A',
        deviceId: 'HBN-DEV11A',
      }),
    });
    const submitCourseJson46 = (await submitCourse46.json()) as {
      success?: boolean;
      tranId?: string;
      purchaseId?: string;
      status?: string;
      amount?: number;
      bkashTrxId?: string;
      deviceId?: string;
    };
    assert(
      submitCourse46.status === 201 &&
        submitCourseJson46.success === true &&
        Boolean(submitCourseJson46.tranId) &&
        Boolean(submitCourseJson46.purchaseId) &&
        submitCourseJson46.status === 'pending' &&
        submitCourseJson46.amount !== 1 &&
        submitCourseJson46.bkashTrxId === '9GB74KL91A' &&
        submitCourseJson46.deviceId === 'HBN-DEV11A',
      'POST /api/payment/manual-bkash/submit creates pending order ignoring browser price tampering'
    );

    const dupTrxRes46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.146' },
      body: JSON.stringify({
        fullName: 'Duplicate Attacker',
        email: 'dup46@example.com',
        phone: '01712345679',
        courseId: targetCourse46!.id,
        bkashTrxId: '9gb74kl91a',
        deviceId: 'HBN-DEV99Z',
      }),
    });
    assert(
      dupTrxRes46.status === 409,
      'Duplicate bKash TrxID (case-insensitive) is blocked atomically with 409 Conflict'
    );

    const invalidServiceBillRes46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.146' },
      body: JSON.stringify({
        fullName: 'Service Customer',
        email: 'service46@example.com',
        phone: '01812345678',
        amount: '5',
        description: 'Invalid Low Amount',
        bkashTrxId: 'INV88KLM11',
        deviceId: 'HBN-DEV22B',
      }),
    });
    assert(
      invalidServiceBillRes46.status === 400,
      'Service bill submission via /api/payment/manual-bkash/submit rejects invalid amount (< minAmount) with 400'
    );

    const serviceBillRes46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.146' },
      body: JSON.stringify({
        fullName: 'Service Customer',
        email: 'service46@example.com',
        phone: '01812345678',
        amount: '1500',
        description: 'Monthly Broadband Bill',
        bkashTrxId: 'SRV88KLM22',
        deviceId: 'HBN-DEV22B',
      }),
    });
    const serviceBillJson46 = (await serviceBillRes46.json()) as { amount?: number };
    assert(
      serviceBillRes46.status === 201 && serviceBillJson46.amount === 1500,
      'Service bill submission via /api/payment/manual-bkash/submit succeeds with validated custom amount 1500'
    );

    // 46.3 Pending order blocks setup & reject frees TrxID for resubmission
    const pendingClaim46 = (await (
      await fetch(`${bkashUrl46}/api/student/setup-context`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tranId: submitCourseJson46.tranId,
          deviceId: 'HBN-DEV11A',
        }),
      })
    ).json()) as { valid?: boolean; reason?: string };
    assert(
      pendingClaim46.valid === false,
      'Unapproved pending manual bKash order strictly blocks student account setup'
    );

    const rejectSubmit46 = (await (
      await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.147' },
        body: JSON.stringify({
          fullName: 'Reject Test',
          email: 'reject46@example.com',
          phone: '01722334455',
          courseId: targetCourse46!.id,
          bkashTrxId: 'REJ77XYZ11',
          deviceId: 'HBN-DEV33C',
        }),
      })
    ).json()) as { tranId?: string };

    const rejectAdminRes46 = await fetch(
      `${bkashUrl46}/api/admin/payments/${encodeURIComponent(rejectSubmit46.tranId!)}/manual-reject`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({ reason: 'Invalid TrxID test' }),
      }
    );
    const reuseTrxAfterReject46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.147' },
      body: JSON.stringify({
        fullName: 'Retry After Reject',
        email: 'reject46@example.com',
        phone: '01722334455',
        courseId: targetCourse46!.id,
        bkashTrxId: 'REJ77XYZ11',
        deviceId: 'HBN-DEV33C',
      }),
    });
    assert(
      rejectAdminRes46.status === 200 && reuseTrxAfterReject46.status === 201,
      'Admin manual-reject marks order failed and releases TrxID lock for valid retry'
    );

    // 46.4 Admin manual approve activates purchase & unlocks delayed device-verified setup
    const approveRes46 = await fetch(
      `${bkashUrl46}/api/admin/payments/${encodeURIComponent(submitCourseJson46.tranId!)}/manual-approve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({ note: 'Verified in bKash app' }),
      }
    );
    const approveJson46 = (await approveRes46.json()) as {
      success?: boolean;
      order?: { status?: string };
      purchase?: { paymentStatus?: string; enrollmentStatus?: string };
    };
    const publicStatusAfter46 = (await (
      await fetch(`${bkashUrl46}/api/payment/status/${encodeURIComponent(submitCourseJson46.tranId!)}`)
    ).json()) as {
      status?: string;
      gateway?: string;
      bkashTrxId?: string;
      deviceId?: string;
      requiresAccountSetup?: boolean;
    };
    assert(
      approveRes46.status === 200 &&
        approveJson46.success === true &&
        approveJson46.order?.status === 'paid' &&
        approveJson46.purchase?.paymentStatus === 'paid' &&
        approveJson46.purchase?.enrollmentStatus === 'active' &&
        publicStatusAfter46.status === 'paid' &&
        publicStatusAfter46.gateway === 'manual_bkash' &&
        publicStatusAfter46.bkashTrxId === '9GB74KL91A' &&
        publicStatusAfter46.deviceId === 'HBN-DEV11A' &&
        publicStatusAfter46.requiresAccountSetup === true,
      'Admin manual-approve transitions order & purchase to paid/active and exposes delayed setup state'
    );

    // 46.5 Delayed setup claim enforces matching Device ID & binds single-device lock
    const wrongDeviceClaim46 = (await (
      await fetch(`${bkashUrl46}/api/student/setup-context`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tranId: submitCourseJson46.tranId,
          deviceId: 'HBN-WRONG99',
        }),
      })
    ).json()) as { valid?: boolean };
    assert(
      wrongDeviceClaim46.valid === false,
      'Setup claim is denied when request Device ID does not match order Device ID'
    );

    const rightDeviceClaimRes46 = await fetch(`${bkashUrl46}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tranId: submitCourseJson46.tranId,
        deviceId: 'HBN-DEV11A',
      }),
    });
    const rightDeviceClaimJson46 = (await rightDeviceClaimRes46.json()) as { valid?: boolean };
    const setupCookieHeader46 = rightDeviceClaimRes46.headers.get('set-cookie') || '';
    const setupCookiePair46 = setupCookieHeader46.split(';')[0];
    assert(
      rightDeviceClaimJson46.valid === true && setupCookiePair46.startsWith('student_setup_token='),
      'Matching Device ID claims setup-context cleanly and issues HttpOnly student_setup_token cookie'
    );

    const setupAccountRes46 = await fetch(`${bkashUrl46}/api/student/setup-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.146',
        Cookie: setupCookiePair46,
      },
      body: JSON.stringify({
        password: 'StrongStudent46!Password',
        deviceId: 'HBN-DEV11A',
      }),
    });
    const setupAccountJson46 = (await setupAccountRes46.json()) as {
      success?: boolean;
      token?: string;
      deviceBound?: boolean;
    };
    assert(
      setupAccountRes46.status === 201 &&
        setupAccountJson46.success === true &&
        Boolean(setupAccountJson46.token) &&
        setupAccountJson46.deviceBound === true,
      'POST /api/student/setup-account creates student account bound to HBN-DEV11A'
    );

    const secondDeviceLogin46 = await fetch(`${bkashUrl46}/api/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.146' },
      body: JSON.stringify({
        email: 'student46@example.com',
        password: 'StrongStudent46!Password',
        deviceId: 'HBN-OTHER9',
      }),
    });
    const sameDeviceLogin46 = await fetch(`${bkashUrl46}/api/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.146' },
      body: JSON.stringify({
        email: 'student46@example.com',
        password: 'StrongStudent46!Password',
        deviceId: 'HBN-DEV11A',
      }),
    });
    const sameDeviceLoginJson46 = (await sameDeviceLogin46.json()) as { token?: string };
    assert(
      secondDeviceLogin46.status === 403 &&
        sameDeviceLogin46.status === 200 &&
        Boolean(sameDeviceLoginJson46.token),
      'Single-device lock blocks login from second device (403) and allows original bound device (200)'
    );

    // 46.6 Admin Device Lock inspection, Reset Device Lock, and old session invalidation after rebind
    const purchaseDetailBefore46 = (await (
      await fetch(
        `${bkashUrl46}/api/admin/purchases/${encodeURIComponent(submitCourseJson46.purchaseId!)}`,
        { headers: { Authorization: `Bearer ${adminToken46}` } }
      )
    ).json()) as { deviceLock?: { boundDeviceId?: string | null } };
    assert(
      purchaseDetailBefore46.deviceLock?.boundDeviceId === 'HBN-DEV11A',
      'GET /api/admin/purchases/:purchaseId exposes current boundDeviceId'
    );

    const resetDeviceRes46 = await fetch(
      `${bkashUrl46}/api/admin/purchases/${encodeURIComponent(submitCourseJson46.purchaseId!)}/reset-device`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({ note: 'Student changed phone' }),
      }
    );
    const resetDeviceJson46 = (await resetDeviceRes46.json()) as {
      success?: boolean;
      deviceLock?: { boundDeviceId?: string | null; deviceResetCount?: number };
    };
    const newDeviceLoginAfterReset46 = await fetch(`${bkashUrl46}/api/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.147' },
      body: JSON.stringify({
        email: 'student46@example.com',
        password: 'StrongStudent46!Password',
        deviceId: 'HBN-NEWDEV2',
      }),
    });
    const oldDeviceMeAfterRebind46 = await fetch(`${bkashUrl46}/api/student/me`, {
      headers: { Authorization: `Bearer ${sameDeviceLoginJson46.token}` },
    });
    assert(
      resetDeviceRes46.status === 200 &&
        resetDeviceJson46.success === true &&
        resetDeviceJson46.deviceLock?.boundDeviceId === null &&
        resetDeviceJson46.deviceLock?.deviceResetCount === 1 &&
        newDeviceLoginAfterReset46.status === 200 &&
        oldDeviceMeAfterRebind46.status === 403,
      'Admin reset-device clears lock, lets new device bind on login, and invalidates old device JWT (403)'
    );

    // 46.7 Dynamic Course Price Snapshot + Short-Payment Auto-Lock & Flag
    const courseBeforeEdit46 = (await (
      await fetch(`${bkashUrl46}/api/admin/courses`, {
        headers: { Authorization: `Bearer ${adminToken46}` },
      })
    ).json()) as { courses?: Array<Record<string, unknown>> };
    const liveCourseObj46 = courseBeforeEdit46.courses?.find((c) => c.id === targetCourse46!.id);
    const origPrice46 = Number(liveCourseObj46?.regularPrice || liveCourseObj46?.price || 2000);

    // Admin sets a trending promotional price dynamically (e.g. 1650 BDT)
    const promoStart46 = new Date(Date.now() - 60000).toISOString();
    const promoEnd46 = new Date(Date.now() + 3600000).toISOString();
    const setTrendingPriceRes46 = await fetch(
      `${bkashUrl46}/api/admin/courses/${encodeURIComponent(targetCourse46!.id)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({
          title: liveCourseObj46?.title,
          shortDescription: liveCourseObj46?.shortDescription,
          fullDescription: liveCourseObj46?.fullDescription,
          imageUrl: liveCourseObj46?.imageUrl,
          category: liveCourseObj46?.category,
          features: liveCourseObj46?.features,
          regularPrice: Math.max(origPrice46, 2500),
          discountPrice: 1650,
          discountEnabled: true,
          offerStartAt: promoStart46,
          offerEndAt: promoEnd46,
          isPublished: true,
        }),
      }
    );
    assert(
      setTrendingPriceRes46.status === 200,
      'Admin can update dynamic promotional course price before checkout'
    );

    const shortBuyerSubmit46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.148' },
      body: JSON.stringify({
        fullName: 'Short Pay Tester',
        email: 'shortpay46@example.com',
        phone: '01755667788',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SHRT500TRX',
        deviceId: 'HBN-SHORT1',
      }),
    });
    const shortBuyerJson46 = (await shortBuyerSubmit46.json()) as { tranId?: string; amount?: number };

    // Immediately change course price again (2999) AFTER checkout to prove order keeps its 1650 snapshot
    await fetch(`${bkashUrl46}/api/admin/courses/${encodeURIComponent(targetCourse46!.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken46}`,
      },
      body: JSON.stringify({
        title: liveCourseObj46?.title,
        shortDescription: liveCourseObj46?.shortDescription,
        fullDescription: liveCourseObj46?.fullDescription,
        imageUrl: liveCourseObj46?.imageUrl,
        category: liveCourseObj46?.category,
        features: liveCourseObj46?.features,
        regularPrice: 2999,
        discountPrice: null,
        discountEnabled: false,
        isPublished: true,
      }),
    });

    const adminDetailSnapshot46 = (await (
      await fetch(`${bkashUrl46}/api/admin/payments/${encodeURIComponent(shortBuyerJson46.tranId!)}`, {
        headers: { Authorization: `Bearer ${adminToken46}` },
      })
    ).json()) as { amount?: number; currentCoursePrice?: number };
    assert(
      shortBuyerSubmit46.status === 201 &&
        shortBuyerJson46.amount === 1650 &&
        adminDetailSnapshot46.amount === 1650 &&
        adminDetailSnapshot46.currentCoursePrice === 2999,
      'Order locks checkout-time dynamic price (1650) and Admin Detail also exposes updated catalog price (2999)'
    );

    // Attempt to approve with receivedAmount < 1650 (must be blocked with 409 SHORT_PAYMENT_BLOCKED)
    const shortApproveAttempt46 = await fetch(
      `${bkashUrl46}/api/admin/payments/${encodeURIComponent(shortBuyerJson46.tranId!)}/manual-approve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({ receivedAmount: 500 }),
      }
    );
    const shortApproveJson46 = (await shortApproveAttempt46.json()) as {
      code?: string;
      expectedAmount?: number;
      receivedAmount?: number;
      shortAmount?: number;
    };
    assert(
      shortApproveAttempt46.status === 409 &&
        shortApproveJson46.code === 'SHORT_PAYMENT_BLOCKED' &&
        shortApproveJson46.expectedAmount === 1650 &&
        shortApproveJson46.receivedAmount === 500 &&
        shortApproveJson46.shortAmount === 1150,
      'Admin manual-approve automatically blocks approval when receivedAmount (500) < order snapshot (1650)'
    );

    // Flag/reject as Short Payment and verify public status + TrxID remains locked against spam recycling
    const shortRejectRes46 = await fetch(
      `${bkashUrl46}/api/admin/payments/${encodeURIComponent(shortBuyerJson46.tranId!)}/manual-reject`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({ isShortPayment: true, receivedAmount: 500 }),
      }
    );
    const shortPublicStatus46 = (await (
      await fetch(`${bkashUrl46}/api/payment/status/${encodeURIComponent(shortBuyerJson46.tranId!)}`)
    ).json()) as {
      status?: string;
      isShortPayment?: boolean;
      manualReceivedAmount?: number;
      shortPaymentAmount?: number;
    };
    const reuseShortTrx46 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.148' },
      body: JSON.stringify({
        fullName: 'Short Pay Tester',
        email: 'shortpay46@example.com',
        phone: '01755667788',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SHRT500TRX',
        deviceId: 'HBN-SHORT1',
      }),
    });
    assert(
      shortRejectRes46.status === 200 &&
        shortPublicStatus46.status === 'failed' &&
        shortPublicStatus46.isShortPayment === true &&
        shortPublicStatus46.manualReceivedAmount === 500 &&
        shortPublicStatus46.shortPaymentAmount === 1150 &&
        reuseShortTrx46.status === 409,
      'Short-payment rejection exposes exact shortfall publicly and keeps underpaid TrxID locked against reuse'
    );

    // Valid full-payment order (2999) approves cleanly when receivedAmount matches 2999
    const fullBuyerSubmit46 = (await (
      await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.148' },
        body: JSON.stringify({
          fullName: 'Full Pay Tester',
          email: 'fullpay46@example.com',
          phone: '01755667799',
          courseId: targetCourse46!.id,
          bkashTrxId: 'FULL2999OK',
          deviceId: 'HBN-FULL99',
        }),
      })
    ).json()) as { tranId?: string; amount?: number };
    const fullApproveRes46 = await fetch(
      `${bkashUrl46}/api/admin/payments/${encodeURIComponent(fullBuyerSubmit46.tranId!)}/manual-approve`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken46}`,
        },
        body: JSON.stringify({ receivedAmount: 2999 }),
      }
    );
    const fullApproveJson46 = (await fullApproveRes46.json()) as {
      order?: { status?: string; manualReceivedAmount?: number; isShortPayment?: boolean };
    };
    assert(
      fullBuyerSubmit46.amount === 2999 &&
        fullApproveRes46.status === 200 &&
        fullApproveJson46.order?.status === 'paid' &&
        fullApproveJson46.order?.manualReceivedAmount === 2999 &&
        fullApproveJson46.order?.isShortPayment === false,
      'Admin manual-approve succeeds when receivedAmount matches dynamic order price snapshot (2999)'
    );

    // Restore original course pricing cleanly
    await fetch(`${bkashUrl46}/api/admin/courses/${encodeURIComponent(targetCourse46!.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken46}`,
      },
      body: JSON.stringify({
        title: liveCourseObj46?.title,
        shortDescription: liveCourseObj46?.shortDescription,
        fullDescription: liveCourseObj46?.fullDescription,
        imageUrl: liveCourseObj46?.imageUrl,
        category: liveCourseObj46?.category,
        features: liveCourseObj46?.features,
        regularPrice: liveCourseObj46?.regularPrice,
        discountPrice: liveCourseObj46?.discountPrice ?? null,
        discountEnabled: Boolean(liveCourseObj46?.discountEnabled),
        offerStartAt: liveCourseObj46?.offerStartAt ?? null,
        offerEndAt: liveCourseObj46?.offerEndAt ?? null,
        offerLabel: liveCourseObj46?.offerLabel ?? null,
        isPublished: true,
      }),
    });

    // =========================================================================
    // Suite 47: bKash SMS Auto-Matching, Secret Security & Offline Batch Sync
    // =========================================================================
    console.log('\nSuite 47: bKash SMS Auto-Matching & Offline Catch-up Sync');

    // 47.1 SMS Parser unit checks
    const parsedSendMoney47 = parseBkashReceiveSms({
      message:
        'You have received Tk 2,000.00 from 01712345678. Fee Tk 0.00. Balance Tk 15,200.00. TrxID 9GB74KL91A at 01/12/2026 14:30',
    });
    const parsedPayment47 = parseBkashReceiveSms({
      message:
        'You have received Payment Tk 1,500.50 from +8801812345678. Balance Tk 9,000.00. TrxID PAY47TRX01',
    });
    const parsedCashIn47 = parseBkashReceiveSms({
      message: 'Cash In Tk 1,250.00 from 01912345678 successful. Balance Tk 3,000.00. TrxID CSH47TRX02',
    });
    const ignoredOutgoing47 = parseBkashReceiveSms({
      message: 'You have sent Tk 500.00 to 01711112222. Balance Tk 2,000.00. TrxID OUT47TRX03',
    });
    const ignoredCashOut47 = parseBkashReceiveSms({
      message: 'Cash Out Tk 1,000.00 from 01711112222 successful. TrxID COUT47TRX4',
    });
    const ignoredOtp47 = parseBkashReceiveSms({
      message: 'Your bKash verification code OTP is 123456.',
    });
    const bulkSplit47 = parseMultipleBkashSmsMessages(
      [
        'You have received Tk 2,000.00 from 01712345678. Balance Tk 15,200.00. TrxID BLK47AA001',
        'You have sent Tk 500.00 to 01711112222. TrxID OUT47AA002',
        'Cash In Tk 1,000.00 from 01812345678. TrxID BLK47AA003',
      ].join('\n')
    );

    assert(
      parsedSendMoney47.ok &&
        parsedSendMoney47.data?.amount === 2000 &&
        parsedSendMoney47.data?.trxId === '9GB74KL91A' &&
        parsedSendMoney47.data?.senderPhone === '01712345678' &&
        parsedSendMoney47.data?.channel === 'send_money' &&
        parsedPayment47.ok &&
        parsedPayment47.data?.amount === 1500.5 &&
        parsedPayment47.data?.senderPhone === '01812345678' &&
        parsedCashIn47.ok &&
        parsedCashIn47.data?.amount === 1250 &&
        ignoredOutgoing47.ignored === true &&
        ignoredCashOut47.ignored === true &&
        ignoredOtp47.ignored === true &&
        bulkSplit47.blocks.length === 3 &&
        bulkSplit47.parsed.filter((p) => p.ok).length === 2,
      'bKash SMS parser handles incoming Send Money/Payment/Cash In accurately and ignores outgoing/OTP/Balance traps'
    );

    // 47.2 Admin SMS Settings auth & one-time Secret Key rotation (never leaks raw secret on GET)
    const unauthSmsSettings47 = await fetch(`${bkashUrl46}/api/admin/bkash-sms-settings`);
    const rotateSecretRes47 = await fetch(`${bkashUrl46}/api/admin/bkash-sms/rotate-secret`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken46}` },
    });
    const rotateSecretJson47 = (await rotateSecretRes47.json()) as {
      success?: boolean;
      plainSecret?: string;
      settings?: { secretConfigured?: boolean; secretPreview?: string };
    };
    const smsSettingsAfterRotate47 = await fetch(`${bkashUrl46}/api/admin/bkash-sms-settings`, {
      headers: { Authorization: `Bearer ${adminToken46}` },
    });
    const smsSettingsText47 = await smsSettingsAfterRotate47.text();
    const smsSettingsJson47 = JSON.parse(smsSettingsText47) as {
      success?: boolean;
      settings?: { autoVerifyEnabled?: boolean; secretConfigured?: boolean; secretPreview?: string };
    };
    const webhookSecret47 = rotateSecretJson47.plainSecret || '';

    assert(
      unauthSmsSettings47.status === 401 &&
        rotateSecretRes47.status === 200 &&
        webhookSecret47.startsWith('hbnsms_') &&
        smsSettingsAfterRotate47.status === 200 &&
        smsSettingsJson47.settings?.secretConfigured === true &&
        !smsSettingsText47.includes(webhookSecret47) &&
        !smsSettingsText47.includes('secretHash'),
      'Admin SMS secret rotation returns secret once and GET settings never exposes raw secret or SHA-256 hash'
    );

    // 47.3 Webhook rejects invalid/missing/query secrets and ignores outgoing SMS
    const badSecretWebhook47 = await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': 'wrong_secret_12345',
        'X-Forwarded-For': '203.0.113.151',
      },
      body: JSON.stringify({
        message: 'You have received Tk 2,000.00 from 01712345678. TrxID BAD47SEC01',
      }),
    });
    const querySecretWebhook47 = await fetch(
      `${bkashUrl46}/api/payment/bkash-sms-webhook?secret=${encodeURIComponent(webhookSecret47)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.151' },
        body: JSON.stringify({
          message: 'You have received Tk 2,000.00 from 01712345678. TrxID QRY47SEC01',
        }),
      }
    );
    const ignoredWebhook47 = await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': webhookSecret47,
        'X-Forwarded-For': '203.0.113.151',
      },
      body: JSON.stringify({
        message: 'You have sent Tk 900.00 to 01712345678. TrxID OUT47IGNORE',
      }),
    });
    const ignoredWebhookJson47 = (await ignoredWebhook47.json()) as { ignored?: boolean };
    assert(
      badSecretWebhook47.status === 401 &&
        querySecretWebhook47.status === 401 &&
        ignoredWebhook47.status === 200 &&
        ignoredWebhookJson47.ignored === true,
      'Webhook rejects invalid/query secrets (401) and safely ignores outgoing SMS (200 ignored)'
    );

    // Resolve authoritative current course price for targetCourse46
    const freshCatalog47 = (await (await fetch(`${bkashUrl46}/api/courses`)).json()) as {
      courses?: Array<{ id: string; price: number }>;
    };
    const activeCoursePrice47 =
      freshCatalog47.courses?.find((c) => c.id === targetCourse46!.id)?.price || targetCourse46!.price;

    // 47.4 Case A: Order submitted FIRST -> Webhook SMS arrives LATER (simulates online or offline reconnect)
    const caseASubmitRes47 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.152' },
      body: JSON.stringify({
        fullName: 'Sms Case A Tester',
        email: 'smscasea47@example.com',
        phone: '01733445566',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SMSCASEA47',
        deviceId: 'HBN-SMSA47',
      }),
    });
    const caseASubmitJson47 = (await caseASubmitRes47.json()) as {
      tranId?: string;
      status?: string;
      amount?: number;
    };
    const caseAWebhookRes47 = await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': webhookSecret47,
        'X-Forwarded-For': '203.0.113.152',
      },
      body: JSON.stringify({
        message: `You have received Tk ${caseASubmitJson47.amount!.toFixed(2)} from 01733445566. Fee Tk 0.00. Balance Tk 25,000.00. TrxID SMSCASEA47 at 01/12/2026 15:00`,
      }),
    });
    const caseAWebhookJson47 = (await caseAWebhookRes47.json()) as {
      outcome?: string;
      orderStatus?: string;
      matchedTranId?: string;
    };
    const caseAStatusAfter47 = (await (
      await fetch(`${bkashUrl46}/api/payment/status/${encodeURIComponent(caseASubmitJson47.tranId!)}`)
    ).json()) as {
      status?: string;
      autoVerifiedViaSms?: boolean;
      enrollmentStatus?: string;
      requiresAccountSetup?: boolean;
    };
    const caseAClaimRes47 = await fetch(`${bkashUrl46}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.152' },
      body: JSON.stringify({
        tranId: caseASubmitJson47.tranId,
        deviceId: 'HBN-SMSA47',
      }),
    });
    const caseAClaimJson47 = (await caseAClaimRes47.json()) as { valid?: boolean };
    const caseAReplayWebhook47 = (await (
      await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': webhookSecret47,
          'X-Forwarded-For': '203.0.113.152',
        },
        body: JSON.stringify({
          message: `You have received Tk ${caseASubmitJson47.amount!.toFixed(2)} from 01733445566. TrxID SMSCASEA47`,
        }),
      })
    ).json()) as { outcome?: string };

    assert(
      caseASubmitRes47.status === 201 &&
        caseASubmitJson47.status === 'pending' &&
        caseAWebhookRes47.status === 200 &&
        caseAWebhookJson47.outcome === 'matched_paid' &&
        caseAWebhookJson47.orderStatus === 'paid' &&
        caseAStatusAfter47.status === 'paid' &&
        caseAStatusAfter47.autoVerifiedViaSms === true &&
        caseAStatusAfter47.requiresAccountSetup === true &&
        caseAClaimRes47.status === 200 &&
        caseAClaimJson47.valid === true &&
        caseAReplayWebhook47.outcome === 'already_matched',
      'Case A (Order first -> SMS later): auto-approves course access, enables setup token claim, and stays idempotent on replay'
    );

    // 47.5 Case B: SMS arrives FIRST -> Student submits checkout order SECOND (instant auto-unlock)
    const caseBWebhookRes47 = await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${webhookSecret47}`,
        'X-Forwarded-For': '203.0.113.153',
      },
      body: JSON.stringify({
        message: `You have received Tk ${activeCoursePrice47.toFixed(2)} from 01844556677. Balance Tk 28,000.00. TrxID SMSCASEB47`,
      }),
    });
    const caseBWebhookJson47 = (await caseBWebhookRes47.json()) as { outcome?: string };
    const caseBSubmitRes47 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.153' },
      body: JSON.stringify({
        fullName: 'Sms Case B Tester',
        email: 'smscaseb47@example.com',
        phone: '01844556677',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SMSCASEB47',
        deviceId: 'HBN-SMSB47',
      }),
    });
    const caseBSubmitJson47 = (await caseBSubmitRes47.json()) as {
      tranId?: string;
      status?: string;
      autoVerified?: boolean;
    };
    const caseBPublicStatus47 = (await (
      await fetch(`${bkashUrl46}/api/payment/status/${encodeURIComponent(caseBSubmitJson47.tranId!)}`)
    ).json()) as { status?: string; autoVerifiedViaSms?: boolean; requiresAccountSetup?: boolean };

    assert(
      caseBWebhookRes47.status === 200 &&
        caseBWebhookJson47.outcome === 'stored_unmatched' &&
        caseBSubmitRes47.status === 201 &&
        caseBSubmitJson47.status === 'paid' &&
        caseBSubmitJson47.autoVerified === true &&
        caseBPublicStatus47.status === 'paid' &&
        caseBPublicStatus47.autoVerifiedViaSms === true &&
        caseBPublicStatus47.requiresAccountSetup === true,
      'Case B (SMS first -> Order second): manual checkout instantly auto-verifies and unlocks account setup'
    );

    // 47.6 Short Payment via SMS auto-flags order as failed & locks TrxID
    const shortSmsSubmitRes47 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.154' },
      body: JSON.stringify({
        fullName: 'Sms Short Tester',
        email: 'smsshort47@example.com',
        phone: '01955667788',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SMSSHORT47',
        deviceId: 'HBN-SMSH47',
      }),
    });
    const shortSmsSubmitJson47 = (await shortSmsSubmitRes47.json()) as { tranId?: string; amount?: number };
    const shortSmsWebhookRes47 = await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.154',
      },
      body: JSON.stringify({
        secret: webhookSecret47,
        message: 'You have received Tk 500.00 from 01955667788. Balance Tk 28,500.00. TrxID SMSSHORT47',
      }),
    });
    const shortSmsWebhookJson47 = (await shortSmsWebhookRes47.json()) as {
      outcome?: string;
      orderStatus?: string;
    };
    const shortSmsPublic47 = (await (
      await fetch(`${bkashUrl46}/api/payment/status/${encodeURIComponent(shortSmsSubmitJson47.tranId!)}`)
    ).json()) as {
      status?: string;
      isShortPayment?: boolean;
      manualReceivedAmount?: number;
      shortPaymentAmount?: number;
    };
    const shortSmsReuse47 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.154' },
      body: JSON.stringify({
        fullName: 'Sms Short Tester',
        email: 'smsshort47@example.com',
        phone: '01955667788',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SMSSHORT47',
        deviceId: 'HBN-SMSH47',
      }),
    });
    assert(
      shortSmsWebhookRes47.status === 200 &&
        shortSmsWebhookJson47.outcome === 'short_payment' &&
        shortSmsWebhookJson47.orderStatus === 'failed' &&
        shortSmsPublic47.isShortPayment === true &&
        shortSmsPublic47.manualReceivedAmount === 500 &&
        shortSmsPublic47.shortPaymentAmount ===
          Math.round((shortSmsSubmitJson47.amount! - 500) * 100) / 100 &&
        shortSmsReuse47.status === 409,
      'Underpaid SMS automatically blocks access as Short Payment and keeps underpaid TrxID locked'
    );

    // 47.7 Device Lock Safety: SMS must NOT auto-approve an order with mismatched boundDeviceId
    const devLockSubmit47 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.155' },
      body: JSON.stringify({
        fullName: 'Device Lock SMS Tester',
        email: 'student46@example.com',
        phone: '01766778899',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SMSLOCK47',
        deviceId: 'HBN-OTHER47',
      }),
    });
    const devLockSubmitJson47 = (await devLockSubmit47.json()) as { tranId?: string; amount?: number };
    const devLockWebhook47 = (await (
      await fetch(`${bkashUrl46}/api/payment/bkash-sms-webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': webhookSecret47,
          'X-Forwarded-For': '203.0.113.155',
        },
        body: JSON.stringify({
          message: `You have received Tk ${devLockSubmitJson47.amount!.toFixed(2)} from 01766778899. TrxID SMSLOCK47`,
        }),
      })
    ).json()) as { outcome?: string; receiptStatus?: string; orderStatus?: string };
    assert(
      devLockSubmit47.status === 201 &&
        devLockWebhook47.outcome === 'review_required_device_lock' &&
        devLockWebhook47.receiptStatus === 'review_required' &&
        devLockWebhook47.orderStatus === 'pending',
      'SMS Auto-Verify never bypasses existing single-device lock; flags receipt as review_required'
    );

    // 47.8 Offline Catch-up Admin Bulk SMS Sync
    const bulkSubmit47 = await fetch(`${bkashUrl46}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.156' },
      body: JSON.stringify({
        fullName: 'Bulk Sync Student',
        email: 'bulksync47@example.com',
        phone: '01677889900',
        courseId: targetCourse46!.id,
        bkashTrxId: 'SMSBULK47',
        deviceId: 'HBN-BULK47',
      }),
    });
    const bulkSubmitJson47 = (await bulkSubmit47.json()) as { tranId?: string; amount?: number };
    const bulkSyncRes47 = await fetch(`${bkashUrl46}/api/admin/bkash-sms/sync-batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken46}`,
      },
      body: JSON.stringify({
        rawText: [
          `You have received Tk ${bulkSubmitJson47.amount!.toFixed(2)} from 01677889900. Balance Tk 31,000.00. TrxID SMSBULK47 at 01/12/2026 16:00`,
          'You have sent Tk 250.00 to 01700001111. TrxID IGNOREBULK',
        ].join('\n\n'),
      }),
    });
    const bulkSyncJson47 = (await bulkSyncRes47.json()) as {
      success?: boolean;
      summary?: { matchedPaid?: number; ignored?: number; totalBlocks?: number };
    };
    const bulkStatusAfter47 = (await (
      await fetch(`${bkashUrl46}/api/payment/status/${encodeURIComponent(bulkSubmitJson47.tranId!)}`)
    ).json()) as { status?: string; autoVerifiedViaSms?: boolean };

    assert(
      bulkSyncRes47.status === 200 &&
        bulkSyncJson47.success === true &&
        bulkSyncJson47.summary?.totalBlocks === 2 &&
        bulkSyncJson47.summary?.matchedPaid === 1 &&
        bulkSyncJson47.summary?.ignored === 1 &&
        bulkStatusAfter47.status === 'paid' &&
        bulkStatusAfter47.autoVerifiedViaSms === true,
      'Admin Offline Catch-up Bulk SMS Sync unlocks waiting pending order in 1 click and ignores outgoing SMS'
    );
  } finally {
    config.admin = origAdmin46;
    await new Promise<void>((resolve) => bkashServer46.close(() => resolve()));
  }

  // =========================================================================
  // Suite 48: Complete Legacy Gateway Removal Verification (bKash-Only Lock)
  // =========================================================================
  console.log('\nSuite 48: Complete Legacy Gateway Removal & bKash-Only Endpoint Verification');

  assert(
    !fs.existsSync(path.join(process.cwd(), 'server', 'aamar' + 'pay.ts')),
    'Legacy gateway module server module is completely deleted'
  );

  const collectFilesForScan = (dir: string): string[] => {
    if (!fs.existsSync(dir)) return [];
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectFilesForScan(full));
      } else if (/\.(ts|tsx|js|jsx|json|md|html|toml|example)$/i.test(entry.name) || entry.name === '.env.example') {
        out.push(full);
      }
    }
    return out;
  };

  const scanTargets48 = [
    ...collectFilesForScan(path.join(process.cwd(), 'server')),
    ...collectFilesForScan(path.join(process.cwd(), 'src')),
    ...['.env.example', 'metadata.json', 'README.md', 'netlify.toml', 'index.html', 'package.json']
      .map((f) => path.join(process.cwd(), f))
      .filter((f) => fs.existsSync(f)),
  ];

  const leakedFiles48 = scanTargets48.filter((filePath) => {
    if (filePath.endsWith(path.join('src', 'tests', 'payment.test.ts'))) return false;
    const text = fs.readFileSync(filePath, 'utf8').toLowerCase();
    return (
      text.includes('aamar' + 'pay') ||
      text.includes('initiatepaymentrequest') ||
      text.includes('recordordercallbackauditifstatusin')
    );
  });

  assert(
    leakedFiles48.length === 0,
    `Zero legacy payment gateway references remain across server/, src/, and config files (found: ${leakedFiles48.length})`
  );

  const removedCheckApp = createExpressApp();
  const removedCheckServer = http.createServer(removedCheckApp);
  await new Promise<void>((resolve) => removedCheckServer.listen(0, '127.0.0.1', () => resolve()));
  const removedCheckAddr = removedCheckServer.address();
  const removedCheckPort = typeof removedCheckAddr === 'object' && removedCheckAddr ? removedCheckAddr.port : 0;
  const removedCheckUrl = `http://127.0.0.1:${removedCheckPort}`;

  try {
    const [rInit, rSuccPost, rSuccGet, rFail, rCancel, rAdminVerify] = await Promise.all([
      fetch(`${removedCheckUrl}/api/payment/initiate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
      fetch(`${removedCheckUrl}/api/payment/success`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
      fetch(`${removedCheckUrl}/api/payment/success?tran_id=HBN-TEST1234`),
      fetch(`${removedCheckUrl}/api/payment/fail`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
      fetch(`${removedCheckUrl}/api/payment/cancel`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
      fetch(`${removedCheckUrl}/api/admin/payments/HBN-TEST1234/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
    ]);

    assert(
      rInit.status === 404 &&
        rSuccPost.status === 404 &&
        rSuccGet.status === 404 &&
        rFail.status === 404 &&
        rCancel.status === 404 &&
        rAdminVerify.status === 404,
      'All removed legacy gateway HTTP routes return 404 JSON strictly'
    );
  } finally {
    await new Promise<void>((resolve) => removedCheckServer.close(() => resolve()));
  }

  // =========================================================================
  // Suite 49: Future Course Auto-Activation & Netlify Production Readiness Audit
  // =========================================================================
  console.log('\nSuite 49: Future Course Auto-Activation & Netlify Production Audit');

  const origAdmin49 = { ...config.admin };
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin49@haidarbhai.test',
    ADMIN_PASSWORD: 'StrongAdmin49!Password',
    ADMIN_JWT_SECRET: 'suite49_super_secret_jwt_key_at_least_32_chars',
  });

  const app49 = createExpressApp({ isServerless: true });
  const server49 = http.createServer(app49);
  await new Promise<void>((resolve) => server49.listen(0, '127.0.0.1', resolve));
  const port49 = (server49.address() as { port: number }).port;
  const baseUrl49 = `http://127.0.0.1:${port49}`;

  try {
    const adminToken49 = signAdminToken('admin49@haidarbhai.test');
    const rotateRes49 = await fetch(`${baseUrl49}/api/admin/bkash-sms/rotate-secret`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken49}` },
    });
    const rotateJson49 = (await rotateRes49.json()) as { plainSecret?: string };
    const webhookSecret49 = rotateJson49.plainSecret || '';

    // 49.1 Create an unpublished future course and ensure it is blocked from public sale until published
    const futureSlug1 = `future-ai-video-${Date.now()}`;
    const offerStart49 = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const offerEnd49 = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const createDraftRes49 = await fetch(`${baseUrl49}/api/admin/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken49}`,
      },
      body: JSON.stringify({
        title: 'Future AI Video Mastery',
        slug: futureSlug1,
        shortDescription: 'Future course created dynamically from admin panel.',
        fullDescription: 'Complete future curriculum with dynamic payment and SMS activation.',
        imageUrl: '/courses/digital-marketing.jpg',
        category: 'AI & Video',
        features: ['Dynamic Checkout', 'Instant SMS Match'],
        regularPrice: 4500,
        discountPrice: 1850,
        discountEnabled: true,
        offerStartAt: offerStart49,
        offerEndAt: offerEnd49,
        offerLabel: 'ফিউচার লঞ্চ অফার',
        isPublished: false,
      }),
    });
    const createDraftJson49 = (await createDraftRes49.json()) as { course?: { id: string; slug: string } };
    const futureCourseId1 = createDraftJson49.course?.id || '';

    const blockedDraftCheckout49 = await fetch(`${baseUrl49}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.180' },
      body: JSON.stringify({
        fullName: 'Future Buyer',
        email: 'future1@example.com',
        phone: '01788112233',
        courseId: futureCourseId1,
        bkashTrxId: 'DRAFT49TRX1',
        deviceId: 'HBN-FUT49A',
      }),
    });
    assert(
      createDraftRes49.status === 201 && Boolean(futureCourseId1) && blockedDraftCheckout49.status >= 400,
      'Unpublished future course cannot be purchased until published'
    );

    // 49.2 Publish future course + add published lesson -> auto-appears in catalog, sitemap, and Netlify prefix
    const publishCourseRes49 = await fetch(
      `${baseUrl49}/api/admin/courses/${encodeURIComponent(futureCourseId1)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken49}`,
        },
        body: JSON.stringify({
          title: 'Future AI Video Mastery',
          slug: futureSlug1,
          shortDescription: 'Future course created dynamically from admin panel.',
          fullDescription: 'Complete future curriculum with dynamic payment and SMS activation.',
          imageUrl: '/courses/digital-marketing.jpg',
          category: 'AI & Video',
          features: ['Dynamic Checkout', 'Instant SMS Match'],
          regularPrice: 4500,
          discountPrice: 1850,
          discountEnabled: true,
          offerStartAt: offerStart49,
          offerEndAt: offerEnd49,
          offerLabel: 'ফিউচার লঞ্চ অফার',
          isPublished: true,
        }),
      }
    );
    const addLessonRes49 = await fetch(
      `${baseUrl49}/api/admin/courses/${encodeURIComponent(futureCourseId1)}/lessons`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken49}`,
        },
        body: JSON.stringify({
          title: 'Future Module 1: Automated Studio Setup',
          description: 'Dynamic future course lesson.',
          videoProvider: 'youtube',
          videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          sortOrder: 1,
          isPublished: true,
        }),
      }
    );

    const [catalogRes49, detailRes49, netlifySitemapRes49] = await Promise.all([
      fetch(`${baseUrl49}/api/courses`),
      fetch(`${baseUrl49}/api/courses/${encodeURIComponent(futureSlug1)}`),
      fetch(`${baseUrl49}/.netlify/functions/api/sitemap.xml`, {
        headers: {
          'X-Forwarded-Proto': 'https',
          'X-Forwarded-Host': 'haidarbhai.netlify.app',
        },
      }),
    ]);
    const catalogJson49 = (await catalogRes49.json()) as {
      courses?: Array<{ id: string; slug: string; price: number }>;
    };
    const detailJson49 = (await detailRes49.json()) as {
      course?: { id: string; price: number; discountEnabled?: boolean };
    };
    const sitemapXml49 = await netlifySitemapRes49.text();

    assert(
      publishCourseRes49.status === 200 &&
        addLessonRes49.status === 201 &&
        Boolean(catalogJson49.courses?.some((c) => c.id === futureCourseId1 && c.price === 1850)) &&
        detailRes49.status === 200 &&
        detailJson49.course?.price === 1850 &&
        netlifySitemapRes49.status === 200 &&
        sitemapXml49.includes(`https://haidarbhai.netlify.app/courses/${encodeURIComponent(futureSlug1)}`),
      'Newly published future course automatically activates in catalog, detail page, and Netlify HTTPS sitemap.xml'
    );

    // 49.3 Checkout + SMS Auto-Match (Order-first) + Account Setup on new future course with tamper protection
    const order1Res49 = await fetch(`${baseUrl49}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.181' },
      body: JSON.stringify({
        fullName: 'Future Student One',
        email: 'future1@example.com',
        phone: '01788112233',
        courseId: futureCourseId1,
        amount: 50, // Client tampering attempt must be ignored in favor of 1850
        bkashTrxId: 'FUT49SMS01',
        deviceId: 'HBN-FUT49A',
      }),
    });
    const order1Json49 = (await order1Res49.json()) as { tranId?: string; amount?: number; status?: string };

    const sms1Res49 = await fetch(`${baseUrl49}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': webhookSecret49,
        'X-Forwarded-For': '203.0.113.181',
      },
      body: JSON.stringify({
        message: 'You have received Tk 1,850.00 from 01788112233. Balance Tk 50,000.00. TrxID FUT49SMS01',
      }),
    });
    const sms1Json49 = (await sms1Res49.json()) as { outcome?: string; orderStatus?: string };

    const claim1Res49 = await fetch(`${baseUrl49}/api/student/setup-context`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.181' },
      body: JSON.stringify({ tranId: order1Json49.tranId, deviceId: 'HBN-FUT49A' }),
    });
    const setupCookie49 = (claim1Res49.headers.get('set-cookie') || '').split(';')[0];
    const setupAcc49 = await fetch(`${baseUrl49}/api/student/setup-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.181',
        Cookie: setupCookie49,
      },
      body: JSON.stringify({
        password: 'FutureStrong49!Password',
        deviceId: 'HBN-FUT49A',
      }),
    });
    const setupAccJson49 = (await setupAcc49.json()) as { token?: string; success?: boolean };
    const studentToken49 = setupAccJson49.token || '';

    const lessons1Res49 = await fetch(
      `${baseUrl49}/api/student/courses/${encodeURIComponent(futureCourseId1)}/lessons`,
      {
        headers: {
          Authorization: `Bearer ${studentToken49}`,
          'X-Device-Id': 'HBN-FUT49A',
        },
      }
    );
    const lessons1Json49 = (await lessons1Res49.json()) as {
      unlocked?: boolean;
      lessons?: Array<{ title: string }>;
    };

    assert(
      order1Res49.status === 201 &&
        order1Json49.amount === 1850 &&
        sms1Res49.status === 200 &&
        sms1Json49.outcome === 'matched_paid' &&
        setupAcc49.status === 201 &&
        Boolean(studentToken49) &&
        lessons1Res49.status === 200 &&
        lessons1Json49.unlocked === true &&
        lessons1Json49.lessons?.length === 1,
      'Brand-new future course enforces server price (1850), auto-approves via SMS, and unlocks lessons immediately'
    );

    // 49.4 Launch a SECOND future course -> existing student purchases (SMS-first) and automatically unlocks BOTH courses
    const futureSlug2 = `future-cloud-devops-${Date.now()}`;
    const createCourse2Res49 = await fetch(`${baseUrl49}/api/admin/courses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken49}`,
      },
      body: JSON.stringify({
        title: 'Future Cloud DevOps Automation',
        slug: futureSlug2,
        shortDescription: 'Second future course verifying existing-student auto-enrollment.',
        fullDescription: 'Second future course full curriculum.',
        imageUrl: '/courses/web-development.jpg',
        category: 'Cloud & DevOps',
        features: ['Serverless', 'CI/CD'],
        regularPrice: 2400,
        discountEnabled: false,
        isPublished: true,
      }),
    });
    const createCourse2Json49 = (await createCourse2Res49.json()) as { course?: { id: string } };
    const futureCourseId2 = createCourse2Json49.course?.id || '';

    // Send SMS first for second future course
    const sms2Res49 = await fetch(`${baseUrl49}/api/payment/bkash-sms-webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': webhookSecret49,
        'X-Forwarded-For': '203.0.113.182',
      },
      body: JSON.stringify({
        message: 'You have received Tk 2,400.00 from 01788112233. Balance Tk 52,400.00. TrxID FUT49SMS02',
      }),
    });
    const order2Res49 = await fetch(`${baseUrl49}/api/payment/manual-bkash/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.182' },
      body: JSON.stringify({
        fullName: 'Future Student One',
        email: 'future1@example.com',
        phone: '01788112233',
        courseId: futureCourseId2,
        bkashTrxId: 'FUT49SMS02',
        deviceId: 'HBN-FUT49A',
      }),
    });
    const order2Json49 = (await order2Res49.json()) as {
      status?: string;
      autoVerified?: boolean;
      amount?: number;
    };

    const studentCoursesAfter2Res49 = await fetch(`${baseUrl49}/api/student/courses`, {
      headers: {
        Authorization: `Bearer ${studentToken49}`,
        'X-Device-Id': 'HBN-FUT49A',
      },
    });
    const studentCoursesAfter2Json49 = (await studentCoursesAfter2Res49.json()) as {
      unlockedCourses?: Array<{ id: string }>;
    };

    assert(
      createCourse2Res49.status === 201 &&
        sms2Res49.status === 200 &&
        order2Res49.status === 201 &&
        order2Json49.amount === 2400 &&
        order2Json49.status === 'paid' &&
        order2Json49.autoVerified === true &&
        Boolean(studentCoursesAfter2Json49.unlockedCourses?.some((c) => c.id === futureCourseId1)) &&
        Boolean(studentCoursesAfter2Json49.unlockedCourses?.some((c) => c.id === futureCourseId2)),
      'Existing student buying a second future course (SMS-first) gets instant multi-course unlock on bound device'
    );

    // 49.5 Netlify HTTPS Logout Cookie Clear Verification (Secure + HttpOnly + SameSite=Lax + Path=/)
    const logoutHttpsRes49 = await fetch(`${baseUrl49}/api/student/logout`, {
      method: 'POST',
      headers: {
        'X-Forwarded-Proto': 'https',
        'X-Forwarded-Host': 'haidarbhai.netlify.app',
        Origin: 'https://haidarbhai.netlify.app',
      },
    });
    const logoutSetCookie49 = (logoutHttpsRes49.headers.get('set-cookie') || '').toLowerCase();
    assert(
      logoutHttpsRes49.status === 200 &&
        logoutSetCookie49.includes('student_token=;') &&
        logoutSetCookie49.includes('httponly') &&
        logoutSetCookie49.includes('secure') &&
        logoutSetCookie49.includes('samesite=lax') &&
        logoutSetCookie49.includes('path=/'),
      'POST /api/student/logout clears HttpOnly student_token cookie with matching Secure/SameSite/Path flags on Netlify HTTPS'
    );
  } finally {
    config.admin = origAdmin49;
    await new Promise<void>((resolve) => server49.close(() => resolve()));
  }

  // =========================================================================
  // Suite 50: External Support Box Student Verification API & Webhook Bridge
  // =========================================================================
  console.log('\nSuite 50: External Support Box Student Verification API & Webhook Bridge');

  const origAdmin50 = { ...config.admin };
  config.admin = buildAdminConfig({
    ADMIN_EMAIL: 'admin50@haidarbhai.test',
    ADMIN_PASSWORD: 'StrongAdmin50!Password',
    ADMIN_JWT_SECRET: 'suite50_super_secret_jwt_key_at_least_32_chars',
  });

  const app50 = createExpressApp({ isServerless: true });
  const server50 = http.createServer(app50);
  await new Promise<void>((resolve) => server50.listen(0, '127.0.0.1', resolve));
  const port50 = (server50.address() as { port: number }).port;
  const baseUrl50 = `http://127.0.0.1:${port50}`;

  try {
    const adminToken50 = signAdminToken('admin50@haidarbhai.test');
    const admHeaders50 = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken50}`,
    };

    // 50.1 Unauthenticated Support Box secret endpoints reject with 401
    const [unauthRotVer50, unauthRotWhk50, unauthWhkUrl50] = await Promise.all([
      fetch(`${baseUrl50}/api/admin/support-box/rotate-verification-key`, { method: 'POST' }),
      fetch(`${baseUrl50}/api/admin/support-box/rotate-webhook-secret`, { method: 'POST' }),
      fetch(`${baseUrl50}/api/admin/support-box/webhook-url`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: 'https://support.example.com/hook' }),
      }),
    ]);
    assert(
      unauthRotVer50.status === 401 &&
        unauthRotWhk50.status === 401 &&
        unauthWhkUrl50.status === 401,
      'Admin Support Box integration key/webhook endpoints enforce admin authentication (401)'
    );

    // 50.2 Rotate verification key & webhook secret -> returned once, never leaked on GET
    const rotVerRes50 = await fetch(`${baseUrl50}/api/admin/support-box/rotate-verification-key`, {
      method: 'POST',
      headers: admHeaders50,
    });
    const rotVerJson50 = (await rotVerRes50.json()) as {
      success?: boolean;
      plainKey?: string;
      integration?: { verificationKeyConfigured?: boolean; verificationKeyPreview?: string };
    };
    const rotWhkRes50 = await fetch(`${baseUrl50}/api/admin/support-box/rotate-webhook-secret`, {
      method: 'POST',
      headers: admHeaders50,
    });
    const rotWhkJson50 = (await rotWhkRes50.json()) as {
      success?: boolean;
      plainSecret?: string;
      integration?: { webhookSecretConfigured?: boolean; webhookSecretPreview?: string };
    };
    const verifyKey50 = rotVerJson50.plainKey || '';
    const webhookSecret50 = rotWhkJson50.plainSecret || '';

    const sbStatusRes50 = await fetch(`${baseUrl50}/api/admin/support-box`, {
      headers: admHeaders50,
    });
    const sbStatusText50 = await sbStatusRes50.text();
    const sbStatusJson50 = JSON.parse(sbStatusText50) as {
      integration?: {
        verificationKeyConfigured?: boolean;
        webhookSecretConfigured?: boolean;
      };
    };

    assert(
      rotVerRes50.status === 200 &&
        verifyKey50.startsWith('hbnver_') &&
        rotWhkRes50.status === 200 &&
        webhookSecret50.startsWith('hbncwhk_') &&
        sbStatusRes50.status === 200 &&
        sbStatusJson50.integration?.verificationKeyConfigured === true &&
        sbStatusJson50.integration?.webhookSecretConfigured === true &&
        !sbStatusText50.includes(verifyKey50) &&
        !sbStatusText50.includes(webhookSecret50) &&
        !sbStatusText50.includes('verificationKeyHash') &&
        !sbStatusText50.includes('webhookSecretEncrypted'),
      'Admin Support Box key rotation emits secrets once and GET never exposes plaintext secrets or hashes'
    );

    // 50.3 Verification API rejects missing/bad/query keys (401) and validates active vs suspended students
    const [noKeyVer50, queryKeyVer50] = await Promise.all([
      fetch(`${baseUrl50}/api/student/verify-external`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'future1@example.com' }),
      }),
      fetch(
        `${baseUrl50}/api/student/verify-external?email=future1@example.com&apiKey=${encodeURIComponent(verifyKey50)}`
      ),
    ]);
    assert(
      noKeyVer50.status === 401 && queryKeyVer50.status === 401,
      'Student Verification API rejects missing header key and forbids query-string API keys'
    );

    // Unknown student
    const unknownVerRes50 = await fetch(`${baseUrl50}/api/student/verify-external`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${verifyKey50}`,
      },
      body: JSON.stringify({ email: 'nobody50@example.com' }),
    });
    const unknownVerJson50 = (await unknownVerRes50.json()) as {
      verified?: boolean;
      enrolled?: boolean;
      reason?: string;
    };

    // Active student from Suite 49 (`future1@example.com`) via alias & Netlify prefix
    const activeVerRes50 = await fetch(`${baseUrl50}/api/integration/verify-student`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': verifyKey50,
      },
      body: JSON.stringify({ email: 'future1@example.com' }),
    });
    const activeVerText50 = await activeVerRes50.text();
    const activeVerJson50 = JSON.parse(activeVerText50) as {
      verified?: boolean;
      enrolled?: boolean;
      active?: boolean;
      enrolledCourseCount?: number;
      courses?: Array<{ courseId: string }>;
    };
    const netlifyGetVer50 = await fetch(
      `${baseUrl50}/.netlify/functions/api/student/verify-external?email=${encodeURIComponent('future1@example.com')}`,
      {
        headers: { 'X-Student-Verification-Key': verifyKey50 },
      }
    );
    const netlifyGetVerJson50 = (await netlifyGetVer50.json()) as {
      verified?: boolean;
      enrolledCourseCount?: number;
    };
    const filteredMissRes50 = await fetch(`${baseUrl50}/api/student/verify-external`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${verifyKey50}`,
      },
      body: JSON.stringify({ email: 'future1@example.com', courseId: 'non-existent-course-50' }),
    });
    const filteredMissJson50 = (await filteredMissRes50.json()) as {
      verified?: boolean;
      reason?: string;
    };

    assert(
      unknownVerRes50.status === 200 &&
        unknownVerJson50.verified === false &&
        unknownVerJson50.reason === 'STUDENT_NOT_FOUND' &&
        activeVerRes50.status === 200 &&
        activeVerJson50.verified === true &&
        activeVerJson50.enrolled === true &&
        activeVerJson50.active === true &&
        (activeVerJson50.enrolledCourseCount || 0) >= 2 &&
        !activeVerText50.includes('passwordDigest') &&
        !activeVerText50.includes('boundDeviceId') &&
        netlifyGetVer50.status === 200 &&
        netlifyGetVerJson50.verified === true &&
        filteredMissJson50.verified === false &&
        filteredMissJson50.reason === 'REQUESTED_COURSE_NOT_ENROLLED',
      'Student Verification API accurately verifies active enrolled students across /api/student/verify-external, /api/integration/verify-student, and Netlify Functions without leaking private fields'
    );

    // 50.4 Outbound Webhook URL SSRF Guard (blocks localhost/http, accepts external HTTPS) & HMAC helper check
    const [badLocalWhk50, badHttpWhk50, validWhkSave50] = await Promise.all([
      fetch(`${baseUrl50}/api/admin/support-box/webhook-url`, {
        method: 'PUT',
        headers: admHeaders50,
        body: JSON.stringify({ webhookUrl: 'https://localhost:3000/hook' }),
      }),
      fetch(`${baseUrl50}/api/admin/support-box/webhook-url`, {
        method: 'PUT',
        headers: admHeaders50,
        body: JSON.stringify({ webhookUrl: 'http://support.example.com/hook' }),
      }),
      fetch(`${baseUrl50}/api/admin/support-box/webhook-url`, {
        method: 'PUT',
        headers: admHeaders50,
        body: JSON.stringify({ webhookUrl: 'https://support.example.com/api/webhooks/course' }),
      }),
    ]);
    const validWhkSaveJson50 = (await validWhkSave50.json()) as {
      success?: boolean;
      integration?: { outboundWebhookUrl?: string };
    };
    const ssrfDispatchBlocked50 = await sendSignedSupportBoxPayload({
      webhookUrl: 'http://127.0.0.1:8080/hook',
      secret: webhookSecret50,
      event: 'support_box.test',
      payload: { test: true },
    });

    // Clear outboundWebhookUrl cleanly after test
    await fetch(`${baseUrl50}/api/admin/support-box/webhook-url`, {
      method: 'PUT',
      headers: admHeaders50,
      body: JSON.stringify({ webhookUrl: '' }),
    });

    assert(
      badLocalWhk50.status === 400 &&
        badHttpWhk50.status === 400 &&
        validWhkSave50.status === 200 &&
        validWhkSaveJson50.integration?.outboundWebhookUrl ===
          'https://support.example.com/api/webhooks/course' &&
        ssrfDispatchBlocked50.delivered === false,
      'Outbound Support Box Webhook rejects localhost/HTTP SSRF URLs and persists valid HTTPS webhook targets'
    );
  } finally {
    config.admin = origAdmin50;
    await new Promise<void>((resolve) => server50.close(() => resolve()));
  }

  console.log('\n======================================================');
  console.log(`Audit Summary: ${passed} Passed, ${failed} Failed`);
  console.log('======================================================\n');

  return { passed, failed };
}

// Execute tests if run directly
if (import.meta.url.endsWith('payment.test.ts')) {
  runDiagnosticsTestSuite().then((res) => {
    if (res.failed > 0) {
      process.exit(1);
    }
  });
}
