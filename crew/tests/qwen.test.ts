import { type ModelProvider, type ModelRequest } from "@future-agi/omega-core";
import { functionModel } from "@future-agi/omega-core/testing";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Crew } from "../src/agents.ts";
import type { ClaudeCreate, ClaudeMessage } from "../src/claude.ts";
import { scrubError } from "../src/claude.ts";
import { loadConfig, type Config } from "../src/config.ts";
import { fakeAnswer } from "../src/fakeBrain.ts";
import { createCrewModel, dataOf, type CrewModelOptions } from "../src/model.ts";
import { FakeTools } from "../src/tools.ts";
import { openNight, testConfig } from "./helpers.ts";

const QWEN_KEY = "sk-0123456789abcdef0123456789abcdef";
const QWEN_USAGE = { prompt_tokens: 1000, completion_tokens: 200 };
/** USD of QWEN_USAGE at the default (assumed) Qwen prices: $0.4 in, $1.2 out per million. */
const QWEN_USD = (1000 * 0.4 + 200 * 1.2) / 1e6;

const ROLE_OF: [string, string][] = [
  ["triage elf", "triage"],
  ["dispatcher of Heinzel", "dispatcher"],
  ["checker of Heinzel", "checker"],
  ["analyst of Heinzel", "analyst"],
  ["reporter of Heinzel", "reporter"],
];

interface QwenCall {
  url: string;
  authorization: string | null;
  body: { model: string; stream?: boolean; messages: { role: string; content: string }[]; max_tokens?: number; max_completion_tokens?: number };
  role: string;
}

