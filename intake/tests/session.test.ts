// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createSessionToken, isTeamCodeCorrect, verifySessionToken } from "@/lib/session";

const SECRET = "test-secret-that-is-long-enough-123456";
const NOW = 1_800_000_000_000;

describe("session token", () => {
  it("accepts a fresh token", () => {
    expect(verifySessionToken(createSessionToken(SECRET, NOW), SECRET, NOW + 1000)).toBe(true);
  });

  it("rejects an expired token", () => {
    const token = createSessionToken(SECRET, NOW, 60);
    expect(verifySessionToken(token, SECRET, NOW + 60_000)).toBe(false);
  });

  it("rejects a tampered signature", () => {
    const token = createSessionToken(SECRET, NOW);
    const last = token.endsWith("A") ? "B" : "A";
    expect(verifySessionToken(token.slice(0, -1) + last, SECRET, NOW)).toBe(false);
  });

  it("rejects a token whose expiry was pushed back", () => {
    const [expiresAt, signature] = createSessionToken(SECRET, NOW, 60).split(".");
    const extended = `${Number(expiresAt) + 86_400_000}.${signature}`;
    expect(verifySessionToken(extended, SECRET, NOW)).toBe(false);
  });

  it("rejects a token signed with another secret", () => {
    const token = createSessionToken("another-secret-that-is-long-enough-99", NOW);
    expect(verifySessionToken(token, SECRET, NOW)).toBe(false);
  });

  it.each([undefined, "", "abc", "1.2.3", "123.short", `x${"a".repeat(43)}`])("rejects malformed value %s", (value) => {
    expect(verifySessionToken(value, SECRET, NOW)).toBe(false);
  });
});

describe("isTeamCodeCorrect", () => {
  it("accepts the code, ignoring surrounding spaces", () => {
    expect(isTeamCodeCorrect("  night-crew ", "night-crew")).toBe(true);
  });

  it("rejects a different code, including a different case or length", () => {
    expect(isTeamCodeCorrect("Night-crew", "night-crew")).toBe(false);
    expect(isTeamCodeCorrect("night", "night-crew")).toBe(false);
    expect(isTeamCodeCorrect("", "night-crew")).toBe(false);
  });
});
