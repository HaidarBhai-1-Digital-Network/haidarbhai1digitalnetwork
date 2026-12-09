/**
 * Secure Admin Authentication and Authorization Middleware
 * Haidar Bhai 1 Digital Network
 */

import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config, AdminConfig } from './config.js';
import { AdminCredentialOverride } from './types.js';

export interface AdminJwtPayload {
  email: string;
  role: 'admin';
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: AdminJwtPayload;
    }
  }
}

/**
 * Derives a scrypt hex digest for password comparison without storing plaintext passwords
 */
export function deriveScryptDigest(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

/**
 * Signs an admin session JWT strictly using ADMIN_JWT_SECRET
 */
export function signAdminToken(email: string, secretOverride?: string): string {
  const secret = secretOverride !== undefined ? secretOverride : config.admin.jwtSecret;
  if (!secret) {
    throw new Error('ADMIN_JWT_SECRET is not configured');
  }

  return jwt.sign(
    {
      email: email.trim().toLowerCase(),
      role: 'admin',
    },
    secret,
    { expiresIn: '24h', algorithm: 'HS256' }
  );
}

/**
 * Validates a JWT token against ADMIN_JWT_SECRET and returns payload or null
 */
export function verifyAdminToken(token: string, secretOverride?: string): AdminJwtPayload | null {
  const secret = secretOverride !== undefined ? secretOverride : config.admin.jwtSecret;
  if (!secret || !token) return null;

  try {
    return jwt.verify(token, secret, { algorithms: ['HS256'] }) as AdminJwtPayload;
  } catch {
    return null;
  }
}

/**
 * Verifies admin credentials using constant-time scrypt digest comparison
 * against configured ADMIN_EMAIL and ADMIN_PASSWORD (never stores plaintext password).
 */
export function verifyAdminCredentials(
  email: string,
  password: string,
  adminConfigOverride?: AdminConfig
): boolean {
  const target = adminConfigOverride || config.admin;
  if (!target.isConfigured || !target.email || !target.passwordSalt || !target.passwordDigest) {
    return false;
  }

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const configuredEmail = target.email.trim().toLowerCase();

  if (normalizedEmail !== configuredEmail) {
    return false;
  }

  try {
    const candidateDigestHex = deriveScryptDigest(password, target.passwordSalt);
    const candidateBuf = Buffer.from(candidateDigestHex, 'hex');
    const expectedBuf = Buffer.from(target.passwordDigest, 'hex');
    if (candidateBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidateBuf, expectedBuf);
  } catch {
    return false;
  }
}

/**
 * Verifies admin login credentials, checking any active DB password-reset override
 * first when its envPasswordFingerprint still matches the current ADMIN_PASSWORD.
 * If ADMIN_PASSWORD in environment variables is later rotated, env takes precedence again.
 */
export function verifyAdminLoginWithOverride(
  email: string,
  password: string,
  override: AdminCredentialOverride | null,
  adminConfigOverride?: AdminConfig
): boolean {
  const target = adminConfigOverride || config.admin;
  if (!target.isConfigured || !target.email) {
    return false;
  }
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (normalizedEmail !== target.email.trim().toLowerCase()) {
    return false;
  }

  if (
    override &&
    override.email.trim().toLowerCase() === normalizedEmail &&
    override.passwordSalt &&
    override.passwordDigest &&
    override.envPasswordFingerprint === target.envPasswordFingerprint
  ) {
    return verifyScryptPassword(password, override.passwordSalt, override.passwordDigest);
  }

  return verifyAdminCredentials(email, password, target);
}

/**
 * Generates a cryptographically uniform 6-digit numeric OTP.
 */
export function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Computes a purpose-bound HMAC-SHA256 digest for an admin OTP using challenge salt and server secret.
 */
export function hashAdminOtp(
  otp: string,
  salt: string,
  channel: 'email' | 'sms',
  secretOverride?: string
): string {
  const secret = secretOverride || config.admin.jwtSecret;
  if (!secret) {
    throw new Error('ADMIN_JWT_SECRET is required to hash admin OTP');
  }
  return crypto
    .createHmac('sha256', secret)
    .update(`admin-otp-v1:${channel}:${salt}:${String(otp || '').trim()}`)
    .digest('hex');
}

/**
 * Admin authorization middleware
 */
export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (!config.admin.isConfigured || !config.admin.jwtSecret) {
    res.status(503).json({
      error: 'অ্যাডমিন অথেনটিকেশন কনফিগার করা হয়নি (ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_JWT_SECRET সেট করুন)।',
      code: 'ADMIN_AUTH_NOT_CONFIGURED',
    });
    return;
  }

  // Check authorization header or cookie
  const authHeader = req.headers.authorization;
  let token = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies && req.cookies.admin_token) {
    token = req.cookies.admin_token;
  }

  if (!token) {
    res.status(401).json({
      error: 'প্রশাসনিক অনুমতি প্রয়োজন (Unauthorized)',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const decoded = verifyAdminToken(token);
  if (!decoded) {
    res.status(401).json({
      error: 'মেয়াদোত্তীর্ণ বা অকার্যকর সেশন, পুনরায় লগইন করুন',
      code: 'TOKEN_INVALID',
    });
    return;
  }

  if (decoded.role !== 'admin' || decoded.email.toLowerCase() !== config.admin.email.toLowerCase()) {
    res.status(403).json({
      error: 'অননুমোদিত প্রবেশাধিকার (Forbidden)',
      code: 'ACCESS_DENIED',
    });
    return;
  }

  req.adminUser = decoded;
  next();
}

// ============================================================================
// STUDENT AUTHENTICATION & ONE-TIME SETUP TOKEN UTILITIES
// ============================================================================

export interface StudentJwtPayload {
  studentId: string;
  email: string;
  role: 'student';
  deviceId?: string;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      studentUser?: StudentJwtPayload;
    }
  }
}

