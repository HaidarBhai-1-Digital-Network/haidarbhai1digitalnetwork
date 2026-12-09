/**
 * Authoritative Validation and Sanitization Utilities
 * Haidar Bhai 1 Digital Network
 */

import crypto from 'crypto';
import { config } from './config.js';
import { LessonVideoProvider } from './types.js';
import { normalizeKeywordsList, resolveCourseSeoFields } from './seo.js';

export interface ValidationResult<T> {
  isValid: boolean;
  errors: Record<string, string>;
  data?: T;
}

export interface ValidatedCheckoutInput {
  fullName: string;
  email: string;
  phone: string;
  amount: number;
  amountFormatted: string;
  description: string;
}

/**
 * Escapes HTML characters to prevent XSS attacks when rendering text
 */
export function escapeHtml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Normalizes and validates Bangladesh phone numbers
 * Accepts formats:
 * - 01712345678
 * - +8801712345678
 * - 8801712345678
 * - 01712-345678
 * Valid operators in BD: 013, 014, 015, 016, 017, 018, 019
 */
export function validateAndNormalizeBdPhone(rawPhone: string): { isValid: boolean; normalized: string; error?: string } {
  if (!rawPhone || typeof rawPhone !== 'string') {
    return { isValid: false, normalized: '', error: 'ফোন নম্বর প্রদান করা আবশ্যক' };
  }

  // Remove spaces, dashes, parentheses
  const cleaned = rawPhone.replace(/[\s\-\(\)]/g, '');

  // Check if matches BD format
  // Leading +88 or 88
  let digits = cleaned;
  if (digits.startsWith('+88')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('88')) {
    digits = digits.slice(2);
  }

  // Must now start with 01[3-9] and have exactly 11 digits
  const bdPhoneRegex = /^01[3-9]\d{8}$/;
  if (!bdPhoneRegex.test(digits)) {
    return {
      isValid: false,
      normalized: '',
      error: 'সঠিক বাংলাদেশী মোবাইল নম্বর লিখুন (যেমন: 01712345678)',
    };
  }

  return {
    isValid: true,
    normalized: digits, // standard 11 digit 01XXXXXXXXX
  };
}

/**
 * Validates Email Address
 */
export function validateEmail(rawEmail: string): { isValid: boolean; normalized: string; error?: string } {
  if (!rawEmail || typeof rawEmail !== 'string') {
    return { isValid: false, normalized: '', error: 'ইমেইল ঠিকানা প্রদান করা আবশ্যক' };
  }

  const trimmed = rawEmail.trim().toLowerCase();
  if (trimmed.length > 120) {
    return { isValid: false, normalized: '', error: 'ইমেইল ঠিকানা অতিরিক্ত দীর্ঘ' };
  }

  // Standard safe RFC email pattern
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailRegex.test(trimmed)) {
    return { isValid: false, normalized: '', error: 'সঠিক ইমেইল ঠিকানা লিখুন' };
  }

  return { isValid: true, normalized: trimmed };
}

/**
 * Validates Customer Name
 */
export function validateCustomerName(rawName: string): { isValid: boolean; sanitized: string; error?: string } {
  if (!rawName || typeof rawName !== 'string') {
    return { isValid: false, sanitized: '', error: 'আপনার নাম প্রদান করা আবশ্যক' };
  }

  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { isValid: false, sanitized: '', error: 'নামে কমপক্ষে ২ টি অক্ষর থাকতে হবে' };
  }
  if (trimmed.length > 100) {
    return { isValid: false, sanitized: '', error: 'নাম ১০০ অক্ষরের বেশি হতে পারবে না' };
  }

  // Allow Bengali script, English letters, spaces, dots, hyphens
  const nameRegex = /^[\p{L}\p{M}\s.'-]+$/u;
  if (!nameRegex.test(trimmed)) {
    return { isValid: false, sanitized: '', error: 'নামে শুধুমাত্র বর্ণ ও সাধারণ চিহ্ন ব্যবহার করা যাবে' };
  }

  return { isValid: true, sanitized: escapeHtml(trimmed) };
}

/**
 * Decimal-safe validation for BDT Amount
 * Prevents floating point errors by parsing and rounding cleanly to 2 decimal places.
 */
export function validateAmount(rawAmount: unknown): { isValid: boolean; amount: number; formatted: string; error?: string } {
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') {
    return { isValid: false, amount: 0, formatted: '', error: 'পেমেন্টের পরিমাণ প্রদান করা আবশ্যক' };
  }

  const num = typeof rawAmount === 'number' ? rawAmount : parseFloat(String(rawAmount).replace(/,/g, '').trim());

  if (Number.isNaN(num) || !Number.isFinite(num)) {
    return { isValid: false, amount: 0, formatted: '', error: 'সঠিক পেমেন্টের পরিমাণ লিখুন' };
  }

  // Round to 2 decimal places to avoid IEEE 754 floating point issues
  const rounded = Math.round(num * 100) / 100;

  if (rounded < config.limits.minAmountBdt) {
    return {
      isValid: false,
      amount: 0,
      formatted: '',
      error: `সর্বনিম্ন পেমেন্টের পরিমাণ ৳ ${config.limits.minAmountBdt}`,
    };
  }

  if (rounded > config.limits.maxAmountBdt) {
    return {
      isValid: false,
      amount: 0,
      formatted: '',
      error: `সর্বোচ্চ পেমেন্টের পরিমাণ ৳ ${config.limits.maxAmountBdt.toLocaleString()}`,
    };
  }

  const formatted = rounded.toFixed(2);
  return { isValid: true, amount: rounded, formatted };
}

/**
 * Validates the entire checkout input payload
 */
export function validateCheckoutInput(input: {
  fullName?: string;
  email?: string;
  phone?: string;
  amount?: unknown;
  description?: string;
}): ValidationResult<ValidatedCheckoutInput> {
  const errors: Record<string, string> = {};

  const nameRes = validateCustomerName(input.fullName || '');
  if (!nameRes.isValid && nameRes.error) {
    errors.fullName = nameRes.error;
  }

  const emailRes = validateEmail(input.email || '');
  if (!emailRes.isValid && emailRes.error) {
    errors.email = emailRes.error;
  }

  const phoneRes = validateAndNormalizeBdPhone(input.phone || '');
  if (!phoneRes.isValid && phoneRes.error) {
    errors.phone = phoneRes.error;
  }

  const amountRes = validateAmount(input.amount);
  if (!amountRes.isValid && amountRes.error) {
    errors.amount = amountRes.error;
  }

  let sanitizedDesc = '';
  if (input.description && typeof input.description === 'string') {
    sanitizedDesc = escapeHtml(input.description.trim().slice(0, 250));
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      fullName: nameRes.sanitized,
      email: emailRes.normalized,
      phone: phoneRes.normalized,
      amount: amountRes.amount,
      amountFormatted: amountRes.formatted,
      description: sanitizedDesc || 'Digital Network Service Payment',
    },
  };
}

