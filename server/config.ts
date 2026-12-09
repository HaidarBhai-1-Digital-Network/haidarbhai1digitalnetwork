/**
 * Secure Server Configuration
 * Haidar Bhai 1 Digital Network
 *
 * SECURITY NOTICE:
 * Admin secrets, SMTP credentials, and Firebase private keys are ONLY accessible on the server.
 * They are NEVER serialized into JSON responses or exposed to the browser.
 */

import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

export interface AdminConfig {
  email: string;
  passwordSalt: string;
  passwordDigest: string;
  envPasswordFingerprint: string;
  jwtSecret: string;
  isEmailConfigured: boolean;
  isPasswordConfigured: boolean;
  isJwtSecretConfigured: boolean;
  jwtSecretError?: string;
  isConfigured: boolean;
  missingVars: Array<'ADMIN_EMAIL' | 'ADMIN_PASSWORD' | 'ADMIN_JWT_SECRET'>;
}

export interface AdminRecoveryTransportConfig {
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
    isConfigured: boolean;
  };
}

export interface ServerConfig {
  mode: 'sandbox' | 'live';
  isNetlify: boolean;
  isProductionRuntime: boolean;
  demoStudentModeRequested: boolean;
  appBaseUrl: string;
  isAppBaseUrlConfigured: boolean;
  appBaseUrlError?: string;
  admin: AdminConfig;
  adminRecovery: AdminRecoveryTransportConfig;
  firebase: {
    projectId: string;
    clientEmail: string;
    privateKey: string;
    storageBucket: string;
    isConfigured: boolean;
    isStorageBucketConfigured: boolean;
    isProjectIdConfigured: boolean;
    isClientEmailConfigured: boolean;
    isPrivateKeyPresent: boolean;
    isPrivateKeyValid: boolean;
    privateKeyError?: string;
    projectMismatchWarning?: string;
  };
  resources: {
    allowedExternalHosts: string[];
  };
  seo: {
    googleSiteVerification: string;
    bingSiteVerification: string;
  };
  bkashSms: {
    webhookSecret: string;
    isConfigured: boolean;
  };
  supportBoxIntegration: {
    verificationApiKey: string;
    isVerificationKeyConfigured: boolean;
    courseWebhookSecret: string;
    isWebhookSecretConfigured: boolean;
    outboundWebhookUrl: string;
  };
  limits: {
    minAmountBdt: number;
    maxAmountBdt: number;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
  };
}

// Detect Netlify / production serverless runtime
const isNetlify = Boolean(
  process.env.NETLIFY === 'true' ||
  Boolean(process.env.CONTEXT) ||
  Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
);

const isProductionRuntime = Boolean(
  isNetlify ||
  process.env.NODE_ENV === 'production'
);

const mode: 'sandbox' | 'live' = isProductionRuntime ? 'live' : 'sandbox';

// Strictly opt-in temporary demo student dashboard flag; ONLY allowed when explicitly 'true' in local sandbox dev
const demoStudentModeRequested = (process.env.DEMO_STUDENT_MODE || 'false').trim().toLowerCase() === 'true';

/**
 * Validates APP_BASE_URL strictly:
 * - Optional during AI Studio development/preview (app will still boot/build cleanly)
 * - NEVER accepts localhost, 127.0.0.1, placeholder domains, or AI Studio preview (*.run.app) URLs
 * - Must be a valid public HTTPS URL
 */
export function validateAppBaseUrl(rawUrl?: string): {
  isValid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'APP_BASE_URL is not configured. Set a public HTTPS domain after Netlify deployment.',
    };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('replace-with') ||
    lower.includes('replace_with') ||
    lower.includes('your-production-domain') ||
    lower.includes('your-site') ||
    lower.includes('app-url-not-configured')
  ) {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'APP_BASE_URL contains a placeholder domain. Configure your real Netlify HTTPS URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'APP_BASE_URL is not a valid URL.',
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname.endsWith('.local')
  ) {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'APP_BASE_URL cannot use localhost or a local address for payment callbacks.',
    };
  }

  if (hostname.endsWith('.run.app')) {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'APP_BASE_URL cannot use a temporary Google AI Studio preview URL for payment callbacks.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      normalizedUrl: '',
      error: 'APP_BASE_URL must use HTTPS (https://) for secure payment callbacks.',
    };
  }

  const normalizedUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  return {
    isValid: true,
    normalizedUrl,
  };
}