const EPHEMERAL_DEV_STUDENT_SECRET = !config.isProductionRuntime
  ? crypto.randomBytes(32).toString('hex')
  : '';

/**
 * Resolves a purpose-bound HMAC signing key for student sessions, strictly isolated
 * from admin JWT verification.
 */
export function getStudentJwtSecret(): string {
  const dedicated = (process.env.STUDENT_JWT_SECRET || '').trim();
  if (dedicated && dedicated.length >= 32 && new Set(dedicated).size >= 8) {
    return dedicated;
  }

  if (config.admin.jwtSecret) {
    return crypto
      .createHmac('sha256', config.admin.jwtSecret)
      .update('haidar-student-session-key-v1')
      .digest('hex');
  }

  return EPHEMERAL_DEV_STUDENT_SECRET;
}

export function hashPasswordWithNewSalt(password: string): { salt: string; digest: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = deriveScryptDigest(password, salt);
  return { salt, digest };
}

export function verifyScryptPassword(password: string, salt: string, expectedDigestHex: string): boolean {
  if (!password || !salt || !expectedDigestHex) return false;
  try {
    const candidateHex = deriveScryptDigest(password, salt);
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    const expectedBuf = Buffer.from(expectedDigestHex, 'hex');
    if (candidateBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidateBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function generateRawSetupToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSetupToken(rawToken: string): string {
  return crypto.createHash('sha256').update(String(rawToken || '').trim()).digest('hex');
}

export function signStudentToken(
  studentId: string,
  email: string,
  deviceId?: string | null
): string {
  const secret = getStudentJwtSecret();
  if (!secret) {
    throw new Error('Student session secret is not configured');
  }

  const normalizedDeviceId =
    typeof deviceId === 'string' && deviceId.trim() ? deviceId.trim().toUpperCase() : undefined;

  return jwt.sign(
    {
      studentId,
      email: email.trim().toLowerCase(),
      role: 'student',
      ...(normalizedDeviceId ? { deviceId: normalizedDeviceId } : {}),
    },
    secret,
    { expiresIn: '7d', algorithm: 'HS256' }
  );
}

export function verifyStudentToken(token: string): StudentJwtPayload | null {
  const secret = getStudentJwtSecret();
  if (!secret || !token) return null;

  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as Partial<StudentJwtPayload>;
    if (
      !decoded ||
      decoded.role !== 'student' ||
      typeof decoded.studentId !== 'string' ||
      !decoded.studentId ||
      typeof decoded.email !== 'string' ||
      !decoded.email
    ) {
      return null;
    }
    return decoded as StudentJwtPayload;
  } catch {
    return null;
  }
}

export function extractStudentTokenFromRequest(req: Request): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && typeof req.cookies.student_token === 'string') {
    return req.cookies.student_token.trim();
  }
  return '';
}

export function requireStudentAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractStudentTokenFromRequest(req);
  if (!token) {
    res.status(401).json({
      error: 'স্টুডেন্ট ড্যাশবোর্ডে প্রবেশ করতে অনুগ্রহ করে লগইন করুন।',
      code: 'STUDENT_AUTH_REQUIRED',
    });
    return;
  }

  const decoded = verifyStudentToken(token);
  if (!decoded) {
    res.status(401).json({
      error: 'আপনার সেশনের মেয়াদ শেষ হয়েছে বা টোকেন সঠিক নয়। পুনরায় লগইন করুন।',
      code: 'STUDENT_TOKEN_INVALID',
    });
    return;
  }

  req.studentUser = decoded;
  next();
}

export const STUDENT_SETUP_COOKIE_NAME = 'student_setup_token';
const SETUP_COOKIE_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export interface StudentSetupCookiePayload {
  setupToken: string;
  tranId: string;
  purpose: 'student_account_setup';
  iat?: number;
  exp?: number;
}