/**
 * Generates a cryptographically secure unique Transaction ID:
 * Max length 32 characters, prefixed with 'HBN-'
 * Format: HBN- + 8 char hex timestamp + 14 char random hex (Total: 4 + 8 + 14 = 26 chars <= 32)
 */
export function generateTransactionId(): string {
  const timeHex = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  const randomBytes = crypto.randomBytes(7).toString('hex'); // 14 chars
  const tranId = `HBN-${timeHex}${randomBytes}`.toUpperCase();
  return tranId.slice(0, 32);
}

/**
 * Decimal-safe amount equality comparison
 * Compares two monetary amounts as currency values (tolerance 0.01)
 */
export function areAmountsEqual(amount1: number | string, amount2: number | string): boolean {
  const n1 = typeof amount1 === 'number' ? amount1 : parseFloat(String(amount1));
  const n2 = typeof amount2 === 'number' ? amount2 : parseFloat(String(amount2));
  if (Number.isNaN(n1) || Number.isNaN(n2)) return false;
  return Math.abs(n1 - n2) < 0.01;
}

/**
 * Basic in-memory IP Rate Limiter to prevent brute force or payment initiation abuse
 */
const rateLimitMap = new Map<string, { count: number; expiresAt: number }>();

export function checkRateLimit(ip: string, maxRequests = 25, windowMs = 60000): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const record = rateLimitMap.get(ip);

  // Periodic cleanup of stale keys
  if (rateLimitMap.size > 2000) {
    for (const [k, v] of rateLimitMap.entries()) {
      if (v.expiresAt <= now) rateLimitMap.delete(k);
    }
  }

  if (!record || record.expiresAt <= now) {
    rateLimitMap.set(ip, { count: 1, expiresAt: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  if (record.count >= maxRequests) {
    return { allowed: false, remaining: 0 };
  }

  record.count += 1;
  return { allowed: true, remaining: maxRequests - record.count };
}

export interface ValidatedCustomerCheckoutInput {
  fullName: string;
  email: string;
  phone: string;
  description: string;
}

/**
 * Validates ONLY customer fields during a course purchase checkout.
 * Intentionally ignores any browser-supplied price/amount/courseTitle.
 */
export function validateCustomerCheckoutInput(input: {
  fullName?: string;
  email?: string;
  phone?: string;
  description?: string;
}): ValidationResult<ValidatedCustomerCheckoutInput> {
  const errors: Record<string, string> = {};

  const nameRes = validateCustomerName(input.fullName || '');
  if (!nameRes.isValid && nameRes.error) {
    errors.fullName = nameRes.error;
  }

  const emailRes = validateEmail(input.email || '');
  if (!emailRes.isValid && emailRes.error) {
    errors.email = emailRes.error;
  }

  const phoneRes = validateAndNormalizeBdPhone(input.phone || '');
  if (!phoneRes.isValid && phoneRes.error) {
    errors.phone = phoneRes.error;
  }

  let sanitizedDesc = '';
  if (input.description && typeof input.description === 'string') {
    sanitizedDesc = escapeHtml(input.description.trim().slice(0, 250));
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      fullName: nameRes.sanitized,
      email: emailRes.normalized,
      phone: phoneRes.normalized,
      description: sanitizedDesc,
    },
  };
}

export function slugifyCourseTitle(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function sanitizeCourseText(raw: string): string {
  return raw
    .replace(/[<>]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function validateCourseImageUrl(rawUrl: unknown): { isValid: boolean; value: string; error?: string } {
  if (rawUrl === undefined || rawUrl === null || String(rawUrl).trim() === '') {
    return { isValid: true, value: '' };
  }

  const trimmed = String(rawUrl).trim();
  if (trimmed.length > 400000) {
    return {
      isValid: false,
      value: '',
      error: 'কোর্সের ছবির ডেটা অনেক বড় (সর্বোচ্চ ~২৮০ কেবি অনুমোদিত)। অনুগ্রহ করে ছোট ছবি বা ইমেজ URL ব্যবহার করুন।',
    };
  }

  if (trimmed.startsWith('/')) {
    if (!/^\/[A-Za-z0-9/_\-.]+$/.test(trimmed)) {
      return { isValid: false, value: '', error: 'অকার্যকর লোকাল ইমেজ পাথ।' };
    }
    return { isValid: true, value: trimmed };
  }

  if (trimmed.startsWith('data:image/')) {
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      return {
        isValid: false,
        value: '',
        error: 'শুধুমাত্র PNG, JPG বা WEBP ফরম্যাটের ছবি আপলোড করা যাবে।',
      };
    }
    return { isValid: true, value: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { isValid: false, value: '', error: 'বাহ্যিক ছবির লিংক অবশ্যই HTTPS হতে হবে।' };
    }
    if (trimmed.length > 600) {
      return { isValid: false, value: '', error: 'ছবির URL ৬০০ অক্ষরের বেশি হতে পারবে না।' };
    }
    return { isValid: true, value: parsed.toString() };
  } catch {
    return { isValid: false, value: '', error: 'সঠিক ছবির URL বা আপলোডকৃত ছবি প্রদান করুন।' };
  }
}

export interface ValidatedCourseInput {
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  imageUrl: string;
  category: string;
  features: string[];
  price: number;
  regularPrice: number;
  discountPrice: number | null;
  discountEnabled: boolean;
  offerStartAt: string | null;
  offerEndAt: string | null;
  offerLabel: string | null;
  isPublished: boolean;
  isArchived: boolean;
  sortOrder: number;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  seoImageAlt: string;
}

export function validateCourseInput(input: {
  title?: unknown;
  slug?: unknown;
  shortDescription?: unknown;
  fullDescription?: unknown;
  imageUrl?: unknown;
  category?: unknown;
  features?: unknown;
  price?: unknown;
  regularPrice?: unknown;
  discountPrice?: unknown;
  discountEnabled?: unknown;
  offerStartAt?: unknown;
  offerEndAt?: unknown;
  offerLabel?: unknown;
  isPublished?: unknown;
  isArchived?: unknown;
  sortOrder?: unknown;
  seoTitle?: unknown;
  seoDescription?: unknown;
  seoKeywords?: unknown;
  seoImageAlt?: unknown;
}): ValidationResult<ValidatedCourseInput> {
  const errors: Record<string, string> = {};

  // Title
  const rawTitle = typeof input.title === 'string' ? sanitizeCourseText(input.title.replace(/\s+/g, ' ')) : '';
  if (!rawTitle || rawTitle.length < 3) {
    errors.title = 'কোর্সের শিরোনাম কমপক্ষে ৩ অক্ষরের হতে হবে।';
  } else if (rawTitle.length > 120) {
    errors.title = 'কোর্সের শিরোনাম ১২০ অক্ষরের বেশি হতে পারবে না।';
  }

  // Slug (use provided or derive from title)
  const rawSlugInput = typeof input.slug === 'string' && input.slug.trim() ? input.slug.trim() : rawTitle;
  const slug = slugifyCourseTitle(rawSlugInput);
  if (!slug || slug.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    errors.slug = 'বৈধ ইংরেজি URL স্লাগ (যেমন: digital-marketing) প্রদান করুন (২-৮০ অক্ষর)।';
  } else if (slug.length > 80) {
    errors.slug = 'কোর্স স্লাগ ৮০ অক্ষরের বেশি হতে পারবে না।';
  }

  // Short Description
  const shortDescription =
    typeof input.shortDescription === 'string'
      ? sanitizeCourseText(input.shortDescription.replace(/\s+/g, ' '))
      : '';
  if (!shortDescription || shortDescription.length < 10) {
    errors.shortDescription = 'সংক্ষিপ্ত বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে।';
  } else if (shortDescription.length > 300) {
    errors.shortDescription = 'সংক্ষিপ্ত বিবরণ ৩০০ অক্ষরের বেশি হতে পারবে না।';
  }

  // Full Description
  const fullDescription =
    typeof input.fullDescription === 'string' ? sanitizeCourseText(input.fullDescription) : '';
  if (!fullDescription || fullDescription.length < 20) {
    errors.fullDescription = 'বিস্তারিত বিবরণ কমপক্ষে ২০ অক্ষরের হতে হবে।';
  } else if (fullDescription.length > 4000) {
    errors.fullDescription = 'বিস্তারিত বিবরণ ৪০০০ অক্ষরের বেশি হতে পারবে না।';
  }

  // Category
  const category =
    typeof input.category === 'string' ? sanitizeCourseText(input.category.replace(/\s+/g, ' ')) : '';
  if (!category || category.length < 2) {
    errors.category = 'কোর্সের ক্যাটাগরি প্রদান করা আবশ্যক।';
  } else if (category.length > 60) {
    errors.category = 'ক্যাটাগরি ৬০ অক্ষরের বেশি হতে পারবে না।';
  }

  // Regular Price (falls back cleanly to `price` for backward compatibility)
  const rawRegular =
    input.regularPrice !== undefined && input.regularPrice !== null && String(input.regularPrice).trim() !== ''
      ? input.regularPrice
      : input.price;
  const priceRes = validateAmount(rawRegular);
  if (!priceRes.isValid) {
    const errMsg = priceRes.error || 'কোর্সের নিয়মিত মূল্য সঠিক ধনাত্মক BDT পরিমাণ হতে হবে।';
    errors.regularPrice = errMsg;
    errors.price = errMsg;
  }

  // Discount & Offer Countdown Configuration
  const discountEnabled = Boolean(input.discountEnabled);
  const rawOfferLabel =
    typeof input.offerLabel === 'string'
      ? sanitizeCourseText(input.offerLabel.replace(/\s+/g, ' '))
      : '';
  if (rawOfferLabel.length > 50) {
    errors.offerLabel = 'অফার লেবেল ৫০ অক্ষরের বেশি হতে পারবে না।';
  }
  const offerLabel = rawOfferLabel || (discountEnabled ? 'অফার চলছে' : null);

  let discountPrice: number | null = null;
  const hasRawDiscountPrice =
    input.discountPrice !== undefined &&
    input.discountPrice !== null &&
    String(input.discountPrice).trim() !== '';

  if (hasRawDiscountPrice) {
    const dpRes = validateAmount(input.discountPrice);
    if (!dpRes.isValid) {
      errors.discountPrice = dpRes.error || 'ডিসকাউন্ট মূল্য সঠিক ধনাত্মক BDT পরিমাণ হতে হবে।';
    } else if (priceRes.isValid && dpRes.amount >= priceRes.amount) {
      errors.discountPrice = 'ডিসকাউন্ট মূল্য অবশ্যই নিয়মিত মূল্যের চেয়ে কম হতে হবে।';
    } else {
      discountPrice = dpRes.amount;
    }
  } else if (discountEnabled) {
    errors.discountPrice = 'ডিসকাউন্ট চালু থাকলে ডিসকাউন্ট মূল্য প্রদান করা আবশ্যক।';
  }

  let offerStartAt: string | null = null;
  if (
    input.offerStartAt !== undefined &&
    input.offerStartAt !== null &&
    String(input.offerStartAt).trim() !== ''
  ) {
    if (typeof input.offerStartAt !== 'string') {
      errors.offerStartAt = 'অফার শুরু হওয়ার বৈধ তারিখ ও সময় প্রদান করুন।';
    } else {
      const parsedStartMs = Date.parse(input.offerStartAt.trim());
      if (!Number.isFinite(parsedStartMs)) {
        errors.offerStartAt = 'অফার শুরু হওয়ার বৈধ তারিখ ও সময় প্রদান করুন।';
      } else {
        offerStartAt = new Date(parsedStartMs).toISOString();
      }
    }
  } else if (discountEnabled) {
    errors.offerStartAt = 'ডিসকাউন্ট চালু থাকলে অফার শুরু হওয়ার তারিখ ও সময় নির্ধারণ করুন।';
  }

  let offerEndAt: string | null = null;
  if (
    input.offerEndAt !== undefined &&
    input.offerEndAt !== null &&
    String(input.offerEndAt).trim() !== ''
  ) {
    if (typeof input.offerEndAt !== 'string') {
      errors.offerEndAt = 'অফার শেষ হওয়ার বৈধ তারিখ ও সময় প্রদান করুন।';
    } else {
      const parsedEndMs = Date.parse(input.offerEndAt.trim());
      if (!Number.isFinite(parsedEndMs)) {
        errors.offerEndAt = 'অফার শেষ হওয়ার বৈধ তারিখ ও সময় প্রদান করুন।';
      } else {
        offerEndAt = new Date(parsedEndMs).toISOString();
      }
    }
  } else if (discountEnabled) {
    errors.offerEndAt = 'ডিসকাউন্ট চালু থাকলে অফার শেষ হওয়ার সময় নির্ধারণ করুন।';
  }

  if (offerStartAt && offerEndAt && Date.parse(offerEndAt) <= Date.parse(offerStartAt)) {
    errors.offerEndAt = 'অফার শেষ হওয়ার সময় অবশ্যই শুরুর সময়ের চেয়ে পরে হতে হবে।';
  }

  // Image URL / Data URL
  const imgRes = validateCourseImageUrl(input.imageUrl);
  if (!imgRes.isValid && imgRes.error) {
    errors.imageUrl = imgRes.error;
  }

  // Features / learning outcomes
  let features: string[] = [];
  if (Array.isArray(input.features)) {
    features = input.features
      .map((f) => (typeof f === 'string' ? sanitizeCourseText(f.replace(/\s+/g, ' ')) : ''))
      .filter(Boolean)
      .slice(0, 15);
  } else if (typeof input.features === 'string') {
    features = input.features
      .split('\n')
      .map((f) => sanitizeCourseText(f.replace(/\s+/g, ' ')))
      .filter(Boolean)
      .slice(0, 15);
  }

  for (const feat of features) {
    if (feat.length > 180) {
      errors.features = 'প্রতিটি শিক্ষণীয় বিষয় ১৮০ অক্ষরের বেশি হতে পারবে না।';
      break;
    }
  }

  // Sort Order
  let sortOrder = 0;
  if (input.sortOrder !== undefined && input.sortOrder !== null && input.sortOrder !== '') {
    const parsedSort = Number(input.sortOrder);
    if (!Number.isInteger(parsedSort) || parsedSort < 0 || parsedSort > 9999) {
      errors.sortOrder = 'সর্ট অর্ডার ০ থেকে ৯৯৯৯ এর মধ্যে একটি পূর্ণসংখ্যা হতে হবে।';
    } else {
      sortOrder = parsedSort;
    }
  }

  const isArchived = Boolean(input.isArchived);
  // Archived courses cannot be published simultaneously
  const isPublished = isArchived ? false : Boolean(input.isPublished);

  // Optional Admin SEO Overrides (auto-generated when omitted/empty)
  const rawSeoTitle =
    typeof input.seoTitle === 'string'
      ? sanitizeCourseText(input.seoTitle.replace(/\s+/g, ' '))
      : '';
  if (rawSeoTitle.length > 120) {
    errors.seoTitle = 'SEO শিরোনাম ১২০ অক্ষরের বেশি হতে পারবে না।';
  }

  const rawSeoDesc =
    typeof input.seoDescription === 'string'
      ? sanitizeCourseText(input.seoDescription.replace(/\s+/g, ' '))
      : '';
  if (rawSeoDesc.length > 300) {
    errors.seoDescription = 'SEO মেটা বিবরণ ৩০০ অক্ষরের বেশি হতে পারবে না।';
  }

  const rawSeoAlt =
    typeof input.seoImageAlt === 'string'
      ? sanitizeCourseText(input.seoImageAlt.replace(/\s+/g, ' '))
      : '';
  if (rawSeoAlt.length > 160) {
    errors.seoImageAlt = 'ছবির SEO Alt টেক্সট ১৬০ অক্ষরের বেশি হতে পারবে না।';
  }

  const parsedSeoKeywords = normalizeKeywordsList(input.seoKeywords);

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  const resolvedSeo = resolveCourseSeoFields({
    slug,
    title: rawTitle,
    category,
    shortDescription,
    fullDescription,
    features,
    seoTitle: rawSeoTitle || undefined,
    seoDescription: rawSeoDesc || undefined,
    seoKeywords: parsedSeoKeywords.length > 0 ? parsedSeoKeywords : undefined,
    seoImageAlt: rawSeoAlt || undefined,
  });

  const effectivePrice = resolveAuthoritativeCoursePrice({
    price: priceRes.amount,
    regularPrice: priceRes.amount,
    discountPrice,
    discountEnabled,
    offerStartAt,
    offerEndAt,
  });

  return {
    isValid: true,
    errors: {},
    data: {
      title: rawTitle,
      slug,
      shortDescription,
      fullDescription,
      imageUrl: imgRes.value,
      category,
      features,
      price: effectivePrice,
      regularPrice: priceRes.amount,
      discountPrice,
      discountEnabled,
      offerStartAt,
      offerEndAt,
      offerLabel,
      isPublished,
      isArchived,
      sortOrder,
      seoTitle: resolvedSeo.seoTitle,
      seoDescription: resolvedSeo.seoDescription,
      seoKeywords: resolvedSeo.seoKeywords,
      seoImageAlt: resolvedSeo.seoImageAlt,
    },
  };
}

export function resolveAuthoritativeCoursePrice(course: {
  price: number;
  regularPrice?: number;
  discountPrice?: number | null;
  discountEnabled?: boolean;
  offerStartAt?: string | null;
  offerEndAt?: string | null;
}, nowMs: number = Date.now()): number {
  const regularPrice =
    typeof course.regularPrice === 'number' && Number.isFinite(course.regularPrice) && course.regularPrice > 0
      ? course.regularPrice
      : course.price;
  const discountPrice =
    typeof course.discountPrice === 'number' && Number.isFinite(course.discountPrice) && course.discountPrice > 0
      ? course.discountPrice
      : null;

  if (!course.discountEnabled || discountPrice === null || discountPrice >= regularPrice) {
    return regularPrice;
  }

  const hasRawStart =
    typeof course.offerStartAt === 'string' && course.offerStartAt.trim().length > 0;
  const offerStartMs = hasRawStart ? Date.parse(course.offerStartAt!.trim()) : NaN;
  if (hasRawStart && (!Number.isFinite(offerStartMs) || nowMs < offerStartMs)) {
    return regularPrice;
  }

  const offerEndMs = course.offerEndAt ? Date.parse(course.offerEndAt) : NaN;
  if (!Number.isFinite(offerEndMs) || offerEndMs <= nowMs) {
    return regularPrice;
  }

  if (hasRawStart && offerEndMs <= offerStartMs) {
    return regularPrice;
  }

  return discountPrice;
}

export function validateEnrollmentStatus(
  raw: unknown
): raw is 'not_enrolled' | 'active' | 'suspended' | 'completed' {
  return raw === 'not_enrolled' || raw === 'active' || raw === 'suspended' || raw === 'completed';
}

export const SUPPORTED_VIDEO_PROVIDERS: readonly LessonVideoProvider[] = [
  'youtube',
  'google_drive',
  'vimeo',
  'cloudflare',
  'mux',
  'other',
];

export interface ValidatedCourseLessonInput {
  courseId: string;
  title: string;
  description: string;
  videoProvider: LessonVideoProvider;
  videoUrl: string;
  sortOrder: number;
  isPublished: boolean;
  isArchived: boolean;
}

export function validateLessonVideoProvider(raw: unknown): {
  isValid: boolean;
  value?: LessonVideoProvider;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return {
      isValid: false,
      error: 'বৈধ ভিডিও সোর্স নির্বাচন করুন (YouTube Video বা Google Drive Video)।',
    };
  }
  const normalized = raw.trim().toLowerCase() as LessonVideoProvider;
  if (!SUPPORTED_VIDEO_PROVIDERS.includes(normalized)) {
    return {
      isValid: false,
      error: 'অসমর্থিত ভিডিও সোর্স। অনুমোদিত উৎস: YouTube Video বা Google Drive Video।',
    };
  }
  return { isValid: true, value: normalized };
}

function isDisallowedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('169.254.') ||
    host.startsWith('192.168.') ||
    host.startsWith('fe80:') ||
    host.startsWith('fc00:') ||
    host.startsWith('fd00:')
  ) {
    return true;
  }
  // 172.16.0.0 - 172.31.255.255
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) {
    return true;
  }
  // Disallow direct IPv4 or IPv6 address literals
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(':')) {
    return true;
  }
  return false;
}

