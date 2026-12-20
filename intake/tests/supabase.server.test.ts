// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigError, readSupabaseConfig } from "@/lib/env";
import { getSupabase, resetSupabaseForTests } from "@/lib/supabase.server";

// Fake values only; real ones live in .env.local and are never read by tests.
const URL_VALUE = "https://example-project.supabase.co";
const KEY_VALUE = "sb_secret_fake_key_for_tests";

afterEach(() => {
  resetSupabaseForTests();
});

describe("readSupabaseConfig", () => {
  it("returns trimmed values", () => {
    expect(readSupabaseConfig({ SUPABASE_URL: ` ${URL_VALUE} `, SUPABASE_SERVICE_ROLE_KEY: ` ${KEY_VALUE} ` })).toEqual({
      url: URL_VALUE,
      serviceRoleKey: KEY_VALUE,
    });
  });

  it.each([undefined, "", "not a url", "http://example-project.supabase.co"])("rejects the URL %j", (url) => {
    expect(() => readSupabaseConfig({ SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: KEY_VALUE })).toThrow(ConfigError);
  });

  it("requires the secret key", () => {
    expect(() => readSupabaseConfig({ SUPABASE_URL: URL_VALUE, SUPABASE_SERVICE_ROLE_KEY: " " })).toThrow(
      /SUPABASE_SERVICE_ROLE_KEY/,
    );
  });
});

describe("getSupabase", () => {
  it("throws a ConfigError when the environment is missing", () => {
    vi.stubEnv("SUPABASE_URL", "");
    expect(() => getSupabase()).toThrow(ConfigError);
  });

  it("creates one client and reuses it", () => {
    vi.stubEnv("SUPABASE_URL", URL_VALUE);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", KEY_VALUE);
    expect(getSupabase()).toBe(getSupabase());
  });

  it("accepts an sb_secret_ key and sends it in the apikey header", async () => {
    vi.stubEnv("SUPABASE_URL", URL_VALUE);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", KEY_VALUE);
    const warn = vi.spyOn(console, "warn");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { error } = await getSupabase().from("requests").select("id");

    expect(error).toBeNull();
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/^https:\/\/example-project\.supabase\.co\/rest\/v1\/requests/);
    expect(new Headers(init.headers).get("apikey")).toBe(KEY_VALUE);
    expect(warn).not.toHaveBeenCalled();
  });
});
