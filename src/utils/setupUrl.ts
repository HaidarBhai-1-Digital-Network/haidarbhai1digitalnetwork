/**
 * Ephemeral Query-Token Sanitizer & URL Scrubber
 * Haidar Bhai 1 Digital Network
 *
 * Defense-in-depth helper:
 * - Primary setup-token transport uses a short-lived, HttpOnly, SameSite cookie.
 * - If a compatibility URL ever contains ?setup_token= or ?token=, extracts it into
 *   ephemeral memory ONLY, deletes it from the URL via history.replaceState before
 *   external resources/API calls run, and never caches, logs, or persists it.
 */

export interface SanitizedSetupUrlResult {
  extractedToken: string;
  hadSensitiveParams: boolean;
  cleanedUrl: string;
}

let ephemeralQuerySetupToken = '';

export function sanitizeSetupUrl(
  pathname: string,
  search: string,
  hash = ''
): SanitizedSetupUrlResult {
  const safePath = pathname || '/';
  const normalizedSearch = search.startsWith('?') ? search.slice(1) : search;
  const safeHash = hash || '';

  if (!normalizedSearch) {
    return {
      extractedToken: '',
      hadSensitiveParams: false,
      cleanedUrl: `${safePath}${safeHash}`,
    };
  }

  const params = new URLSearchParams(normalizedSearch);
  const hasSetupToken = params.has('setup_token');
  const hasToken = params.has('token');

  if (!hasSetupToken && !hasToken) {
    return {
      extractedToken: '',
      hadSensitiveParams: false,
      cleanedUrl: `${safePath}?${normalizedSearch}${safeHash}`,
    };
  }

  const extractedToken = (params.get('setup_token') || params.get('token') || '').trim();
  params.delete('setup_token');
  params.delete('token');

  const remaining = params.toString();
  const cleanedUrl = `${safePath}${remaining ? `?${remaining}` : ''}${safeHash}`;

  return {
    extractedToken,
    hadSensitiveParams: true,
    cleanedUrl,
  };
}

/**
 * Synchronously captures any pre-scrubbed or current query token into ephemeral
 * JS memory and removes token / setup_token from window.location via history.replaceState.
 */
export function captureAndStripSetupTokenFromWindow(): SanitizedSetupUrlResult {
  if (typeof window === 'undefined') {
    return { extractedToken: '', hadSensitiveParams: false, cleanedUrl: '/' };
  }

  const win = window as unknown as { __HB_SETUP_TOKEN_MEM?: string };
  if (typeof win.__HB_SETUP_TOKEN_MEM === 'string' && win.__HB_SETUP_TOKEN_MEM.trim()) {
    ephemeralQuerySetupToken = win.__HB_SETUP_TOKEN_MEM.trim();
    try {
      delete win.__HB_SETUP_TOKEN_MEM;
    } catch {
      win.__HB_SETUP_TOKEN_MEM = '';
    }
  }

  const result = sanitizeSetupUrl(
    window.location.pathname,
    window.location.search,
    window.location.hash
  );

  if (result.extractedToken && !ephemeralQuerySetupToken) {
    ephemeralQuerySetupToken = result.extractedToken;
  }

  if (result.hadSensitiveParams && typeof window.history?.replaceState === 'function') {
    window.history.replaceState(window.history.state, '', result.cleanedUrl);
  }

  return result;
}

/**
 * Returns and immediately erases the one-time in-memory compatibility token.
 */
export function consumeBufferedQuerySetupToken(): string {
  const token = ephemeralQuerySetupToken;
  ephemeralQuerySetupToken = '';
  return token;
}
