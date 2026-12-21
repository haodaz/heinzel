// The models behind the Omega agents: Meta's OpenAI-compatible API (triage, dispatcher, checker; the analyst's and
// reporter's fallback), Claude via the Claude API (analyst, reporter) and Alibaba Qwen through DashScope's
// OpenAI-compatible endpoint (the last fallback of every call), or a fake for dry runs and tests.
// All of them go through one Omega hard spend budget ledger for the night.

import {
  OMEGA_HANDOFF_TOOL_NAME,
  chatCompletionsModel,
  createSpendBudgetLedger,
  createSpendBudgetedModelProvider,
  type JsonObject,
  type ModelProvider,
  type ModelRequest,
} from "@future-agi/omega-core";
import { functionModel } from "@future-agi/omega-core/testing";
import { claudeProvider, sdkCreate, type ClaudeCreate } from "./claude.ts";
import type { Config } from "./config.ts";
import { fakeAnswer } from "./fakeBrain.ts";

/** Claude for one role: the budgeted provider and the model name, or why it is off. */
export interface ClaudeRole {
  provider: ModelProvider | null;
  model: string;
  /** Why Claude is not used for this role (null when it is, or in a fake run where nobody expects it). */
  off: string | null;
}

/** Qwen, the last hop of every chain: budgeted providers (short answers, and the two writers' caps), or why it is off. */
export interface QwenRoute {
  /** For triage, dispatcher and checker (the ledger's 1500-token reserve). */
  provider: ModelProvider | null;
  writers: { analyst: ModelProvider | null; reporter: ModelProvider | null };
  /** "Qwen qwen-plus". */
  label: string;
  /** Why Qwen is not used (null when it is, or in a fake run where nobody expects it). */
  off: string | null;
}

