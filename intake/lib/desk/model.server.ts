import "server-only";
// The request desk's model layer, server only: callModel({task, messages, schema}) tries Claude (official
// @anthropic-ai/sdk, structured JSON output), then Qwen (DashScope's OpenAI-compatible endpoint, JSON mode), then the
// task's rule-based fallback, which always answers. Keys come from the server's environment and never reach the
// browser; failures are logged by provider and error class only (never the request text or the key).

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { ChatMessage } from "./rules";

export type ProviderId = "claude" | "qwen" | "rules";

export interface ModelCall<T> {
  /** What the call is for (logged): "desk-turn". */
  task: string;
  system: string;
  messages: readonly ChatMessage[];
  schema: z.ZodType<T>;
  /** The rule-based answer when no model answers usably. */
  rules: () => T;
  maxTokens?: number;
}

export interface ModelResult<T> {
  value: T;
  provider: ProviderId;
  /** The providers tried before the one that answered, with a short reason. */
  failures: { provider: ProviderId; reason: string }[];
}

type Env = Readonly<Record<string, string | undefined>>;

export const DEFAULT_DESK_MODEL = "claude-sonnet-5-5";
export const DEFAULT_QWEN_MODEL = "qwen-plus";
export const DEFAULT_DASHSCOPE_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1";
const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_TOKENS = 1200;

/** One provider: answers with raw text (JSON expected), or throws. */
export type ProviderCall = (input: {
  system: string;
  messages: ChatMessage[];
  schema: z.ZodType;
  maxTokens: number;
}) => Promise<string>;

export interface ModelDeps {
  env?: Env;
  /** Replaces the Anthropic client (tests). */
  claude?: ProviderCall;
  /** Replaces fetch for Qwen (tests). */
  fetch?: typeof fetch;
  log?: (line: string) => void;
}

function timeoutOf(env: Env): number {
  const value = Number(env.DESK_MODEL_TIMEOUT_MS);
  return Number.isFinite(value) && value >= 1000 ? value : DEFAULT_TIMEOUT_MS;
}

function claudeCall(apiKey: string, model: string, timeoutMs: number): ProviderCall {
  const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 1 });
  return async ({ system, messages, schema, maxTokens }) => {
    const message = await client.messages.create({
      model,
      max_tokens: maxTokens,
      system,
      messages,
      output_config: { format: zodOutputFormat(schema) },
    });
    return message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
  };
}

/** The base URL without trailing slashes (a plain loop: no backtracking regular expression). */
export function withoutTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end--;
  return url.slice(0, end);
}

function qwenCall(apiKey: string, baseUrl: string, model: string, timeoutMs: number, fetchImpl: typeof fetch): ProviderCall {
  return async ({ system, messages, schema, maxTokens }) => {
    const response = await fetchImpl(`${withoutTrailingSlashes(baseUrl)}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${system}\n\nThe JSON must match this JSON schema:\n${JSON.stringify(z.toJSONSchema(schema))}` },
          ...messages,
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new ProviderError(`http ${response.status}`);
    const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new ProviderError("no content");
    return content;
  };
}

class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderError";
  }
}

/** The first JSON object in a model's text (tolerates code fences and a sentence around it). */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new ProviderError("no json");
  return JSON.parse(text.slice(start, end + 1)) as unknown;
}

/** A short, safe reason: the error's class and HTTP status, never its message (it might echo input) or a key. */
export function failureReason(error: unknown): string {
  if (error instanceof ProviderError) return error.message;
  if (error instanceof z.ZodError) return "schema mismatch";
  if (error instanceof SyntaxError) return "bad json";
  const status = (error as { status?: unknown } | null)?.status;
  const name = error instanceof Error ? error.name : "error";
  return typeof status === "number" ? `${name} ${status}` : name;
}

/** Normalises a conversation for the APIs: starts with the visitor, alternates (same-side turns merged). */
export function alternate(messages: readonly ChatMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [];
  for (const message of messages) {
    const content = message.content.trim();
    if (!content) continue;
    const last = out.at(-1);
    if (last?.role === message.role) last.content += `\n\n${content}`;
    else if (out.length > 0 || message.role === "user") out.push({ role: message.role, content });
  }
  return out;
}

/** The providers configured in the environment, in chain order. */
export function providerChain(deps: ModelDeps = {}): { id: Exclude<ProviderId, "rules">; call: ProviderCall }[] {
  const env = deps.env ?? process.env;
  const timeoutMs = timeoutOf(env);
  const chain: { id: Exclude<ProviderId, "rules">; call: ProviderCall }[] = [];
  const anthropicKey = env.ANTHROPIC_API_KEY?.trim();
  if (deps.claude) chain.push({ id: "claude", call: deps.claude });
  else if (anthropicKey) chain.push({ id: "claude", call: claudeCall(anthropicKey, env.DESK_MODEL?.trim() || DEFAULT_DESK_MODEL, timeoutMs) });
  const qwenKey = env.DASHSCOPE_API_KEY?.trim();
  if (qwenKey) {
    chain.push({
      id: "qwen",
      call: qwenCall(
        qwenKey,
        env.DASHSCOPE_BASE_URL?.trim() || DEFAULT_DASHSCOPE_BASE_URL,
        env.QWEN_MODEL?.trim() || DEFAULT_QWEN_MODEL,
        timeoutMs,
        deps.fetch ?? fetch,
      ),
    });
  }
  return chain;
}

/** Claude → Qwen → rules: the first provider whose answer parses and matches the schema wins. */
export async function callModel<T>(call: ModelCall<T>, deps: ModelDeps = {}): Promise<ModelResult<T>> {
  const log = deps.log ?? ((line: string) => console.warn(line));
  const messages = alternate(call.messages);
  const failures: ModelResult<T>["failures"] = [];
  if (messages.length > 0) {
    for (const provider of providerChain(deps)) {
      try {
        const text = await provider.call({
          system: call.system,
          messages,
          schema: call.schema,
          maxTokens: call.maxTokens ?? DEFAULT_MAX_TOKENS,
        });
        const value = call.schema.parse(extractJson(text));
        return { value, provider: provider.id, failures };
      } catch (error) {
        const reason = failureReason(error);
        failures.push({ provider: provider.id, reason });
        log(`${call.task}: ${provider.id} failed (${reason}), trying the next`);
      }
    }
  }
  return { value: call.rules(), provider: "rules", failures };
}
