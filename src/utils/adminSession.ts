/**
 * Admin Session Token Helper (Session-Scoped Only)
 * Haidar Bhai 1 Digital Network
 *
 * Stores admin session JWT strictly in sessionStorage (cleared automatically when
 * the browser tab/window closes) and purges any legacy localStorage entry so no
 * unauthorized visitor on a shared or reopened browser can bypass Admin Login.
 */

export const ADMIN_TOKEN_KEY = 'admin_token';

export function getAdminToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    // Purge any legacy persistent localStorage token
    if (window.localStorage.getItem(ADMIN_TOKEN_KEY)) {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
    return window.sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    if (token) {
      window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAdminToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getAdminAuthHeaders(): Record<string, string> {
  const token = getAdminToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
