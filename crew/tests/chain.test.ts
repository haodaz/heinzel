import type { ModelProvider, ModelRequest } from "@future-agi/omega-core";
import { functionModel } from "@future-agi/omega-core/testing";
import { describe, expect, it, vi } from "vitest";
import { Crew } from "../src/agents.ts";
import type { ClaudeCreate, ClaudeCreateParams } from "../src/claude.ts";
import { classifyText } from "../src/fakeBrain.ts";
import { createCrewModel, dataOf } from "../src/model.ts";
import { productRef, projectName } from "../src/projects.ts";
import { FakeTools } from "../src/tools.ts";
import type { CrewRequest } from "../src/types.ts";
import { parseStrictJson, validateBrief, validateTriage } from "../src/validate.ts";
import { openNight, testConfig } from "./helpers.ts";

const QWEN_KEY = "sk-0123456789abcdef0123456789abcdef";
const USAGE = { input_tokens: 2000, output_tokens: 500 };
/** USD of one Claude answer at the default (assumed) prices: $3 in, $15 out per million. */
const CLAUDE_USD = (2000 * 3 + 500 * 15) / 1e6;
/** USD of one Qwen answer (1000 in, 200 out) at the default (assumed) prices: $0.4 in, $1.2 out per million. */
const QWEN_USD = (1000 * 0.4 + 200 * 1.2) / 1e6;

type Script = (string | Error)[];

/** A mock Claude that answers the scripted texts in order (an Error is thrown), and keeps every request. */
function scriptedClaude(script: Script): ClaudeCreate & { calls: ClaudeCreateParams[] } {
  const calls: ClaudeCreateParams[] = [];
  const create = vi.fn(async (params: ClaudeCreateParams) => {
    calls.push(params);
    const next = script[Math.min(calls.length - 1, script.length - 1)];
    if (next instanceof Error) throw next;
    return { content: [{ type: "text", text: next }], stop_reason: "end_turn", usage: USAGE };
  });
  return Object.assign(create, { calls });
}

