// A small in-memory limiter for sign-in attempts (per IP and name). Enough for one server process; it forgets on
// restart, which is fine for slowing down guessing.

export interface Limiter {
  /** Whether another attempt is allowed now for this key. */
  allowed: (key: string, now?: number) => boolean;
  /** Counts a failed attempt. */
  fail: (key: string, now?: number) => void;
  /** Forgets the key (after a successful sign-in). */
  reset: (key: string) => void;
  /** Seconds until the key may try again (0 when allowed). */
  retryAfter: (key: string, now?: number) => number;
}

export function createLimiter(maxFailures: number, windowMs: number, maxKeys = 10_000): Limiter {
  const entries = new Map<string, { count: number; resetAt: number }>();

  function current(key: string, now: number) {
    const entry = entries.get(key);
    if (entry && entry.resetAt <= now) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  }

  return {
    allowed: (key, now = Date.now()) => (current(key, now)?.count ?? 0) < maxFailures,
    fail: (key, now = Date.now()) => {
      const entry = current(key, now);
      if (entry) {
        entry.count++;
        return;
      }
      if (entries.size >= maxKeys) {
        // drop the oldest key so memory stays bounded
        const oldest = entries.keys().next().value;
        if (oldest !== undefined) entries.delete(oldest);
      }
      entries.set(key, { count: 1, resetAt: now + windowMs });
    },
    reset: (key) => {
      entries.delete(key);
    },
    retryAfter: (key, now = Date.now()) => {
      const entry = current(key, now);
      return entry && entry.count >= maxFailures ? Math.ceil((entry.resetAt - now) / 1000) : 0;
    },
  };
}

/** The visitor's IP as the proxy in front of the app reports it (first X-Forwarded-For hop), or "unknown". */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}
