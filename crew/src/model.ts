// The model behind the Omega agents: Meta's OpenAI-compatible API, or a fake for dry runs and tests.
// Both go through one Omega hard spend budget ledger for the night.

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
import type { Config } from "./config.ts";
import { fakeAnswer } from "./fakeBrain.ts";

export interface CrewModel {
  provider: ModelProvider;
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

export function createCrewModel(config: Config, { fake, spentSoFarUsd = 0 }: { fake: boolean; spentSoFarUsd?: number }): CrewModel {
  if (!fake && !config.metaApiKey) throw new Error("META_API_KEY is not set in crew/.env.local: use --dry-run or --fake-model until it is.");
  const base = fake
    ? fakeProvider({ delayMs: config.fakeDelayMs })
    : chatCompletionsModel({ id: "meta-muse", baseUrl: config.metaBaseUrl, model: config.metaModel, apiKey: config.metaApiKey as string });
  const ledger = createSpendBudgetLedger({
    id: "heinzel-night",
    policy: {
      maxRunUsd: config.budgetUsd,
      reserveOutputTokens: 1500,
      priceTable: { [base.id]: { inputPerMillionUsd: config.priceInputPerM, outputPerMillionUsd: config.priceOutputPerM } },
    },
    initialSpend: { inputTokens: 0, outputTokens: 0, totalTokens: 0, usd: spentSoFarUsd },
  });
  return {
    provider: createSpendBudgetedModelProvider(base, ledger),
    ledger,
    fake,
    spentUsd: () => ledger.snapshot().usd,
  };
}
