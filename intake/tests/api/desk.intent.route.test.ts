// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/desk/route";
import type { ModelCall, ModelResult } from "@/lib/desk/model.server";
import { SESSION_COOKIE, createSessionToken } from "@/lib/session";

// a mocked model: each test scripts what "Claude" answers and sees the system prompt it was given
const model = vi.hoisted(() => ({ answer: null as unknown, calls: [] as { system: string }[] }));
vi.mock("@/lib/desk/model.server", () => ({
  callModel: async <T,>(call: ModelCall<T>): Promise<ModelResult<T>> => {
    model.calls.push({ system: call.system });
    return { value: call.schema.parse(model.answer), provider: "claude", failures: [] };
  },
}));
vi.mock("@/lib/desk/quota.server", async (original) => ({
  ...(await original<typeof import("@/lib/desk/quota.server")>()),
  deskQuota: { take: () => ({ ok: true }) },
}));

const SECRET = "desk-intent-secret-that-is-long-enough-x";
const USER_ID = "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b";

function post(content: string, locale: "zh" | "en" = "zh") {
  const cookie = `${SESSION_COOKIE}=${createSessionToken(SECRET, Date.now(), undefined, USER_ID)}`;
  return POST(
    new Request("http://localhost/api/desk", {
      method: "POST",
      headers: { cookie },
      body: JSON.stringify({ messages: [{ role: "user", content }], locale }),
    }),
  );
}

const DRAFT = {
  title: "家校信使：同一条通知每天提醒三次",
  type: "feature",
  projectId: "notice",
  summary: "“我觉得一个提醒不够，应该每天提醒三次。”",
  done: "好大壮决定是否改提醒次数",
  details: ["涉及好大壮定过的一点：尊重家长时间，只提醒一次"],
  openQuestions: [],
};

beforeEach(() => {
  vi.stubEnv("TEAM_CODE", "night-crew");
  vi.stubEnv("SESSION_SECRET", SECRET);
  model.calls = [];
});

describe("POST /api/desk with 好大壮's intent", () => {
  it("gives the model the note, and an intent answer never creates a ticket", async () => {
    model.answer = { reply: "好大壮之前定过：家校信使尊重家长时间，只提醒一次。", intent: "intent", ticket: DRAFT };
    const body = (await (await post("为什么只能提醒一次？这样设计是故意的吗")).json()) as Record<string, unknown>;
    expect(model.calls[0].system).toContain("<owner_intent>");
    expect(model.calls[0].system).toContain("respect parents' time (short notices, one reminder, no spam)");
    expect(body).toMatchObject({ intent: "intent", ticket: null, provider: "claude" });
    expect(body.reply).toMatch(/^好大壮之前定过/);
  });

  it("a colleague's idea against a decided point becomes a suggestion ticket that waits for 好大壮, in their words", async () => {
    model.answer = { reply: "好大壮之前定过只提醒一次。我把你的想法写成了建议单，交给她决定。", intent: "request", ticket: DRAFT };
    const body = (await (await post("我觉得一个提醒不够，应该每天提醒三次。")).json()) as { intent: string; ticket: Record<string, unknown> };
    expect(body.intent).toBe("request");
    expect(body.ticket).toMatchObject({ type: "feature", projectId: "notice", handler: "fixer", release: "owner" });
    expect(body.ticket.summary).toContain("我觉得一个提醒不够，应该每天提醒三次。");
    model.answer = { reply: "Noted for her.", intent: "request", ticket: { ...DRAFT, type: "taste", summary: '"Make it bright and colourful."' } };
    const taste = (await (await post("Make it bright and colourful.", "en")).json()) as { ticket: Record<string, unknown> };
    expect(taste.ticket).toMatchObject({ type: "taste", release: "owner" });
  });
});
