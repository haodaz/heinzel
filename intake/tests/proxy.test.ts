// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, createSessionToken, readSession } from "@/lib/session";

const SECRET = "proxy-test-secret-that-is-long-enough";

function request(path: string, token?: string) {
  const headers = token ? { cookie: `${SESSION_COOKIE}=${token}` } : undefined;
  return new NextRequest(`http://localhost${path}`, { headers });
}

function passesThrough(response: Response) {
  return response.headers.get("x-middleware-next") === "1";
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("TEAM_CODE", "night-crew");
});

describe("proxy", () => {
  it("sends visitors without a session from the inbox to the gate", () => {
    const response = proxy(request("/inbox"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost/");
  });

  it("answers 401 on the API without a session", async () => {
    const response = proxy(request("/api/requests"));
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("always lets the sign-in API through", () => {
    expect(passesThrough(proxy(request("/api/session")))).toBe(true);
  });

  it("shows the gate to visitors without a session", () => {
    expect(passesThrough(proxy(request("/")))).toBe(true);
  });

  it("lets a valid session into the inbox and the API", () => {
    const token = createSessionToken(SECRET);
    expect(passesThrough(proxy(request("/inbox", token)))).toBe(true);
    expect(passesThrough(proxy(request("/api/requests", token)))).toBe(true);
  });

  it("renews a session older than a day for another 30 days, keeping the account, and leaves a fresh one alone", () => {
    const userId = "0b6c5c1e-2f43-4b7e-9f3c-3e1e4c6a7d10";
    const old = createSessionToken(SECRET, Date.now() - 2 * 24 * 3600 * 1000, undefined, userId);
    const renewed = proxy(request("/inbox", old));
    expect(passesThrough(renewed)).toBe(true);
    const cookie = renewed.cookies.get(SESSION_COOKIE);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.maxAge).toBe(SESSION_TTL_SECONDS);
    expect(readSession(cookie?.value, SECRET)).toEqual({ userId });
    expect(proxy(request("/inbox", createSessionToken(SECRET))).cookies.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("guards the new pages", () => {
    for (const path of ["/profile", "/board", "/projects", "/projects/notice", "/insights", "/reports", "/checks", "/feedback"]) {
      expect(proxy(request(path)).headers.get("location")).toBe("http://localhost/");
    }
  });

  it("sends a valid session from the gate to the inbox", () => {
    const response = proxy(request("/", createSessionToken(SECRET)));
    expect(response.headers.get("location")).toBe("http://localhost/inbox");
  });

  it("keeps the demo page across the gate", () => {
    const from = encodeURIComponent("https://demo.aiyeban.com/query?store=3");
    const toGate = proxy(request(`/inbox?from=${from}`));
    expect(toGate.headers.get("location")).toBe(`http://localhost/?from=${from}`);

    const toInbox = proxy(request(`/?from=${from}`, createSessionToken(SECRET)));
    expect(toInbox.headers.get("location")).toBe(`http://localhost/inbox?from=${from}`);
  });

  it("drops a from that is not a demo page", () => {
    const from = encodeURIComponent("https://evil.example/");
    expect(proxy(request(`/inbox?from=${from}`)).headers.get("location")).toBe("http://localhost/");
    expect(proxy(request(`/?from=${from}`, createSessionToken(SECRET))).headers.get("location")).toBe(
      "http://localhost/inbox",
    );
  });

  it("rejects expired and tampered cookies", () => {
    const expired = createSessionToken(SECRET, Date.now() - 120_000, 60);
    const foreign = createSessionToken("some-other-secret-that-is-long-enough");
    expect(proxy(request("/inbox", expired)).status).toBe(307);
    expect(proxy(request("/inbox", foreign)).status).toBe(307);
  });

  it("keeps everyone out when the server is misconfigured", () => {
    vi.stubEnv("SESSION_SECRET", "");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(proxy(request("/inbox", createSessionToken(SECRET))).status).toBe(307);
  });
});