const ALLOWED_YOUTUBE_VIDEO_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function extractValidatedYouTubeVideoId(parsed: URL): string | null {
  const host = parsed.hostname.trim().toLowerCase();
  if (!ALLOWED_YOUTUBE_VIDEO_HOSTS.has(host)) {
    return null;
  }

  let candidate = '';
  const pathParts = parsed.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be') {
    candidate = pathParts[0] || '';
  } else if (
    pathParts[0] === 'embed' ||
    pathParts[0] === 'shorts' ||
    pathParts[0] === 'live' ||
    pathParts[0] === 'v'
  ) {
    candidate = pathParts[1] || '';
  } else {
    candidate = parsed.searchParams.get('v') || '';
  }

  return /^[A-Za-z0-9_-]{6,20}$/.test(candidate) ? candidate : null;
}

export function isAllowedGoogleDriveVideoUrl(parsed: URL): boolean {
  const host = parsed.hostname.trim().toLowerCase();
  const isDriveOrDocs =
    host === 'drive.google.com' ||
    host.endsWith('.drive.google.com') ||
    host === 'docs.google.com' ||
    host.endsWith('.docs.google.com');
  if (!isDriveOrDocs) {
    return false;
  }
  const hasMeaningfulPath = Boolean(parsed.pathname && parsed.pathname !== '/');
  const hasQueryParam = Boolean(parsed.search && parsed.search.length > 1);
  return hasMeaningfulPath || hasQueryParam;
}

