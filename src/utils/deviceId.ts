/**
 * Automatic Persistent Browser Device ID Generator & Helper
 * Haidar Bhai 1 Digital Network
 *
 * Generates and stores a clean, short uppercase Device ID (e.g. HBN-7F4A9C)
 * per browser/device in localStorage + document.cookie fallback so users
 * do not need to manually copy external device identifiers.
 */

const DEVICE_STORAGE_KEY = 'hb1_device_id';
const RECENT_MANUAL_TRAN_KEY = 'hb1_recent_manual_tran_ids';

function generateFreshDeviceId(): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';

  if (typeof window !== 'undefined' && window.crypto && typeof window.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(6);
    window.crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length; i++) {
      suffix += charset[buf[i] % charset.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      suffix += charset[Math.floor(Math.random() * charset.length)];
    }
  }

  return `HBN-${suffix}`;
}

function readCookieDeviceId(): string {
  if (typeof document === 'undefined') return '';
  try {
    const parts = document.cookie ? document.cookie.split(';') : [];
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx <= 0) continue;
      const name = part.slice(0, idx).trim();
      if (name === DEVICE_STORAGE_KEY) {
        const val = decodeURIComponent(part.slice(idx + 1).trim()).toUpperCase();
        if (/^[A-Z0-9][A-Z0-9-]{4,30}[A-Z0-9]$/.test(val)) {
          return val;
        }
      }
    }
  } catch {
    // ignore cookie errors
  }
  return '';
}

function writeCookieDeviceId(deviceId: string): void {
  if (typeof document === 'undefined') return;
  try {
    const secureFlag =
      typeof window !== 'undefined' && window.location?.protocol === 'https:' ? '; Secure; SameSite=Lax' : '; SameSite=Lax';
    document.cookie = `${DEVICE_STORAGE_KEY}=${encodeURIComponent(deviceId)}; path=/; max-age=31536000${secureFlag}`;
  } catch {
    // ignore cookie errors
  }
}

export function getOrCreateBrowserDeviceId(): string {
  if (typeof window === 'undefined') {
    return 'HBN-SERVER';
  }

  try {
    const stored = (window.localStorage.getItem(DEVICE_STORAGE_KEY) || '').trim().toUpperCase();
    if (/^[A-Z0-9][A-Z0-9-]{4,30}[A-Z0-9]$/.test(stored)) {
      writeCookieDeviceId(stored);
      return stored;
    }
  } catch {
    // localStorage blocked; fall back to cookie
  }

  const fromCookie = readCookieDeviceId();
  if (fromCookie) {
    try {
      window.localStorage.setItem(DEVICE_STORAGE_KEY, fromCookie);
    } catch {
      // ignore storage errors
    }
    return fromCookie;
  }

  const generated = generateFreshDeviceId();
  try {
    window.localStorage.setItem(DEVICE_STORAGE_KEY, generated);
  } catch {
    // ignore storage errors
  }
  writeCookieDeviceId(generated);
  return generated;
}

export function saveRecentManualTranId(tranId: string): void {
  if (typeof window === 'undefined' || !tranId) return;
  try {
    const cleaned = tranId.trim().toUpperCase();
    const existingRaw = window.localStorage.getItem(RECENT_MANUAL_TRAN_KEY);
    const list: string[] = existingRaw ? JSON.parse(existingRaw) : [];
    const next = [cleaned, ...(Array.isArray(list) ? list.filter((x) => x !== cleaned) : [])].slice(0, 8);
    window.localStorage.setItem(RECENT_MANUAL_TRAN_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function getRecentManualTranIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_MANUAL_TRAN_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
