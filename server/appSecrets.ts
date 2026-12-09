/**
 * Auto-Persisted Local Application Secrets Helper
 * Haidar Bhai 1 Digital Network
 *
 * Automatically generates and persists cryptographic secrets in data/.app-secrets.json
 * when optional environment variables (SESSION_SECRET, INVITE_TOKEN_SECRET,
 * RESOURCE_DOWNLOAD_SECRET) are omitted.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type AppSecretKey =
  | 'sessionSecret'
  | 'inviteTokenSecret'
  | 'resourceDownloadSecret';

type AppSecretsFile = Partial<Record<AppSecretKey, string>>;

const memorySecretsCache = new Map<string, string>();

export function resolveAppDataDir(): string {
  const custom = process.env.AI_DATA_DIR?.trim();
  return custom ? path.resolve(custom) : path.resolve(process.cwd(), 'data');
}

export function getAppSecretsFilePath(dataDir = resolveAppDataDir()): string {
  return path.join(dataDir, '.app-secrets.json');
}

function readSecretsFile(filePath: string): AppSecretsFile {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as AppSecretsFile;
    }
  } catch {
    // Ignore unreadable or malformed JSON and regenerate safely
  }
  return {};
}

function writeSecretsFile(filePath: string, data: AppSecretsFile): void {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, {
      mode: 0o600,
    });
  } catch {
    // Non-fatal in read-only serverless filesystems; in-memory secret remains active
  }
}

export function getOrCreateAppSecret(
  key: AppSecretKey,
  options?: {
    dataDir?: string;
    legacySecretPath?: string;
  }
): string {
  const dataDir = options?.dataDir ?? resolveAppDataDir();
  const filePath = getAppSecretsFilePath(dataDir);
  const cacheKey = `${filePath}:${key}`;

  const cached = memorySecretsCache.get(cacheKey);
  if (cached && cached.length >= 32) {
    return cached;
  }

  const existingStore = readSecretsFile(filePath);
  const existingVal = existingStore[key];
  if (typeof existingVal === 'string' && existingVal.trim().length >= 32) {
    const trimmed = existingVal.trim();
    memorySecretsCache.set(cacheKey, trimmed);
    return trimmed;
  }

  let nextSecret = '';
  if (options?.legacySecretPath) {
    try {
      if (fs.existsSync(options.legacySecretPath)) {
        const legacy = fs.readFileSync(options.legacySecretPath, 'utf8').trim();
        if (legacy.length >= 32) {
          nextSecret = legacy;
        }
      }
    } catch {
      // Ignore legacy secret read errors
    }
  }

  if (!nextSecret) {
    nextSecret = crypto.randomBytes(32).toString('hex');
  }

  memorySecretsCache.set(cacheKey, nextSecret);
  writeSecretsFile(filePath, {
    ...existingStore,
    [key]: nextSecret,
  });

  return nextSecret;
}
