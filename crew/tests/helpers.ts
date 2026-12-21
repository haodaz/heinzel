import type { ModelProvider } from "@future-agi/omega-core";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ClaudeCreate } from "../src/claude.ts";
import { loadConfig, type Config } from "../src/config.ts";
import { SAMPLE_REQUESTS } from "../src/fixtures.ts";
import { memoryLog } from "../src/log.ts";
import { createCrewModel } from "../src/model.ts";
import { Night, type Checkpoint } from "../src/night.ts";
import { FileRequestSource, FileStateStore } from "../src/store.ts";
import { FakeTools, type FakeToolsOptions } from "../src/tools.ts";
import type { CrewRequest, StepRow } from "../src/types.ts";

export function testConfig(overrides: Partial<Config> = {}): Config {
  const dir = mkdtempSync(join(tmpdir(), "crew-test-"));
  return {
    ...loadConfig({ CREW_INTAKE_ENV: join(dir, "missing.env"), META_API_KEY: "" }),
    logsDir: join(dir, "logs"),
    stateDir: join(dir, "state"),
    ...overrides,
  };
}

/** A "process": fresh store objects reading the same files, as after a restart. */
export function openNight(
  config: Config,
  {
    tools = new FakeTools(),
    onCheckpoint,
    seed = SAMPLE_REQUESTS,
    claudeCreate,
    metaProvider,
    qwenFetch,
  }: {
    tools?: FakeTools;
    onCheckpoint?: (point: Checkpoint, step: StepRow) => void;
    seed?: CrewRequest[];
    claudeCreate?: ClaudeCreate;
    metaProvider?: ModelProvider;
    qwenFetch?: typeof fetch;
  } = {},
) {
  const requests = new FileRequestSource(join(config.stateDir, "requests.json"), seed);
  const state = new FileStateStore(join(config.stateDir, "crew-state.json"));
  const log = memoryLog();
  const night = new Night({
    config,
    requests,
    state,
    tools,
    log,
    mode: "test",
    makeModel: (spent) =>
      createCrewModel(config, {
        fake: true,
        spentSoFarUsd: spent,
        ...(claudeCreate ? { claudeCreate } : {}),
        ...(metaProvider ? { metaProvider } : {}),
        ...(qwenFetch ? { qwenFetch } : {}),
      }),
    ...(onCheckpoint ? { onCheckpoint } : {}),
  });
  return { night, requests, state, log, tools };
}

export type { FakeToolsOptions };
