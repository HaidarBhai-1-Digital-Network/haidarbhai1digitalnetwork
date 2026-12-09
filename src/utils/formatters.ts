/**
 * Formatting Utilities for Currency, Dates, and Bengali Statuses
 * Haidar Bhai 1 Digital Network
 */

import { PaymentStatus } from '../types/index.js';

const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(input: number | string): string {
  return String(input).replace(/[0-9]/g, (w) => bengaliDigits[+w]);
}

/**
 * Format currency in Bangladeshi Taka (BDT)
 */
export function formatBDT(amount: number | string, inBengali = false): string {
  const num = typeof amount === 'number' ? amount : parseFloat(String(amount)) || 0;
  const formatted = num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  if (inBengali) {
    return `৳ ${toBengaliDigits(formatted)}`;
  }
  return `৳ ${formatted}`;
}

/**
 * Format dates into readable Bengali / English string
 */
export function formatDate(isoString?: string): string {
  if (!isoString) return 'প্রযোজ্য নয়';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleString('bn-BD', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoString;
  }
}

/**
 * Status mapping to Bengali labels and Tailwind badge colors
 */
export function getStatusMeta(status: PaymentStatus): {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
} {
  switch (status) {
    case 'paid':
      return {
        label: 'পেমেন্ট সফল হয়েছে (Paid)',
        badgeBg: 'bg-emerald-50',
        badgeText: 'text-emerald-700',
        badgeBorder: 'border-emerald-200',
      };
    case 'pending':
      return {
        label: 'অপেক্ষমাণ (Pending)',
        badgeBg: 'bg-amber-50',
        badgeText: 'text-amber-700',
        badgeBorder: 'border-amber-200',
      };
    case 'redirected':
      return {
        label: 'পেমেন্ট প্রসেস হচ্ছে (Processing)',
        badgeBg: 'bg-blue-50',
        badgeText: 'text-blue-700',
        badgeBorder: 'border-blue-200',
      };
    case 'failed':
      return {
        label: 'পেমেন্ট ব্যর্থ হয়েছে (Failed)',
        badgeBg: 'bg-rose-50',
        badgeText: 'text-rose-700',
        badgeBorder: 'border-rose-200',
      };
    case 'cancelled':
      return {
        label: 'পেমেন্ট বাতিল করা হয়েছে (Cancelled)',
        badgeBg: 'bg-slate-100',
        badgeText: 'text-slate-700',
        badgeBorder: 'border-slate-300',
      };
    case 'review_required':
      return {
        label: 'পর্যালোচনা প্রয়োজন (Review Required)',
        badgeBg: 'bg-purple-50',
        badgeText: 'text-purple-700',
        badgeBorder: 'border-purple-200',
      };
    case 'expired':
      return {
        label: 'মেয়াদোত্তীর্ণ (Expired)',
        badgeBg: 'bg-stone-100',
        badgeText: 'text-stone-600',
        badgeBorder: 'border-stone-300',
      };
    default:
      return {
        label: status,
        badgeBg: 'bg-slate-100',
        badgeText: 'text-slate-700',
        badgeBorder: 'border-slate-300',
      };
  }
}

export function getEnrollmentStatusMeta(status: 'not_enrolled' | 'active' | 'suspended' | 'completed'): {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
} {
  switch (status) {
    case 'active':
      return {
        label: 'সক্রিয় এনরোলমেন্ট (Active)',
        badgeBg: 'bg-emerald-50',
        badgeText: 'text-emerald-700',
        badgeBorder: 'border-emerald-200',
      };
    case 'completed':
      return {
        label: 'সম্পন্ন (Completed)',
        badgeBg: 'bg-blue-50',
        badgeText: 'text-blue-700',
        badgeBorder: 'border-blue-200',
      };
    case 'suspended':
      return {
        label: 'স্থগিত (Suspended)',
        badgeBg: 'bg-rose-50',
        badgeText: 'text-rose-700',
        badgeBorder: 'border-rose-200',
      };
    case 'not_enrolled':
    default:
      return {
        label: 'অ্যাক্সেস অপেক্ষমাণ (Pending Access)',
        badgeBg: 'bg-amber-50',
        badgeText: 'text-amber-800',
        badgeBorder: 'border-amber-200',
      };
  }
}

export function formatFileSize(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  const formatted = idx === 0 ? String(Math.round(val)) : val.toFixed(val >= 10 ? 1 : 2);
  return `${formatted} ${units[idx]}`;
}