/** A mock DashScope (OpenAI-compatible chat completions) answering the scripted texts in order. */
function scriptedQwen(script: Script): typeof fetch & { calls: { messages: { role: string; content: string }[] }[] } {
  const calls: { messages: { role: string; content: string }[] }[] = [];
  const fn = vi.fn(async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { model: string; stream?: boolean; messages: { role: string; content: string }[] };
    calls.push({ messages: body.messages });
    const next = script[Math.min(calls.length - 1, script.length - 1)];
    if (next instanceof Error) return new Response(JSON.stringify({ error: { message: next.message } }), { status: 400, headers: { "content-type": "application/json" } });
    const usage = { prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200 };
    if (body.stream) {
      const chunk = (choices: unknown[], extra: Record<string, unknown> = {}) =>
        `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: body.model, choices, ...extra })}\n\n`;
      const sse =
        chunk([{ index: 0, delta: { role: "assistant", content: next }, finish_reason: null }]) +
        chunk([{ index: 0, delta: {}, finish_reason: "stop" }]) +
        chunk([], { usage }) +
        "data: [DONE]\n\n";
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return new Response(
      JSON.stringify({ id: "c", object: "chat.completion", created: 1, model: body.model, choices: [{ index: 0, message: { role: "assistant", content: next }, finish_reason: "stop" }], usage }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  return Object.assign(fn as unknown as typeof fetch, { calls });
}

/** A mock Meta answering the scripted texts in order. */
function scriptedMeta(script: Script): { provider: ModelProvider; calls: string[] } {
  const calls: string[] = [];
  const provider = functionModel({
    id: "mock-meta",
    honorsMaxOutputTokens: true,
    hardBudget: { estimateInputTokens: (request: ModelRequest) => Math.ceil(JSON.stringify(request.messages).length / 3) + 50 },
    respond: async (request: ModelRequest) => {
      calls.push(request.agent.id ?? "");
      const next = script[Math.min(calls.length - 1, script.length - 1)];
      if (next instanceof Error) throw next;
      return { content: next, usage: { inputTokens: 100, outputTokens: 10 } };
    },
  });
  return { provider, calls };
}

const PROJECTS = ["edu-dashboard", "notice", "afterschool", "heinzel", "other"];
const FRIDAY = "星期筛选里没有周五";
const triageInput = (text = FRIDAY) => ({ hz: "HZ-0002", request: { text, language: "zh", sender: "陈老师" }, text, suggestedProject: "afterschool", projects: PROJECTS });
const triageJson = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ kind: "bug", projectId: "afterschool", small: true, copy: false, reason: "云溪课后伙伴的星期筛选少了周五，这是功能缺失的 bug。", question: null, ...over });

const GOOD_BRIEF = {
  title: "Add Friday to the weekday filter on the course list",
  problem: "The weekday filter on /courses offers Monday to Thursday only, so parents cannot find Friday courses.",
  where: "demo-afterschool/app/courses (the weekday filter component and the list of weekdays it renders).",
  expected: "The filter lists Monday to Friday; choosing Friday shows only the Friday slots.",
  acceptanceTest: "In demo-afterschool/tests, render the course list, pick Friday in the weekday filter and assert that only Friday slots are listed.",
  doNotTouch: "The seeded data and the other filters.",
  doneWhen: ["Friday is in the filter and works", "lint, typecheck and tests pass"],
};
const dispatchInput = { hz: "HZ-0002", kind: "bug" as const, projectId: "afterschool", folder: "demo-afterschool", request: { text: `页面: https://afterschool.aiyeban.com/courses\n${FRIDAY}`, sender: "陈老师" }, branch: "heinzel/HZ-0002-bug" };

const crewWith = (options: { claude?: ClaudeCreate; qwen?: typeof fetch; meta?: ModelProvider }) => {
  const model = createCrewModel(testConfig({ qwenApiKey: QWEN_KEY }), {
    fake: true,
    ...(options.claude ? { claudeCreate: options.claude } : {}),
    ...(options.qwen ? { qwenFetch: options.qwen } : {}),
    ...(options.meta ? { metaProvider: options.meta } : {}),
  });
  return { model, crew: new Crew(model, new FakeTools()) };
};

const lastUserText = (params: ClaudeCreateParams) => params.messages.filter((m) => m.role === "user").at(-1)?.content ?? "";

describe("every agent tries Claude, then Qwen, then Meta, then the rules", () => {
  it("Claude answers: Qwen and Meta are not called; the triage model is per agent", async () => {
    const claude = scriptedClaude([triageJson()]);
    const qwen = scriptedQwen([triageJson()]);
    const meta = scriptedMeta([triageJson()]);
    const model = createCrewModel(testConfig({ qwenApiKey: QWEN_KEY, triageModel: "claude-haiku-5-5" }), { fake: true, claudeCreate: claude, qwenFetch: qwen, metaProvider: meta.provider });
    const r = await new Crew(model, new FakeTools()).triage(triageInput());
    expect(claude.calls.map((c) => c.model)).toEqual(["claude-haiku-5-5"]);
    expect(claude.calls[0].max_tokens).toBe(1500);
    expect(qwen.calls).toHaveLength(0);
    expect(meta.calls).toHaveLength(0);
    expect(r.use).toMatchObject({ model: "Claude claude-haiku-5-5", note: null, qwenCostUsd: 0 });
    expect(r.use?.claudeCostUsd).toBeCloseTo(CLAUDE_USD, 8);
    expect(r.value).toMatchObject({ kind: "bug", projectId: "afterschool", small: true });
    // The products go to the model by their current names.
    const data = dataOf({ messages: claude.calls[0].messages } as never) as { products: { id: string; zh: string }[] };
    expect(data.products.find((p) => p.id === "afterschool")?.zh).toBe("云溪课后伙伴");
  });

  it("Claude fails → Qwen; Qwen fails → Meta; each hop's cost is counted for its provider", async () => {
    const claude = scriptedClaude([new Error("529 overloaded")]);
    const qwen = scriptedQwen([new Error("InternalError")]);
    const meta = scriptedMeta([triageJson()]);
    const { crew, model } = crewWith({ claude, qwen: qwen, meta: meta.provider });
    const r = await crew.triage(triageInput());
    expect([claude.calls.length, qwen.calls.length, meta.calls]).toEqual([1, 1, ["triage-meta"]]);
    expect(r.use?.model).toBe("Meta muse-ember-1.0");
    expect(r.use?.note).toMatch(/^Claude claude-sonnet-5-5 failed: Error: 529 overloaded; Qwen qwen-plus failed: /);
    expect(r.use?.claudeCostUsd).toBeGreaterThan(0);
    expect(r.use?.qwenCostUsd).toBeGreaterThan(0);
    expect(r.costUsd).toBeGreaterThan((r.use?.claudeCostUsd ?? 0) + (r.use?.qwenCostUsd ?? 0));
    expect(model.spentUsd()).toBeCloseTo(r.costUsd, 8);
  });
});

describe("strict triage: schema validation and one retry with the errors", () => {
  it("parses strictly: one object, a json fence is fine, prose around it is not", () => {
    expect(parseStrictJson('{"a":1}')).toEqual({ json: { a: 1 }, error: null });
    expect(parseStrictJson('```json\n{"a":1}\n```')).toEqual({ json: { a: 1 }, error: null });
    expect(parseStrictJson('Sure! {"a":1}').error).toMatch(/prose around the JSON object/);
    expect(parseStrictJson("[1]").error).toMatch(/not an object/);
    expect(parseStrictJson("{kind: bug}").error).toMatch(/not valid JSON/);
    expect(parseStrictJson("").error).toMatch(/empty/);
  });

  it("validates every key of the triage answer", () => {
    expect(validateTriage(JSON.parse(triageJson()) as Record<string, unknown>, PROJECTS, FRIDAY, true)).toEqual([]);
    const errors = validateTriage({ kind: "feature", projectId: "x", small: "yes", reason: "" }, PROJECTS, "x", true);
    expect(errors.join("\n")).toMatch(/"kind" must be one of bug, iteration/);
    expect(errors.join("\n")).toMatch(/"projectId" must be one of/);
    expect(errors.join("\n")).toMatch(/"small" must be true or false/);
    expect(errors.join("\n")).toMatch(/"copy" must be true or false/);
    expect(errors.join("\n")).toMatch(/"reason"/);
    expect(validateTriage({ ...JSON.parse(triageJson()), kind: "vague", question: null }, PROJECTS, "x", true)).toEqual(['"question" is required for vague']);
  });

  it("an invalid answer is sent back once with the validation errors; the retry's valid answer is used, both calls in the budget", async () => {
    const claude = scriptedClaude([`Here you go: ${triageJson({ small: undefined })}`, triageJson()]);
    const qwen = scriptedQwen([triageJson()]);
    const { crew, model } = crewWith({ claude, qwen });
    const r = await crew.triage(triageInput());
    expect(claude.calls).toHaveLength(2);
    expect(qwen.calls).toHaveLength(0);
    const retry = lastUserText(claude.calls[1]);
    expect(retry).toContain("Your previous answer was rejected");
    expect(retry).toContain("there is prose around the JSON object");
    expect(retry).toContain("It began: Here you go:");
    // The DATA stays last, where the agent reads it.
    expect((dataOf({ messages: claude.calls[1].messages } as never) as { hz: string }).hz).toBe("HZ-0002");
    expect(r.use).toMatchObject({ model: "Claude claude-sonnet-5-5", note: null });
    expect(r.use?.retried).toEqual([expect.stringMatching(/^Claude claude-sonnet-5-5: there is prose around the JSON object/)]);
    expect(r.fallback).toBe(false);
    expect(r.use?.claudeCostUsd).toBeCloseTo(2 * CLAUDE_USD, 8);
    expect(model.spentUsd()).toBeCloseTo(2 * CLAUDE_USD, 8);
  });

  it("schema errors (not only bad JSON) are retried, listed one per line", async () => {
    const claude = scriptedClaude([triageJson({ kind: "feature", copy: "no" }), triageJson()]);
    const { crew } = crewWith({ claude, qwen: scriptedQwen([triageJson()]) });
    const r = await crew.triage(triageInput());
    const retry = lastUserText(claude.calls[1]);
    expect(retry).toMatch(/- "kind" must be one of bug, iteration, taste, vague, question, message/);
    expect(retry).toMatch(/- "copy" must be true or false/);
    expect(r.value.kind).toBe("bug");
  });

  it("still invalid after the retry → the next model (Qwen) gets the task, and its own retry", async () => {
    const claude = scriptedClaude(["not json", "still not json"]);
    const qwen = scriptedQwen([triageJson({ projectId: "nowhere" }), triageJson()]);
    const meta = scriptedMeta([triageJson()]);
    const { crew } = crewWith({ claude, qwen, meta: meta.provider });
    const r = await crew.triage(triageInput());
    expect([claude.calls.length, qwen.calls.length, meta.calls.length]).toEqual([2, 2, 0]);
    expect(qwen.calls[1].messages.at(-1)?.content).toMatch(/"projectId" must be one of/);
    expect(r.use?.model).toBe("Qwen qwen-plus");
    expect(r.use?.note).toMatch(/^Claude claude-sonnet-5-5 gave no valid answer after one retry \(the answer is not valid JSON/);
    expect(r.use?.retried).toHaveLength(2);
    expect(r.use?.qwenCostUsd).toBeCloseTo(2 * QWEN_USD, 8);
  });

  it("no model gives a valid answer → the rules decide, and the clear bug is still a bug", async () => {
    const claude = scriptedClaude(["no"]);
    const qwen = scriptedQwen(["{}"]);
    const meta = scriptedMeta(['{"kind":"iteration"}']);
    const { crew, model } = crewWith({ claude, qwen, meta: meta.provider });
    const r = await crew.triage(triageInput());
    expect([claude.calls.length, qwen.calls.length, meta.calls.length]).toEqual([2, 2, 2]);
    expect(r.fallback).toBe(true);
    expect(r.value).toMatchObject({ kind: "bug", projectId: "afterschool", small: true, reason: "rules: bug" });
    expect(r.use?.model).toBe("rules");
    expect(r.use?.note).toMatch(/Claude claude-sonnet-5-5 gave no valid answer.*Qwen qwen-plus gave no valid answer.*Meta muse-ember-1.0 gave no valid answer/);
    expect(r.costUsd).toBeCloseTo(model.spentUsd(), 8);
  });

  it("a missing option the product should have, called an iteration, is challenged once; the model's second word stands", async () => {
    const corrected = scriptedClaude([triageJson({ kind: "iteration" }), triageJson({ kind: "bug" })]);
    const first = await crewWith({ claude: corrected }).crew.triage(triageInput());
    expect(lastUserText(corrected.calls[1])).toMatch(/by our rules that is a bug, not an iteration/);
    expect(first.value.kind).toBe("bug");

    const insists = scriptedClaude([triageJson({ kind: "iteration" }), triageJson({ kind: "iteration", reason: "They ask for a new Saturday-style option." })]);
    const second = await crewWith({ claude: insists }).crew.triage(triageInput());
    expect(insists.calls).toHaveLength(2);
    expect(second.value.kind).toBe("iteration");
    expect(second.fallback).toBe(false);

    // A request that asks for something new is not challenged.
    const add = scriptedClaude([triageJson({ kind: "iteration" })]);
    await crewWith({ claude: add }).crew.triage(triageInput("课程列表能不能加一个按价格排序？"));
    expect(add.calls).toHaveLength(1);
  });

  it("the rules call a missing option a bug and a wish for something new an iteration", () => {
    expect(classifyText(FRIDAY)).toEqual({ kind: "bug", small: true });
    expect(classifyText("The weekday filter has no Friday").kind).toBe("bug");
    expect(classifyText("报名页面上少了提交按钮").kind).toBe("bug");
    expect(classifyText("课程列表能不能加一个按价格排序？").kind).toBe("iteration");
    expect(classifyText("希望列表里没有的课程也能搜索").kind).toBe("iteration");
  });
});

describe("the dispatcher writes a real brief", () => {
  it("validates the brief: no 'Fix HZ-…' title, every part present", () => {
    expect(validateBrief(GOOD_BRIEF)).toEqual([]);
    const errors = validateBrief({ title: "Fix HZ-0002", brief: "Fix it" }).join("\n");
    expect(errors).toMatch(/"title" must say what is wrong, not only "Fix HZ-…"/);
    for (const key of ["problem", "where", "expected", "acceptanceTest", "doneWhen"]) expect(errors).toContain(`"${key}"`);
  });

  it("a placeholder brief is sent back once; the brief has what is wrong, where, expected behaviour, the acceptance test and the product's current name", async () => {
    const claude = scriptedClaude([JSON.stringify({ title: "Fix HZ-0002", brief: "Fix HZ-0002", doneWhen: ["done"] }), JSON.stringify(GOOD_BRIEF)]);
    const { crew } = crewWith({ claude, qwen: scriptedQwen([JSON.stringify(GOOD_BRIEF)]) });
    const r = await crew.dispatch(dispatchInput);
    expect(claude.calls).toHaveLength(2);
    expect(claude.calls[0].max_tokens).toBe(2500);
    expect(lastUserText(claude.calls[1])).toMatch(/"acceptanceTest" must describe the automated test/);
    const data = dataOf({ messages: claude.calls[0].messages } as never) as { product: { zh: string; en: string; folder: string } };
    expect(data.product).toMatchObject({ zh: "云溪课后伙伴", en: "Yunxi After-school Buddy", folder: "demo-afterschool" });
    expect(r.fallback).toBe(false);
    expect(r.value.title).toBe(GOOD_BRIEF.title);
    expect(r.value.doneWhen).toEqual(GOOD_BRIEF.doneWhen);
    const brief = r.value.brief;
    expect(brief).toContain("Product: 云溪课后伙伴 / Yunxi After-school Buddy (afterschool). Work only in demo-afterschool/.");
    expect(brief).toContain(`> ${FRIDAY}`);
    expect(brief).not.toContain("页面:");
    for (const part of ["What is wrong: ", "Where: ", "Expected behaviour: ", "Acceptance test: ", "Do not touch: ", "Done when:"]) expect(brief).toContain(part);
    expect(brief).toContain(GOOD_BRIEF.acceptanceTest);
    // 好大壮's intent for the workshop and this product (read from the checkout), then the requester's words
    const intentAt = brief.indexOf("Owner's intent (follow it):");
    expect(intentAt).toBeGreaterThan(0);
    expect(brief.slice(intentAt)).toContain("### Heinzel 夜班工坊");
    expect(brief.slice(intentAt)).toContain("### 云溪课后伙伴 · Yunxi After-school Buddy");
    expect(brief.slice(intentAt)).not.toContain("Yunxi Parent Messenger");
    expect(brief.slice(brief.indexOf("Requester's words (陈老师, verbatim):"))).toContain(`> ${FRIDAY}`);
  });

  it("no model writes a valid brief → the rules write one from the request, still with every part", async () => {
    const meta = scriptedMeta(['{"title":"Fix HZ-0002"}']);
    const { crew } = crewWith({ claude: scriptedClaude(["Fix HZ-0002"]), qwen: scriptedQwen([new Error("down")]), meta: meta.provider });
    const r = await crew.dispatch(dispatchInput);
    expect(r.fallback).toBe(true);
    expect(r.use?.model).toBe("rules");
    expect(r.value.title).toBe(`${FRIDAY} (云溪课后伙伴)`);
    expect(r.value.brief).toContain("Where: The page https://afterschool.aiyeban.com/courses, in demo-afterschool/.");
    expect(r.value.brief).toMatch(/Acceptance test: Add a test in demo-afterschool\/ that reproduces the request \("星期筛选里没有周五"\)/);
    expect(r.value.brief).toContain("云溪课后伙伴 / Yunxi After-school Buddy");
  });
});

describe("the products by their current names", () => {
  it("names the products as they call themselves now, and still routes the old and new names", () => {
    expect(projectName("edu-dashboard", "zh")).toBe("云溪学情雷达");
    expect(projectName("notice", "zh")).toBe("云溪家校信使");
    expect(projectName("afterschool", "zh")).toBe("云溪课后伙伴");
    expect(projectName("afterschool", "en")).toBe("Yunxi After-school Buddy");
    expect(productRef("notice")).toMatchObject({ en: "Yunxi Parent Messenger", folder: "demo-notice", url: "https://notice.aiyeban.com" });
  });

  it("in the night: the Friday request is triaged as a bug, dispatched, and the brief names 云溪课后伙伴", async () => {
    const request: CrewRequest = {
      id: "00000000-0000-4000-8000-000000000002",
      requestNumber: 2,
      createdAt: "2026-12-21T09:00:00.000Z",
      sender: "陈老师",
      text: `页面: https://afterschool.aiyeban.com/courses\n${FRIDAY}`,
      language: "zh",
      status: "new",
      statusNote: null,
      projectId: "afterschool",
      attachments: [],
      messages: [],
    };
    const { night, state } = openNight(testConfig(), { seed: [request] });
    await night.start(1);
    await night.cycle();
    const steps = await state.listSteps();
    const triage = steps.find((s) => s.step === "triage")?.output as { route: string; triage: { kind: string } };
    expect(triage).toMatchObject({ route: "dispatch", triage: { kind: "bug" } });
    const brief = (steps.find((s) => s.step === "brief")?.output as { brief: { title: string; brief: string } }).brief;
    expect(brief.title).not.toMatch(/^Fix HZ-/);
    expect(brief.brief).toContain("云溪课后伙伴 / Yunxi After-school Buddy");
    expect(brief.brief).toContain("Acceptance test: ");
  });
});
