// Claude (Anthropic Messages API, official @anthropic-ai/sdk) as an Omega model provider for the analyst and the
// reporter. It goes through the same Omega hard spend budget ledger as the Meta model, priced with
// CREW_CLAUDE_PRICE_* (assumed defaults until set from the Anthropic console).
// The API key stays inside the SDK client: it is never logged, and error texts are scrubbed before they are kept.

import Anthropic from "@anthropic-ai/sdk";
import type { ModelProvider, ModelRequest, ModelResponse } from "@future-agi/omega-core";

/** The subset of a Messages API answer the crew reads. */
export interface ClaudeMessage {
  content: { type: string; text?: string }[];
  stop_reason?: string | null;
  usage: {
    input_tokens: number | null;
    output_tokens: number;
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
  };
}

export interface ClaudeCreateParams {
  model: string;
  max_tokens: number;
  system?: string;
  messages: { role: "user" | "assistant"; content: string }[];
  temperature?: number;
}

/** One non-streaming `messages.create` call. Tests pass a mock; the night passes the SDK client. */
export type ClaudeCreate = (params: ClaudeCreateParams, options?: { signal?: AbortSignal }) => Promise<ClaudeMessage>;

/** The real client: the SDK retries twice (429, 5xx, connection errors) within the timeout per try. */
export function sdkCreate({ apiKey, timeoutMs }: { apiKey: string; timeoutMs: number }): ClaudeCreate {
  const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries: 2 });
  return async (params, options) => (await client.messages.create({ ...params, stream: false }, options?.signal ? { signal: options.signal } : undefined)) as ClaudeMessage;
}

/** Default answer length when the runtime sets no cap (the night's agents always ask for one). */
const DEFAULT_MAX_TOKENS = 4000;

const textOf = (content: ModelRequest["messages"][number]["content"]): string =>
  typeof content === "string"
    ? content
    : content
        .map((part) => ((part as { type?: string }).type === "text" ? String((part as { text?: unknown }).text ?? "") : ""))
        .filter(Boolean)
        .join("\n");

/** Omega messages -> Messages API: system and developer turns become `system`; tool turns are not used by these agents. */
export function toClaudeParams(model: string, request: ModelRequest): ClaudeCreateParams {
  const system: string[] = [];
  const messages: ClaudeCreateParams["messages"] = [];
  for (const m of request.messages) {
    const text = textOf(m.content);
    if (!text.trim()) continue;
    if (m.role === "system" || m.role === "developer") system.push(text);
    else if (m.role === "user" || m.role === "assistant") {
      const prev = messages.at(-1);
      // The API wants alternating turns: merge two in a row from the same side.
      if (prev && prev.role === m.role) prev.content += `\n\n${text}`;
      else messages.push({ role: m.role, content: text });
    }
  }
  if (messages[0]?.role !== "user") messages.unshift({ role: "user", content: "Go on." });
  return {
    model,
    max_tokens: request.maxOutputTokens ?? DEFAULT_MAX_TOKENS,
    ...(system.length ? { system: system.join("\n\n") } : {}),
    messages,
    ...(typeof request.temperature === "number" ? { temperature: request.temperature } : {}),
  };
}

/**
 * Upper bound on the input tokens of a request, for the hard budget's reservation before the call: UTF-8 bytes / 2
 * (Chinese is ~3 bytes and at most ~1.5 tokens a character; English is ~4 bytes a token) plus framing.
 */
export function estimateClaudeInputTokens(request: ModelRequest): number {
  const bytes = request.messages.reduce((n, m) => n + Buffer.byteLength(textOf(m.content), "utf8") + 16, 0);
  return Math.ceil(bytes / 2) + 200;
}

/** Removes anything that looks like an API key (Anthropic, DashScope `sk-…`, a bearer token) from an error text, and shortens it. */
export function scrubError(error: unknown): string {
  const raw = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return raw
    .replace(/sk-ant-[A-Za-z0-9_-]+/g, "sk-ant-…")
    .replace(/\bsk-[A-Za-z0-9_-]{8,}/g, "sk-…")
    .replace(/Bearer [^\s"',]+/gi, "Bearer …")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

export function claudeProviderId(model: string): string {
  return `claude:${model}`;
}

export function claudeProvider({ model, create }: { model: string; create: ClaudeCreate }): ModelProvider {
  return {
    id: claudeProviderId(model),
    supports: ["text"],
    honorsMaxOutputTokens: true,
    requestModel: model,
    billing: "paid",
    hardBudget: { estimateInputTokens: estimateClaudeInputTokens },
    async generate(request: ModelRequest): Promise<ModelResponse> {
      const answer = await create(toClaudeParams(model, request), request.signal ? { signal: request.signal } : undefined);
      const content = answer.content
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join("");
      const cacheRead = answer.usage.cache_read_input_tokens ?? 0;
      const cacheWrite = answer.usage.cache_creation_input_tokens ?? 0;
      // The API's input_tokens leaves cache reads and writes out; Omega counts them inside inputTokens.
      const inputTokens = (answer.usage.input_tokens ?? 0) + cacheRead + cacheWrite;
      // output_tokens includes any thinking: it is the billed total.
      const outputTokens = answer.usage.output_tokens;
      return {
        content,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens: inputTokens + outputTokens,
          ...(cacheRead ? { cacheReadInputTokens: cacheRead } : {}),
          ...(cacheWrite ? { cacheWriteInputTokens: cacheWrite } : {}),
        },
      };
    },
  };
}
