import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "heinzel_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

const TOKEN_PURPOSE = "heinzel-session.v1";
const TOKEN_PATTERN = /^(\d{1,16})\.([\w-]{43})$/;

function sign(expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(`${TOKEN_PURPOSE}.${expiresAt}`).digest("base64url");
}

function sameBytes(left: Buffer, right: Buffer): boolean {
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Token format: `<expiresAtMs>.<HMAC-SHA256 signature, base64url>`. */
export function createSessionToken(
  secret: string,
  now: number = Date.now(),
  ttlSeconds: number = SESSION_TTL_SECONDS,
): string {
  const expiresAt = now + ttlSeconds * 1000;
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function verifySessionToken(token: string | undefined, secret: string, now: number = Date.now()): boolean {
  const match = TOKEN_PATTERN.exec(token ?? "");
  if (!match) {
    return false;
  }
  const expiresAt = Number(match[1]);
  if (expiresAt <= now) {
    return false;
  }
  return sameBytes(Buffer.from(match[2]), Buffer.from(sign(expiresAt, secret)));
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