export interface CrewModel {
  provider: ModelProvider;
  /** Human name of the Meta route ("Meta muse-ember-1.0", or the fake). */
  metaLabel: string;
  claude: { analyst: ClaudeRole; reporter: ClaudeRole };
  qwen: QwenRoute;
  ledger: ReturnType<typeof createSpendBudgetLedger>;
  fake: boolean;
  spentUsd(): number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The prompt data the crew puts after "DATA:" in every user message. */
export function dataOf(request: ModelRequest): Record<string, unknown> {
  const last = [...request.messages].reverse().find((m) => m.role === "user");
  const content = typeof last?.content === "string" ? last.content : JSON.stringify(last?.content ?? "");
  const at = content.lastIndexOf("DATA:");
  if (at < 0) return {};
  try {
    return JSON.parse(content.slice(at + 5)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function fakeProvider({ id = "fake-muse", delayMs = 0 }: { id?: string; delayMs?: number } = {}): ModelProvider {
  return functionModel({
    id,
    honorsMaxOutputTokens: true,
    hardBudget: { estimateInputTokens: (request: ModelRequest) => Math.ceil(JSON.stringify(request.messages).length / 3) + 50 },
    respond: async (request: ModelRequest) => {
      if (delayMs > 0) await sleep(delayMs);
      const answer = fakeAnswer(request.agent.id ?? "", dataOf(request));
      const content = JSON.stringify(answer.json);
      const inputTokens = Math.ceil(JSON.stringify(request.messages).length / 4);
      const outputTokens = Math.min(Math.ceil(content.length / 4) + 10, request.maxOutputTokens ?? 100_000);
      return {
        content,
        usage: { inputTokens, outputTokens },
        ...(answer.handoff
          ? { toolCalls: [{ id: `handoff-${request.agent.id}`, name: OMEGA_HANDOFF_TOOL_NAME, arguments: JSON.parse(JSON.stringify(answer.handoff)) as JsonObject }] }
          : {}),
      };
    },
  });
}

/** Output allowance per Claude call: the hard budget reserves exactly this before the call (and can lower it near the cap). */
export const WRITER_MAX_OUTPUT_TOKENS = { analyst: 8000, reporter: 3000 } as const;

/**
 * The ledger's per-call reserve (1500 tokens, sized for the short Meta answers) would cut the insight brief short.
 * This wrapper sets the request's own maxOutputTokens, which the budgeted provider inside reserves and enforces.
 * It carries no spend binding of its own: the provider inside stays the one place that reserves and settles.
 */
function withOutputCap(id: string, inner: ModelProvider, maxOutputTokens: number): ModelProvider {
  return {
    id,
    supports: inner.supports,
    honorsMaxOutputTokens: true,
    ...(inner.requestModel ? { requestModel: inner.requestModel } : {}),
    ...(inner.hardBudget ? { hardBudget: inner.hardBudget } : {}),
    billing: "paid",
    generate: (request) => inner.generate({ ...request, maxOutputTokens }),
  };
}

export interface CrewModelOptions {
  fake: boolean;
  spentSoFarUsd?: number;
  /** A Claude client to use instead of the SDK (tests). Given, Claude is on even in a fake run. */
  claudeCreate?: ClaudeCreate;
  /** A Meta client to use instead of the API or the fake (tests). */
  metaProvider?: ModelProvider;
  /** The HTTP client for DashScope instead of the global fetch (tests). Given, Qwen is on even in a fake run. */
  qwenFetch?: typeof fetch;
}

export const QWEN_PROVIDER_ID = "qwen";

export function createCrewModel(config: Config, { fake, spentSoFarUsd = 0, claudeCreate, metaProvider, qwenFetch }: CrewModelOptions): CrewModel {
  if (!fake && !metaProvider && !config.metaApiKey) throw new Error("META_API_KEY is not set in crew/.env.local: use --dry-run or --fake-model until it is.");
  const base =
    metaProvider ??
    (fake
      ? fakeProvider({ delayMs: config.fakeDelayMs })
      : chatCompletionsModel({ id: "meta-muse", baseUrl: config.metaBaseUrl, model: config.metaModel, apiKey: config.metaApiKey as string }));

  // Qwen: DashScope's OpenAI-compatible chat completions, when the key is there (never in a fake run unless a client is
  // injected: dry runs stay offline). The key goes only into the Authorization header.
  const qwenOn = qwenFetch !== undefined || (!fake && config.qwenApiKey !== null);
  const qwenBase = qwenOn
    ? chatCompletionsModel({
        id: QWEN_PROVIDER_ID,
        baseUrl: config.qwenBaseUrl,
        model: config.qwenModel,
        apiKey: config.qwenApiKey ?? "test-key",
        ...(qwenFetch ? { fetch: qwenFetch, retry: false } : {}),
      })
    : null;
  const qwenOff = qwenBase ? null : fake ? null : "DASHSCOPE_API_KEY is not set (CREW_INTAKE_ENV or crew/.env.local)";

  // Claude: an injected client, else the SDK when the key is there (never in a fake run: dry runs stay offline).
  const create: ClaudeCreate | null =
    claudeCreate ?? (!fake && config.anthropicApiKey ? sdkCreate({ apiKey: config.anthropicApiKey, timeoutMs: config.claudeTimeoutMs }) : null);
  const offReason = create ? null : fake ? null : "ANTHROPIC_API_KEY is not set (CREW_INTAKE_ENV or crew/.env.local)";
  const claudeBases = new Map<string, ModelProvider>();
  if (create) for (const model of [config.analystModel, config.reporterModel]) if (!claudeBases.has(model)) claudeBases.set(model, claudeProvider({ model, create }));

  const claudePrice = { inputPerMillionUsd: config.claudePriceInputPerM, outputPerMillionUsd: config.claudePriceOutputPerM };
  const ledger = createSpendBudgetLedger({
    id: "heinzel-night",
    policy: {
      maxRunUsd: config.budgetUsd,
      reserveOutputTokens: 1500,
      priceTable: {
        [base.id]: { inputPerMillionUsd: config.priceInputPerM, outputPerMillionUsd: config.priceOutputPerM },
        ...Object.fromEntries([...claudeBases.values()].map((p) => [p.id, claudePrice])),
        ...(qwenBase ? { [qwenBase.id]: { inputPerMillionUsd: config.qwenPriceInputPerM, outputPerMillionUsd: config.qwenPriceOutputPerM } } : {}),
      },
    },
    initialSpend: { inputTokens: 0, outputTokens: 0, totalTokens: 0, usd: spentSoFarUsd },
  });
  const budgeted = new Map([...claudeBases].map(([model, p]) => [model, createSpendBudgetedModelProvider(p, ledger)]));
  const role = (name: keyof typeof WRITER_MAX_OUTPUT_TOKENS, model: string): ClaudeRole => {
    const inner = budgeted.get(model);
    return { provider: inner ? withOutputCap(`claude-${name}`, inner, WRITER_MAX_OUTPUT_TOKENS[name]) : null, model, off: offReason };
  };
  const qwenBudgeted = qwenBase ? createSpendBudgetedModelProvider(qwenBase, ledger) : null;
  const qwenWriter = (name: keyof typeof WRITER_MAX_OUTPUT_TOKENS) =>
    qwenBudgeted ? withOutputCap(`qwen-${name}`, qwenBudgeted, WRITER_MAX_OUTPUT_TOKENS[name]) : null;
  return {
    provider: createSpendBudgetedModelProvider(base, ledger),
    metaLabel: fake && !metaProvider ? "fake model" : `Meta ${config.metaModel}`,
    claude: { analyst: role("analyst", config.analystModel), reporter: role("reporter", config.reporterModel) },
    qwen: {
      provider: qwenBudgeted,
      writers: { analyst: qwenWriter("analyst"), reporter: qwenWriter("reporter") },
      label: `Qwen ${config.qwenModel}`,
      off: qwenOff,
    },
    ledger,
    fake,
    spentUsd: () => ledger.snapshot().usd,
  };
}
