// @vitest-environment node
import { describe, expect, it } from "vitest";
import { hashPassword, isAcceptablePassword, verifyPassword } from "@/lib/password";
import { clientIp, createLimiter } from "@/lib/rateLimit";
import { createSessionToken, readSession, verifySessionToken } from "@/lib/session";

const SECRET = "accounts-test-secret-that-is-long-enough";
const NOW = 1_800_000_000_000;
const USER = "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b";

describe("session tokens with an account", () => {
  it("carries the user id, signed, and keeps team-code-only tokens valid", () => {
    expect(readSession(createSessionToken(SECRET, NOW, 60, USER), SECRET, NOW)).toEqual({ userId: USER });
    expect(readSession(createSessionToken(SECRET, NOW), SECRET, NOW)).toEqual({ userId: null });
  });

  it("refuses a swapped user id, or a user id stuck onto a team-code token", () => {
    const token = createSessionToken(SECRET, NOW, 60, USER);
    const other = token.replace(USER, "00000000-0000-4000-8000-000000000000");
    expect(verifySessionToken(other, SECRET, NOW)).toBe(false);
    const [expiresAt, signature] = createSessionToken(SECRET, NOW).split(".");
    expect(verifySessionToken(`${expiresAt}.${USER}.${signature}`, SECRET, NOW)).toBe(false);
  });
});

describe("passwords", () => {
  it("hashes with a fresh salt and verifies only the right password", async () => {
    const first = await hashPassword("lantern-night-7");
    const second = await hashPassword("lantern-night-7");
    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
    expect(await verifyPassword("lantern-night-7", first.hash, first.salt)).toBe(true);
    expect(await verifyPassword("lantern-night-8", first.hash, first.salt)).toBe(false);
    expect(await verifyPassword("lantern-night-7", "abcd", first.salt)).toBe(false);
  });

  it("asks for at least 8 characters", () => {
    expect(isAcceptablePassword("short")).toBe(false);
    expect(isAcceptablePassword("夜班工坊夜班工坊")).toBe(true);
    expect(isAcceptablePassword(12345678)).toBe(false);
  });
});

describe("sign-in rate limit", () => {
  it("pauses a key after too many failures and lets it try again after the window", () => {
    const limiter = createLimiter(3, 60_000);
    for (let i = 0; i < 3; i++) limiter.fail("ip|ada", NOW);
    expect(limiter.allowed("ip|ada", NOW)).toBe(false);
    expect(limiter.retryAfter("ip|ada", NOW + 10_000)).toBe(50);
    expect(limiter.allowed("ip|grace", NOW)).toBe(true);
    expect(limiter.allowed("ip|ada", NOW + 60_001)).toBe(true);
  });

  it("forgets a key after a success and stays bounded", () => {
    const limiter = createLimiter(2, 60_000, 2);
    limiter.fail("a", NOW);
    limiter.fail("a", NOW);
    limiter.reset("a");
    expect(limiter.allowed("a", NOW)).toBe(true);
    limiter.fail("b", NOW);
    limiter.fail("c", NOW);
    limiter.fail("d", NOW);
    limiter.fail("b", NOW);
    expect(limiter.allowed("b", NOW)).toBe(true); // b was dropped to make room
  });

  it("reads the client IP from the proxy's header", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } }))).toBe("1.2.3.4");
    expect(clientIp(new Request("http://x"))).toBe("unknown");
  });
});
