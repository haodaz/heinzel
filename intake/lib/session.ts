import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "heinzel_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

const TOKEN_PURPOSE = "heinzel-session.v1";
/** `<expiresAt>.<signature>` (team code only) or `<expiresAt>.<userId>.<signature>` (signed in to an account). */
const TOKEN_PATTERN = /^(\d{1,16})\.(?:([0-9a-f-]{36})\.)?([\w-]{43})$/;

function sign(expiresAt: number, secret: string, userId: string | null = null): string {
  const payload = userId === null ? `${TOKEN_PURPOSE}.${expiresAt}` : `${TOKEN_PURPOSE}.${expiresAt}.${userId}`;
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export interface Session {
  /** The account signed in, or null when only the team code was given. */
  userId: string | null;
}

function sameBytes(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Token format: `<expiresAtMs>.<HMAC-SHA256 signature, base64url>`, or with an account
 * `<expiresAtMs>.<userId>.<signature>` (the signature covers the user id too).
 */
export function createSessionToken(
  secret: string,
  now: number = Date.now(),
  ttlSeconds: number = SESSION_TTL_SECONDS,
  userId: string | null = null,
): string {
  const expiresAt = now + ttlSeconds * 1000;
  const id = userId === null ? "" : `${userId.toLowerCase()}.`;
  return `${expiresAt}.${id}${sign(expiresAt, secret, userId === null ? null : userId.toLowerCase())}`;
}

/** The session a token holds, or null when it is missing, malformed, expired or not signed with this secret. */
export function readSession(token: string | undefined, secret: string, now: number = Date.now()): Session | null {
  const match = TOKEN_PATTERN.exec(token ?? "");
  if (!match) {
    return null;
  }
  const expiresAt = Number(match[1]);
  if (expiresAt <= now) {
    return null;
  }
  const userId = match[2] ?? null;
  return sameBytes(Buffer.from(match[3]), Buffer.from(sign(expiresAt, secret, userId))) ? { userId } : null;
}

export function verifySessionToken(token: string | undefined, secret: string, now: number = Date.now()): boolean {
  return readSession(token, secret, now) !== null;
}

/** Compares in constant time; surrounding spaces in the typed code are ignored. */
export function isTeamCodeCorrect(input: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value.trim()).digest();
  return sameBytes(digest(input), digest(expected));
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: SESSION_TTL_SECONDS,
} as const;
