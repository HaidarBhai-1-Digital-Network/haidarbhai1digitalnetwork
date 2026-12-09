/**
 * Authoritative Course Discount & Offer Countdown Logic
 * Haidar Bhai 1 Digital Network
 *
 * Supports dynamic per-course discount configuration:
 * - regularPrice, discountPrice, discountEnabled, offerStartAt, offerEndAt, offerLabel
 * - Asia/Dhaka (UTC+06:00) datetime-local conversion helpers
 * - Backward-compatible safe defaults when older course docs lack offerStartAt / offerLabel
 */

export const DEFAULT_OFFER_LABEL = 'অফার চলছে';
export const DHAKA_TIMEZONE = 'Asia/Dhaka';
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export interface CourseDiscountFields {
  price: number;
  regularPrice?: number;
  discountPrice?: number | null;
  discountEnabled?: boolean;
  offerStartAt?: string | null;
  offerEndAt?: string | null;
  offerLabel?: string | null;
}

export interface RemainingCountdown {
  totalMs: number;
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  expired: boolean;
}

export interface CourseDiscountState {
  isActive: boolean;
  isScheduled: boolean;
  isExpired: boolean;
  regularPrice: number;
  discountPrice: number | null;
  offerStartMs: number | null;
  offerEndMs: number | null;
  offerLabel: string;
  remaining: RemainingCountdown;
  untilStart: RemainingCountdown;
}

export function parseOfferTimestampMs(iso?: string | null): number | null {
  if (!iso || typeof iso !== 'string') return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

export const parseOfferEndMs = parseOfferTimestampMs;

export function resolveOfferLabel(offerLabel?: string | null): string {
  if (typeof offerLabel === 'string') {
    const cleaned = offerLabel.replace(/\s+/g, ' ').trim();
    if (cleaned) return cleaned;
  }
  return DEFAULT_OFFER_LABEL;
}

export function computeCountdownToTarget(
  targetMs: number | null,
  nowMs: number = Date.now()
): RemainingCountdown {
  if (targetMs === null || !Number.isFinite(targetMs)) {
    return {
      totalMs: 0,
      days: '00',
      hours: '00',
      minutes: '00',
      seconds: '00',
      expired: true,
    };
  }

  const diffMs = Math.max(0, targetMs - nowMs);
  if (diffMs <= 0) {
    return {
      totalMs: 0,
      days: '00',
      hours: '00',
      minutes: '00',
      seconds: '00',
      expired: true,
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const daysNum = Math.floor(totalSeconds / 86400);
  const hoursNum = Math.floor((totalSeconds % 86400) / 3600);
  const minutesNum = Math.floor((totalSeconds % 3600) / 60);
  const secondsNum = totalSeconds % 60;

  return {
    totalMs: diffMs,
    days: String(daysNum).padStart(2, '0'),
    hours: String(hoursNum).padStart(2, '0'),
    minutes: String(minutesNum).padStart(2, '0'),
    seconds: String(secondsNum).padStart(2, '0'),
    expired: false,
  };
}

export function getRemainingCountdown(
  offerEndAt?: string | null,
  nowMs: number = Date.now()
): RemainingCountdown {
  return computeCountdownToTarget(parseOfferTimestampMs(offerEndAt), nowMs);
}

export function getCourseDiscountState(
  course: CourseDiscountFields,
  nowMs: number = Date.now()
): CourseDiscountState {
  const regularPrice =
    typeof course.regularPrice === 'number' &&
    Number.isFinite(course.regularPrice) &&
    course.regularPrice > 0
      ? course.regularPrice
      : course.price;

  const discountPrice =
    typeof course.discountPrice === 'number' &&
    Number.isFinite(course.discountPrice) &&
    course.discountPrice > 0
      ? course.discountPrice
      : null;

  const discountEnabled = Boolean(course.discountEnabled);
  const offerLabel = resolveOfferLabel(course.offerLabel);

  const hasRawStart =
    typeof course.offerStartAt === 'string' && course.offerStartAt.trim().length > 0;
  const offerStartMs = parseOfferTimestampMs(course.offerStartAt);
  const hasValidStart = !hasRawStart || offerStartMs !== null;

  const offerEndMs = parseOfferTimestampMs(course.offerEndAt);
  const hasValidRange =
    hasValidStart &&
    offerEndMs !== null &&
    (offerStartMs === null || offerEndMs > offerStartMs);

  const hasValidDiscountAmount =
    discountPrice !== null && discountPrice < regularPrice;

  const isScheduled = Boolean(
    discountEnabled &&
      hasValidDiscountAmount &&
      hasValidRange &&
      offerStartMs !== null &&
      nowMs < offerStartMs
  );

  const hasStarted = offerStartMs === null || nowMs >= offerStartMs;

  const isExpired = Boolean(
    discountEnabled && hasValidRange && offerEndMs !== null && nowMs >= offerEndMs
  );

  const isActive = Boolean(
    discountEnabled &&
      hasValidDiscountAmount &&
      hasValidRange &&
      hasStarted &&
      offerEndMs !== null &&
      nowMs < offerEndMs
  );

  const remaining = isActive
    ? computeCountdownToTarget(offerEndMs, nowMs)
    : computeCountdownToTarget(null, nowMs);

  const untilStart = isScheduled
    ? computeCountdownToTarget(offerStartMs, nowMs)
    : computeCountdownToTarget(null, nowMs);

  return {
    isActive,
    isScheduled,
    isExpired,
    regularPrice,
    discountPrice,
    offerStartMs,
    offerEndMs,
    offerLabel,
    remaining,
    untilStart,
  };
}

/**
 * Converts a UTC ISO timestamp to a `YYYY-MM-DDTHH:mm` string in Asia/Dhaka (UTC+06:00).
 * Fixed +06:00 offset guarantees identical behavior regardless of browser OS timezone.
 */
export function toDhakaDatetimeInput(iso?: string | null): string {
  const ms = parseOfferTimestampMs(iso);
  if (ms === null) return '';
  const shifted = new Date(ms + DHAKA_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate()
  )}T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`;
}

/**
 * Parses a `YYYY-MM-DDTHH:mm` datetime-local string as Asia/Dhaka (+06:00)
 * and returns a normalized UTC ISO-8601 string.
 */
export function fromDhakaDatetimeInput(localVal?: string | null): string | null {
  if (!localVal || typeof localVal !== 'string') return null;
  const trimmed = localVal.trim();
  if (!trimmed) return null;

  // Bare datetime-local without offset -> interpret strictly as Asia/Dhaka (+06:00)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
    const ms = Date.parse(`${withSeconds}+06:00`);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }

  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/**
 * Formats an ISO timestamp for display strictly in Asia/Dhaka timezone.
 */
export function formatDhakaDateTime(iso?: string | null): string {
  const ms = parseOfferTimestampMs(iso);
  if (ms === null) return 'নির্ধারিত নয়';
  try {
    return new Date(ms).toLocaleString('bn-BD', {
      timeZone: DHAKA_TIMEZONE,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return toDhakaDatetimeInput(iso).replace('T', ' ');
  }
}
