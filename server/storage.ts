/**
 * Private Firebase Cloud Storage Service for Course Resources
 * Haidar Bhai 1 Digital Network
 *
 * Security Rules:
 * - Stores course resource files ONLY in private Firebase Cloud Storage paths:
 *   `courses/{courseId}/resources/{resourceId}/{safeFileName}`.
 * - NEVER makes files public (`makePublic`), NEVER uses permanent public Firebase download tokens,
 *   and NEVER exposes storage bucket paths to student/public responses.
 * - Uses short-lived V4 signed URLs (for upload authorization and protected download).
 * - Production / Netlify STRICTLY requires configured Firebase Cloud Storage; throws
 *   StorageConfigurationError when unconfigured (no fake/local filesystem fallback in production).
 * - Local non-production dev/tests ONLY (when Firebase is not configured) may use an explicit
 *   ephemeral in-memory object map so UI & automated tests can run offline.
 */

import crypto from 'crypto';
import { getApps } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { getOrCreateAppSecret } from './appSecrets.js';
import { config } from './config.js';

export class StorageConfigurationError extends Error {
  public readonly code: 'STORAGE_NOT_CONFIGURED' | 'STORAGE_UNAVAILABLE';

  constructor(
    message: string,
    code: 'STORAGE_NOT_CONFIGURED' | 'STORAGE_UNAVAILABLE' = 'STORAGE_NOT_CONFIGURED'
  ) {
    super(message);
    this.name = 'StorageConfigurationError';
    this.code = code;
  }
}

interface DevMemoryStoredObject {
  buffer: Buffer;
  contentType: string;
  size: number;
  createdAt: string;
}

const devMemoryStorageObjects = new Map<string, DevMemoryStoredObject>();

function getDownloadTicketSecret(): string {
  const dedicated = (process.env.RESOURCE_DOWNLOAD_SECRET || '').trim();
  if (dedicated && dedicated.length >= 16) return dedicated;
  if (config.admin.jwtSecret) {
    return crypto
      .createHmac('sha256', config.admin.jwtSecret)
      .update('haidar-course-resource-download-ticket-v1')
      .digest('hex');
  }
  return getOrCreateAppSecret('resourceDownloadSecret');
}

export interface SignedDownloadTicketPayload {
  resourceId: string;
  courseId: string;
  studentId: string;
  originalFileName: string;
  mimeType: string;
  exp: number; // unix epoch ms
  purpose: 'course_resource_download';
}

export function signStudentDownloadTicket(
  payload: Omit<SignedDownloadTicketPayload, 'purpose' | 'exp'>,
  expiresSeconds = 60
): { ticket: string; expiresAt: string } {
  const secret = getDownloadTicketSecret();
  if (!secret) {
    throw new StorageConfigurationError('ডাউনলোড সেশন সাইনিং কি কনফিগার করা হয়নি।', 'STORAGE_UNAVAILABLE');
  }
  const expMs = Date.now() + Math.max(1, expiresSeconds) * 1000;
  const fullPayload: SignedDownloadTicketPayload = {
    ...payload,
    exp: expMs,
    purpose: 'course_resource_download',
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return {
    ticket: `${encoded}.${sig}`,
    expiresAt: new Date(expMs).toISOString(),
  };
}

export function verifyStudentDownloadTicket(ticket: string): {
  valid: boolean;
  expired: boolean;
  payload?: SignedDownloadTicketPayload;
} {
  const secret = getDownloadTicketSecret();
  if (!secret || !ticket || typeof ticket !== 'string') {
    return { valid: false, expired: false };
  }
  const parts = ticket.split('.');
  if (parts.length !== 2) {
    return { valid: false, expired: false };
  }
  const [encoded, sig] = parts;
  if (!encoded || !sig) {
    return { valid: false, expired: false };
  }

  try {
    const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, expired: false };
    }

    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SignedDownloadTicketPayload>;
    if (
      !parsed ||
      parsed.purpose !== 'course_resource_download' ||
      typeof parsed.resourceId !== 'string' ||
      typeof parsed.courseId !== 'string' ||
      typeof parsed.studentId !== 'string' ||
      typeof parsed.originalFileName !== 'string' ||
      typeof parsed.mimeType !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return { valid: false, expired: false };
    }

    if (Date.now() > parsed.exp) {
      return { valid: false, expired: true, payload: parsed as SignedDownloadTicketPayload };
    }

    return { valid: true, expired: false, payload: parsed as SignedDownloadTicketPayload };
  } catch {
    return { valid: false, expired: false };
  }
}

export function isCloudStorageActive(): boolean {
  return Boolean(
    config.firebase.isConfigured &&
    config.firebase.storageBucket &&
    getApps().length > 0
  );
}

/**
 * Ensures storage subsystem is available according to strict production guarantees:
 * - Production / Netlify: REQUIRES configured Firebase Cloud Storage bucket (throws 503 if absent).
 * - Non-production local dev/tests: uses Cloud Storage if configured, otherwise explicit ephemeral dev memory.
 */