// Base URL configuration: ONLY populated from explicit, validated APP_BASE_URL.
// Never falls back to localhost, fake domains, or AI Studio preview APP_URL.
const appBaseUrlValidation = validateAppBaseUrl(process.env.APP_BASE_URL);
const isAppBaseUrlConfigured = appBaseUrlValidation.isValid;
const appBaseUrl = appBaseUrlValidation.normalizedUrl;
const appBaseUrlError = appBaseUrlValidation.error;

if (!isAppBaseUrlConfigured) {
  console.warn(
    `[Config Warning] ${appBaseUrlError}`
  );
}

const KNOWN_PLACEHOLDERS = new Set([
  'replace_with_admin_email',
  'replace_with_admin_password',
  'replace_with_random_secret_string',
  'random_secret_string_here',
  'replace_with_project_id',
  'replace_with_client_email',
  'replace_with_private_key',
]);

function isPlaceholderValue(value: string): boolean {
  const lower = value.trim().toLowerCase();
  if (!lower) return true;
  if (KNOWN_PLACEHOLDERS.has(lower)) return true;
  return lower.startsWith('replace_with_') || lower.startsWith('replace-with-');
}

/**
 * Builds and validates admin authentication configuration strictly from:
 * - ADMIN_EMAIL
 * - ADMIN_PASSWORD
 * - ADMIN_JWT_SECRET
 *
 * Security rules:
 * - Never falls back to hardcoded default passwords or secrets.
 * - Immediately derives a salted scrypt digest from ADMIN_PASSWORD so plaintext password is never stored.
 */
export const MIN_JWT_SECRET_LENGTH = 32;

