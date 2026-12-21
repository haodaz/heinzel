// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudioPage from "@/app/studio/page";
import { SESSION_COOKIE, createSessionToken } from "@/lib/session";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase } from "./helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));
const jar = vi.hoisted(() => ({ token: undefined as string | undefined }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "heinzel_session" && jar.token ? { value: jar.token } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const SECRET = "studio-page-secret-that-is-long-enough!";
const USER = { id: "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b", name: "Hao", look: null, login: "hao@example.com", display_name: "Hao" };

beforeEach(() => {
  vi.stubEnv("TEAM_CODE", "night-crew");
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("OWNER_LOGIN", "HAO@example.com");
  jar.token = undefined;
  vi.mocked(getSupabase).mockReturnValue(createFakeSupabase({ users: [{ data: USER }] }).client as unknown as SupabaseClient);
});

describe("/studio", () => {
  it("answers 404 without a session, for a team-code visitor and for any other account", async () => {
    await expect(StudioPage()).rejects.toThrow("NEXT_NOT_FOUND");
    jar.token = createSessionToken(SECRET);
    await expect(StudioPage()).rejects.toThrow("NEXT_NOT_FOUND");
    jar.token = createSessionToken(SECRET, Date.now(), 60, USER.id);
    vi.stubEnv("OWNER_LOGIN", "someone-else");
    await expect(StudioPage()).rejects.toThrow("NEXT_NOT_FOUND");
    vi.stubEnv("OWNER_LOGIN", "");
    vi.mocked(getSupabase).mockReturnValue(createFakeSupabase({ users: [{ data: USER }] }).client as unknown as SupabaseClient);
    await expect(StudioPage()).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("shows the owner (OWNER_LOGIN, checked on the server) the coming-soon page", async () => {
    jar.token = createSessionToken(SECRET, Date.now(), 60, USER.id);
    const page = await StudioPage();
    expect(page).toBeTruthy();
    expect(SESSION_COOKIE).toBe("heinzel_session");
  });
});