export function validateLessonVideoUrl(
  rawUrl: unknown,
  expectedProvider?: LessonVideoProvider
): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      isValid: false,
      value: '',
      error: 'ভিডিও লিংক প্রদান করা আবশ্যক।',
    };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 1000) {
    return {
      isValid: false,
      value: '',
      error: 'ভিডিও URL ১০০০ অক্ষরের বেশি হতে পারবে না।',
    };
  }

  if (
    /[\s\u0000-\u001f<>"'`]/.test(trimmed) ||
    /<iframe|srcdoc|javascript:|data:|vbscript:/i.test(trimmed)
  ) {
    return {
      isValid: false,
      value: '',
      error: 'ভিডিও URL-এ ফাঁকা স্থান, HTML/iframe কোড বা অকার্যকর অক্ষর থাকতে পারবে না।',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      value: '',
      error: 'সঠিক এবং বৈধ HTTPS ভিডিও URL প্রদান করুন।',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      value: '',
      error: 'ভিডিও URL অবশ্যই নিরাপদ HTTPS (https://) লিংক হতে হবে।',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      value: '',
      error: 'ভিডিও URL-এ ইউজারনেম বা পাসওয়ার্ড থাকতে পারবে না।',
    };
  }

  if (isDisallowedHost(parsed.hostname)) {
    return {
      isValid: false,
      value: '',
      error: 'লোকালহোস্ট বা প্রাইভেট নেটওয়ার্ক URL অনুমোদিত নয়; বাহ্যিক HTTPS ভিডিও URL দিন।',
    };
  }

  if (expectedProvider === 'youtube') {
    if (!extractValidatedYouTubeVideoId(parsed)) {
      return {
        isValid: false,
        value: '',
        error:
          'YouTube সোর্সের জন্য বৈধ HTTPS YouTube ভিডিও লিংক দিন (যেমন: https://www.youtube.com/watch?v=... বা https://youtu.be/...)।',
      };
    }
  } else if (expectedProvider === 'google_drive') {
    if (!isAllowedGoogleDriveVideoUrl(parsed)) {
      return {
        isValid: false,
        value: '',
        error:
          'Google Drive সোর্সের জন্য শুধুমাত্র বৈধ HTTPS Google Drive বা Google Docs লিংক দিন (drive.google.com বা docs.google.com)।',
      };
    }
  } else if (expectedProvider === 'vimeo') {
    const h = parsed.hostname.toLowerCase();
    if (h !== 'vimeo.com' && h !== 'www.vimeo.com' && h !== 'player.vimeo.com') {
      return {
        isValid: false,
        value: '',
        error: 'বৈধ HTTPS Vimeo ভিডিও লিংক প্রদান করুন।',
      };
    }
  }

  return {
    isValid: true,
    value: parsed.toString(),
  };
}