export type ClientResourceType =
  | 'pdf'
  | 'software'
  | 'text'
  | 'script'
  | 'template'
  | 'zip'
  | 'document'
  | 'other';

export const RESOURCE_TYPE_LABELS: Record<ClientResourceType, string> = {
  pdf: 'পিডিএফ (PDF)',
  software: 'সফটওয়্যার (Software)',
  text: 'টেক্সট ফাইল (Text File)',
  script: 'স্ক্রিপ্ট (Script)',
  template: 'টেমপ্লেট (Template)',
  zip: 'জিপ ফাইল (ZIP)',
  document: 'ডকুমেন্ট (Document)',
  other: 'অন্যান্য (Other)',
};

export const RESOURCE_TYPE_SHORT_LABELS: Record<ClientResourceType, string> = {
  pdf: 'PDF',
  software: 'Software',
  text: 'Text File',
  script: 'Script',
  template: 'Template',
  zip: 'ZIP',
  document: 'Document',
  other: 'Other',
};

export function getResourceActionLabel(resourceType: ClientResourceType): string {
  if (resourceType === 'pdf' || resourceType === 'software' || resourceType === 'zip') {
    return 'ডাউনলোড করুন';
  }
  return 'রিসোর্স খুলুন';
}

export function isSafeExternalResourceHref(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || /[\s<>"'`]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    const isDriveHost =
      host === 'drive.google.com' ||
      host.endsWith('.drive.google.com') ||
      host === 'docs.google.com' ||
      host.endsWith('.docs.google.com');
    const hasPathOrQuery =
      (parsed.pathname && parsed.pathname !== '/') || Boolean(parsed.search && parsed.search.length > 1);
    return isDriveHost && hasPathOrQuery;
  } catch {
    return false;
  }
}

export function isStudentResourceAvailable(res: {
  hasStoredFile?: boolean;
  externalUrl?: string | null;
}): boolean {
  return Boolean(res.hasStoredFile || isSafeExternalResourceHref(res.externalUrl));
}

export function getStudentResourceButtonLabel(res: {
  resourceType: ClientResourceType;
  hasStoredFile?: boolean;
  externalUrl?: string | null;
}): string {
  if (res.hasStoredFile || !isSafeExternalResourceHref(res.externalUrl)) {
    return 'ডাউনলোড করুন';
  }
  return getResourceActionLabel(res.resourceType);
}

/**
 * Deterministic ordering for Student Dashboard course cards:
 * 1. Courses with new published lessons first
 * 2. Reliable API sortOrder ascending
 * 3. Bengali locale-aware title alphabetical order
 * 4. Stable ID tie-breaker
 */
export function sortStudentCoursesDeterministic<
  T extends { id: string; title: string; hasNewLesson?: boolean; sortOrder?: number }
>(courses: T[]): T[] {
  return [...courses].sort((a, b) => {
    const newDiff = (b.hasNewLesson ? 1 : 0) - (a.hasNewLesson ? 1 : 0);
    if (newDiff !== 0) return newDiff;

    const aOrder = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder) ? a.sortOrder : 999999;
    const bOrder = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder) ? b.sortOrder : 999999;
    if (aOrder !== bOrder) return aOrder - bOrder;

    const titleDiff = a.title.localeCompare(b.title, 'bn', {
      sensitivity: 'base',
      numeric: true,
    });
    if (titleDiff !== 0) return titleDiff;

    return a.id.localeCompare(b.id);
  });
}

export function inferClientResourceType(fileName: string): ClientResourceType {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return 'other';
  const ext = fileName.slice(dot + 1).toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'zip') return 'zip';
  if (['apk', 'dmg', 'deb', 'rpm', 'pkg', 'appimage', 'tar', 'gz', 'tgz'].includes(ext)) return 'software';
  if (['txt', 'md', 'log', 'rtf'].includes(ext)) return 'text';
  if (['py', 'js', 'ts', 'jsx', 'tsx', 'json', 'sql', 'yml', 'yaml', 'xml', 'css', 'prompt'].includes(ext)) {
    return 'script';
  }
  if (['psd', 'ai', 'fig', 'svg', 'html'].includes(ext)) return 'template';
  if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'csv'].includes(ext)) return 'document';
  return 'other';
}

export function isSafeExternalSupportBoxHref(url?: string | null): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1000 || /[\s\u0000-\u001f<>"'`]/.test(trimmed)) return false;
  if (/<iframe|srcdoc|javascript:|data:|vbscript:/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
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
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
      host.includes(':')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}


