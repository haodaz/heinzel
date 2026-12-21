// Settings: crew/.env.local (META_API_KEY and CREW_*), the intake's env file (Supabase, ANTHROPIC_API_KEY, DASHSCOPE_*),
// then process.env.
// Secrets are kept in memory only and never logged.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const CREW_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_DIR = resolve(CREW_DIR, "..");

/** Parses KEY=value lines (quotes stripped, # comments skipped). */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).replace(/^export\s+/, "").trim();
    let value = line.slice(eq + 1).trim();
    if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.endsWith(value[0])) value = value.slice(1, -1);
    out[key] = value;
  }
  return out;
}

function readEnvFile(path: string): Record<string, string> {
  return existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
}

export interface Config {
  metaApiKey: string | null;
  metaBaseUrl: string;
  metaModel: string;
  priceInputPerM: number;
  priceOutputPerM: number;
  /** Claude API key, the first model of every agent (process env, crew/.env.local, then the intake env file). */
  anthropicApiKey: string | null;
  triageModel: string;
  dispatcherModel: string;
  checkerModel: string;
  analystModel: string;
  reporterModel: string;
  /** USD per million tokens for Claude in the spend budget (assumed defaults: check the Anthropic console). */
  claudePriceInputPerM: number;
  claudePriceOutputPerM: number;
  /** Timeout of one Claude API request (the SDK retries twice on top). */
  claudeTimeoutMs: number;
  /** Alibaba Qwen through DashScope's OpenAI-compatible endpoint: the second model of every agent, after Claude. */
  qwenApiKey: string | null;
  qwenBaseUrl: string;
  qwenModel: string;
  /** USD per million tokens for Qwen in the spend budget (assumed defaults: check the DashScope console). */
  qwenPriceInputPerM: number;
  qwenPriceOutputPerM: number;
  /** True while the prices are the built-in assumptions (the env does not set them): the report says so. */
  metaPricesAssumed: boolean;
  claudePricesAssumed: boolean;
  qwenPricesAssumed: boolean;
  budgetUsd: number;
  hours: number;
  pollMinutes: number;
  supabaseUrl: string | null;
  supabaseKey: string | null;
  intakeEnvPath: string;
  mainCheckout: string;
  worktreesDir: string;
  repoDir: string;
  logsDir: string;
  stateDir: string;
  fixTimeoutMs: number;
  checkTimeoutMs: number;
  reviewTimeoutMs: number;
  /** How long one SonarQube check waits for the analysis of a merge commit, and how often it looks. */
  sonarWaitMs: number;
  sonarPollMs: number;
  /** Vercel branch preview pattern: {project} (Vercel project from release-policy.json), {branch} (slug), {team}. */
  previewPattern: string;
  githubRepo: string;
  sonarProject: string;
  /** Milliseconds the fake model and fake tools wait per call (for the pull-the-plug demo). */
  fakeDelayMs: number;
}

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return value !== undefined && value !== "" && Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const crewEnv = readEnvFile(join(CREW_DIR, ".env.local"));
  const pick = (key: string) => env[key] ?? crewEnv[key];
  const intakeEnvPath = pick("CREW_INTAKE_ENV") ?? "/Users/aisandbox/Documents/heinzel/intake/.env.local";
  const intakeEnv = readEnvFile(intakeEnvPath);
  const supa = (key: string) => env[key] ?? intakeEnv[key] ?? null;
  // Keys for the model APIs: process env, crew/.env.local, then the intake env file (an explicit empty value wins).
  const shared = (key: string) => pick(key) ?? intakeEnv[key];
  return {
    metaApiKey: pick("META_API_KEY") || null,
    metaBaseUrl: pick("META_BASE_URL") || "https://api.meta.ai/v1",
    metaModel: pick("META_MODEL") || "muse-ember-1.0",
    priceInputPerM: num(pick("META_PRICE_INPUT_PER_M"), 3),
    priceOutputPerM: num(pick("META_PRICE_OUTPUT_PER_M"), 15),
    // An explicit empty ANTHROPIC_API_KEY switches Claude off; unset falls through to the intake env file.
    anthropicApiKey: (pick("ANTHROPIC_API_KEY") ?? intakeEnv.ANTHROPIC_API_KEY) || null,
    // Every agent tries Claude first; one model per agent (CREW_<AGENT>_MODEL), Sonnet by default.
    triageModel: pick("CREW_TRIAGE_MODEL") || "claude-sonnet-5-5",
    dispatcherModel: pick("CREW_DISPATCHER_MODEL") || "claude-sonnet-5-5",
    checkerModel: pick("CREW_CHECKER_MODEL") || "claude-sonnet-5-5",
    analystModel: pick("CREW_ANALYST_MODEL") || "claude-sonnet-5-5",
    reporterModel: pick("CREW_REPORTER_MODEL") || "claude-sonnet-5-5",
    // ASSUMED prices (Sonnet-class list prices): set the real ones from the Anthropic console.
    claudePriceInputPerM: num(pick("CREW_CLAUDE_PRICE_INPUT_PER_M"), 3),
    claudePriceOutputPerM: num(pick("CREW_CLAUDE_PRICE_OUTPUT_PER_M"), 15),
    claudeTimeoutMs: num(pick("CREW_CLAUDE_TIMEOUT_SEC"), 120) * 1000,
    // An explicit empty DASHSCOPE_API_KEY switches Qwen off.
    qwenApiKey: shared("DASHSCOPE_API_KEY") || null,
    qwenBaseUrl: shared("DASHSCOPE_BASE_URL") || "https://dashscope.aliyuncs.com/compatible-mode/v1",
    qwenModel: shared("QWEN_MODEL") || "qwen-plus",
    // ASSUMED prices (qwen-plus list prices on Alibaba Cloud Model Studio): set the real ones from the console.
    qwenPriceInputPerM: num(pick("CREW_QWEN_PRICE_INPUT_PER_M"), 0.4),
    qwenPriceOutputPerM: num(pick("CREW_QWEN_PRICE_OUTPUT_PER_M"), 1.2),
    metaPricesAssumed: !pick("META_PRICE_INPUT_PER_M") || !pick("META_PRICE_OUTPUT_PER_M"),
    claudePricesAssumed: !pick("CREW_CLAUDE_PRICE_INPUT_PER_M") || !pick("CREW_CLAUDE_PRICE_OUTPUT_PER_M"),
    qwenPricesAssumed: !pick("CREW_QWEN_PRICE_INPUT_PER_M") || !pick("CREW_QWEN_PRICE_OUTPUT_PER_M"),
    budgetUsd: num(pick("CREW_BUDGET_USD"), 3),
    hours: num(pick("CREW_HOURS"), 6),
    pollMinutes: num(pick("CREW_POLL_MINUTES"), 5),
    supabaseUrl: supa("SUPABASE_URL"),
    supabaseKey: supa("SUPABASE_SERVICE_ROLE_KEY"),
    intakeEnvPath,
    mainCheckout: pick("CREW_MAIN_CHECKOUT") || "/Users/aisandbox/Documents/heinzel",
    worktreesDir: pick("CREW_WORKTREES") || resolve(REPO_DIR, "..", "heinzel-worktrees"),
    repoDir: pick("CREW_REPO") || REPO_DIR,
    logsDir: pick("CREW_LOGS") || join(CREW_DIR, "logs"),
    stateDir: pick("CREW_STATE_DIR") || join(CREW_DIR, "state"),
    fixTimeoutMs: num(pick("CREW_FIX_TIMEOUT_MIN"), 25) * 60_000,
    checkTimeoutMs: num(pick("CREW_CHECK_TIMEOUT_MIN"), 10) * 60_000,
    reviewTimeoutMs: num(pick("CREW_REVIEW_TIMEOUT_MIN"), 15) * 60_000,
    sonarWaitMs: num(pick("CREW_SONAR_WAIT_MIN"), 8) * 60_000,
    sonarPollMs: num(pick("CREW_SONAR_POLL_SEC"), 30) * 1000,
    previewPattern: pick("CREW_PREVIEW_PATTERN") || "https://{project}-git-{branch}-{team}.vercel.app",
    githubRepo: pick("CREW_GITHUB_REPO") || "haodaz/heinzel",
    sonarProject: pick("CREW_SONAR_PROJECT") || "haodaz_heinzel",
    fakeDelayMs: num(pick("CREW_FAKE_DELAY_MS"), 0),
  };
}
