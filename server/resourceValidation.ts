/**
 * Authoritative Course Resource Validation, Allowlists & Sanitization
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - Strict extension & MIME allowlists per resourceType.
 * - Explicitly denies dangerous OS executables & shell scripts.
 * - Rejects null bytes, path traversal (`..`, `/`, `\`), control chars, & mismatched MIME/magic bytes.
 * - Server controls all storage paths (`courses/{courseId}/resources/{resourceId}/{safeFileName}`).
 */

import crypto from 'crypto';
import { CourseResourceType } from './types.js';
import { ValidationResult } from './validation.js';

export const SUPPORTED_RESOURCE_TYPES: CourseResourceType[] = [
  'pdf',
  'software',
  'text',
  'script',
  'template',
  'zip',
  'document',
  'other',
];

export interface ResourceTypePolicy {
  labelBn: string;
  allowedExtensions: string[];
  allowedMimeTypes: string[];
  maxBytes: number;
}

const MB = 1024 * 1024;

export const DANGEROUS_EXTENSIONS = new Set<string>([
  'exe',
  'bat',
  'cmd',
  'com',
  'msi',
  'scr',
  'vbs',
  'vbe',
  'ps1',
  'psm1',
  'psd1',
  'sh',
  'bash',
  'zsh',
  'csh',
  'ksh',
  'hta',
  'pif',
  'reg',
  'dll',
  'sys',
  'cpl',
  'jar',
  'jse',
  'wsf',
  'wsh',
  'msc',
  'lnk',
  'inf',
  'drv',
  'ocx',
  'php',
  'phtml',
  'phar',
  'asp',
  'aspx',
  'jsp',
]);

export const DANGEROUS_MIME_TYPES = new Set<string>([
  'application/x-msdownload',
  'application/x-dosexec',
  'application/x-msdos-program',
  'application/x-executable',
  'application/x-sharedlib',
  'application/x-sh',
  'application/x-shellscript',
  'application/x-csh',
  'text/x-shellscript',
  'text/x-sh',
  'application/x-bat',
  'application/x-msi',
  'text/vbscript',
  'application/x-powershell',
  'application/java-archive',
  'application/x-php',
  'text/x-php',
]);

export const CANONICAL_MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  log: 'text/plain; charset=utf-8',
  rtf: 'application/rtf',
  csv: 'text/csv; charset=utf-8',
  json: 'application/json; charset=utf-8',
  py: 'text/x-python; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  ts: 'text/typescript; charset=utf-8',
  jsx: 'text/javascript; charset=utf-8',
  tsx: 'text/typescript; charset=utf-8',
  sql: 'application/sql; charset=utf-8',
  yml: 'text/yaml; charset=utf-8',
  yaml: 'text/yaml; charset=utf-8',
  xml: 'application/xml; charset=utf-8',
  css: 'text/css; charset=utf-8',
  html: 'text/html; charset=utf-8',
  prompt: 'text/plain; charset=utf-8',
  zip: 'application/zip',
  gz: 'application/gzip',
  tgz: 'application/gzip',
  tar: 'application/x-tar',
  apk: 'application/vnd.android.package-archive',
  dmg: 'application/x-apple-diskimage',
  deb: 'application/vnd.debian.binary-package',
  rpm: 'application/x-rpm',
  pkg: 'application/octet-stream',
  appimage: 'application/octet-stream',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  psd: 'image/vnd.adobe.photoshop',
  ai: 'application/postscript',
  fig: 'application/octet-stream',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