export function validateJwtSecretStrength(rawJwtSecret: string): { valid: boolean; error?: string } {
  const trimmed = (rawJwtSecret || '').trim();
  if (!trimmed || isPlaceholderValue(trimmed)) {
    return {
      valid: false,
      error: 'ADMIN_JWT_SECRET অনুপস্থিত বা প্লেসহোল্ডার মান দেওয়া হয়েছে।',
    };
  }
  if (trimmed.length < MIN_JWT_SECRET_LENGTH) {
    return {
      valid: false,
      error: `ADMIN_JWT_SECRET কমপক্ষে ${MIN_JWT_SECRET_LENGTH} অক্ষরের হতে হবে (বর্তমান দৈর্ঘ্য: ${trimmed.length})।`,
    };
  }
  if (new Set(trimmed).size < 8) {
    return {
      valid: false,
      error: 'ADMIN_JWT_SECRET অত্যন্ত দুর্বল (পুনরাবৃত্তি অক্ষর বাদ দিয়ে জটিল ও এলোমেলো ৩২+ অক্ষরের সিক্রেট দিন)।',
    };
  }
  if (/^(secret|password|admin|changeme|default|jwt_secret|12345678)+[0-9!@#$%^&*_-]*$/i.test(trimmed)) {
    return {
      valid: false,
      error: 'ADMIN_JWT_SECRET সাধারণ অভিধান-ভিত্তিক বা অনুমানযোগ্য শব্দ হতে পারবে না।',
    };
  }
  return { valid: true };
}

export function buildAdminConfig(
  env: Record<string, string | undefined> = process.env
): AdminConfig {
  const rawEmail = (env.ADMIN_EMAIL || '').trim().toLowerCase();
  const rawPassword = (env.ADMIN_PASSWORD || '').trim();
  const rawJwtSecret = (env.ADMIN_JWT_SECRET || '').trim();

  const isEmailConfigured = Boolean(
    rawEmail &&
    !isPlaceholderValue(rawEmail) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
  );
  const isPasswordConfigured = Boolean(rawPassword && !isPlaceholderValue(rawPassword));
  const jwtCheck = validateJwtSecretStrength(rawJwtSecret);
  const isJwtSecretConfigured = jwtCheck.valid;

  const missingVars: Array<'ADMIN_EMAIL' | 'ADMIN_PASSWORD' | 'ADMIN_JWT_SECRET'> = [];
  if (!isEmailConfigured) missingVars.push('ADMIN_EMAIL');
  if (!isPasswordConfigured) missingVars.push('ADMIN_PASSWORD');
  if (!isJwtSecretConfigured) missingVars.push('ADMIN_JWT_SECRET');

  const passwordSalt = isPasswordConfigured ? crypto.randomBytes(16).toString('hex') : '';
  const passwordDigest = isPasswordConfigured
    ? crypto.scryptSync(rawPassword, passwordSalt, 64).toString('hex')
    : '';
  const envPasswordFingerprint = isPasswordConfigured
    ? crypto.createHash('sha256').update(rawPassword).digest('hex')
    : '';

  return {
    email: isEmailConfigured ? rawEmail : '',
    passwordSalt,
    passwordDigest,
    envPasswordFingerprint,
    jwtSecret: isJwtSecretConfigured ? rawJwtSecret : '',
    isEmailConfigured,
    isPasswordConfigured,
    isJwtSecretConfigured,
    ...(rawJwtSecret && !isJwtSecretConfigured && jwtCheck.error ? { jwtSecretError: jwtCheck.error } : {}),
    isConfigured: missingVars.length === 0,
    missingVars,
  };
}

export function buildAdminRecoveryConfig(
  env: Record<string, string | undefined> = process.env
): AdminRecoveryTransportConfig {
  const smtpHost = (env.SMTP_HOST || '').trim();
  const parsedPort = parseInt(String(env.SMTP_PORT || '465').trim(), 10);
  const smtpPort = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 465;
  const smtpSecureRaw = (env.SMTP_SECURE || '').trim().toLowerCase();
  const smtpSecure = smtpSecureRaw ? smtpSecureRaw === 'true' : smtpPort === 465;
  const smtpUser = (env.SMTP_USER || '').trim();
  const smtpPass = (env.SMTP_PASS || '').trim();
  const smtpFrom = (env.SMTP_FROM || smtpUser).trim();

  const isSmtpConfigured = Boolean(
    smtpHost &&
    !isPlaceholderValue(smtpHost) &&
    smtpUser &&
    !isPlaceholderValue(smtpUser) &&
    smtpPass &&
    !isPlaceholderValue(smtpPass)
  );

  return {
    smtp: {
      host: isSmtpConfigured ? smtpHost : '',
      port: smtpPort,
      secure: smtpSecure,
      user: isSmtpConfigured ? smtpUser : '',
      pass: isSmtpConfigured ? smtpPass : '',
      from: isSmtpConfigured ? smtpFrom : '',
      isConfigured: isSmtpConfigured,
    },
  };
}

// Admin settings strictly from ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_JWT_SECRET
const adminConfig = buildAdminConfig(process.env);
const adminRecoveryConfig = buildAdminRecoveryConfig(process.env);
if (!adminConfig.isConfigured) {
  console.warn(
    `[Config Warning] Admin authentication is incomplete (missing/invalid: ${adminConfig.missingVars.join(', ')}).${adminConfig.jwtSecretError ? ` ${adminConfig.jwtSecretError}` : ''} Admin login is disabled until configured.`
  );
}

export interface FirebasePrivateKeyParseResult {
  privateKey: string;
  isValid: boolean;
  isPresent: boolean;
  extractedProjectId?: string;
  extractedClientEmail?: string;
  error?: string;
}

function stripOuterMatchingQuotes(input: string): string {
  const trimmed = input.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    const last = trimmed[trimmed.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'") || (first === '`' && last === '`')) {
      return trimmed.slice(1, -1).trim();
    }
  }
  return trimmed;
}

