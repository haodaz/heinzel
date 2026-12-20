// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, POST } from "@/app/api/session/route";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const SECRET = "route-test-secret-that-is-long-enough";

function postJson(body: string) {
  return POST(
    new Request("http://localhost/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("TEAM_CODE", "night-crew");
  vi.stubEnv("SESSION_SECRET", SECRET);
});

describe("POST /api/session", () => {
  it("sets a signed, httpOnly, secure cookie for the right code", async () => {
    const response = await postJson(JSON.stringify({ code: "night-crew" }));

    expect(response.status).toBe(200);
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=lax/i);
    const token = /heinzel_session=([^;]+)/.exec(setCookie)?.[1];
    expect(verifySessionToken(token, SECRET)).toBe(true);
  });

  it("answers 401 without a cookie for a wrong code", async () => {
    const response = await postJson(JSON.stringify({ code: "day-crew" }));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "wrong_code" });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it.each(["not json", "null", JSON.stringify({}), JSON.stringify({ code: 42 }), JSON.stringify({ code: "x".repeat(201) })])(
    "answers 400 for the body %s",
    async (body) => {
      const response = await postJson(body);
      expect(response.status).toBe(400);
    },
  );

  it("answers 500 when the server has no team code", async () => {
    vi.stubEnv("TEAM_CODE", "");
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await postJson(JSON.stringify({ code: "night-crew" }));

    expect(response.status).toBe(500);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

describe("DELETE /api/session", () => {
  it("clears the cookie", () => {
    const setCookie = DELETE().headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${SESSION_COOKIE}=;`);
    expect(setCookie).toMatch(/Max-Age=0/i);
  });
});