export const RESOURCE_TYPE_POLICIES: Record<CourseResourceType, ResourceTypePolicy> = {
  pdf: {
    labelBn: 'পিডিএফ (PDF)',
    allowedExtensions: ['pdf'],
    allowedMimeTypes: ['application/pdf', 'application/x-pdf'],
    maxBytes: 25 * MB,
  },
  software: {
    labelBn: 'সফটওয়্যার (Software)',
    allowedExtensions: ['zip', 'apk', 'dmg', 'deb', 'rpm', 'pkg', 'appimage', 'tar', 'gz', 'tgz'],
    allowedMimeTypes: [
      'application/zip',
      'application/x-zip-compressed',
      'multipart/x-zip',
      'application/vnd.android.package-archive',
      'application/x-apple-diskimage',
      'application/vnd.debian.binary-package',
      'application/x-debian-package',
      'application/x-rpm',
      'application/x-tar',
      'application/gzip',
      'application/x-gzip',
      'application/octet-stream',
    ],
    maxBytes: 150 * MB,
  },
  text: {
    labelBn: 'টেক্সট ফাইল (Text)',
    allowedExtensions: ['txt', 'md', 'log', 'rtf'],
    allowedMimeTypes: [
      'text/plain',
      'text/markdown',
      'text/x-markdown',
      'application/rtf',
      'text/rtf',
      'application/octet-stream',
    ],
    maxBytes: 2 * MB,
  },
  script: {
    labelBn: 'স্ক্রিপ্ট (Script)',
    allowedExtensions: [
      'py',
      'js',
      'ts',
      'jsx',
      'tsx',
      'json',
      'sql',
      'csv',
      'yml',
      'yaml',
      'xml',
      'css',
      'html',
      'prompt',
      'txt',
    ],
    allowedMimeTypes: [
      'text/plain',
      'text/javascript',
      'application/javascript',
      'application/x-javascript',
      'text/typescript',
      'application/typescript',
      'application/json',
      'text/json',
      'text/csv',
      'application/csv',
      'application/sql',
      'text/x-sql',
      'text/x-python',
      'application/x-python-code',
      'text/yaml',
      'application/x-yaml',
      'text/xml',
      'application/xml',
      'text/css',
      'text/html',
      'application/octet-stream',
    ],
    maxBytes: 5 * MB,
  },
  template: {
    labelBn: 'টেমপ্লেট (Template)',
    allowedExtensions: [
      'zip',
      'json',
      'csv',
      'xlsx',
      'xls',
      'docx',
      'pptx',
      'psd',
      'ai',
      'fig',
      'svg',
      'html',
      'txt',
    ],
    allowedMimeTypes: [
      'application/zip',
      'application/x-zip-compressed',
      'application/json',
      'text/csv',
      'text/plain',
      'text/html',
      'image/svg+xml',
      'image/vnd.adobe.photoshop',
      'application/postscript',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/octet-stream',
    ],
    maxBytes: 50 * MB,
  },
  zip: {
    labelBn: 'জিপ ফাইল (ZIP)',
    allowedExtensions: ['zip'],
    allowedMimeTypes: [
      'application/zip',
      'application/x-zip-compressed',
      'multipart/x-zip',
      'application/octet-stream',
    ],
    maxBytes: 100 * MB,
  },
  document: {
    labelBn: 'ডকুমেন্ট (Document)',
    allowedExtensions: [
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'odt',
      'ods',
      'odp',
      'csv',
      'rtf',
      'pdf',
      'txt',
    ],
    allowedMimeTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.oasis.opendocument.text',
      'application/vnd.oasis.opendocument.spreadsheet',
      'application/vnd.oasis.opendocument.presentation',
      'text/csv',
      'application/csv',
      'application/rtf',
      'text/rtf',
      'text/plain',
      'application/octet-stream',
    ],
    maxBytes: 30 * MB,
  },
  other: {
    labelBn: 'অন্যান্য (Other)',
    allowedExtensions: [
      'pdf',
      'txt',
      'md',
      'csv',
      'json',
      'zip',
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'png',
      'jpg',
      'jpeg',
      'webp',
      'svg',
      'mp3',
      'wav',
    ],
    allowedMimeTypes: [
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/json',
      'application/zip',
      'application/x-zip-compressed',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/svg+xml',
      'audio/mpeg',
      'audio/wav',
      'application/octet-stream',
    ],
    maxBytes: 25 * MB,
  },
};

