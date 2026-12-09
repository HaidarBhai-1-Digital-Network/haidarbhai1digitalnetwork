/**
 * Client-Side Student Session Token Helper
 * Haidar Bhai 1 Digital Network
 *
 * Works seamlessly alongside server-issued HttpOnly `student_token` cookies.
 */

const STUDENT_TOKEN_KEY = 'hb_student_session_token';
export const STUDENT_SESSION_EVENT = 'student-session-changed';

export function getStudentToken(): string {
  try {
    return sessionStorage.getItem(STUDENT_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStudentToken(token: string): void {
  try {
    if (token) {
      sessionStorage.setItem(STUDENT_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(STUDENT_TOKEN_KEY);
    }
    window.dispatchEvent(new Event(STUDENT_SESSION_EVENT));
  } catch {
    // ignore storage restriction
  }
}

export function clearStudentToken(): void {
  try {
    sessionStorage.removeItem(STUDENT_TOKEN_KEY);
    window.dispatchEvent(new Event(STUDENT_SESSION_EVENT));
  } catch {
    // ignore
  }
}

export function getStudentAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = getStudentToken();
  return {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}
