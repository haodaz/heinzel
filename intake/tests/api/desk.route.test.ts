// @vitest-environment node
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as history, POST as saveHistory } from "@/app/api/desk/history/route";
import { POST } from "@/app/api/desk/route";
import { SESSION_COOKIE, createSessionToken } from "@/lib/session";
import { getSupabase } from "@/lib/supabase.server";
import { createFakeSupabase, type QueryResult } from "../helpers/fakeSupabase";

vi.mock("@/lib/supabase.server", () => ({ getSupabase: vi.fn(), ATTACHMENTS_BUCKET: "attachments" }));
const quota = vi.hoisted(() => ({ take: vi.fn(() => ({ ok: true }) as { ok: boolean; reason?: string }) }));
vi.mock("@/lib/desk/quota.server", async (original) => ({
  ...(await original<typeof import("@/lib/desk/quota.server")>()),
  deskQuota: quota,
}));

const SECRET = "desk-route-secret-that-is-long-enough-x";
const USER_ID = "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b";

function cookie(userId: string | null = USER_ID) {
  return `${SESSION_COOKIE}=${createSessionToken(SECRET, Date.now(), undefined, userId)}`;
}

function post(body: unknown, headers: Record<string, string> = { cookie: cookie() }) {
  return POST(new Request("http://localhost/api/desk", { method: "POST", headers, body: JSON.stringify(body) }));
}

function withFake(results: Record<string, QueryResult[]>) {
  const fake = createFakeSupabase(results);
  vi.mocked(getSupabase).mockReturnValue(fake.client as unknown as SupabaseClient);
  return fake;
}

beforeEach(() => {
  vi.stubEnv("TEAM_CODE", "night-crew");
  vi.stubEnv("SESSION_SECRET", SECRET);
  // no model keys: the chain ends at the rules
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("DASHSCOPE_API_KEY", "");
  quota.take.mockReset();
  quota.take.mockReturnValue({ ok: true });
});

describe("POST /api/desk", () => {
  it("answers past the gate only", async () => {
    const response = await post({ messages: [{ role: "user", content: "hi" }], locale: "en" }, {});
    expect(response.status).toBe(401);
    expect(quota.take).not.toHaveBeenCalled();
  });

  it("honours the product preselected on its project page and ignores an unknown one", async () => {
    const ask = async (project: unknown) =>
      ((await (await post({ messages: [{ role: "user", content: "家校通知的已读按钮点了没反应" }], locale: "zh", project })).json()) as { reply: string }).reply;
    const asksProduct = /哪个产品|听起来是/;
    expect(await ask("notice")).not.toMatch(asksProduct);
    expect(await ask("nonsense")).toMatch(asksProduct);
    expect(await ask(null)).toMatch(asksProduct);
  });

  it("answers with the rules when no model is configured, counting the visitor and the IP", async () => {
    const response = await post(
      { messages: [{ role: "user", content: "家校通知的已读按钮点了没反应" }], locale: "zh" },
      { cookie: cookie(), "x-forwarded-for": "9.9.9.9" },
    );
    const body = (await response.json()) as { reply: string; intent: string; ticket: unknown; provider: string };
    expect(body).toMatchObject({ intent: "request", ticket: null, provider: "rules" });
    expect(body.reply).toContain("家校信使");
    expect(quota.take).toHaveBeenCalledWith(expect.objectContaining({ user: USER_ID, ip: "9.9.9.9", cap: 1000 }));
  });

  it("counts a team-code visitor by IP", async () => {
    await post({ messages: [{ role: "user", content: "hi" }], locale: "en" }, { cookie: cookie(null), "x-real-ip": "7.7.7.7" });
    expect(quota.take).toHaveBeenCalledWith(expect.objectContaining({ user: "gate:7.7.7.7", ip: "7.7.7.7" }));
  });

  it("stops at the daily caps before any model is called", async () => {
    quota.take.mockReturnValue({ ok: false, reason: "user" });
    const response = await post({ messages: [{ role: "user", content: "hi" }], locale: "en" });
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "daily_limit", limit: "user" });
  });

  it("adds routing and attachments to a drafted ticket", async () => {
    const response = await post({
      messages: [
        { role: "user", content: "给好大壮留言" },
        { role: "assistant", content: "想跟好大壮说什么？我原话转给她。" },
        { role: "user", content: "下周三一起过一下新首页" },
      ],
      locale: "zh",
      attachments: ["plan.pdf"],
    });
    const body = (await response.json()) as { ticket: Record<string, unknown> };
    expect(body.ticket).toMatchObject({ type: "message", handler: "creator", release: "owner", attachments: ["plan.pdf"] });
  });

  it("rejects malformed bodies and conversations not ending with the visitor", async () => {
    expect((await post({ messages: [], locale: "en" })).status).toBe(400);
    expect((await post({ messages: [{ role: "assistant", content: "x" }], locale: "en" })).status).toBe(400);
  });
});

describe("/api/desk/history", () => {
  const CONVERSATION = "1b4e28ba-2fa1-4d3b-a3f5-ef19b5a7633b";

  it("keeps conversations on the device before migration 0008", async () => {
    withFake({ desk_messages: [{ error: { message: "missing", code: "42P01" } }, { error: { message: "missing", code: "42P01" } }] });
    const request = new Request("http://localhost/api/desk/history", { headers: { cookie: cookie() } });
    expect(await (await history(request)).json()).toEqual({ available: false, conversations: [] });
    const saved = await saveHistory(
      new Request("http://localhost/api/desk/history", {
        method: "POST",
        headers: { cookie: cookie() },
        body: JSON.stringify({ conversationId: CONVERSATION, messages: [{ role: "user", body: "hi" }] }),
      }),
    );
    expect(await saved.json()).toEqual({ stored: "device" });
  });

  it("groups stored messages by conversation, oldest message first", async () => {
    const fake = withFake({
      desk_messages: [
        {
          data: [
            { conversation_id: CONVERSATION, created_at: "2026-12-21T10:01:00Z", role: "assistant", body: "q?", card: null },
            { conversation_id: CONVERSATION, created_at: "2026-12-21T10:00:00Z", role: "user", body: "hi", card: null },
          ],
        },
      ],
    });
    const body = (await (await history(new Request("http://localhost/api/desk/history", { headers: { cookie: cookie() } }))).json()) as {
      conversations: { messages: { body: string }[] }[];
    };
    expect(body.conversations[0].messages.map((m) => m.body)).toEqual(["hi", "q?"]);
    expect(fake.callsTo("desk_messages", "eq")[0].args).toEqual(["user_id", USER_ID]);
  });

  it("needs an account to store anything on the server", async () => {
    const response = await history(new Request("http://localhost/api/desk/history", { headers: { cookie: cookie(null) } }));
    expect(await response.json()).toEqual({ available: false, conversations: [] });
  });
});
