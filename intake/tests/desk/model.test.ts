// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { alternate, callModel, extractJson, providerChain } from "@/lib/desk/model.server";

// The official SDK is replaced: every client shares one mocked messages.create.
const sdk = vi.hoisted(() => ({ create: vi.fn(), options: [] as unknown[] }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: sdk.create };
    constructor(options: unknown) {
      sdk.options.push(options);
    }
  },
}));

const schema = z.object({ reply: z.string(), n: z.number() });
const rules = () => ({ reply: "rules", n: 0 });
const messages = [{ role: "user" as const, content: "secret request text" }];
const call = { task: "test", system: "be nice", messages, schema, rules };

function qwenFetch(content: unknown, status = 200) {
  return vi.fn(async () => Response.json({ choices: [{ message: { content } }] }, { status }));
}

beforeEach(() => {
  sdk.create.mockReset();
  sdk.options.length = 0;
});

describe("callModel: Claude → Qwen → rules", () => {
  it("uses Claude first with structured output, the desk model and the key from the environment", async () => {
    sdk.create.mockResolvedValue({ content: [{ type: "text", text: '{"reply":"hi","n":1}' }] });
    const result = await callModel(call, { env: { ANTHROPIC_API_KEY: "sk-ant-test" }, log: vi.fn() });
    expect(result).toEqual({ value: { reply: "hi", n: 1 }, provider: "claude", failures: [] });
    const params = sdk.create.mock.calls[0][0];
    expect(params.model).toBe("claude-sonnet-5-5");
    expect(params.system).toBe("be nice");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(sdk.options[0]).toMatchObject({ apiKey: "sk-ant-test" });
  });

  it("honours DESK_MODEL", async () => {
    sdk.create.mockResolvedValue({ content: [{ type: "text", text: '{"reply":"hi","n":1}' }] });
    await callModel(call, { env: { ANTHROPIC_API_KEY: "k", DESK_MODEL: "claude-opus-5-5" } });
    expect(sdk.create.mock.calls[0][0].model).toBe("claude-opus-5-5");
  });

  it("falls back to Qwen when Claude fails, without logging the request text or the key", async () => {
    sdk.create.mockRejectedValue(Object.assign(new Error("secret request text sk-ant-test"), { status: 529 }));
    const fetchMock = qwenFetch('{"reply":"qwen","n":2}');
    const log = vi.fn();
    const result = await callModel(call, {
      env: { ANTHROPIC_API_KEY: "sk-ant-test", DASHSCOPE_API_KEY: "dash-key", QWEN_MODEL: "qwen-max" },
      fetch: fetchMock,
      log,
    });
    expect(result.provider).toBe("qwen");
    expect(result.value).toEqual({ reply: "qwen", n: 2 });
    expect(result.failures).toEqual([{ provider: "claude", reason: "Error 529" }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer dash-key");
    const sent = JSON.parse(String(init.body));
    expect(sent.model).toBe("qwen-max");
    expect(sent.response_format).toEqual({ type: "json_object" });
    for (const [line] of log.mock.calls) {
      expect(line).not.toContain("secret request text");
      expect(line).not.toContain("sk-ant");
    }
  });

  it("uses DASHSCOPE_BASE_URL and the default qwen-plus", async () => {
    const fetchMock = qwenFetch('{"reply":"q","n":3}');
    await callModel(call, { env: { DASHSCOPE_API_KEY: "k", DASHSCOPE_BASE_URL: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/" }, fetch: fetchMock });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions");
    expect(JSON.parse(String(init.body)).model).toBe("qwen-plus");
  });

  it("falls back to the rules when both answer unusably (prose, wrong shape, HTTP errors)", async () => {
    sdk.create.mockResolvedValue({ content: [{ type: "text", text: "Sure! Here you go." }] });
    const result = await callModel(call, {
      env: { ANTHROPIC_API_KEY: "k", DASHSCOPE_API_KEY: "q" },
      fetch: qwenFetch("{}", 500),
      log: vi.fn(),
    });
    expect(result.provider).toBe("rules");
    expect(result.value).toEqual({ reply: "rules", n: 0 });
    expect(result.failures.map((f) => f.provider)).toEqual(["claude", "qwen"]);

    sdk.create.mockResolvedValue({ content: [{ type: "text", text: '{"reply":"x"}' }] });
    const mismatch = await callModel(call, { env: { ANTHROPIC_API_KEY: "k" }, log: vi.fn() });
    expect(mismatch).toMatchObject({ provider: "rules", failures: [{ provider: "claude", reason: "schema mismatch" }] });
  });

  it("goes straight to the rules without any key", async () => {
    const result = await callModel(call, { env: {} });
    expect(result.provider).toBe("rules");
    expect(sdk.create).not.toHaveBeenCalled();
    expect(providerChain({ env: {} })).toEqual([]);
  });
});

describe("helpers", () => {
  it("reads the JSON object out of fenced or chatty text", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no json here")).toThrow();
  });

  it("starts the conversation with the visitor and merges same-side turns", () => {
    expect(
      alternate([
        { role: "assistant", content: "Hi!" },
        { role: "user", content: "a" },
        { role: "user", content: "b" },
        { role: "assistant", content: " " },
        { role: "assistant", content: "q?" },
      ]),
    ).toEqual([
      { role: "user", content: "a\n\nb" },
      { role: "assistant", content: "q?" },
    ]);
  });
});