export function validateCourseLessonInput(input: {
  courseId?: unknown;
  title?: unknown;
  description?: unknown;
  videoProvider?: unknown;
  videoUrl?: unknown;
  sortOrder?: unknown;
  isPublished?: unknown;
  isArchived?: unknown;
}): ValidationResult<ValidatedCourseLessonInput> {
  const errors: Record<string, string> = {};

  // courseId
  const courseId = typeof input.courseId === 'string' ? input.courseId.trim() : '';
  if (!courseId || courseId.length > 120 || !/^[A-Za-z0-9_-]+$/.test(courseId)) {
    errors.courseId = 'বৈধ কোর্স আইডি (courseId) প্রদান করা আবশ্যক।';
  }

  // title
  const title =
    typeof input.title === 'string' ? sanitizeCourseText(input.title.replace(/\s+/g, ' ')) : '';
  if (!title || title.length < 2) {
    errors.title = 'লেসনের শিরোনাম কমপক্ষে ২ অক্ষরের হতে হবে।';
  } else if (title.length > 150) {
    errors.title = 'লেসনের শিরোনাম ১৫০ অক্ষরের বেশি হতে পারবে না।';
  }

  // description (optional, length-limited)
  let description = '';
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== 'string') {
      errors.description = 'লেসনের বিবরণ বৈধ টেক্সট হতে হবে।';
    } else {
      description = sanitizeCourseText(input.description);
      if (description.length > 2000) {
        errors.description = 'লেসনের বিবরণ ২০০০ অক্ষরের বেশি হতে পারবে না।';
      }
    }
  }

  // videoProvider
  const providerRes = validateLessonVideoProvider(input.videoProvider);
  if (!providerRes.isValid && providerRes.error) {
    errors.videoProvider = providerRes.error;
  }

  // videoUrl (strictly matched to selected videoProvider)
  const urlRes = validateLessonVideoUrl(input.videoUrl, providerRes.value);
  if (!urlRes.isValid && urlRes.error) {
    errors.videoUrl = urlRes.error;
  }

  // sortOrder (strictly positive integer >= 1)
  let parsedSortOrder = NaN;
  if (typeof input.sortOrder === 'number') {
    parsedSortOrder = input.sortOrder;
  } else if (typeof input.sortOrder === 'string' && /^\d+$/.test(input.sortOrder.trim())) {
    parsedSortOrder = Number(input.sortOrder.trim());
  }
  if (!Number.isInteger(parsedSortOrder) || parsedSortOrder < 1 || parsedSortOrder > 99999) {
    errors.sortOrder = 'ক্রমিক নম্বর (sortOrder) অবশ্যই ১ বা তার বেশি একটি পূর্ণসংখ্যা হতে হবে।';
  }

  const isArchived = Boolean(input.isArchived);
  const isPublished = Boolean(input.isPublished);
  if (isArchived && isPublished) {
    errors.isPublished = 'আর্কাইভ করা লেসন প্রকাশ (Publish) করা যাবে না।';
  }

  if (Object.keys(errors).length > 0 || !providerRes.value) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      courseId,
      title,
      description,
      videoProvider: providerRes.value,
      videoUrl: urlRes.value,
      sortOrder: parsedSortOrder,
      isPublished: isArchived ? false : isPublished,
      isArchived,
    },
  };
}

