// The login an account signs in with, kept apart from the name it is greeted by (the display name). A login is
// only used to sign in and is never shown to others. Shared by the forms and the server.

export const MAX_LOGIN_LENGTH = 100;

const EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
const PLAIN = /^[a-z0-9._-]{3,40}$/;

/** Whether a login looks like an email address (then it is checked as one). */
export function isEmailLogin(value: string): boolean {
  return value.includes("@");
}

/**
 * A new login, trimmed and lower-cased, or null when it is not acceptable: an email address when it contains @,
 * otherwise 3–40 letters, digits, dots, underscores or hyphens.
 */
export function normalizeLogin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const login = value.trim().toLowerCase();
  if (login.length === 0 || login.length > MAX_LOGIN_LENGTH) return null;
  return (isEmailLogin(login) ? EMAIL : PLAIN).test(login) ? login : null;
}

/**
 * What someone typed to sign in, trimmed and lower-cased (no format check: logins from before migration 0004 are the
 * old account names, which may be in Chinese), or null when empty or too long.
 */
export function signInLogin(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const login = value.trim().toLowerCase();
  return login.length > 0 && login.length <= MAX_LOGIN_LENGTH ? login : null;
}