/** A mock DashScope (OpenAI-compatible chat completions) that answers like each agent would, from the DATA in the prompt. */
function mockQwen({ status = 200 }: { status?: number } = {}): typeof fetch & { calls: QwenCall[] } {
  const calls: QwenCall[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const body = JSON.parse(String(init?.body)) as QwenCall["body"];
    const system = body.messages.filter((m) => m.role === "system").map((m) => String(m.content)).join("\n");
    const role = ROLE_OF.find(([marker]) => system.includes(marker))?.[1] ?? "unknown";
    calls.push({ url, authorization: new Headers(init?.headers).get("authorization"), body, role });
    if (status !== 200) return new Response(JSON.stringify({ error: { message: "InvalidParameter", code: "invalid_parameter" } }), { status, headers: { "content-type": "application/json" } });
    const content = JSON.stringify(fakeAnswer(role, dataOf({ messages: body.messages } as unknown as ModelRequest)).json);
    const usage = { ...QWEN_USAGE, total_tokens: QWEN_USAGE.prompt_tokens + QWEN_USAGE.completion_tokens };
    if (body.stream) {
      // Server-sent events like DashScope's compatible mode: content, finish, a usage chunk, then [DONE].
      const chunk = (choices: unknown[], extra: Record<string, unknown> = {}) =>
        `data: ${JSON.stringify({ id: `chatcmpl-${calls.length}`, object: "chat.completion.chunk", created: 1, model: body.model, choices, ...extra })}\n\n`;
      const sse =
        chunk([{ index: 0, delta: { role: "assistant", content }, finish_reason: null }]) +
        chunk([{ index: 0, delta: {}, finish_reason: "stop" }]) +
        chunk([], { usage }) +
        "data: [DONE]\n\n";
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return new Response(
      JSON.stringify({
        id: `chatcmpl-${calls.length}`,
        object: "chat.completion",
        created: 1,
        model: body.model,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        usage,
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  return Object.assign(fn as unknown as typeof fetch, { calls });
}

/** A mock Meta client: fails every call, or answers prose (no JSON). */
function mockMeta(mode: "fail" | "prose"): { provider: ModelProvider; calls: string[] } {
  const calls: string[] = [];
  const provider = functionModel({
    id: "mock-meta",
    honorsMaxOutputTokens: true,
    hardBudget: { estimateInputTokens: (request: ModelRequest) => Math.ceil(JSON.stringify(request.messages).length / 3) + 50 },
    respond: async (request: ModelRequest) => {
      calls.push(request.agent.id ?? "");
      if (mode === "fail") throw new Error("503 Meta is down");
      return { content: "I would rather chat.", usage: { inputTokens: 100, outputTokens: 10 } };
    },
  });
  return { provider, calls };
}

const failingClaude: ClaudeCreate = async () => {
  throw new Error("529 overloaded");
};
const proseClaude: ClaudeCreate = async (): Promise<ClaudeMessage> => ({ content: [{ type: "text", text: "Prose only." }], usage: { input_tokens: 100, output_tokens: 10 } });

const qwenConfig = (overrides: Partial<Config> = {}) => testConfig({ qwenApiKey: QWEN_KEY, ...overrides });
const crewWith = (config: Config, options: Omit<CrewModelOptions, "fake">) => {
  const model = createCrewModel(config, { fake: true, ...options });
  return { model, crew: new Crew(model, new FakeTools()) };
};

const TRIAGE_INPUT = { hz: "HZ-0101", request: { text: "成绩页面显示错误", language: "zh" }, text: "成绩页面显示错误", suggestedProject: "edu-dashboard", projects: ["edu-dashboard", "other"] };
const CHECK = {
  commands: [{ name: "test", ok: true, tail: "" }],
  review: { verdict: "pass" as const, reasons: [] },
  sonar: "OK",
};

describe("Qwen as the second hop (Claude → Qwen → Meta → rules)", () => {
  it("reads DASHSCOPE_API_KEY and DASHSCOPE_BASE_URL from the intake env file, QWEN_MODEL default qwen-plus, assumed prices", () => {
    const dir = mkdtempSync(join(tmpdir(), "crew-qwen-"));
    const intake = join(dir, "intake.env");
    writeFileSync(intake, `DASHSCOPE_API_KEY=${QWEN_KEY}\n`);
    const c = loadConfig({ CREW_INTAKE_ENV: intake });
    expect(c.qwenApiKey).toBe(QWEN_KEY);
    expect(c.qwenBaseUrl).toBe("https://dashscope.aliyuncs.com/compatible-mode/v1");
    expect(c.qwenModel).toBe("qwen-plus");
    expect(c.qwenPricesAssumed).toBe(true);
    writeFileSync(intake, `DASHSCOPE_API_KEY=${QWEN_KEY}\nDASHSCOPE_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1\n`);
    const intl = loadConfig({ CREW_INTAKE_ENV: intake, QWEN_MODEL: "qwen-max", CREW_QWEN_PRICE_INPUT_PER_M: "1", CREW_QWEN_PRICE_OUTPUT_PER_M: "4" });
    expect(intl.qwenBaseUrl).toBe("https://dashscope-intl.aliyuncs.com/compatible-mode/v1");
    expect(intl.qwenModel).toBe("qwen-max");
    expect([intl.qwenPriceInputPerM, intl.qwenPriceOutputPerM, intl.qwenPricesAssumed]).toEqual([1, 4, false]);
    // An explicit empty key switches Qwen off even when the intake env file has one.
    expect(loadConfig({ CREW_INTAKE_ENV: intake, DASHSCOPE_API_KEY: "" }).qwenApiKey).toBeNull();
  });

  it("triage without Claude: Qwen answers first through DashScope's OpenAI-compatible endpoint, Meta is not called", async () => {
    const qwen = mockQwen();
    const meta = mockMeta("prose");
    const { crew, model } = crewWith(qwenConfig(), { metaProvider: meta.provider, qwenFetch: qwen });
    const r = await crew.triage(TRIAGE_INPUT);
    expect(meta.calls).toEqual([]);
    expect(qwen.calls).toHaveLength(1);
    expect(qwen.calls[0]).toMatchObject({ url: "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions", authorization: `Bearer ${QWEN_KEY}`, role: "triage" });
    expect(qwen.calls[0].body.model).toBe("qwen-plus");
    expect(r.use).toMatchObject({ model: "Qwen qwen-plus", note: null, claudeCostUsd: 0 });
    expect(r.use?.qwenCostUsd).toBeCloseTo(QWEN_USD, 8);
    expect(model.spentUsd()).toBeCloseTo(r.costUsd, 8);
    expect(r.value.kind).toBe("bug");
    expect(r.fallback).toBe(false);
  });

  it("triage: Claude fails → Qwen answers, priced in the budget next to Claude's reservation", async () => {
    const qwen = mockQwen();
    const meta = mockMeta("fail");
    const { crew, model } = crewWith(qwenConfig(), { claudeCreate: failingClaude, metaProvider: meta.provider, qwenFetch: qwen });
    const r = await crew.triage(TRIAGE_INPUT);
    expect(meta.calls).toEqual([]);
    expect(qwen.calls.map((c) => c.role)).toEqual(["triage"]);
    expect(r.use?.model).toBe("Qwen qwen-plus");
    expect(r.use?.note).toMatch(/^Claude claude-sonnet-5-5 failed: Error: 529 overloaded$/);
    // Claude's failed call keeps its reservation (it may have been billed); Qwen's is settled at its usage.
    expect(r.use?.claudeCostUsd).toBeGreaterThan(0);
    expect(r.use?.qwenCostUsd).toBeCloseTo(QWEN_USD, 8);
    expect(r.costUsd).toBeCloseTo((r.use?.claudeCostUsd ?? 0) + QWEN_USD, 8);
    expect(model.spentUsd()).toBeCloseTo(r.costUsd, 8);
  });

  it("triage: Qwen fails → Meta answers", async () => {
    const qwen = mockQwen({ status: 400 });
    const { crew } = crewWith(qwenConfig(), { qwenFetch: qwen });
    const r = await crew.triage(TRIAGE_INPUT);
    expect(qwen.calls).toHaveLength(1);
    expect(r.use?.model).toBe("fake model");
    expect(r.use?.note).toMatch(/^Qwen qwen-plus failed: /);
    expect(r.use?.note).not.toContain(QWEN_KEY);
    expect(r.fallback).toBe(false);
  });

  it("dispatcher: Claude answers prose twice (first answer and its retry) → Qwen writes the brief", async () => {
    const qwen = mockQwen();
    const claude = vi.fn(proseClaude);
    const { crew } = crewWith(qwenConfig(), { claudeCreate: claude, qwenFetch: qwen });
    const r = await crew.dispatch({ hz: "HZ-0101", kind: "bug", projectId: "edu-dashboard", folder: "demo-app", request: { text: "成绩页面显示错误", sender: "王老师" }, branch: "heinzel/hz-0101" });
    expect(claude).toHaveBeenCalledTimes(2);
    expect(qwen.calls.map((c) => c.role)).toEqual(["dispatcher"]);
    expect(qwen.calls[0].body.max_tokens ?? qwen.calls[0].body.max_completion_tokens).toBe(2500);
    expect(r.use?.model).toBe("Qwen qwen-plus");
    expect(r.use?.note).toMatch(/^Claude claude-sonnet-5-5 gave no valid answer after one retry \(the answer is not valid JSON/);
    expect(r.use?.retried).toHaveLength(1);
    expect(r.fallback).toBe(false);
    expect(r.value.brief).toContain("云溪学情雷达 / Yunxi Learning Radar");
  });

  it("checker: Claude fails → Qwen gives the verdict", async () => {
    const qwen = mockQwen();
    const { crew } = crewWith(qwenConfig(), { claudeCreate: failingClaude, metaProvider: mockMeta("fail").provider, qwenFetch: qwen });
    const r = await crew.verdict({ hz: "HZ-0101", brief: "Fix the grade page.", check: CHECK });
    expect(qwen.calls.map((c) => c.role)).toEqual(["checker"]);
    expect(r.use?.model).toBe("Qwen qwen-plus");
    expect(r.value.pass).toBe(true);
    expect(r.fallback).toBe(false);
  });

  it("analyst: Claude fails → Qwen writes the brief with the analyst's output allowance, Meta is not called", async () => {
    const qwen = mockQwen();
    const meta = mockMeta("fail");
    const { crew, model } = crewWith(qwenConfig(), { claudeCreate: failingClaude, metaProvider: meta.provider, qwenFetch: qwen });
    const r = await crew.analyze({ requests: [{ hz: "HZ-0101", text: "成绩不对" }], themes: [] });
    expect(meta.calls).toEqual([]);
    expect(qwen.calls.map((c) => c.role)).toEqual(["analyst"]);
    expect(qwen.calls[0].body.max_tokens ?? qwen.calls[0].body.max_completion_tokens).toBe(8000);
    expect(r.use.model).toBe("Qwen qwen-plus");
    expect(r.use.note).toBe("Claude claude-sonnet-5-5 failed: Error: 529 overloaded");
    expect(r.use.claudeCostUsd).toBeGreaterThan(0);
    expect(r.use.qwenCostUsd).toBeCloseTo(QWEN_USD, 8);
    expect(r.fallback).toBe(false);
    expect(model.spentUsd()).toBeCloseTo(r.costUsd, 8);
  });

  it("analyst: Claude fails, Qwen fails → Meta writes the brief", async () => {
    const qwen = mockQwen({ status: 400 });
    const { crew } = crewWith(qwenConfig(), { claudeCreate: failingClaude, qwenFetch: qwen });
    const r = await crew.analyze({ requests: [] });
    expect(qwen.calls.map((c) => c.role)).toEqual(["analyst"]);
    expect(r.use.model).toBe("fake model");
    expect(r.use.note).toMatch(/^Claude claude-sonnet-5-5 failed: Error: 529 overloaded; Qwen qwen-plus failed: /);
  });

  it("reporter: Claude answers prose → Qwen writes the top with the reporter's allowance", async () => {
    const qwen = mockQwen();
    const { crew } = crewWith(qwenConfig(), { claudeCreate: proseClaude, metaProvider: mockMeta("prose").provider, qwenFetch: qwen });
    const r = await crew.report({ summary: { done: 2 }, details: [] });
    expect(qwen.calls.map((c) => c.role)).toEqual(["reporter"]);
    expect(qwen.calls[0].body.max_tokens ?? qwen.calls[0].body.max_completion_tokens).toBe(3000);
    expect(r.use.note).toBe("Claude claude-sonnet-5-5 gave no usable JSON answer");
    expect(r.value?.headline.en).toMatch(/released 2/);
  });

  it("every hop fails: the last error propagates, with what the chain cost", async () => {
    const qwen = mockQwen({ status: 400 });
    const { crew, model } = crewWith(qwenConfig(), { claudeCreate: failingClaude, metaProvider: mockMeta("fail").provider, qwenFetch: qwen });
    const error = (await crew.report({ summary: {}, details: [] }).catch((e: unknown) => e)) as { costUsd?: number };
    expect(error).toBeInstanceOf(Error);
    expect(qwen.calls).toHaveLength(1);
    expect(error.costUsd).toBeCloseTo(model.spentUsd(), 8);
  });

  it("Claude and Qwen off: a failing Meta call propagates as before", async () => {
    const { crew } = crewWith(testConfig(), { metaProvider: mockMeta("fail").provider });
    expect(crew.hops("triage").map((h) => h.agentId)).toEqual(["triage-meta"]);
    await expect(crew.triage(TRIAGE_INPUT)).rejects.toThrow(/503 Meta is down/);
  });

  it("the chains: Claude → Qwen → Meta for every agent", () => {
    const { crew } = crewWith(qwenConfig(), { claudeCreate: proseClaude, qwenFetch: mockQwen() });
    for (const role of ["triage", "dispatcher", "checker", "analyst", "reporter"] as const) {
      expect(crew.hops(role).map((h) => h.label)).toEqual(["Claude claude-sonnet-5-5", "Qwen qwen-plus", "fake model"]);
      expect(crew.hops(role).map((h) => h.agentId)).toEqual([role, `${role}-qwen`, `${role}-meta`]);
    }
  });

  it("budget: Qwen prices come from the env (CREW_QWEN_PRICE_*)", async () => {
    const { crew } = crewWith(qwenConfig({ qwenPriceInputPerM: 2, qwenPriceOutputPerM: 6 }), { metaProvider: mockMeta("fail").provider, qwenFetch: mockQwen() });
    const r = await crew.triage(TRIAGE_INPUT);
    expect(r.use?.qwenCostUsd).toBeCloseTo((1000 * 2 + 200 * 6) / 1e6, 8);
  });

  it("scrubs DashScope keys and bearer tokens from error texts", () => {
    expect(scrubError(new Error(`401 Incorrect API key provided: ${QWEN_KEY}`))).toBe("Error: 401 Incorrect API key provided: sk-…");
    expect(scrubError(new Error("sent Authorization: Bearer abc.def-123 to the server"))).toBe("Error: sent Authorization: Bearer … to the server");
  });

  it("a whole night with Claude down: Qwen answers every call, the log says so and the report counts it", async () => {
    const qwen = mockQwen();
    const config = qwenConfig();
    const { night, state, log } = openNight(config, { claudeCreate: failingClaude, metaProvider: mockMeta("fail").provider, qwenFetch: qwen });
    await night.start(1);
    const report = await night.loop({ once: true });
    const roles = new Set(qwen.calls.map((c) => c.role));
    for (const role of ["triage", "dispatcher", "checker", "analyst", "reporter"]) expect(roles.has(role)).toBe(true);
    expect(log.lines.some((l) => l.includes("models: Claude claude-sonnet-5-5 → Qwen qwen-plus → Meta muse-ember-1.0 → rules"))).toBe(true);
    expect(log.lines.some((l) => l.includes("by Qwen qwen-plus (fallback: Claude claude-sonnet-5-5 failed"))).toBe(true);
    expect(report.summary.models?.analyst.model).toBe("Qwen qwen-plus");
    expect(report.summary.models?.reporter.model).toBe("Qwen qwen-plus");
    expect(report.summary.qwenCostUsd).toBeCloseTo(qwen.calls.length * QWEN_USD, 4);
    const steps = await state.listSteps();
    expect(steps.reduce((n, s) => n + s.costUsd, 0)).toBeCloseTo(report.summary.costUsd, 4);
    expect(JSON.stringify(steps)).not.toContain(QWEN_KEY);
    const md = readFileSync(join(config.logsDir, `${report.night}-report.md`), "utf8");
    expect(md).toContain(`Qwen $${(report.summary.qwenCostUsd ?? 0).toFixed(4)}`);
    expect(md).toContain("改用 / used Qwen qwen-plus");
  });
});
