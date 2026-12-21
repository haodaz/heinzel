import { OmegaSpendBudgetExceededError } from "@future-agi/omega-core";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { Crew } from "../src/agents.ts";
import type { ClaudeCreate, ClaudeCreateParams, ClaudeMessage } from "../src/claude.ts";
import { scrubError } from "../src/claude.ts";
import { loadConfig } from "../src/config.ts";
import { fakeAnswer } from "../src/fakeBrain.ts";
import { dataOf, createCrewModel } from "../src/model.ts";
import { FakeTools } from "../src/tools.ts";
import { openNight, testConfig } from "./helpers.ts";

const USAGE = { input_tokens: 2000, output_tokens: 500 };
/** USD of USAGE at the default (assumed) Claude prices: $3 in, $15 out per million. */
const USAGE_USD = (2000 * 3 + 500 * 15) / 1e6;

const reply = (json: unknown, usage = USAGE): ClaudeMessage => ({ content: [{ type: "text", text: JSON.stringify(json) }], stop_reason: "end_turn", usage });

/** A mock Claude that answers like the real agents would, from the DATA in the prompt (the rules for triage, dispatcher, checker). */
function mockClaude(): ClaudeCreate & { calls: ClaudeCreateParams[] } {
  const calls: ClaudeCreateParams[] = [];
  const create = vi.fn(async (params: ClaudeCreateParams) => {
    calls.push(params);
    const data = dataOf({ messages: params.messages } as never) as { requests?: { hz: string }[]; details?: { hz: string }[] };
    const roles = [
      ["triage elf", "triage"],
      ["dispatcher of Heinzel", "dispatcher"],
      ["checker of Heinzel", "checker"],
    ] as const;
    const short = roles.find(([marker]) => params.system?.includes(marker));
    if (short) return reply(fakeAnswer(short[1], data as Record<string, unknown>).json);
    if (params.system?.includes("analyst of Heinzel")) {
      const hzs = (data.requests ?? []).map((r) => r.hz);
      return reply({
        needs: [
          { need: "成绩数据要准 / Grades must be right", requests: hzs.slice(0, 3), summary: "老师不信任数字 / Teachers stop trusting numbers" },
          { need: "编造的需求 / Invented need", requests: ["HZ-9999"] },
        ],
        newSinceLastNight: ["第一份简报 / First brief"],
        conflicts: [],
        signals: ["3 人提到成绩 / 3 people mention grades"],
        insights: ["数据错误比缺功能更伤 / Wrong data hurts more than missing features"],
        recommendations: [{ rank: 1, title: "先修成绩 / Fix grades first", why: "…", evidence: [`${hzs[0]} …`], effort: "S", risk: "回归 / regressions" }],
      });
    }
    return reply({
      headline: { zh: "今晚修好了成绩。还有两件等你。", en: "Grades are fixed tonight. Two things wait for you." },
      forYou: [
        { hz: data.details?.[0]?.hz ?? "HZ-0101", zh: "看一下预览", en: "Look at the preview" },
        { hz: "HZ-9999", zh: "不存在的", en: "does not exist" },
      ],
    });
  });
  return Object.assign(create, { calls });
}