export function normalizeStudentEmail(rawEmail: unknown): string {
  return typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
}

export function maskEmailAddress(email: string): string {
  const cleaned = normalizeStudentEmail(email);
  const atIdx = cleaned.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = cleaned.slice(0, atIdx);
  const domain = cleaned.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function validateStudentPassword(rawPassword: unknown): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawPassword !== 'string') {
    return { isValid: false, value: '', error: 'পাসওয়ার্ড প্রদান করা আবশ্যক।' };
  }
  if (rawPassword.trim().length === 0) {
    return { isValid: false, value: '', error: 'পাসওয়ার্ড খালি রাখা যাবে না।' };
  }
  if (rawPassword.length < 8) {
    return { isValid: false, value: '', error: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' };
  }
  if (rawPassword.length > 128) {
    return { isValid: false, value: '', error: 'পাসওয়ার্ড ১২৮ অক্ষরের বেশি হতে পারবে না।' };
  }
  return { isValid: true, value: rawPassword };
}

export function validateExternalSupportBoxUrl(rawUrl: unknown): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (rawUrl === undefined || rawUrl === null) {
    return { isValid: true, value: '' };
  }

  if (typeof rawUrl !== 'string') {
    return {
      isValid: false,
      value: '',
      error: 'সাপোর্ট বক্সের লিংক অবশ্যই টেক্সট URL হতে হবে।',
    };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { isValid: true, value: '' };
  }

  if (trimmed.length > 1000) {
    return {
      isValid: false,
      value: '',
      error: 'সাপোর্ট বক্স URL ১০০০ অক্ষরের বেশি হতে পারবে না।',
    };
  }

  if (
    /[\s\u0000-\u001f<>"'`]/.test(trimmed) ||
    /<iframe|srcdoc|javascript:|data:|vbscript:/i.test(trimmed)
  ) {
    return {
      isValid: false,
      value: '',
      error: 'সাপোর্ট বক্স URL-এ ফাঁকা স্থান, HTML কোড বা অনিরাপদ স্ক্রিপ্ট থাকতে পারবে না।',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      value: '',
      error: 'অনুগ্রহ করে একটি বৈধ HTTPS ওয়েবসাইট লিংক লিখুন (যেমন: https://example.com)।',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      value: '',
      error: 'নিরাপত্তার জন্য সাপোর্ট বক্সের লিংক অবশ্যই HTTPS (https://) হতে হবে।',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      value: '',
      error: 'সাপোর্ট বক্স URL-এ ইউজারনেম বা পাসওয়ার্ড থাকতে পারবে না।',
    };
  }

  if (isDisallowedHost(parsed.hostname)) {
    return {
      isValid: false,
      value: '',
      error: 'লোকালহোস্ট বা প্রাইভেট নেটওয়ার্ক লিংক গ্রহণযোগ্য নয়; লাইভ HTTPS ওয়েবসাইট লিংক দিন।',
    };
  }

  return {
    isValid: true,
    value: parsed.toString(),
  };
}

export function validateAdminNewPassword(rawPassword: unknown): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawPassword !== 'string') {
    return { isValid: false, value: '', error: 'নতুন পাসওয়ার্ড প্রদান করা আবশ্যক।' };
  }
  if (rawPassword.trim().length === 0) {
    return { isValid: false, value: '', error: 'নতুন পাসওয়ার্ড খালি রাখা যাবে না।' };
  }
  if (rawPassword.length < 10) {
    return {
      isValid: false,
      value: '',
      error: 'অ্যাডমিন পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।',
    };
  }
  if (rawPassword.length > 128) {
    return {
      isValid: false,
      value: '',
      error: 'অ্যাডমিন পাসওয়ার্ড ১২৮ অক্ষরের বেশি হতে পারবে না।',
    };
  }
  const hasLower = /[a-z]/.test(rawPassword);
  const hasUpper = /[A-Z]/.test(rawPassword);
  const hasDigitOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(rawPassword);
  if (!hasLower || !hasUpper || !hasDigitOrSymbol) {
    return {
      isValid: false,
      value: '',
      error: 'শক্তিশালী পাসওয়ার্ডের জন্য বড় হাতের অক্ষর, ছোট হাতের অক্ষর এবং সংখ্যা বা চিহ্ন থাকতে হবে।',
    };
  }
  return { isValid: true, value: rawPassword };
}

export function validateHeroBannerImageUrl(rawUrl: unknown): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (rawUrl === undefined || rawUrl === null) {
    return { isValid: true, value: '' };
  }

  if (typeof rawUrl !== 'string') {
    return {
      isValid: false,
      value: '',
      error: 'ব্যানার ছবির লিংক অবশ্যই টেক্সট URL হতে হবে।',
    };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { isValid: true, value: '' };
  }

  if (trimmed.length > 1000) {
    return {
      isValid: false,
      value: '',
      error: 'ব্যানার ছবির URL ১০০০ অক্ষরের বেশি হতে পারবে না।',
    };
  }

  if (
    /[\s\u0000-\u001f<>"'`]/.test(trimmed) ||
    /<iframe|srcdoc|javascript:|data:|vbscript:/i.test(trimmed)
  ) {
    return {
      isValid: false,
      value: '',
      error: 'ব্যানার URL-এ ফাঁকা স্থান, HTML কোড বা অনিরাপদ স্ক্রিপ্ট থাকতে পারবে না।',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      value: '',
      error: 'অনুগ্রহ করে একটি বৈধ HTTPS ব্যানার ইমেজ URL লিখুন।',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      value: '',
      error: 'নিরাপত্তার জন্য ব্যানার ইমেজ লিংক অবশ্যই HTTPS (https://) হতে হবে।',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      value: '',
      error: 'ব্যানার URL-এ ইউজারনেম বা পাসওয়ার্ড থাকতে পারবে না।',
    };
  }

  if (isDisallowedHost(parsed.hostname)) {
    return {
      isValid: false,
      value: '',
      error: 'লোকালহোস্ট বা প্রাইভেট নেটওয়ার্ক লিংক গ্রহণযোগ্য নয়; লাইভ HTTPS ইমেজ লিংক দিন।',
    };
  }

  const pathname = parsed.pathname || '/';
  if (pathname === '/' || pathname.length <= 1 || pathname.endsWith('/')) {
    return {
      isValid: false,
      value: '',
      error: 'সরাসরি একটি ইমেজ ফাইলের পূর্ণাঙ্গ URL দিন (রুট ডোমেন নয়)।',
    };
  }

  if (/\.(?:html?|php|aspx?|jsp|xml|json)$/i.test(pathname)) {
    return {
      isValid: false,
      value: '',
      error: 'ওয়েবপেজ লিংক নয়, সরাসরি ব্যানার ইমেজ ফাইল বা CDN URL প্রদান করুন।',
    };
  }

  return {
    isValid: true,
    value: parsed.toString(),
  };
}

