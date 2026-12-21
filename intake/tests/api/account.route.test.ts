// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "@/app/api/account/login/route";
import { GET, PATCH, POST as register } from "@/app/api/account/route";
import { POST as createRequest } from "@/app/api/requests/route";
import { signInLimiter } from "@/lib/account.server";
import { hashPassword } from "@/lib/password";
import { SESSION_COOKIE, createSessionToken, readSession } from "@/lib/session";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));

const SECRET = "account-route-secret-that-is-long-enough";
const USER = { id: "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b", name: "Ada", look: "visitor_2" };
const MISSING = { message: "relation \"public.users\" does not exist", code: "42P01" };

function withFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

function json(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost${url}`, { method: "POST", headers, body: JSON.stringify(body) });
}

/** A registration body with the invite code (the team code) the registration card asks for. */
function invited(body: Record<string, unknown>) {
  return json("/api/account", { inviteCode: "night-crew", ...body });
}

/** What the browser learns about its own account besides the row: no colours yet, not the owner. */
const EXTRA = { lookColors: null, isOwner: false };

function cookieOf(response: Response): string | undefined {
  return /heinzel_session=([^;]+)/.exec(response.headers.get("set-cookie") ?? "")?.[1];
}

beforeEach(() => {
  vi.mocked(getSupabase).mockReset();
  vi.stubEnv("TEAM_CODE", "night-crew");
  vi.stubEnv("SESSION_SECRET", SECRET);
  signInLimiter.reset("unknown|ada");
});

describe("accounts", () => {
  it("says accounts are not there yet before migration 0003, so the app stays in name-only mode", async () => {
    withFake({ users: [{ error: MISSING }] });
    const response = await GET(new Request("http://localhost/api/account"));
    expect(await response.json()).toEqual({ available: false, logins: false, user: null });
    // the insert with migration 0004's columns fails, then the one without them
    withFake({ users: [{ error: MISSING }, { error: MISSING }] });
    expect((await register(invited({ name: "Ada", password: "lantern-night-7" }))).status).toBe(503);
  });

  it("registers only with the right invite code, or a session past the gate", async () => {
    withFake({});
    expect((await register(json("/api/account", { name: "Ada", password: "lantern-night-7" }))).status).toBe(403);
    expect(await (await register(invited({ name: "Ada", password: "lantern-night-7", inviteCode: "wrong" }))).json()).toEqual({
      error: "wrong_invite",
    });
    withFake({ users: [{ data: USER }] });
    const gate = `${SESSION_COOKIE}=${createSessionToken(SECRET)}`;
    expect((await register(json("/api/account", { name: "Ada", password: "lantern-night-7" }, { cookie: gate }))).status).toBe(201);
  });

  it("registers without a look: the look comes afterwards from the avatar editor", async () => {
    const fake = withFake({ users: [{ data: { ...USER, look: null } }] });
    const response = await register(invited({ login: "ada_l", displayName: "Ada", password: "lantern-night-7" }));
    expect(response.status).toBe(201);
    expect((fake.callsTo("users", "insert")[0].args[0] as Record<string, unknown>).look).toBeNull();
  });

  it("registers with name and password and signs the new account in", async () => {
    const fake = withFake({ users: [{ data: USER }] });
    const response = await register(invited({ name: "  Ada ", password: "lantern-night-7", look: "visitor_2" }));
    expect(response.status).toBe(201);
    // a row without the login column (before migration 0004) signs in with its name
    expect(await response.json()).toEqual({ user: { ...USER, login: "ada", ...EXTRA } });
    const row = fake.callsTo("users", "insert")[0].args[0] as Record<string, string>;
    expect(row.name).toBe("Ada");
    expect(row.display_name).toBe("Ada");
    expect(row.password_hash).toMatch(/^[0-9a-f]{128}$/);
    expect(row).not.toHaveProperty("password");
    expect(readSession(cookieOf(response), SECRET)).toEqual({ userId: USER.id });
  });

  it("refuses a taken name, a short password and a bad look", async () => {
    withFake({ users: [{ error: { message: "duplicate", code: "23505" } }] });
    expect((await register(invited({ name: "ada", password: "lantern-night-7" }))).status).toBe(409);
    expect((await register(invited({ name: "Ada", password: "short" }))).status).toBe(400);
    expect((await register(invited({ name: "Ada", password: "lantern-night-7", look: "dragon" }))).status).toBe(400);
  });

  it("signs in with the right password, and answers wrong names and passwords the same way", async () => {
    const { hash, salt } = await hashPassword("lantern-night-7");
    withFake({ users: [{ data: { ...USER, password_hash: hash, password_salt: salt } }] });
    const ok = await login(json("/api/account/login", { name: "ADA", password: "lantern-night-7" }));
    expect(await ok.json()).toEqual({ user: { ...USER, login: "ada" } });
    expect(readSession(cookieOf(ok), SECRET)).toEqual({ userId: USER.id });

    withFake({ users: [{ data: { ...USER, password_hash: hash, password_salt: salt } }] });
    const wrong = await login(json("/api/account/login", { name: "Ada", password: "lantern-night-8" }));
    withFake({ users: [{ data: null }] });
    const nobody = await login(json("/api/account/login", { name: "Nobody", password: "lantern-night-7" }));
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual(await nobody.json());
  });

  it("pauses sign-in after five wrong passwords for that IP and name", async () => {
    const { hash, salt } = await hashPassword("lantern-night-7");
    for (let i = 0; i < 5; i++) {
      withFake({ users: [{ data: { ...USER, password_hash: hash, password_salt: salt } }] });
      expect((await login(json("/api/account/login", { name: "Ada", password: "wrong-wrong" }))).status).toBe(401);
    }
    const paused = await login(json("/api/account/login", { name: "Ada", password: "lantern-night-7" }));
    expect(paused.status).toBe(429);
    expect(Number(paused.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("tells who is signed in", async () => {
    withFake({ users: [{ data: [] }, { data: [] }, { data: { ...USER, login: "ada@example.com", display_name: "Ada L." } }] });
    const cookie = `${SESSION_COOKIE}=${createSessionToken(SECRET, Date.now(), 60, USER.id)}`;
    const response = await GET(new Request("http://localhost/api/account", { headers: { cookie } }));
    expect(await response.json()).toEqual({
      available: true,
      logins: true,
      user: { id: USER.id, name: "Ada L.", login: "ada@example.com", look: "visitor_2", ...EXTRA },
    });
  });

  it("tells the owner's account (OWNER_LOGIN, ignoring case) it is the owner's, with its saved colours", async () => {
    vi.stubEnv("OWNER_LOGIN", "ADA@example.com");
    withFake({
      users: [{ data: [] }, { data: [] }, { data: { ...USER, login: "ada@example.com", display_name: "Ada" } }, { data: { look_colors: { hair: "Ember" } } }],
    });
    const cookie = `${SESSION_COOKIE}=${createSessionToken(SECRET, Date.now(), 60, USER.id)}`;
    const body = (await (await GET(new Request("http://localhost/api/account", { headers: { cookie } }))).json()) as {
      user: { isOwner: boolean; lookColors: unknown };
    };
    expect(body.user).toMatchObject({ isOwner: true, lookColors: { hair: "Ember" } });
    vi.stubEnv("OWNER_LOGIN", "someone-else");
    withFake({ users: [{ data: [] }, { data: [] }, { data: { ...USER, login: "ada@example.com" } }, { error: MISSING }] });
    const other = (await (await GET(new Request("http://localhost/api/account", { headers: { cookie } }))).json()) as {
      user: { isOwner: boolean; lookColors: unknown };
    };
    expect(other.user).toMatchObject({ isOwner: false, lookColors: null });
  });

  it("saves the look and colours, keeping colours on the device before migration 0007", async () => {
    const cookie = `${SESSION_COOKIE}=${createSessionToken(SECRET, Date.now(), 60, USER.id)}`;
    const patch = (body: unknown) =>
      PATCH(new Request("http://localhost/api/account", { method: "PATCH", headers: { cookie }, body: JSON.stringify(body) }));
    const saved = withFake({ users: [{ data: null }] });
    expect(await (await patch({ look: "visitor_3", lookColors: { hair: "Ember" } })).json()).toEqual({ ok: true, colors: "account" });
    expect(saved.callsTo("users", "update")[0].args[0]).toEqual({ look: "visitor_3", look_colors: { hair: "Ember" } });
    const old = withFake({ users: [{ error: { message: "column look_colors does not exist", code: "42703" } }, { data: null }] });
    expect(await (await patch({ look: "visitor_3", lookColors: { hair: "Ember" } })).json()).toEqual({ ok: true, colors: "device" });
    expect(old.callsTo("users", "update")[1].args[0]).toEqual({ look: "visitor_3" });
  });
});

describe("logins apart from display names (migration 0004)", () => {
  const LOGGED = { ...USER, login: "ada@example.com", display_name: "Ada L." };

  it("registers a login, the name we call the person, and a password", async () => {
    const fake = withFake({ users: [{ data: LOGGED }] });
    const response = await register(invited({ login: " Ada@Example.com ", displayName: "Ada L.", password: "lantern-night-7" }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ user: { id: USER.id, name: "Ada L.", login: "ada@example.com", look: "visitor_2", ...EXTRA } });
    expect(fake.callsTo("users", "insert")[0].args[0]).toMatchObject({
      login: "ada@example.com",
      display_name: "Ada L.",
      name: "Ada L.",
    });
  });

  it("refuses a taken login and a malformed one", async () => {
    withFake({ users: [{ error: { message: "duplicate", code: "23505" } }] });
    const taken = await register(invited({ login: "ada_l", displayName: "Ada", password: "lantern-night-7" }));
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({ error: "login_taken" });
    for (const bad of ["ab", "ada@", "has space", "夜班"]) {
      withFake({});
      expect((await register(invited({ login: bad, displayName: "Ada", password: "lantern-night-7" }))).status).toBe(400);
    }
  });

  it("still registers by name while the login column does not exist yet", async () => {
    const fake = withFake({ users: [{ error: { message: "column login does not exist", code: "42703" } }, { data: USER }] });
    const response = await register(invited({ login: "ada_l", displayName: "Ada", password: "lantern-night-7" }));
    expect(response.status).toBe(201);
    const fallback = fake.callsTo("users", "insert")[1].args[0] as Record<string, string>;
    expect(fallback).not.toHaveProperty("login");
    expect(fallback.name).toBe("Ada");
  });

  it("signs in by login, and by name before the column exists", async () => {
    const { hash, salt } = await hashPassword("lantern-night-7");
    const fake = withFake({ users: [{ data: { ...LOGGED, password_hash: hash, password_salt: salt } }] });
    const ok = await login(json("/api/account/login", { login: "ADA@example.com", password: "lantern-night-7" }));
    expect(await ok.json()).toMatchObject({ user: { name: "Ada L.", login: "ada@example.com" } });
    expect(fake.callsTo("users", "ilike")[0].args).toEqual(["login", "ada@example.com"]);

    const old = withFake({
      users: [{ error: { message: "column login does not exist", code: "42703" } }, { data: { ...USER, password_hash: hash, password_salt: salt } }],
    });
    const byName = await login(json("/api/account/login", { login: "Ada", password: "lantern-night-7" }));
    expect(byName.status).toBe(200);
    expect(old.callsTo("users", "ilike")[1].args).toEqual(["name", "ada"]);
  });
});

describe("requests sent from an account", () => {
  const row = {
    id: "11111111-1111-4111-8111-111111111111",
    request_number: 9,
    created_at: "2026-12-21T10:00:00Z",
    updated_at: "2026-12-21T10:00:00Z",
    sender: "Ada",
    text: "Fix it",
    language: "en",
    status: "new",
    status_note: null,
    user_id: USER.id,
  };
  const body = { sender: "Someone else", text: "Fix it", language: "en", attachments: [] };
  const cookie = () => `${SESSION_COOKIE}=${createSessionToken(SECRET, Date.now(), 60, USER.id)}`;

  it("take the sender's name from the account and record its id", async () => {
    const fake = withFake({ users: [{ data: USER }], requests: [{ data: row }] });
    const response = await createRequest(json("/api/requests", body, { cookie: cookie() }));
    expect(response.status).toBe(201);
    expect((await response.json()).request.userId).toBe(USER.id);
    expect(fake.callsTo("requests", "insert")[0].args[0]).toMatchObject({ sender: "Ada", user_id: USER.id });
  });

  it("are still saved, without the account, while the column does not exist yet", async () => {
    const fake = withFake({
      users: [{ data: USER }],
      requests: [{ error: { message: "column user_id does not exist", code: "42703" } }, { data: { ...row, user_id: undefined } }],
    });
    const response = await createRequest(json("/api/requests", body, { cookie: cookie() }));
    expect(response.status).toBe(201);
    expect(fake.callsTo("requests", "insert")[1].args[0]).not.toHaveProperty("user_id");
  });
});