describe("Claude analyst and reporter", () => {
  it("reads ANTHROPIC_API_KEY and the models from the env, with Sonnet as the default", () => {
    const c = loadConfig({ CREW_INTAKE_ENV: "/nonexistent", ANTHROPIC_API_KEY: "k", CREW_REPORTER_MODEL: "claude-haiku-5-5" });
    expect(c.anthropicApiKey).toBe("k");
    expect(c.analystModel).toBe("claude-sonnet-5-5");
    expect(c.reporterModel).toBe("claude-haiku-5-5");
    expect(c.claudePricesAssumed).toBe(true);
    expect(loadConfig({ CREW_INTAKE_ENV: "/nonexistent", CREW_CLAUDE_PRICE_INPUT_PER_M: "1", CREW_CLAUDE_PRICE_OUTPUT_PER_M: "5" }).claudePricesAssumed).toBe(false);
  });

  it("Claude ok: the analyst answers on Claude, priced in the night's budget", async () => {
    const claude = mockClaude();
    const model = createCrewModel(testConfig(), { fake: true, claudeCreate: claude });
    const crew = new Crew(model, new FakeTools());
    const r = await crew.analyze({ requests: [{ hz: "HZ-0101" }], themes: [] });
    expect(claude.calls).toHaveLength(1);
    expect(claude.calls[0]).toMatchObject({ model: "claude-sonnet-5-5", max_tokens: 8000 });
    expect(claude.calls[0].messages[0].role).toBe("user");
    expect(r.use).toMatchObject({ model: "Claude claude-sonnet-5-5", note: null });
    expect(r.use.claudeCostUsd).toBeCloseTo(USAGE_USD, 8);
    expect(r.costUsd).toBeCloseTo(USAGE_USD, 8);
    expect(model.spentUsd()).toBeCloseTo(USAGE_USD, 8);
    expect(r.fallback).toBe(false);
    expect(Array.isArray(r.value.needs)).toBe(true);
  });

  it("Claude fails: the analyst falls back to Meta and says why, without the key", async () => {
    const failing: ClaudeCreate = vi.fn(async () => {
      throw new Error("401 invalid x-api-key sk-ant-api03-SECRETSECRET");
    });
    const model = createCrewModel(testConfig(), { fake: true, claudeCreate: failing });
    const crew = new Crew(model, new FakeTools());
    const r = await crew.analyze({ themes: [{ theme: "t", count: 2, askedBy: ["a", "b"], quotes: ["q"] }] });
    expect(failing).toHaveBeenCalled();
    expect(r.use.model).toBe("fake model");
    expect(r.use.note).toMatch(/Claude claude-sonnet-5-5 failed: Error: 401 invalid x-api-key/);
    expect(r.use.note).not.toContain("SECRET");
    // The hard budget cannot know whether a failed call was billed: it keeps its reservation (counted, never overspent).
    expect(r.use.claudeCostUsd).toBeGreaterThan(0);
    expect(model.spentUsd()).toBeCloseTo(r.costUsd, 8);
    expect(r.value.recommendations).toBeDefined();
    expect(scrubError(new Error("key sk-ant-abc_DEF-123 bad"))).toBe("Error: key sk-ant-… bad");
  });

  it("Claude answers without usable JSON: Meta writes it, Claude's tokens still count", async () => {
    const prose: ClaudeCreate = async () => ({ content: [{ type: "text", text: "Sorry, here is prose." }], usage: USAGE });
    const model = createCrewModel(testConfig(), { fake: true, claudeCreate: prose });
    const r = await new Crew(model, new FakeTools()).report({ summary: { done: 1 }, details: [] });
    expect(r.use.note).toMatch(/no usable JSON/);
    expect(r.use.claudeCostUsd).toBeCloseTo(USAGE_USD, 8);
    expect(r.costUsd).toBeGreaterThan(USAGE_USD);
    expect(r.value?.headline.en).toMatch(/released 1/);
  });

  it("budget: a Claude call that would cross the budget is refused before it is sent", async () => {
    const claude = mockClaude();
    // 8000 output tokens at $15/M reserve $0.12: more than is left.
    const model = createCrewModel(testConfig({ budgetUsd: 0.1 }), { fake: true, spentSoFarUsd: 0.0995, claudeCreate: claude });
    const crew = new Crew(model, new FakeTools());
    await expect(crew.analyze({ requests: [] })).rejects.toBeInstanceOf(OmegaSpendBudgetExceededError);
    expect(claude.calls).toHaveLength(0);
    expect(model.spentUsd()).toBeCloseTo(0.0995, 8);
  });

  it("budget: Claude prices come from the env (CREW_CLAUDE_PRICE_*)", async () => {
    const model = createCrewModel(testConfig({ claudePriceInputPerM: 1, claudePriceOutputPerM: 2 }), { fake: true, claudeCreate: mockClaude() });
    const r = await new Crew(model, new FakeTools()).analyze({ requests: [] });
    expect(r.use.claudeCostUsd).toBeCloseTo((2000 * 1 + 500 * 2) / 1e6, 8);
  });

  it("a whole night with Claude: needs lead the brief, Claude cost is in the summary and in the step rows", async () => {
    const claude = mockClaude();
    const config = testConfig();
    const { night, state, log } = openNight(config, { claudeCreate: claude });
    await night.start(1);
    const report = await night.loop({ once: true });
    // Every agent writes with Claude now: triage, dispatcher and checker per request, analyst and reporter once.
    const roleOf = (c: ClaudeCreateParams) => ["triage elf", "dispatcher of", "checker of", "analyst of", "reporter of"].find((m) => c.system?.includes(m));
    expect(new Set(claude.calls.map(roleOf))).toEqual(new Set(["triage elf", "dispatcher of", "checker of", "analyst of", "reporter of"]));
    expect(claude.calls.filter((c) => roleOf(c) === "analyst of")).toHaveLength(1);
    expect(claude.calls.filter((c) => roleOf(c) === "triage elf")).toHaveLength(11);
    expect(report.summary.models?.analyst).toMatchObject({ model: "Claude claude-sonnet-5-5", note: null });
    expect(report.summary.models?.reporter).toMatchObject({ model: "Claude claude-sonnet-5-5", note: null });
    // All of the night's model spend is Claude's here, and every call is in the budget.
    expect(report.summary.claudeCostUsd).toBeCloseTo(claude.calls.length * USAGE_USD, 6);
    expect(report.summary.costUsd).toBeCloseTo(claude.calls.length * USAGE_USD, 6);
    const steps = await state.listSteps();
    expect(steps.reduce((n, s) => n + s.costUsd, 0)).toBeCloseTo(report.summary.costUsd, 4);
    expect(steps.filter((s) => s.step === "triage").every((s) => (s.output as { use: { model: string } }).use.model === "Claude claude-sonnet-5-5")).toBe(true);

    // Needs from the analyst, checked against the data: the invented HZ-9999 is dropped, every request counted once.
    expect(report.insight.grouping).toBe("needs");
    expect(report.insight.themes[0]).toMatchObject({ theme: "成绩数据要准 / Grades must be right", count: 3 });
    expect(report.insight.themes.some((t) => t.theme.includes("Invented"))).toBe(false);
    expect(report.insight.themes.reduce((n, t) => n + t.count, 0)).toBe(11);
    expect(report.insight.newSinceLastNight).toMatchObject({ since: null, notes: ["第一份简报 / First brief"] });
    expect(report.insight.recommendations[0]).toMatchObject({ rank: 1, effort: "S", risk: "回归 / regressions" });

    expect(report.headline.en).toBe("Grades are fixed tonight. Two things wait for you.");
    expect(report.summary.forYou?.map((f) => f.hz)).toEqual([report.details[0].hz, null]);

    const md = readFileSync(join(config.logsDir, `${report.night}-report.md`), "utf8");
    expect(md.indexOf("需求 / Underlying needs")).toBeLessThan(md.indexOf("工作总结 / Work summary"));
    expect(md).toContain("今早请你 / For you this morning");
    expect(md).toContain("Claude API $");
    expect(md).toContain("按假设单价估算");
    expect(log.lines.some((l) => l.includes("models: Claude claude-sonnet-5-5 → fake model → rules"))).toBe(true);
    expect(JSON.stringify(steps)).not.toContain("sk-ant");
  });

  it("a whole night where Claude fails: Meta writes the brief and the report, and both say so", async () => {
    const failing: ClaudeCreate = async () => {
      throw new Error("529 overloaded");
    };
    const config = testConfig();
    const { night, log } = openNight(config, { claudeCreate: failing });
    await night.start(1);
    const report = await night.loop({ once: true });
    expect(report.summary.models?.analyst.model).toBe("fake model");
    expect(report.summary.models?.analyst.note).toMatch(/failed: Error: 529 overloaded/);
    expect(report.summary.models?.reporter.note).toMatch(/failed/);
    expect(report.summary.claudeCostUsd).toBeGreaterThan(0);
    expect(report.summary.claudeCostUsd).toBeLessThan(report.summary.costUsd);
    const md = readFileSync(join(config.logsDir, `${report.night}-report.md`), "utf8");
    expect(md).toMatch(/⚠️ 洞察简报 \/ insight brief: Claude claude-sonnet-5-5 failed: Error: 529 overloaded; 改用 \/ used fake model/);
    expect(log.lines.some((l) => l.includes("analyst") && l.includes("⚠ Claude claude-sonnet-5-5 failed"))).toBe(true);
  });

  it("the second night's analyst gets the previous brief and marks what is new", async () => {
    const claude = mockClaude();
    const config = testConfig();
    // Two nights a day apart, both after the sample requests came in (2026-12-21 morning UTC).
    vi.useFakeTimers({ toFake: ["Date"] });
    let report;
    try {
      vi.setSystemTime(new Date("2026-12-21T14:00:00Z"));
      const first = openNight(config, { claudeCreate: claude });
      await first.night.start(1);
      await first.night.loop({ once: true });
      vi.setSystemTime(new Date("2026-12-22T14:00:00Z"));
      const second = openNight(config, { claudeCreate: claude });
      await second.night.start(1);
      report = await second.night.loop({ once: true });
    } finally {
      vi.useRealTimers();
    }
    const analystCall = claude.calls.filter((c) => c.system?.includes("analyst of Heinzel")).at(-1) as ClaudeCreateParams;
    const data = dataOf({ messages: analystCall.messages } as never) as { since: string | null; previousBrief: { needs: { need: string }[] } | null; requests: { new: boolean }[] };
    expect(data.since).toBeTruthy();
    expect(data.previousBrief?.needs[0].need).toBe("成绩数据要准 / Grades must be right");
    expect(data.requests.every((r) => r.new === false)).toBe(true);
    expect(report.insight.newSinceLastNight?.requests).toEqual([]);
  });
});