export function validateHeroDisplayMode(
  rawMode: unknown
): {
  isValid: boolean;
  value: 'split_video' | 'video_showcase' | 'banner_only';
  error?: string;
} {
  if (rawMode === undefined || rawMode === null || rawMode === '') {
    return { isValid: true, value: 'split_video' };
  }
  if (rawMode === 'split_video' || rawMode === 'video_showcase' || rawMode === 'banner_only') {
    return { isValid: true, value: rawMode };
  }
  return {
    isValid: false,
    value: 'split_video',
    error: 'অকার্যকর হিরো ডিসপ্লে মোড।',
  };
}

export function validateBkashTrxId(rawTrxId: unknown): {
  isValid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof rawTrxId !== 'string') {
    return { isValid: false, normalized: '', error: 'বিকাশ ট্রানজেকশন আইডি (TrxID) প্রদান করা আবশ্যক।' };
  }
  const normalized = rawTrxId.trim().toUpperCase();
  if (!normalized) {
    return { isValid: false, normalized: '', error: 'বিকাশ ট্রানজেকশন আইডি (TrxID) লিখুন।' };
  }
  if (!/^[A-Z0-9]{6,24}$/.test(normalized)) {
    return {
      isValid: false,
      normalized: '',
      error: 'সঠিক ৬-২৪ অক্ষরের ইংরেজি বর্ণ ও সংখ্যার bKash TrxID লিখুন (যেমন: 9GB74KL91A)।',
    };
  }
  return { isValid: true, normalized };
}

export function validateDeviceId(rawDeviceId: unknown): {
  isValid: boolean;
  normalized: string;
  error?: string;
} {
  if (typeof rawDeviceId !== 'string') {
    return { isValid: false, normalized: '', error: 'ডিভাইস আইডি (Device ID) পাওয়া যায়নি।' };
  }
  const normalized = rawDeviceId.trim().toUpperCase();
  if (!normalized) {
    return { isValid: false, normalized: '', error: 'ডিভাইস আইডি (Device ID) খালি রাখা যাবে না।' };
  }
  if (!/^[A-Z0-9][A-Z0-9-]{4,30}[A-Z0-9]$/.test(normalized)) {
    return {
      isValid: false,
      normalized: '',
      error: 'অকার্যকর ডিভাইস আইডি ফরম্যাট। পেজটি রিলোড করে পুনরায় চেষ্টা করুন।',
    };
  }
  return { isValid: true, normalized };
}

export function validateBkashSettingsInput(input: {
  receiveNumber?: unknown;
  accountType?: unknown;
  instructionNote?: unknown;
}): ValidationResult<{
  receiveNumber: string;
  accountType: 'personal' | 'merchant' | 'agent';
  instructionNote: string;
}> {
  const errors: Record<string, string> = {};

  const phoneCheck = validateAndNormalizeBdPhone(
    typeof input.receiveNumber === 'string' ? input.receiveNumber : ''
  );
  if (!phoneCheck.isValid) {
    errors.receiveNumber = phoneCheck.error || 'সঠিক ১১ সংখ্যার বিকাশ নম্বর লিখুন।';
  }

  const rawType = typeof input.accountType === 'string' ? input.accountType.trim().toLowerCase() : 'personal';
  const accountType =
    rawType === 'merchant' || rawType === 'agent' || rawType === 'personal' ? rawType : null;
  if (!accountType) {
    errors.accountType = 'বৈধ বিকাশ অ্যাকাউন্ট ধরন নির্বাচন করুন (personal, merchant বা agent)।';
  }

  const rawNote =
    typeof input.instructionNote === 'string'
      ? input.instructionNote.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
      : '';
  if (rawNote.length > 300) {
    errors.instructionNote = 'পেমেন্ট নির্দেশনা ৩০০ অক্ষরের বেশি হতে পারবে না।';
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      receiveNumber: phoneCheck.normalized,
      accountType: accountType!,
      instructionNote:
        rawNote ||
        'বিকাশে নির্ধারিত টাকা পাঠিয়ে নিচের ফর্মে আপনার নাম, ইমেইল, বিকাশ নম্বর ও TrxID সাবমিট করুন। অ্যাডমিন যাচাইয়ের পর অ্যাকাউন্ট সক্রিয় হবে।',
    },
  };
}

export function validateManualBkashCheckoutInput(input: {
  fullName?: string;
  email?: string;
  phone?: string;
  bkashTrxId?: string;
  deviceId?: string;
  description?: string;
}): ValidationResult<{
  fullName: string;
  email: string;
  phone: string;
  bkashTrxId: string;
  deviceId: string;
  description: string;
}> {
  const baseCheck = validateCustomerCheckoutInput({
    fullName: input.fullName,
    email: input.email,
    phone: input.phone,
    description: input.description,
  });
  const errors: Record<string, string> = { ...baseCheck.errors };

  const trxCheck = validateBkashTrxId(input.bkashTrxId);
  if (!trxCheck.isValid && trxCheck.error) {
    errors.bkashTrxId = trxCheck.error;
  }

  const devCheck = validateDeviceId(input.deviceId);
  if (!devCheck.isValid && devCheck.error) {
    errors.deviceId = devCheck.error;
  }

  if (Object.keys(errors).length > 0 || !baseCheck.data) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      ...baseCheck.data,
      bkashTrxId: trxCheck.normalized,
      deviceId: devCheck.normalized,
    },
  };
}

export interface ParsedBkashSmsData {
  trxId: string;
  amount: number;
  senderPhone?: string;
  channel: 'send_money' | 'payment' | 'cash_in' | 'structured';
  rawPreview: string;
}

export interface ParseBkashSmsOutcome {
  ok: boolean;
  ignored?: boolean;
  ignoreReason?: string;
  error?: string;
  data?: ParsedBkashSmsData;
}

/**
 * Strictly parses incoming bKash Send Money / Payment / Cash In SMS notifications
 * OR structured `{ trxId, amount, senderPhone }` payloads (only when raw SMS text is absent).
 * Rejects outgoing SMS ("You have sent", "Cash Out", "Mobile Recharge") and OTPs safely.
 */