function sanitizeResourceText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim();
}

export function validateCourseResourceType(raw: unknown): {
  isValid: boolean;
  value?: CourseResourceType;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return {
      isValid: false,
      error: 'বৈধ রিসোর্স ধরন (resourceType) নির্বাচন করুন।',
    };
  }
  const normalized = raw.trim().toLowerCase() as CourseResourceType;
  if (!SUPPORTED_RESOURCE_TYPES.includes(normalized)) {
    return {
      isValid: false,
      error: 'অসমর্থিত রিসোর্স ধরন। অনুমোদিত মান: pdf, software, text, script, template, zip, document, other।',
    };
  }
  return { isValid: true, value: normalized };
}

export function validateRawFileName(rawFileName: unknown): {
  isValid: boolean;
  originalFileName: string;
  extension: string;
  safeBaseName: string;
  error?: string;
} {
  if (typeof rawFileName !== 'string' || !rawFileName.trim()) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: 'ফাইলের নাম (fileName) প্রদান করা আবশ্যক।',
    };
  }

  const trimmed = rawFileName.trim();
  if (trimmed.length > 255) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: 'ফাইলের নাম ২৫৫ অক্ষরের বেশি হতে পারবে না।',
    };
  }

  // Strictly block null bytes, path traversal, directory separators, and control characters
  if (
    trimmed.includes('\0') ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: 'ফাইলের নামে অকার্যকর বা ঝুঁকিপূর্ণ পাথ অক্ষর (../, /, \\) গ্রহণযোগ্য নয়।',
    };
  }

  // Block hidden dotfiles like .env, .htaccess
  if (trimmed.startsWith('.')) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: 'ডট (.) দিয়ে শুরু হওয়া ফাইল অনুমোদিত নয়।',
    };
  }

  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: 'ফাইলে বৈধ ফাইল এক্সটেনশন থাকা আবশ্যক (যেমন: .pdf, .zip, .txt)।',
    };
  }

  const ext = trimmed.slice(lastDot + 1).toLowerCase();
  if (!/^[a-z0-9]{1,12}$/.test(ext)) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: 'অকার্যকর ফাইল এক্সটেনশন।',
    };
  }

  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      error: `নিরাপত্তাজনিত কারণে .${ext} ধরনের এক্সিকিউটেবল বা ঝুঁকিপূর্ণ ফাইল আপলোড করা সম্পূর্ণ নিষিদ্ধ।`,
    };
  }

  const rawBase = trimmed.slice(0, lastDot);
  const asciiSlug = rawBase
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

  const safeBaseName = asciiSlug || 'resource-file';
  const cleanOriginal = sanitizeResourceText(trimmed).slice(0, 180) || `${safeBaseName}.${ext}`;

  return {
    isValid: true,
    originalFileName: cleanOriginal,
    extension: ext,
    safeBaseName,
  };
}

export function generateSafeStorageFileName(safeBaseName: string, extension: string): string {
  const uniqueSuffix = crypto.randomBytes(4).toString('hex');
  return `${safeBaseName}-${uniqueSuffix}.${extension}`;
}

export function buildResourceStoragePath(
  courseId: string,
  resourceId: string,
  safeFileName: string
): string {
  return `courses/${courseId}/resources/${resourceId}/${safeFileName}`;
}

export function normalizeMimeType(rawMime: unknown, fallbackExt?: string): string {
  if (typeof rawMime === 'string' && rawMime.trim()) {
    const clean = rawMime.split(';')[0].trim().toLowerCase();
    if (clean) return clean;
  }
  if (fallbackExt && CANONICAL_MIME_BY_EXTENSION[fallbackExt]) {
    return CANONICAL_MIME_BY_EXTENSION[fallbackExt].split(';')[0].trim().toLowerCase();
  }
  return 'application/octet-stream';
}