/**
 * Normalizes and validates FIREBASE_PRIVATE_KEY across common deployment / UI copy-paste formats:
 * - Escaped newlines (\\n, \\\\n, \\r\\n)
 * - Wrapping single/double quotes or trailing commas from JSON
 * - Full Service Account JSON objects or `"private_key": "..."` snippets
 * - Space-separated single-line PEMs
 * - Base64-encoded PEM strings
 * Returns isPresent=false for empty/placeholder values and verifies canonical PEM via crypto.createPrivateKey.
 * Security rule: NEVER includes raw key bytes in error messages.
 */
export function normalizeFirebasePrivateKey(rawInput?: string): FirebasePrivateKeyParseResult {
  let raw = (rawInput || '').trim();
  if (!raw || isPlaceholderValue(raw)) {
    return { privateKey: '', isValid: false, isPresent: false };
  }

  raw = raw.replace(/,+\s*$/, '').trim();

  // Support pasting `"private_key": "-----BEGIN..."` line snippet from service-account JSON
  const jsonPropMatch = /^["']?private_key["']?\s*:\s*([\s\S]+)$/i.exec(raw);
  if (jsonPropMatch) {
    raw = jsonPropMatch[1].replace(/,+\s*$/, '').trim();
  }

  // Support pasting the entire Firebase Service Account JSON object into FIREBASE_PRIVATE_KEY
  if (raw.startsWith('{')) {
    try {
      const parsedJson = JSON.parse(raw) as Record<string, unknown>;
      if (parsedJson && typeof parsedJson === 'object') {
        const candidateKey =
          typeof parsedJson.private_key === 'string'
            ? parsedJson.private_key
            : typeof parsedJson.privateKey === 'string'
            ? parsedJson.privateKey
            : '';
        if (candidateKey) {
          const innerResult = normalizeFirebasePrivateKey(candidateKey);
          return {
            ...innerResult,
            extractedProjectId:
              typeof parsedJson.project_id === 'string' && !isPlaceholderValue(parsedJson.project_id)
                ? parsedJson.project_id.trim()
                : undefined,
            extractedClientEmail:
              typeof parsedJson.client_email === 'string' && !isPlaceholderValue(parsedJson.client_email)
                ? parsedJson.client_email.trim()
                : undefined,
          };
        }
      }
    } catch {
      // Fall through to PEM / string parsing
    }
  }

  // If double-quoted JSON string, let JSON.parse decode escape sequences cleanly
  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    try {
      const unquoted = JSON.parse(raw);
      if (typeof unquoted === 'string') {
        raw = unquoted.trim();
      }
    } catch {
      raw = stripOuterMatchingQuotes(raw);
    }
  } else {
    raw = stripOuterMatchingQuotes(raw);
  }

  if (!raw || isPlaceholderValue(raw)) {
    return { privateKey: '', isValid: false, isPresent: false };
  }

  // Support Base64-encoded PEM files or Base64-encoded Service Account JSON (e.g. from CI/deployment secrets)
  if (!raw.includes('-----BEGIN') && /^[A-Za-z0-9+/=\s]+$/.test(raw) && raw.replace(/\s+/g, '').length >= 64) {
    try {
      const decoded = Buffer.from(raw.replace(/\s+/g, ''), 'base64').toString('utf8').trim();
      if (decoded.startsWith('{') && decoded.includes('private_key')) {
        return normalizeFirebasePrivateKey(decoded);
      }
      if (decoded.includes('-----BEGIN') && decoded.includes('PRIVATE KEY-----')) {
        raw = decoded;
      }
    } catch {
      // Ignore invalid base64 decode attempts
    }
  }

  // Normalize escaped and CRLF newlines cleanly
  raw = raw
    .replace(/\\\\r\\\\n/g, '\n')
    .replace(/\\\\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n?/g, '\n')
    .trim();

  raw = stripOuterMatchingQuotes(raw);
  if (!raw || isPlaceholderValue(raw)) {
    return { privateKey: '', isValid: false, isPresent: false };
  }

  const pemMatch = /-----BEGIN ([A-Z0-9 ]*PRIVATE KEY)-----([\s\S]*?)-----END \1-----/.exec(raw);
  if (!pemMatch) {
    // Support unwrapped PKCS#8 base64 body (user copied middle base64 without BEGIN/END lines)
    const compactB64 = raw.replace(/\s+/g, '');
    if (compactB64.length >= 256 && /^[A-Za-z0-9+/=]+$/.test(compactB64)) {
      try {
        const keyObj = crypto.createPrivateKey({
          key: Buffer.from(compactB64, 'base64'),
          format: 'der',
          type: 'pkcs8',
        });
        const exportedPem = keyObj.export({ type: 'pkcs8', format: 'pem' }).toString();
        return {
          privateKey: exportedPem.endsWith('\n') ? exportedPem : `${exportedPem}\n`,
          isValid: true,
          isPresent: true,
        };
      } catch {
        // Fall through to safe diagnostic error below
      }
    }

    const hasBegin = /BEGIN\s+[A-Z0-9 ]*PRIVATE KEY/i.test(raw);
    const hasEnd = /END\s+[A-Z0-9 ]*PRIVATE KEY/i.test(raw);
    let diagnosticDetail = `missing BEGIN/END PRIVATE KEY block (length=${raw.length})`;
    if (hasBegin && !hasEnd) {
      diagnosticDetail = `truncated PEM key: found BEGIN header without END PRIVATE KEY footer (length=${raw.length}; paste single-line value with \\n)`;
    } else if (!hasBegin && hasEnd) {
      diagnosticDetail = `truncated PEM key: found END footer without BEGIN PRIVATE KEY header (length=${raw.length})`;
    } else if (raw.length < 200) {
      diagnosticDetail = `value is only ${raw.length} chars (looks like private_key_id or Web API key instead of the ~1700-char Service Account private_key PEM)`;
    }

    return {
      privateKey: '',
      isValid: false,
      isPresent: true,
      error: `FIREBASE_PRIVATE_KEY must be a valid PEM private key (${diagnosticDetail}).`,
    };
  }

  const label = pemMatch[1].trim();
  const base64Body = pemMatch[2].replace(/\s+/g, '');
  if (!base64Body || !/^[A-Za-z0-9+/=]+$/.test(base64Body)) {
    return {
      privateKey: '',
      isValid: false,
      isPresent: true,
      error: 'FIREBASE_PRIVATE_KEY contains invalid characters inside the PEM body.',
    };
  }

  const wrappedBody = base64Body.match(/.{1,64}/g)?.join('\n') || base64Body;
  const canonicalPem = `-----BEGIN ${label}-----\n${wrappedBody}\n-----END ${label}-----\n`;

  try {
    crypto.createPrivateKey({ key: canonicalPem, format: 'pem' });
    return {
      privateKey: canonicalPem,
      isValid: true,
      isPresent: true,
    };
  } catch {
    return {
      privateKey: '',
      isValid: false,
      isPresent: true,
      error: 'FIREBASE_PRIVATE_KEY failed cryptographic PEM parsing. Re-copy the exact service account private_key from Firebase.',
    };
  }
}