function getSetupCookieSecret(): string {
  const baseSecret = getStudentJwtSecret();
  if (!baseSecret) {
    return '';
  }
  return crypto
    .createHmac('sha256', baseSecret)
    .update('haidar-student-setup-cookie-v1')
    .digest('hex');
}

export function shouldUseSecureCookie(req?: Request): boolean {
  if (config.isProductionRuntime) return true;
  if (req?.secure) return true;
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
  return forwardedProto.split(',').some((p) => p.trim() === 'https');
}

export function signSetupCookieToken(rawSetupToken: string, tranId: string): string {
  const secret = getSetupCookieSecret();
  if (!secret) {
    throw new Error('Student setup cookie signing secret is not configured');
  }
  return jwt.sign(
    {
      setupToken: String(rawSetupToken || '').trim(),
      tranId: String(tranId || '').trim(),
      purpose: 'student_account_setup',
    },
    secret,
    { expiresIn: '2h', algorithm: 'HS256' }
  );
}

export function verifySetupCookieToken(cookieValue: string): { setupToken: string; tranId: string } | null {
  const secret = getSetupCookieSecret();
  if (!secret || !cookieValue || typeof cookieValue !== 'string') {
    return null;
  }

  try {
    const decoded = jwt.verify(cookieValue.trim(), secret, { algorithms: ['HS256'] }) as Partial<StudentSetupCookiePayload>;
    if (
      !decoded ||
      decoded.purpose !== 'student_account_setup' ||
      typeof decoded.setupToken !== 'string' ||
      !decoded.setupToken.trim() ||
      typeof decoded.tranId !== 'string' ||
      !decoded.tranId.trim()
    ) {
      return null;
    }
    return {
      setupToken: decoded.setupToken.trim(),
      tranId: decoded.tranId.trim(),
    };
  } catch {
    return null;
  }
}

export function setStudentSetupCookie(
  req: Request,
  res: Response,
  rawSetupToken: string,
  tranId: string
): void {
  const signedCookie = signSetupCookieToken(rawSetupToken, tranId);
  res.cookie(STUDENT_SETUP_COOKIE_NAME, signedCookie, {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    path: '/',
    maxAge: SETUP_COOKIE_MAX_AGE_MS,
  });
}

export function clearStudentSetupCookie(req: Request, res: Response): void {
  res.clearCookie(STUDENT_SETUP_COOKIE_NAME, {
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    path: '/',
  });
}

export function extractSetupTokenFromCookie(req: Request): { rawToken: string; tranId?: string } {
  const rawCookie =
    req.cookies && typeof req.cookies[STUDENT_SETUP_COOKIE_NAME] === 'string'
      ? req.cookies[STUDENT_SETUP_COOKIE_NAME].trim()
      : '';
  if (!rawCookie) {
    return { rawToken: '' };
  }
  const verified = verifySetupCookieToken(rawCookie);
  if (!verified) {
    return { rawToken: '' };
  }
  return { rawToken: verified.setupToken, tranId: verified.tranId };
}

export function getAllowedOriginsForRequest(req?: { headers?: Record<string, string | string[] | undefined> }): Set<string> {
  const origins = new Set<string>();

  const tryAddUrl = (raw?: string) => {
    if (!raw || typeof raw !== 'string') return;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        origins.add(parsed.origin.toLowerCase());
      }
    } catch {
      // ignore invalid origin config
    }
  };

  tryAddUrl(config.appBaseUrl);
  tryAddUrl(process.env.APP_URL);
  const extraOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const item of extraOrigins) {
    tryAddUrl(item);
  }

  if (req?.headers) {
    const rawForwardedHost = req.headers['x-forwarded-host'];
    const rawHost = Array.isArray(rawForwardedHost)
      ? rawForwardedHost[0]
      : rawForwardedHost || (Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host);
    if (typeof rawHost === 'string' && rawHost.trim()) {
      const host = rawHost.split(',')[0].trim().toLowerCase();
      if (/^[a-z0-9.-]+(?::\d{1,5})?$/.test(host)) {
        const rawProto = req.headers['x-forwarded-proto'];
        const protoVal = Array.isArray(rawProto) ? rawProto[0] : rawProto;
        const proto = typeof protoVal === 'string' && protoVal.split(',')[0].trim().toLowerCase() === 'http'
          ? 'http'
          : 'https';
        origins.add(`${proto}://${host}`);
        if (!config.isProductionRuntime) {
          origins.add(`http://${host}`);
          origins.add(`https://${host}`);
        }
      }
    }
  }

  if (!config.isProductionRuntime) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }

  return origins;
}

export function isTrustedOrigin(
  rawOrigin: string | undefined,
  req?: { headers?: Record<string, string | string[] | undefined> }
): boolean {
  if (!rawOrigin || typeof rawOrigin !== 'string') return false;
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const normalized = parsed.origin.toLowerCase();
    const allowed = getAllowedOriginsForRequest(req);
    return allowed.has(normalized);
  } catch {
    return false;
  }
}