export function parseBkashReceiveSms(input: {
  message?: unknown;
  text?: unknown;
  body?: unknown;
  sms?: unknown;
  trxId?: unknown;
  bkashTrxId?: unknown;
  amount?: unknown;
  senderPhone?: unknown;
  from?: unknown;
}): ParseBkashSmsOutcome {
  const rawMessage =
    typeof input.message === 'string'
      ? input.message
      : typeof input.text === 'string'
      ? input.text
      : typeof input.body === 'string'
      ? input.body
      : typeof input.sms === 'string'
      ? input.sms
      : '';

  const trimmedMsg = rawMessage.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();

  if (trimmedMsg) {
    // 1. Strictly ignore outgoing bKash messages, recharges, and OTP/system alerts
    if (
      /\byou\s+have\s+sent\b/i.test(trimmedMsg) ||
      /\bsend\s+money\s+to\b/i.test(trimmedMsg) ||
      /\bcash\s+out\b/i.test(trimmedMsg) ||
      /\bmobile\s+recharge\b/i.test(trimmedMsg) ||
      /\bpayment\s+(?:of\s+(?:tk|bdt)\s+[0-9,.]+\s+)?to\b/i.test(trimmedMsg) ||
      /\b(?:verification\s+code|one\s+time\s+password|otp|pin\s+reset)\b/i.test(trimmedMsg)
    ) {
      return {
        ok: false,
        ignored: true,
        ignoreReason: 'নন-ইনকামিং অথবা আউটগোয়িং SMS উপেক্ষা করা হয়েছে।',
      };
    }

    // 2. Must match an incoming bKash receive pattern directly before Tk/BDT
    const incomingMatch =
      /\b(you\s+have\s+received(?:\s+payment)?|cash\s+in)\s*(?:of\s*)?(?:tk\.?|bdt\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i.exec(
        trimmedMsg
      );
    if (!incomingMatch) {
      return {
        ok: false,
        ignored: true,
        ignoreReason: 'এটি ইনকামিং বিকাশ পেমেন্ট SMS নয়।',
      };
    }

    const parsedAmount = Math.round(parseFloat(incomingMatch[2].replace(/,/g, '')) * 100) / 100;
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > config.limits.maxAmountBdt) {
      return {
        ok: false,
        error: 'SMS থেকে বৈধ টাকার পরিমাণ পাওয়া যায়নি।',
      };
    }

    const trxMatch = /\b(?:trx\s*id|txn\s*id|transaction\s*id)\s*[:#-]?\s*([a-z0-9]{6,24})\b/i.exec(
      trimmedMsg
    );
    if (!trxMatch) {
      return {
        ok: false,
        error: 'SMS-এর মধ্যে বৈধ bKash TrxID পাওয়া যায়নি।',
      };
    }

    const trxCheck = validateBkashTrxId(trxMatch[1]);
    if (!trxCheck.isValid) {
      return {
        ok: false,
        error: trxCheck.error || 'SMS-এর TrxID সঠিক নয়।',
      };
    }

    let senderPhone: string | undefined;
    const fromMatch = /\bfrom\s+((?:\+?88)?01[3-9]\d{8})\b/i.exec(trimmedMsg);
    if (fromMatch) {
      const phoneCheck = validateAndNormalizeBdPhone(fromMatch[1]);
      if (phoneCheck.isValid) {
        senderPhone = phoneCheck.normalized;
      }
    }

    const prefixLower = incomingMatch[1].toLowerCase();
    const channel: ParsedBkashSmsData['channel'] = prefixLower.includes('cash')
      ? 'cash_in'
      : prefixLower.includes('payment')
      ? 'payment'
      : 'send_money';

    return {
      ok: true,
      data: {
        trxId: trxCheck.normalized,
        amount: parsedAmount,
        ...(senderPhone ? { senderPhone } : {}),
        channel,
        rawPreview: escapeHtml(trimmedMsg.slice(0, 220)),
      },
    };
  }

  // Fallback: Structured webhook JSON payload { trxId, amount, senderPhone }
  const rawTrx = input.trxId ?? input.bkashTrxId;
  const rawAmount = input.amount;
  if (rawTrx === undefined && rawAmount === undefined) {
    return {
      ok: false,
      error: 'SMS টেক্সট অথবা trxId ও amount প্রদান করা আবশ্যক।',
    };
  }

  const trxCheck = validateBkashTrxId(rawTrx);
  if (!trxCheck.isValid) {
    return { ok: false, error: trxCheck.error || 'সঠিক bKash TrxID প্রদান করুন।' };
  }

  const parsedAmountNum =
    typeof rawAmount === 'number'
      ? rawAmount
      : typeof rawAmount === 'string'
      ? parseFloat(rawAmount.replace(/,/g, '').trim())
      : NaN;
  const roundedAmount = Math.round(parsedAmountNum * 100) / 100;
  if (!Number.isFinite(roundedAmount) || roundedAmount <= 0 || roundedAmount > config.limits.maxAmountBdt) {
    return { ok: false, error: 'সঠিক প্রাপ্ত টাকার পরিমাণ (amount > 0) প্রদান করুন।' };
  }

  let senderPhone: string | undefined;
  const rawPhone = input.senderPhone ?? input.from;
  if (typeof rawPhone === 'string' && rawPhone.trim()) {
    const phoneCheck = validateAndNormalizeBdPhone(rawPhone);
    if (phoneCheck.isValid) {
      senderPhone = phoneCheck.normalized;
    }
  }

  return {
    ok: true,
    data: {
      trxId: trxCheck.normalized,
      amount: roundedAmount,
      ...(senderPhone ? { senderPhone } : {}),
      channel: 'structured',
      rawPreview: `Structured Webhook: Tk ${roundedAmount.toFixed(2)} TrxID ${trxCheck.normalized}`,
    },
  };
}

/**
 * Splits multi-SMS text pasted by Admin (e.g., offline catch-up batch sync)
 * into individual SMS strings cleanly, supporting both blank-line separated
 * multi-line SMS and one-SMS-per-line formats.
 */
export function parseMultipleBkashSmsMessages(rawBulkText: string): {
  blocks: string[];
  parsed: ParseBkashSmsOutcome[];
} {
  if (!rawBulkText || typeof rawBulkText !== 'string') {
    return { blocks: [], parsed: [] };
  }

  const normalized = rawBulkText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { blocks: [], parsed: [] };
  }

  const rawLines = normalized.split('\n');
  const blocks: string[] = [];
  let current: string[] = [];

  const flushCurrent = () => {
    const joined = current.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) blocks.push(joined);
    current = [];
  };

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushCurrent();
      continue;
    }
    const startsNewSms = /^(?:you\s+have\s+(?:received|sent)|cash\s+(?:in|out)|mobile\s+recharge|payment\s+(?:of|to))/i.test(
      trimmed
    );
    const currentJoined = current.join(' ');
    const currentHasTrx = /\b(?:trx\s*id|txn\s*id|transaction\s*id)\b/i.test(currentJoined);

    if (current.length > 0 && (startsNewSms || currentHasTrx)) {
      flushCurrent();
    }
    current.push(trimmed);
  }
  flushCurrent();

  const limitedBlocks = blocks.slice(0, 100);
  const parsed = limitedBlocks.map((msg) => parseBkashReceiveSms({ message: msg }));
  return { blocks: limitedBlocks, parsed };
}