export function buildFirebaseConfig(
  env: Record<string, string | undefined> = process.env
): ServerConfig['firebase'] {
  const primaryKey = normalizeFirebasePrivateKey(env.FIREBASE_PRIVATE_KEY);
  const altKey =
    !primaryKey.isValid && env.firebasePrivateKey
      ? normalizeFirebasePrivateKey(env.firebasePrivateKey)
      : null;
  const parsedKey = altKey && altKey.isValid ? altKey : primaryKey;

  const rawProjectId = stripOuterMatchingQuotes(
    (env.FIREBASE_PROJECT_ID || env.firebaseProjectId || '').trim()
  );
  const projectId =
    rawProjectId && !isPlaceholderValue(rawProjectId)
      ? rawProjectId
      : parsedKey.extractedProjectId || '';

  const rawClientEmail = stripOuterMatchingQuotes(
    (env.FIREBASE_CLIENT_EMAIL || env.firebaseClientEmail || '').trim()
  );
  const candidateEmail =
    rawClientEmail && !isPlaceholderValue(rawClientEmail)
      ? rawClientEmail
      : parsedKey.extractedClientEmail || '';
  const clientEmail = candidateEmail.includes('@') ? candidateEmail : '';

  const rawStorageBucket = stripOuterMatchingQuotes(
    (env.FIREBASE_STORAGE_BUCKET || env.firebaseStorageBucket || '').trim()
  )
    .replace(/^gs:\/\//i, '')
    .replace(/\/+$/, '');
  const storageBucket =
    rawStorageBucket && !isPlaceholderValue(rawStorageBucket) ? rawStorageBucket : '';

  const isProjectIdConfigured = Boolean(projectId);
  const isClientEmailConfigured = Boolean(clientEmail);
  const isConfigured = Boolean(isProjectIdConfigured && isClientEmailConfigured && parsedKey.isValid && parsedKey.privateKey);
  const isStorageBucketConfigured = Boolean(isConfigured && storageBucket);

  let projectMismatchWarning: string | undefined;
  const emailProjectMatch = /@([a-z0-9-]+)\.iam\.gserviceaccount\.com$/i.exec(clientEmail);
  if (projectId && emailProjectMatch && emailProjectMatch[1] && emailProjectMatch[1] !== projectId) {
    projectMismatchWarning = `FIREBASE_PROJECT_ID (${projectId}) এবং FIREBASE_CLIENT_EMAIL-এর প্রজেক্ট (${emailProjectMatch[1]}) ভিন্ন! দুটি অবশ্যই একই Firebase প্রজেক্টের হতে হবে।`;
  }

  return {
    projectId,
    clientEmail,
    privateKey: parsedKey.privateKey,
    storageBucket,
    isConfigured,
    isStorageBucketConfigured,
    isProjectIdConfigured,
    isClientEmailConfigured,
    isPrivateKeyPresent: parsedKey.isPresent,
    isPrivateKeyValid: parsedKey.isValid,
    ...(parsedKey.error ? { privateKeyError: parsedKey.error } : {}),
    ...(projectMismatchWarning ? { projectMismatchWarning } : {}),
  };
}

// Firebase credentials check
const firebaseConfig = buildFirebaseConfig(process.env);
if (firebaseConfig.isPrivateKeyPresent && !firebaseConfig.isPrivateKeyValid) {
  console.warn(`[Config Warning] ${firebaseConfig.privateKeyError}`);
}
if (firebaseConfig.projectMismatchWarning) {
  console.warn(`[Config Warning] ${firebaseConfig.projectMismatchWarning}`);
}

export const DEFAULT_ALLOWED_RESOURCE_HOSTS = ['drive.google.com', 'docs.google.com'];

const parsedExternalHosts = (process.env.RESOURCE_ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim().toLowerCase().replace(/^\.+/, ''))
  .filter(Boolean);

const allowedExternalHosts =
  parsedExternalHosts.length > 0 ? parsedExternalHosts : [...DEFAULT_ALLOWED_RESOURCE_HOSTS];

export const config: ServerConfig = {
  mode,
  isNetlify,
  isProductionRuntime,
  demoStudentModeRequested,
  appBaseUrl,
  isAppBaseUrlConfigured,
  appBaseUrlError,
  admin: adminConfig,
  adminRecovery: adminRecoveryConfig,
  firebase: firebaseConfig,
  resources: {
    allowedExternalHosts,
  },
  seo: {
    googleSiteVerification: /^[A-Za-z0-9._-]{6,128}$/.test((process.env.GOOGLE_SITE_VERIFICATION || '').trim())
      ? (process.env.GOOGLE_SITE_VERIFICATION || '').trim()
      : '',
    bingSiteVerification: /^[A-Za-z0-9._-]{6,128}$/.test((process.env.BING_SITE_VERIFICATION || '').trim())
      ? (process.env.BING_SITE_VERIFICATION || '').trim()
      : '',
  },
  bkashSms: (() => {
    const rawSecret = (process.env.BKASH_SMS_WEBHOOK_SECRET || '').trim();
    const valid = Boolean(rawSecret && !isPlaceholderValue(rawSecret) && rawSecret.length >= 12);
    return {
      webhookSecret: valid ? rawSecret : '',
      isConfigured: valid,
    };
  })(),
  supportBoxIntegration: (() => {
    const rawVerifyKey = (
      process.env.STUDENT_VERIFICATION_API_KEY ||
      process.env.STUDENT_VERIFICATION_API_SECRET ||
      process.env.STUDENT_VERIFICATION_API_TOKEN ||
      ''
    ).trim();
    const verifyValid = Boolean(
      rawVerifyKey && !isPlaceholderValue(rawVerifyKey) && rawVerifyKey.length >= 12
    );

    const rawWebhookSecret = (process.env.COURSE_WEBHOOK_SECRET || '').trim();
    const webhookSecretValid = Boolean(
      rawWebhookSecret && !isPlaceholderValue(rawWebhookSecret) && rawWebhookSecret.length >= 12
    );

    const rawOutboundUrl = (process.env.SUPPORT_BOX_WEBHOOK_URL || '').trim();
    return {
      verificationApiKey: verifyValid ? rawVerifyKey : '',
      isVerificationKeyConfigured: verifyValid,
      courseWebhookSecret: webhookSecretValid ? rawWebhookSecret : '',
      isWebhookSecretConfigured: webhookSecretValid,
      outboundWebhookUrl:
        rawOutboundUrl && !isPlaceholderValue(rawOutboundUrl) ? rawOutboundUrl : '',
    };
  })(),
  limits: {
    minAmountBdt: 10,
    maxAmountBdt: 500000,
    rateLimitWindowMs: 60 * 1000, // 1 minute
    rateLimitMaxRequests: 25,
  },
};

export function isDemoStudentModeAllowed(
  cfg: Pick<ServerConfig, 'demoStudentModeRequested' | 'mode' | 'isNetlify' | 'isProductionRuntime'> = config
): boolean {
  return Boolean(
    cfg.demoStudentModeRequested === true &&
      cfg.mode === 'sandbox' &&
      cfg.isNetlify === false &&
      cfg.isProductionRuntime === false
  );
}

/**
 * Returns a sanitized diagnostic summary of environment configuration for administrators only.
 * Crucial security rule: NEVER returns raw keys, passwords, digests, or secrets!
 */
export function getSanitizedConfigStatus() {
  const isHttps = Boolean(config.appBaseUrl && config.appBaseUrl.startsWith('https://'));

  // Production Readiness Audit (bKash Manual + SMS Auto-Matching + Firestore + Admin Auth)
  const productionReadiness = {
    isLiveMode: config.isProductionRuntime,
    isSandboxMode: !config.isProductionRuntime,
    hasCredentials: config.firebase.isConfigured && config.admin.isConfigured,
    hasHttpsDomain: isHttps && config.isAppBaseUrlConfigured,
    hasAppBaseUrlEnv: config.isAppBaseUrlConfigured,
    hasFirestore: config.firebase.isConfigured,
    hasAdminAuth: config.admin.isConfigured,
    statusText:
      !config.firebase.isConfigured && config.isProductionRuntime
        ? 'Firebase Firestore অনুপস্থিত — প্রোডাকশন ডাটাবেজ ক্রেডেনশিয়াল সেট করুন'
        : !config.admin.isConfigured
        ? 'অ্যাডমিন ক্রেডেনশিয়াল (ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_JWT_SECRET) অসম্পূর্ণ'
        : !config.isAppBaseUrlConfigured
        ? 'APP_BASE_URL অনুপস্থিত — Netlify ডিপ্লয়মেন্টের পর সেট করুন'
        : config.isProductionRuntime
        ? config.firebase.isConfigured && config.admin.isConfigured && isHttps
          ? 'প্রোডাকশন প্রস্তুত (bKash Gateway Ready)'
          : 'প্রোডাকশন কনফিগারেশন অসম্পূর্ণ'
        : 'লোকাল ডেভেলপমেন্ট মোড সক্রিয়',
    isReadyForLive: Boolean(
      config.isProductionRuntime &&
      isHttps &&
      config.isAppBaseUrlConfigured &&
      config.firebase.isConfigured &&
      config.admin.isConfigured
    ),
  };

  return {
    mode: config.mode,
    isNetlify: config.isNetlify,
    isProductionRuntime: config.isProductionRuntime,
    isDemoStudentModeAllowed: isDemoStudentModeAllowed(config),
    appBaseUrl: config.appBaseUrl || null,
    isAppBaseUrlExplicitlySet: config.isAppBaseUrlConfigured,
    appBaseUrlWarning: config.isAppBaseUrlConfigured
      ? null
      : 'APP_BASE_URL কনফিগার করা হয়নি। Netlify-তে ডিপ্লয় করার পর আপনার পাবলিক HTTPS ডোমেনটি APP_BASE_URL হিসেবে যুক্ত করুন।',
    productionReadiness,
    firebase: {
      isConfigured: config.firebase.isConfigured,
      isStorageBucketConfigured: config.firebase.isStorageBucketConfigured,
      projectId: config.firebase.projectId || null,
      projectIdPresent: config.firebase.isProjectIdConfigured,
      clientEmailPresent: config.firebase.isClientEmailConfigured,
      privateKeyPresent: config.firebase.isPrivateKeyPresent,
      privateKeyValid: config.firebase.isPrivateKeyValid,
      privateKeyError: config.firebase.privateKeyError || null,
      projectMismatchWarning: config.firebase.projectMismatchWarning || null,
      storageBucketPresent: Boolean(config.firebase.storageBucket),
    },
    resources: {
      source: 'hybrid_cloud_storage_and_links',
      supportsFileUpload: true,
      supportsExternalLinks: true,
      allowedHosts: config.resources.allowedExternalHosts,
    },
    admin: {
      isConfigured: config.admin.isConfigured,
      adminEmailConfigured: config.admin.isEmailConfigured,
      adminPasswordConfigured: config.admin.isPasswordConfigured,
      adminJwtSecretConfigured: config.admin.isJwtSecretConfigured,
      adminJwtSecretError: config.admin.jwtSecretError || null,
      smtpConfigured: config.adminRecovery.smtp.isConfigured,
      emailOtpRecoveryReady: Boolean(
        config.admin.isEmailConfigured &&
          config.admin.isJwtSecretConfigured &&
          config.adminRecovery.smtp.isConfigured
      ),
    },
    bkashSmsWebhookConfigured: config.bkashSms.isConfigured,
    bkashSmsWebhookUrl: config.isAppBaseUrlConfigured
      ? `${config.appBaseUrl}/api/payment/bkash-sms-webhook`
      : null,
    supportBoxIntegration: {
      verificationApiConfigured: config.supportBoxIntegration.isVerificationKeyConfigured,
      courseWebhookConfigured: config.supportBoxIntegration.isWebhookSecretConfigured,
      studentVerificationApiUrl: config.isAppBaseUrlConfigured
        ? `${config.appBaseUrl}/api/student/verify-external`
        : null,
    },
    limits: config.limits,
  };
}
