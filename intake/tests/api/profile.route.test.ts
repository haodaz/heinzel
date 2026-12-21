// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PATCH } from "@/app/api/profile/route";
import { DEFAULT_PREFS } from "@/lib/profile";
import { SESSION_COOKIE, createSessionToken } from "@/lib/session";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const SECRET = "profile-route-secret-that-is-long-enough";
const USER_ID = "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b";
const MISSING = { message: 'column users.about does not exist', code: "42703" };

function withFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

function signedIn(method = "GET", body?: unknown) {
  const token = createSessionToken(SECRET, Date.now(), undefined, USER_ID);
  return new Request("http://localhost/api/profile", {
    method,
    headers: { cookie: `${SESSION_COOKIE}=${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("TEAM_CODE", "night-crew");
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role");
});

describe("GET /api/profile", () => {
  it("keeps the profile on the device without an account", async () => {
    const response = await GET(new Request("http://localhost/api/profile"));
    expect(await response.json()).toEqual({ profile: null, stored: "device", member: null });
  });

  it("reads about and preferences from the account, cleaned", async () => {
    withFake({
      users: [{ data: { about: "  I teach maths ", prefs: { notify: { released: false } }, created_at: "2026-12-01T00:00:00Z" } }, { data: null }],
    });
    const body = await (await GET(signedIn())).json();
    expect(body.stored).toBe("account");
    expect(body.profile).toEqual({ about: "I teach maths", prefs: { ...DEFAULT_PREFS, notify: { ...DEFAULT_PREFS.notify, released: false } } });
  });

  it("says device before migration 0009", async () => {
    withFake({ users: [{ error: MISSING }, { data: { created_at: "2026-12-01T00:00:00Z" } }, { data: null }] });
    const body = await (await GET(signedIn())).json();
    expect(body).toMatchObject({ profile: null, stored: "device" });
  });
});

describe("PATCH /api/profile", () => {
  it("needs an account and a known shape", async () => {
    expect((await PATCH(new Request("http://localhost/api/profile", { method: "PATCH", body: "{}" }))).status).toBe(401);
    withFake({});
    expect((await PATCH(signedIn("PATCH", { colour: "red" }))).status).toBe(400);
  });

  it("saves about and preferences, cleaned", async () => {
    const fake = withFake({ users: [{ data: null }] });
    const response = await PATCH(signedIn("PATCH", { about: "  hello  ", prefs: { notify: { progress: false }, locale: "en" } }));
    expect(await response.json()).toEqual({ ok: true, stored: "account" });
    expect(fake.callsTo("users", "update")[0].args[0]).toEqual({
      about: "hello",
      prefs: { notify: { ...DEFAULT_PREFS.notify, progress: false }, locale: "en" },
    });
  });

  it("answers device before migration 0009", async () => {
    withFake({ users: [{ error: MISSING }] });
    expect(await (await PATCH(signedIn("PATCH", { about: "hi" }))).json()).toEqual({ ok: true, stored: "device" });
  });
});