export function inferResourceTypeFromFileName(fileName: string): CourseResourceType {
  const idx = fileName.lastIndexOf('.');
  if (idx < 0) return 'other';
  const ext = fileName.slice(idx + 1).toLowerCase();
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

export function validateFileAgainstPolicy(input: {
  fileName: unknown;
  mimeType: unknown;
  fileSize: unknown;
  resourceType: CourseResourceType;
}): {
  isValid: boolean;
  originalFileName: string;
  extension: string;
  safeBaseName: string;
  normalizedMimeType: string;
  canonicalMimeType: string;
  fileSize: number;
  maxAllowedBytes: number;
  error?: string;
} {
  const policy = RESOURCE_TYPE_POLICIES[input.resourceType];
  const fileCheck = validateRawFileName(input.fileName);

  if (!fileCheck.isValid) {
    return {
      isValid: false,
      originalFileName: '',
      extension: '',
      safeBaseName: '',
      normalizedMimeType: '',
      canonicalMimeType: '',
      fileSize: 0,
      maxAllowedBytes: policy.maxBytes,
      error: fileCheck.error,
    };
  }

  const ext = fileCheck.extension;
  if (!policy.allowedExtensions.includes(ext)) {
    return {
      isValid: false,
      originalFileName: fileCheck.originalFileName,
      extension: ext,
      safeBaseName: fileCheck.safeBaseName,
      normalizedMimeType: '',
      canonicalMimeType: '',
      fileSize: 0,
      maxAllowedBytes: policy.maxBytes,
      error: `"${policy.labelBn}" ধরনের জন্য .${ext} ফাইল অনুমোদিত নয়। অনুমোদিত এক্সটেনশন: ${policy.allowedExtensions
        .map((e) => `.${e}`)
        .join(', ')}`,
    };
  }

  const mime = normalizeMimeType(input.mimeType, ext);
  if (DANGEROUS_MIME_TYPES.has(mime)) {
    return {
      isValid: false,
      originalFileName: fileCheck.originalFileName,
      extension: ext,
      safeBaseName: fileCheck.safeBaseName,
      normalizedMimeType: mime,
      canonicalMimeType: '',
      fileSize: 0,
      maxAllowedBytes: policy.maxBytes,
      error: 'নিরাপত্তাজনিত কারণে এই MIME ধরনের এক্সিকিউটেবল ফাইল গ্রহণযোগ্য নয়।',
    };
  }

  if (!policy.allowedMimeTypes.includes(mime)) {
    return {
      isValid: false,
      originalFileName: fileCheck.originalFileName,
      extension: ext,
      safeBaseName: fileCheck.safeBaseName,
      normalizedMimeType: mime,
      canonicalMimeType: '',
      fileSize: 0,
      maxAllowedBytes: policy.maxBytes,
      error: `ফাইলের MIME ধরন (${mime}) নির্বাচিত রিসোর্স ধরন ও এক্সটেনশন (.${ext}) এর সাথে সামঞ্জস্যপূর্ণ নয়।`,
    };
  }

  // Reject clear MIME contradiction (e.g., PDF claiming text/html or image/*)
  if (ext === 'pdf' && mime !== 'application/pdf' && mime !== 'application/x-pdf' && mime !== 'application/octet-stream') {
    return {
      isValid: false,
      originalFileName: fileCheck.originalFileName,
      extension: ext,
      safeBaseName: fileCheck.safeBaseName,
      normalizedMimeType: mime,
      canonicalMimeType: '',
      fileSize: 0,
      maxAllowedBytes: policy.maxBytes,
      error: 'পিডিএফ ফাইলের MIME ধরন অসামঞ্জস্যপূর্ণ।',
    };
  }

  const parsedSize =
    typeof input.fileSize === 'number'
      ? input.fileSize
      : typeof input.fileSize === 'string' && /^\d+$/.test(input.fileSize.trim())
      ? Number(input.fileSize.trim())
      : NaN;

  if (!Number.isInteger(parsedSize) || parsedSize <= 0) {
    return {
      isValid: false,
      originalFileName: fileCheck.originalFileName,
      extension: ext,
      safeBaseName: fileCheck.safeBaseName,
      normalizedMimeType: mime,
      canonicalMimeType: '',
      fileSize: 0,
      maxAllowedBytes: policy.maxBytes,
      error: 'খালি ফাইল বা অকার্যকর ফাইল সাইজ গ্রহণযোগ্য নয়।',
    };
  }

  if (parsedSize > policy.maxBytes) {
    const maxMb = Math.round((policy.maxBytes / MB) * 10) / 10;
    return {
      isValid: false,
      originalFileName: fileCheck.originalFileName,
      extension: ext,
      safeBaseName: fileCheck.safeBaseName,
      normalizedMimeType: mime,
      canonicalMimeType: '',
      fileSize: parsedSize,
      maxAllowedBytes: policy.maxBytes,
      error: `"${policy.labelBn}" ফাইলের সর্বোচ্চ সীমা ${maxMb} MB অতিক্রম করেছে।`,
    };
  }

  const canonicalMimeType = CANONICAL_MIME_BY_EXTENSION[ext] || mime || 'application/octet-stream';

  return {
    isValid: true,
    originalFileName: fileCheck.originalFileName,
    extension: ext,
    safeBaseName: fileCheck.safeBaseName,
    normalizedMimeType: mime,
    canonicalMimeType: canonicalMimeType.split(';')[0].trim().toLowerCase(),
    fileSize: parsedSize,
    maxAllowedBytes: policy.maxBytes,
  };
}

/**
 * Inspects leading magic bytes from uploaded file object to catch disguised binaries/executables
 * and ensure PDF/ZIP headers match claimed extensions.
 */
export function validateUploadedFileMagicBytes(
  extension: string,
  headBytes: Buffer
): { isValid: boolean; error?: string } {
  if (!headBytes || headBytes.length === 0) {
    return { isValid: false, error: 'আপলোড করা ফাইলটি খালি পাওয়া গেছে।' };
  }

  // Always block native executable binaries disguised under safe extensions (PE MZ / ELF / Mach-O)
  const isPeExecutable = headBytes.length >= 2 && headBytes[0] === 0x4d && headBytes[1] === 0x5a; // 'MZ'
  const isElfExecutable =
    headBytes.length >= 4 &&
    headBytes[0] === 0x7f &&
    headBytes[1] === 0x45 &&
    headBytes[2] === 0x4c &&
    headBytes[3] === 0x46; // \x7FELF

  if ((isPeExecutable || isElfExecutable) && !['appimage', 'deb', 'rpm'].includes(extension)) {
    return {
      isValid: false,
      error: 'ছদ্মবেশী এক্সিকিউটেবল বাইনারি ফাইল (PE/ELF) আপলোড করা নিরাপত্তাজনিত কারণে নিষিদ্ধ।',
    };
  }

  if (extension === 'pdf') {
    const headerStr = headBytes.subarray(0, 8).toString('ascii');
    if (!headerStr.startsWith('%PDF-')) {
      return {
        isValid: false,
        error: 'আপলোড করা ফাইলটি প্রকৃত বৈধ PDF ফরম্যাটের সাথে মেলে না (%PDF- হেডার অনুপস্থিত)।',
      };
    }
  }

  if (extension === 'zip' || extension === 'docx' || extension === 'xlsx' || extension === 'pptx' || extension === 'apk') {
    const isPkZip =
      headBytes.length >= 4 &&
      headBytes[0] === 0x50 &&
      headBytes[1] === 0x4b &&
      ((headBytes[2] === 0x03 && headBytes[3] === 0x04) ||
        (headBytes[2] === 0x05 && headBytes[3] === 0x06) ||
        (headBytes[2] === 0x07 && headBytes[3] === 0x08));

    if (!isPkZip) {
      return {
        isValid: false,
        error: `আপলোড করা .${extension} ফাইলটির আর্কাইভ হেডার বৈধ নয়।`,
      };
    }
  }

  return { isValid: true };
}

export interface ValidatedResourceMetadata {
  courseId: string;
  title: string;
  description: string;
  resourceType: CourseResourceType;
  sortOrder: number;
  isPublished: boolean;
  isArchived: boolean;
}

export function validateCourseResourceMetadataInput(input: {
  courseId?: unknown;
  title?: unknown;
  description?: unknown;
  resourceType?: unknown;
  sortOrder?: unknown;
  isPublished?: unknown;
  isArchived?: unknown;
}): ValidationResult<ValidatedResourceMetadata> {
  const errors: Record<string, string> = {};

  const courseId = typeof input.courseId === 'string' ? input.courseId.trim() : '';
  if (!courseId || courseId.length > 120 || !/^[A-Za-z0-9_-]+$/.test(courseId)) {
    errors.courseId = 'বৈধ কোর্স আইডি (courseId) প্রদান করা আবশ্যক।';
  }

  const title =
    typeof input.title === 'string' ? sanitizeResourceText(input.title.replace(/\s+/g, ' ')) : '';
  if (!title || title.length < 2) {
    errors.title = 'রিসোর্সের শিরোনাম কমপক্ষে ২ অক্ষরের হতে হবে।';
  } else if (title.length > 150) {
    errors.title = 'রিসোর্সের শিরোনাম ১৫০ অক্ষরের বেশি হতে পারবে না।';
  }

  let description = '';
  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== 'string') {
      errors.description = 'রিসোর্সের বিবরণ বৈধ টেক্সট হতে হবে।';
    } else {
      description = sanitizeResourceText(input.description);
      if (description.length > 2000) {
        errors.description = 'রিসোর্সের বিবরণ ২০০০ অক্ষরের বেশি হতে পারবে না।';
      }
    }
  }

  const typeRes = validateCourseResourceType(input.resourceType);
  if (!typeRes.isValid && typeRes.error) {
    errors.resourceType = typeRes.error;
  }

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
    errors.isPublished = 'আর্কাইভ করা রিসোর্স প্রকাশ (Publish) করা যাবে না।';
  }

  if (Object.keys(errors).length > 0 || !typeRes.value) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      courseId,
      title,
      description,
      resourceType: typeRes.value,
      sortOrder: parsedSortOrder,
      isPublished: isArchived ? false : isPublished,
      isArchived,
    },
  };
}

function isDisallowedResourceHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;

  // Reject bare IPv4 literals or IPv6 literals altogether to prevent private/internal bypasses (decimal, hex, mapped IPv6, metadata IPs)
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return true;
  }

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa') ||
    host === '0.0.0.0' ||
    host === 'metadata' ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }

  // Must have a public TLD dot and valid hostname characters
  if (!host.includes('.') || !/^[a-z0-9.-]+$/.test(host)) {
    return true;
  }

  return false;
}

export function validateExternalResourceUrl(
  rawUrl: unknown,
  allowedHostsOverride?: string[]
): {
  isValid: boolean;
  value: string;
  error?: string;
} {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      isValid: false,
      value: '',
      error: 'রিসোর্স লিংক (https://...) প্রদান করা আবশ্যক।',
    };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 2000) {
    return {
      isValid: false,
      value: '',
      error: 'রিসোর্স লিংক ২০০০ অক্ষরের বেশি হতে পারবে না।',
    };
  }

  // Reject HTML / iframe snippets, whitespace, and control characters
  if (/[<>]/.test(trimmed) || /<\s*iframe/i.test(trimmed) || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    return {
      isValid: false,
      value: '',
      error: 'অবৈধ অক্ষর, HTML/iframe কোড বা ফাঁকা স্থান রিসোর্স লিংকে গ্রহণযোগ্য নয়।',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      value: '',
      error: 'বৈধ HTTPS রিসোর্স লিংক প্রদান করুন (যেমন: https://drive.google.com/...)।',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      value: '',
      error: 'রিসোর্স লিংক অবশ্যই নিরাপদ HTTPS (https://) হতে হবে। http://, javascript:, data: বা file: অনুমোদিত নয়।',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      isValid: false,
      value: '',
      error: 'রিসোর্স লিংকে এম্বেডেড ইউজারনেম বা পাসওয়ার্ড থাকতে পারবে না।',
    };
  }

  const normalizedHost = parsed.hostname.trim().toLowerCase().replace(/\.$/, '');
  if (isDisallowedResourceHost(normalizedHost)) {
    return {
      isValid: false,
      value: '',
      error: 'লোকালহোস্ট, প্রাইভেট নেটওয়ার্ক, IP ঠিকানা বা ইন্টারনাল হোস্ট অনুমোদিত নয়।',
    };
  }

  const parsedEnvHosts = (process.env.RESOURCE_ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase().replace(/^\.+/, ''))
    .filter(Boolean);
  const envAllowlist =
    parsedEnvHosts.length > 0 ? parsedEnvHosts : ['drive.google.com', 'docs.google.com'];
  const effectiveAllowlist =
    allowedHostsOverride !== undefined ? allowedHostsOverride : envAllowlist;

  if (effectiveAllowlist.length > 0) {
    const matched = effectiveAllowlist.some(
      (allowed) => normalizedHost === allowed || normalizedHost.endsWith(`.${allowed}`)
    );
    if (!matched) {
      return {
        isValid: false,
        value: '',
        error: `শুধুমাত্র অনুমোদিত Google Drive HTTPS লিংক গ্রহণযোগ্য (${effectiveAllowlist.join(', ')})। প্রদত্ত হোস্ট (${normalizedHost}) অনুমোদিত নয়।`,
      };
    }
  }

  // Require an actual Google Drive / Google Docs resource path or query (reject bare root URL)
  if (
    (normalizedHost === 'drive.google.com' ||
      normalizedHost.endsWith('.drive.google.com') ||
      normalizedHost === 'docs.google.com' ||
      normalizedHost.endsWith('.docs.google.com')) &&
    parsed.pathname === '/' &&
    !parsed.search
  ) {
    return {
      isValid: false,
      value: '',
      error: 'একটি সম্পূর্ণ Google Drive ফাইল, ফোল্ডার বা ডকুমেন্ট লিংক প্রদান করুন (যেমন: https://drive.google.com/file/d/...)।',
    };
  }

  return {
    isValid: true,
    value: parsed.toString(),
  };
}

export interface ValidatedExternalResourceInput extends ValidatedResourceMetadata {
  externalUrl: string;
}

export function validateExternalCourseResourceInput(
  input: {
    courseId?: unknown;
    title?: unknown;
    description?: unknown;
    resourceType?: unknown;
    externalUrl?: unknown;
    sortOrder?: unknown;
    isPublished?: unknown;
    isArchived?: unknown;
  },
  allowedHostsOverride?: string[]
): ValidationResult<ValidatedExternalResourceInput> {
  const metaCheck = validateCourseResourceMetadataInput(input);
  const errors: Record<string, string> = { ...metaCheck.errors };

  const linkCheck = validateExternalResourceUrl(input.externalUrl, allowedHostsOverride);
  if (!linkCheck.isValid && linkCheck.error) {
    errors.externalUrl = linkCheck.error;
  }

  if (Object.keys(errors).length > 0 || !metaCheck.data) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    data: {
      ...metaCheck.data,
      externalUrl: linkCheck.value,
    },
  };
}