export function assertStorageReady(forProduction = config.isProductionRuntime): {
  mode: 'cloud_storage' | 'dev_memory';
} {
  if (isCloudStorageActive()) {
    return { mode: 'cloud_storage' };
  }

  if (forProduction) {
    throw new StorageConfigurationError(
      'প্রোডাকশন ক্লাউড স্টোরেজ (Firebase Cloud Storage) কনফিগার করা হয়নি। অনুগ্রহ করে FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY এবং প্রয়োজনে FIREBASE_STORAGE_BUCKET সেট করুন।',
      config.firebase.isStorageBucketConfigured ? 'STORAGE_UNAVAILABLE' : 'STORAGE_NOT_CONFIGURED'
    );
  }

  return { mode: 'dev_memory' };
}

function getBucketInstance() {
  if (!isCloudStorageActive()) {
    throw new StorageConfigurationError(
      'Firebase Cloud Storage সক্রিয় নয়।',
      'STORAGE_NOT_CONFIGURED'
    );
  }
  return getStorage().bucket(config.firebase.storageBucket);
}

export function sanitizeContentDispositionFileName(originalName: string): {
  asciiFallback: string;
  encodedUtf8: string;
} {
  const cleaned = String(originalName || 'resource')
    .replace(/[\r\n"\\\/]/g, '')
    .trim();
  const asciiFallback = cleaned.replace(/[^\x20-\x7E]/g, '_') || 'resource';
  const encodedUtf8 = encodeURIComponent(cleaned || 'resource');
  return { asciiFallback, encodedUtf8 };
}

export const resourceStorage = {
  isCloudStorage: () => isCloudStorageActive(),
  isReady: () => (config.isProductionRuntime ? isCloudStorageActive() : true),

  async createSignedUploadTarget(params: {
    storagePath: string;
    mimeType: string;
    rawUploadToken: string;
    expiresInMs?: number;
  }): Promise<{
    uploadUrl: string;
    method: 'PUT';
    requiredHeaders: Record<string, string>;
    mode: 'cloud_storage' | 'dev_memory';
    expiresAt: string;
  }> {
    const { mode } = assertStorageReady();
    const ttlMs = params.expiresInMs ?? 15 * 60 * 1000;
    const expiresMs = Date.now() + ttlMs;
    const expiresAt = new Date(expiresMs).toISOString();

    if (mode === 'cloud_storage') {
      try {
        const bucket = getBucketInstance();
        const file = bucket.file(params.storagePath);
        const [signedUrl] = await file.getSignedUrl({
          version: 'v4',
          action: 'write',
          expires: expiresMs,
          contentType: params.mimeType,
        });
        return {
          uploadUrl: signedUrl,
          method: 'PUT',
          requiredHeaders: {
            'Content-Type': params.mimeType,
          },
          mode: 'cloud_storage',
          expiresAt,
        };
      } catch (err) {
        throw new StorageConfigurationError(
          `ক্লাউড স্টোরেজে আপলোড লিংক তৈরি করা যায়নি: ${err instanceof Error ? err.message : 'Storage Error'}`,
          'STORAGE_UNAVAILABLE'
        );
      }
    }

    return {
      uploadUrl: `/api/admin/resources/upload-session/${encodeURIComponent(params.rawUploadToken)}`,
      method: 'PUT',
      requiredHeaders: {
        'Content-Type': params.mimeType,
      },
      mode: 'dev_memory',
      expiresAt,
    };
  },

  /**
   * Local non-production dev/test upload storage writer ONLY.
   * Strictly throws if called in production or when Cloud Storage is active.
   */
  putDevMemoryObject(storagePath: string, buffer: Buffer, contentType: string): void {
    if (config.isProductionRuntime || isCloudStorageActive()) {
      throw new StorageConfigurationError(
        'প্রোডাকশন বা ক্লাউড স্টোরেজ পরিবেশে লোকাল আপলোড সেশন অনুমোদিত নয়।',
        'STORAGE_UNAVAILABLE'
      );
    }
    devMemoryStorageObjects.set(storagePath, {
      buffer: Buffer.from(buffer),
      contentType,
      size: buffer.length,
      createdAt: new Date().toISOString(),
    });
  },

  /**
   * Authenticated Cloud Storage buffer writer (used only when proxying through an upload session).
   * Keeps objects strictly private (no public ACL or token).
   */
  async putCloudStorageObject(storagePath: string, buffer: Buffer, contentType: string): Promise<void> {
    const bucket = getBucketInstance();
    const file = bucket.file(storagePath);
    await file.save(buffer, {
      resumable: false,
      contentType,
      metadata: {
        contentType,
        cacheControl: 'private, max-age=0, no-store',
      },
    });
  },

  async inspectUploadedObject(storagePath: string): Promise<{
    exists: boolean;
    size: number;
    contentType: string;
    headBytes: Buffer;
  }> {
    const { mode } = assertStorageReady();

    if (mode === 'cloud_storage') {
      const bucket = getBucketInstance();
      const file = bucket.file(storagePath);
      const [exists] = await file.exists();
      if (!exists) {
        return {
          exists: false,
          size: 0,
          contentType: 'application/octet-stream',
          headBytes: Buffer.alloc(0),
        };
      }

      const [metadata] = await file.getMetadata();
      const size = Number(metadata.size || 0);
      const contentType = String(metadata.contentType || 'application/octet-stream').split(';')[0].trim().toLowerCase();

      const headBytes = await new Promise<Buffer>((resolve, reject) => {
        const chunks: Buffer[] = [];
        const stream = file.createReadStream({ start: 0, end: Math.max(0, Math.min(31, size - 1)) });
        stream.on('data', (chunk: Buffer) => chunks.push(chunk));
        stream.on('end', () => resolve(Buffer.concat(chunks)));
        stream.on('error', reject);
      });

      return { exists: true, size, contentType, headBytes };
    }

    const memObj = devMemoryStorageObjects.get(storagePath);
    if (!memObj) {
      return {
        exists: false,
        size: 0,
        contentType: 'application/octet-stream',
        headBytes: Buffer.alloc(0),
      };
    }

    return {
      exists: true,
      size: memObj.size,
      contentType: memObj.contentType.split(';')[0].trim().toLowerCase(),
      headBytes: memObj.buffer.subarray(0, 32),
    };
  },

  async createShortLivedDownloadUrl(params: {
    storagePath: string;
    originalFileName: string;
    mimeType: string;
    resourceId: string;
    courseId: string;
    studentId: string;
    expiresSeconds?: number;
  }): Promise<{
    downloadUrl: string;
    expiresAt: string;
    expiresInSeconds: number;
    mode: 'cloud_storage' | 'dev_memory';
  }> {
    const { mode } = assertStorageReady();
    const expiresInSeconds = Math.min(120, Math.max(15, params.expiresSeconds ?? 60));
    const expiresMs = Date.now() + expiresInSeconds * 1000;
    const expiresAt = new Date(expiresMs).toISOString();
    const { asciiFallback } = sanitizeContentDispositionFileName(params.originalFileName);

    if (mode === 'cloud_storage') {
      const bucket = getBucketInstance();
      const file = bucket.file(params.storagePath);
      const [exists] = await file.exists();
      if (!exists) {
        throw new StorageConfigurationError('রিসোর্স ফাইলটি স্টোরেজে খুঁজে পাওয়া যায়নি।', 'STORAGE_UNAVAILABLE');
      }
      const [signedUrl] = await file.getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: expiresMs,
        responseDisposition: `attachment; filename="${asciiFallback}"`,
        responseType: params.mimeType,
      });
      return {
        downloadUrl: signedUrl,
        expiresAt,
        expiresInSeconds,
        mode: 'cloud_storage',
      };
    }

    const memObj = devMemoryStorageObjects.get(params.storagePath);
    if (!memObj) {
      throw new StorageConfigurationError('রিসোর্স ফাইলটি স্টোরেজে খুঁজে পাওয়া যায়নি।', 'STORAGE_UNAVAILABLE');
    }

    const { ticket, expiresAt: ticketExpiresAt } = signStudentDownloadTicket(
      {
        resourceId: params.resourceId,
        courseId: params.courseId,
        studentId: params.studentId,
        originalFileName: params.originalFileName,
        mimeType: params.mimeType,
      },
      expiresInSeconds
    );

    return {
      downloadUrl: `/api/student/downloads/${encodeURIComponent(ticket)}`,
      expiresAt: ticketExpiresAt,
      expiresInSeconds,
      mode: 'dev_memory',
    };
  },

  async readObjectBuffer(storagePath: string): Promise<{ buffer: Buffer; contentType: string; size: number } | null> {
    const { mode } = assertStorageReady();
    if (mode === 'cloud_storage') {
      const bucket = getBucketInstance();
      const file = bucket.file(storagePath);
      const [exists] = await file.exists();
      if (!exists) return null;
      const [metadata] = await file.getMetadata();
      const [buffer] = await file.download();
      return {
        buffer,
        contentType: String(metadata.contentType || 'application/octet-stream'),
        size: Number(metadata.size || buffer.length),
      };
    }

    const memObj = devMemoryStorageObjects.get(storagePath);
    if (!memObj) return null;
    return {
      buffer: Buffer.from(memObj.buffer),
      contentType: memObj.contentType,
      size: memObj.size,
    };
  },

  async deleteObjectSafely(storagePath: string): Promise<void> {
    if (!storagePath) return;
    if (isCloudStorageActive()) {
      try {
        const bucket = getBucketInstance();
        await bucket.file(storagePath).delete({ ignoreNotFound: true });
      } catch (err) {
        console.warn('[Storage Cleanup Warning]', err instanceof Error ? err.message : 'Unknown error');
      }
      return;
    }

    if (!config.isProductionRuntime) {
      devMemoryStorageObjects.delete(storagePath);
    }
  },
};
