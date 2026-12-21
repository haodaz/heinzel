// npm run night [-- --once] [--hours N] [--dry-run | --fake-model] [--local] [--budget USD] [--fresh]
// npm run status [-- --dry-run | --local]

import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig, type Config } from "./config.ts";
import { SAMPLE_REQUESTS } from "./fixtures.ts";
import { fileLog, hz } from "./log.ts";
import { createCrewModel } from "./model.ts";
import { Night } from "./night.ts";
import {
  FileRequestSource,
  FileStateStore,
  SupabaseClient,
  SupabaseRequestSource,
  SupabaseStateStore,
  type RequestSource,
  type StateStore,
} from "./store.ts";
import { FakeTools, RealTools } from "./tools.ts";

export interface Flags {
  command: string;
  once: boolean;
  hours: number | null;
  dryRun: boolean;
  fakeModel: boolean;
  local: boolean;
  budget: number | null;
  fresh: boolean;
}

export function parseFlags(argv: string[]): Flags {
  const value = (name: string) => {
    const i = argv.indexOf(name);
    if (i < 0) return null;
    const n = Number(argv[i + 1]);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${name} needs a number`);
    return n;
  };
  return {
    command: argv[0] ?? "night",
    once: argv.includes("--once"),
    hours: value("--hours"),
    dryRun: argv.includes("--dry-run"),
    fakeModel: argv.includes("--fake-model") || argv.includes("--dry-run"),
    local: argv.includes("--local") || argv.includes("--dry-run"),
    budget: value("--budget"),
    fresh: argv.includes("--fresh"),
  };
}

async function stores(config: Config, flags: Flags): Promise<{ requests: RequestSource; state: StateStore; note: string }> {
  if (flags.local) {
    const requestsFile = join(config.stateDir, "requests.json");
    const stateFile = join(config.stateDir, "crew-state.json");
    if (flags.fresh) for (const f of [requestsFile, stateFile]) rmSync(f, { force: true });
    return { requests: new FileRequestSource(requestsFile, SAMPLE_REQUESTS), state: new FileStateStore(stateFile), note: `local files in ${config.stateDir}` };
  }
  if (!config.supabaseUrl || !config.supabaseKey) {
    throw new Error(`SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found (read from ${config.intakeEnvPath}; set CREW_INTAKE_ENV). Use --dry-run to try the crew locally.`);
  }
  const db = new SupabaseClient(config.supabaseUrl, config.supabaseKey);
  const supaState = new SupabaseStateStore(db);
  if (await supaState.available()) return { requests: new SupabaseRequestSource(db), state: supaState, note: "Supabase (requests and crew state)" };
  return {
    requests: new SupabaseRequestSource(db),
    state: new FileStateStore(join(config.stateDir, "crew-state.json")),
    note: "Supabase requests; crew state in a local file because migration 0005 has not run yet",
  };
}

async function night(flags: Flags): Promise<void> {
  const config = loadConfig();
  if (flags.budget !== null) config.budgetUsd = flags.budget;
  const hours = flags.hours ?? config.hours;
  const { requests, state, note } = await stores(config, flags);
  const mode = [flags.dryRun ? "dry run (fake model, pretend tools)" : flags.fakeModel ? "fake model, real tools" : `Claude (triage ${config.triageModel}, dispatcher ${config.dispatcherModel}, checker ${config.checkerModel}, analyst ${config.analystModel}, reporter ${config.reporterModel})${config.anthropicApiKey ? "" : " off: no ANTHROPIC_API_KEY"} → Qwen ${config.qwenModel}${config.qwenApiKey ? "" : " off: no DASHSCOPE_API_KEY"} → Meta ${config.metaModel} → rules`, note].join("; ");
  const open = await state.openRun();
  const nightDate = (open?.night ?? new Date().toISOString().slice(0, 10)) + (flags.dryRun ? "-dry" : "");
  const log = fileLog(config.logsDir, nightDate);
  const tools = flags.dryRun ? new FakeTools({ delayMs: config.fakeDelayMs }) : new RealTools(config);
  const crew = new Night({
    config,
    requests,
    state,
    tools,
    log,
    mode,
    makeModel: (spent) => createCrewModel(config, { fake: flags.fakeModel, spentSoFarUsd: spent }),
  });
  await crew.start(hours);
  console.log(`(run log: ${log.path}; pid ${process.pid})`);
  const report = await crew.loop({ once: flags.once });
  console.log(`\n${report.headline.zh}\n${report.headline.en}\nReport: ${join(config.logsDir, `${report.night}-report.md`)}`);
}

async function status(flags: Flags): Promise<void> {
  const config = loadConfig();
  const { state, note } = await stores(config, { ...flags, fresh: false });
  const runs = await state.listRuns();
  const run = runs.at(-1);
  console.log(`Crew state: ${note}`);
  if (!run) {
    console.log("No night run yet.");
    return;
  }
  const steps = (await state.listSteps()).filter((s) => s.runId === run.id);
  const spent = steps.reduce((sum, s) => sum + s.costUsd, 0);
  console.log(`Run ${run.id} (${run.mode})\n  ${run.status}; started ${run.startedAt}; ends ${run.endsAt}${run.endedAt ? `; ended ${run.endedAt}` : ""}`);
  console.log(`  spent $${spent.toFixed(4)} of $${run.budgetUsd}`);
  const byAgent = new Map<string, { done: number; open: number }>();
  for (const s of steps) {
    const e = byAgent.get(s.agent) ?? { done: 0, open: 0 };
    if (s.status === "done") e.done += 1;
    else e.open += 1;
    byAgent.set(s.agent, e);
  }
  console.log(`  steps: ${[...byAgent].map(([a, e]) => `${a} ${e.done}${e.open ? ` (+${e.open} unfinished)` : ""}`).join(", ") || "none"}`);
  for (const s of steps.filter((x) => x.status !== "done")) console.log(`  unfinished: ${hz(s.requestNumber)} ${s.step} try ${s.attempt} since ${s.startedAt}${s.summary ? ` — ${s.summary}` : ""}`);
  const requests = new Set(steps.filter((s) => s.requestId).map((s) => s.requestId));
  console.log(`  requests touched: ${requests.size}`);
  const logFile = join(config.logsDir, `${run.night}${flags.dryRun ? "-dry" : ""}.log`);
  if (existsSync(logFile)) {
    console.log(`\nLast lines of ${logFile}:`);
    console.log(readFileSync(logFile, "utf8").trimEnd().split("\n").slice(-12).join("\n"));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const flags = parseFlags(process.argv.slice(2));
  const main = flags.command === "status" ? status : night;
  main(flags).catch((error: Error) => {
    console.error(`crew: ${error.message}`);
    process.exitCode = 1;
  });
}
