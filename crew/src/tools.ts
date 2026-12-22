// What the crew does outside the model: git worktrees, Claude Code, the project's checks, Tirion and SonarQube.
// RealTools runs the programs; FakeTools pretends (dry runs and tests) and counts what it was asked to do.

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Config } from "./config.ts";
import type { FixRunner } from "./agents.ts";
import type { DiffStat } from "./policy.ts";
import type { CheckCommand, CheckOutcome, FixOutcome, PushOutcome, ReleaseOutcome, RevertOutcome, SonarGate } from "./types.ts";

export interface Links {
  compareUrl: string;
  previewUrl: string | null;
}

export interface Tools extends FixRunner {
  readonly kind: string;
  prepareWorktree(input: { branch: string; folder: string }): Promise<{ worktree: string; note: string }>;
  /** Frees disk once a request is released and verified (the branch stays). Optional. */
  removeWorktree?(worktree: string): Promise<void>;
  commitAndPush(input: { worktree: string; folder: string; branch: string; message: string; links: Links }): Promise<PushOutcome>;
  runChecks(input: { worktree: string; folder: string; attempt: number }): Promise<CheckCommand[]>;
  review(input: { worktree: string; folder: string; brief: string }): Promise<CheckOutcome["review"]>;
  sonar(input: { branch: string }): Promise<string>;
  /** Files and lines the branch changes against main. */
  diffStat(input: { worktree: string; folder: string }): Promise<DiffStat>;
  /** Merges the branch into main (--no-ff) and pushes main. Safe to repeat: an existing release merge is found, not redone. */
  release(input: { worktree: string; branch: string; message: string }): Promise<ReleaseOutcome>;
  /** SonarQube's quality gate for the analysis of this commit on main (waits a while for the analysis). */
  sonarGate(input: { sha: string; attempt: number }): Promise<SonarGate>;
  /** Reverts a release merge on main (git revert -m 1) and pushes. Safe to repeat. */
  revert(input: { worktree: string; branch: string; sha: string; message: string }): Promise<RevertOutcome>;
}

export function compareUrl(repo: string, branch: string): string {
  return `https://github.com/${repo}/compare/main...${branch}`;
}

/** Vercel's slug of a branch: lower case, anything but a-z 0-9 and "-" becomes "-", no repeats, no dash at either end. */
export function vercelSlug(branch: string): string {
  return branch
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export const DEFAULT_PREVIEW_PATTERN = "https://{project}-git-{branch}-{team}.vercel.app";

/**
 * Vercel's branch preview address: the pattern filled in with the Vercel project, the branch slug and the team slug.
 * A host label longer than 63 characters is shortened the way Vercel does it (vercel/community discussion #472):
 * cut to 61 - len(suffix) characters, then "-<first 6 hex of sha256('git-' + branch + project)>-<team>".
 * Null when the product has no Vercel project.
 */
export function previewUrl(pattern: string, vercelProject: string | null, branch: string, team: string): string | null {
  if (!vercelProject) return null;
  const url = pattern.replace("{project}", vercelProject).replace("{branch}", vercelSlug(branch)).replace("{team}", team);
  const match = /^(https:\/\/)([^./]+)(\..*)$/.exec(url);
  if (!match || match[2].length < 64) return url;
  const hash = createHash("sha256").update(`git-${branch}${vercelProject}`).digest("hex").slice(0, 6);
  const suffix = `${hash}-${team}`;
  return `${match[1]}${match[2].slice(0, 61 - suffix.length)}-${suffix}${match[3]}`;
}

/** heinzel/HZ-0007-short-ascii-slug (from the title; Chinese-only titles fall back to the kind). */
export function branchName(requestNumber: number | null, title: string, fallback: string): string {
  const number = `HZ-${String(requestNumber ?? 0).padStart(4, "0")}`;
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .split("-")
      .filter(Boolean)
      .slice(0, 5)
      .join("-")
      .slice(0, 40)
      .replace(/-+$/, "") || fallback;
  return `heinzel/${number}-${slug}`;
}

interface Run {
  code: number | null;
  out: string;
  timedOut: boolean;
}

/** Runs a program (no shell) with a timeout; keeps the last 20 kB of output. */
export function run(command: string, args: string[], { cwd, timeoutMs = 600_000, env }: { cwd?: string; timeoutMs?: number; env?: NodeJS.ProcessEnv } = {}): Promise<Run> {
  return new Promise((resolve) => {
    let out = "";
    let timedOut = false;
    const child = spawn(command, args, { cwd, env: env ?? process.env, stdio: ["ignore", "pipe", "pipe"] });
    const keep = (chunk: Buffer) => {
      out = (out + chunk.toString("utf8")).slice(-20_000);
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 5000).unref();
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: null, out: `${out}\n${error.message}`, timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out, timedOut });
    });
  });
}

export function claudePrompt(folder: string, brief: string, previousReasons: string[]): string {
  return [
    `You are fixing one request in the "${folder}" project of the Heinzel repository. You are in its folder; stay in it.`,
    "",
    "TASK BRIEF:",
    brief,
    ...(previousReasons.length ? ["", "THE CHECKER SENT AN EARLIER TRY BACK FOR THESE REASONS (fix them):", ...previousReasons.map((r) => `- ${r}`)] : []),
    "",
    "RULES:",
    "- One focused change for this request only. Do not touch other projects or unrelated code.",
    "- Add or update a test that shows the change.",
    "- Run the project's own checks before you finish: npm run lint, npm run typecheck, npm test.",
    "- Do not commit, push, install packages or change lockfiles. The crew commits for you.",
    "- End with two or three sentences saying what you changed and how you checked it.",
  ].join("\n");
}

export function reviewPrompt(folder: string, brief: string): string {
  return [
    `Review the change on this branch in "${folder}" against its brief. Read the diff with \`git diff origin/main...HEAD -- ${folder}\`.`,
    "Do not edit any file. Check: does it do what the brief asks, only that, with a test, and without new bugs, security problems or code smells SonarQube would flag?",
    "",
    "BRIEF:",
    brief,
    "",
    "Finish with the reasons as lines starting with '- ' and the last line exactly `VERDICT: PASS` or `VERDICT: FAIL`.",
  ].join("\n");
}

/** Reads Tirion's final message: the VERDICT line and the '- ' reason lines. */
export function parseReview(text: string): CheckOutcome["review"] {
  const verdicts = [...text.matchAll(/VERDICT:\s*(PASS|FAIL)/gi)];
  const last = verdicts.at(-1)?.[1]?.toUpperCase();
  const reasons = text
    .split(/\r?\n/)
    .filter((l) => /^\s*[-*] /.test(l))
    .map((l) => l.replace(/^\s*[-*] /, "").trim())
    .slice(0, 12);
  return { verdict: last === "PASS" ? "pass" : last === "FAIL" ? "fail" : "unknown", reasons };
}

export class RealTools implements Tools {
  readonly kind = "real";
  private readonly config: Config;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(config: Config, { fetchImpl = fetch, sleep }: { fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void> } = {}) {
    this.config = config;
    this.fetchImpl = fetchImpl;
    this.sleep = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  private git(args: string[], cwd = this.config.repoDir, timeoutMs = 120_000) {
    return run("git", args, { cwd, timeoutMs });
  }

  /** The newest commit on origin/main whose message contains `text` (fixed string), or null. */
  private async findOnMain(worktree: string, text: string): Promise<string | null> {
    const r = await this.git(["log", "origin/main", "-n", "1", "--format=%H", "--fixed-strings", `--grep=${text}`], worktree);
    return r.code === 0 && r.out.trim() ? r.out.trim() : null;
  }

  async removeWorktree(worktree: string): Promise<void> {
    await this.git(["worktree", "remove", "--force", worktree]);
    await this.git(["worktree", "prune"]);
  }

  async diffStat({ worktree }: { worktree: string; folder: string }): Promise<DiffStat> {
    await this.git(["fetch", "origin", "main"], worktree);
    const r = await this.git(["diff", "--numstat", "origin/main...HEAD"], worktree);
    if (r.code !== 0) throw new Error(`git diff --numstat failed: ${r.out.slice(-300)}`);
    const rows = r.out.split("\n").filter(Boolean).map((l) => l.split("\t"));
    // Binary files show "-": count them as big, so they always need approval.
    const lines = (v: string) => (v === "-" ? 1000 : Number(v) || 0);
    return { files: rows.length, changedLines: rows.reduce((n, [a, d]) => n + lines(a) + lines(d), 0), paths: rows.map((x) => x.slice(2).join("\t")) };
  }

  /** Puts the worktree back on its branch after working on a detached main. */
  private async backTo(worktree: string, branch: string): Promise<void> {
    await this.git(["checkout", "--quiet", branch], worktree);
  }

  async release({ worktree, branch, message }: { worktree: string; branch: string; message: string }): Promise<ReleaseOutcome> {
    const marker = message.split("\n")[0].slice(0, 60);
    for (let tryNo = 1; tryNo <= 3; tryNo++) {
      const fetched = await this.git(["fetch", "origin", "main"], worktree);
      if (fetched.code !== 0) return { merged: false, sha: null, note: `git fetch failed: ${fetched.out.slice(-200)}` };
      const existing = await this.findOnMain(worktree, marker);
      if (existing) return { merged: true, sha: existing, note: "already merged into main (resumed)" };
      const detached = await this.git(["checkout", "--quiet", "--detach", "origin/main"], worktree);
      if (detached.code !== 0) return { merged: false, sha: null, note: `could not check out main: ${detached.out.slice(-200)}` };
      const merged = await this.git(["merge", "--no-ff", "-m", message, branch], worktree);
      if (merged.code !== 0) {
        await this.git(["merge", "--abort"], worktree);
        await this.backTo(worktree, branch);
        return { merged: false, sha: null, note: `merge with main failed (conflict?): ${merged.out.slice(-200)}` };
      }
      const sha = (await this.git(["rev-parse", "HEAD"], worktree)).out.trim();
      const pushed = await this.git(["push", "origin", "HEAD:main"], worktree, 180_000);
      await this.backTo(worktree, branch);
      if (pushed.code === 0) return { merged: true, sha, note: `merged into main with --no-ff and pushed${tryNo > 1 ? ` (try ${tryNo}, main had moved)` : ""}` };
    }
    return { merged: false, sha: null, note: "pushing main was refused three times (main kept moving or no access)" };
  }

  async revert({ worktree, branch, sha, message }: { worktree: string; branch: string; sha: string; message: string }): Promise<RevertOutcome> {
    const marker = `This reverts commit ${sha}`;
    for (let tryNo = 1; tryNo <= 3; tryNo++) {
      const fetched = await this.git(["fetch", "origin", "main"], worktree);
      if (fetched.code !== 0) return { reverted: false, sha: null, note: `git fetch failed: ${fetched.out.slice(-200)}` };
      const existing = await this.findOnMain(worktree, marker);
      if (existing) return { reverted: true, sha: existing, note: "already reverted on main (resumed)" };
      await this.git(["checkout", "--quiet", "--detach", "origin/main"], worktree);
      const reverted = await this.git(["revert", "-m", "1", "--no-commit", sha], worktree);
      const committed = reverted.code === 0 ? await this.git(["commit", "-m", `${message}\n\n${marker}.`], worktree) : reverted;
      if (committed.code !== 0) {
        await this.git(["revert", "--abort"], worktree);
        await this.backTo(worktree, branch);
        return { reverted: false, sha: null, note: `git revert failed: ${committed.out.slice(-200)}` };
      }
      const revertSha = (await this.git(["rev-parse", "HEAD"], worktree)).out.trim();
      const pushed = await this.git(["push", "origin", "HEAD:main"], worktree, 180_000);
      await this.backTo(worktree, branch);
      if (pushed.code === 0) return { reverted: true, sha: revertSha, note: `reverted with git revert -m 1 and pushed${tryNo > 1 ? ` (try ${tryNo})` : ""}` };
    }
    return { reverted: false, sha: null, note: "pushing the revert to main was refused three times" };
  }

  private async sonarJson<T>(path: string): Promise<T> {
    const response = await this.fetchImpl(`https://sonarcloud.io/api/${path}`);
    if (!response.ok) throw new Error(`SonarCloud ${path.split("?")[0]}: HTTP ${response.status}`);
    return (await response.json()) as T;
  }

  /** One look: the analysis of exactly this commit on main, and its quality gate. */
  async sonarGateOnce(sha: string): Promise<SonarGate> {
    const key = encodeURIComponent(this.config.sonarProject);
    try {
      const list = await this.sonarJson<{ analyses?: { key: string; date: string; revision?: string }[] }>(`project_analyses/search?project=${key}&branch=main&ps=50`);
      const analysis = list.analyses?.find((a) => a.revision === sha);
      if (!analysis) return { state: "pending", reason: `no SonarQube analysis of ${sha.slice(0, 7)} on main yet`, analysis: null };
      const gate = await this.sonarJson<{ projectStatus?: { status?: string; conditions?: { status: string; metricKey: string; comparator?: string; errorThreshold?: string; actualValue?: string }[] } }>(
        `qualitygates/project_status?analysisId=${encodeURIComponent(analysis.key)}`,
      );
      const status = gate.projectStatus?.status ?? "NONE";
      if (status === "OK") return { state: "ok", reason: `SonarQube quality gate OK on main at ${sha.slice(0, 7)}`, analysis: analysis.key };
      if (status === "ERROR" || status === "WARN") {
        const failed = (gate.projectStatus?.conditions ?? [])
          .filter((c) => c.status !== "OK")
          .map((c) => `${c.metricKey} ${c.actualValue ?? "?"} (limit ${c.comparator ?? ""} ${c.errorThreshold ?? "?"})`.replace(/\s+/g, " "));
        return { state: "error", reason: `SonarQube quality gate ${status} on main at ${sha.slice(0, 7)}: ${failed.join("; ") || "no condition details"}`, analysis: analysis.key };
      }
      return { state: "pending", reason: `SonarQube gate for ${sha.slice(0, 7)} is ${status}`, analysis: analysis.key };
    } catch (error) {
      return { state: "pending", reason: `SonarQube not reachable: ${(error as Error).message}`, analysis: null };
    }
  }

  async sonarGate({ sha }: { sha: string; attempt: number }): Promise<SonarGate> {
    const looks = 1 + Math.floor(this.config.sonarWaitMs / Math.max(this.config.sonarPollMs, 1));
    for (let look = 1; ; look++) {
      const gate = await this.sonarGateOnce(sha);
      if (gate.state !== "pending" || look >= looks) return gate;
      await this.sleep(this.config.sonarPollMs);
    }
  }

  async prepareWorktree({ branch, folder }: { branch: string; folder: string }): Promise<{ worktree: string; note: string }> {
    const worktree = join(this.config.worktreesDir, branch.replace(/\//g, "__"));
    mkdirSync(this.config.worktreesDir, { recursive: true });
    const notes: string[] = [];
    if (existsSync(join(worktree, ".git"))) {
      notes.push("worktree already there (resumed)");
    } else {
      await this.git(["fetch", "origin", "main"]);
      const hasBranch = (await this.git(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`])).code === 0;
      const added = hasBranch
        ? await this.git(["worktree", "add", worktree, branch])
        : await this.git(["worktree", "add", "-b", branch, worktree, "origin/main"]);
      if (added.code !== 0) throw new Error(`git worktree add failed: ${added.out.slice(-400)}`);
      notes.push(hasBranch ? "worktree added for the existing branch" : "worktree and branch created from origin/main");
    }
    // node_modules: an APFS copy-on-write clone of the main checkout's, so it costs almost no disk.
    const from = join(this.config.mainCheckout, folder, "node_modules");
    const to = join(worktree, folder, "node_modules");
    if (existsSync(from) && !existsSync(to)) {
      const cloned = await run("cp", ["-cR", from, to], { timeoutMs: 300_000 });
      notes.push(cloned.code === 0 ? "node_modules cloned" : "node_modules clone failed (checks may fail)");
    }
    return { worktree, note: notes.join("; ") };
  }

  async fix({ worktree, folder, brief, previousReasons }: { worktree: string; folder: string; brief: string; previousReasons: string[] }): Promise<FixOutcome> {
    const args = [
      "-p",
      claudePrompt(folder, brief, previousReasons),
      "--permission-mode",
      "acceptEdits",
      "--permission-prompts",
      "none",
      "--output-format",
      "json",
      "--no-session-persistence",
      "--allowedTools",
      "Read,Edit,Write,Glob,Grep,Bash(npm test:*),Bash(npm run lint:*),Bash(npm run typecheck:*),Bash(npx vitest:*),Bash(git diff:*),Bash(git status:*)",
      "--disallowedTools",
      "Bash(git commit:*),Bash(git push:*),Bash(npm install:*),Bash(rm:*),WebFetch,WebSearch",
    ];
    const result = await run("claude", args, { cwd: join(worktree, folder), timeoutMs: this.config.fixTimeoutMs });
    if (result.timedOut) return { ok: false, summary: `Claude Code timed out after ${this.config.fixTimeoutMs / 60_000} min`, costUsd: 0 };
    try {
      const parsed = JSON.parse(result.out.slice(result.out.indexOf("{"))) as { result?: string; is_error?: boolean; total_cost_usd?: number };
      return { ok: result.code === 0 && parsed.is_error !== true, summary: (parsed.result ?? "").slice(0, 1500), costUsd: parsed.total_cost_usd ?? 0 };
    } catch {
      return { ok: false, summary: `Claude Code exited ${result.code}: ${result.out.slice(-500)}`, costUsd: 0 };
    }
  }

  async commitAndPush({ worktree, folder, branch, message, links }: { worktree: string; folder: string; branch: string; message: string; links: Links }): Promise<PushOutcome> {
    const status = await this.git(["status", "--porcelain"], worktree);
    const stray = status.out
      .split("\n")
      .filter(Boolean)
      .map((l) => l.slice(3))
      .filter((p) => !p.startsWith(`${folder}/`));
    await this.git(["add", "-A", "--", folder], worktree);
    const staged = (await this.git(["diff", "--cached", "--quiet"], worktree)).code !== 0;
    let committed = false;
    if (staged) {
      const c = await this.git(["commit", "-m", message], worktree);
      if (c.code !== 0) throw new Error(`git commit failed: ${c.out.slice(-400)}`);
      committed = true;
    }
    const ahead = (await this.git(["rev-list", "--count", "origin/main..HEAD"], worktree)).out.trim();
    if (ahead === "0") return { committed, pushed: false, sha: null, ...links, note: "no change to commit" };
    const sha = (await this.git(["rev-parse", "--short", "HEAD"], worktree)).out.trim();
    const pushed = await this.git(["push", "origin", `${branch}:${branch}`], worktree, 180_000);
    return {
      committed,
      pushed: pushed.code === 0,
      sha,
      ...links,
      note: [pushed.code === 0 ? "pushed" : `push failed: ${pushed.out.slice(-300)}`, stray.length ? `left outside ${folder}/ uncommitted: ${stray.slice(0, 5).join(", ")}` : ""]
        .filter(Boolean)
        .join("; "),
    };
  }

  async runChecks({ worktree, folder }: { worktree: string; folder: string }): Promise<CheckCommand[]> {
    const dir = join(worktree, folder);
    const scripts = (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
    const results: CheckCommand[] = [];
    for (const name of ["lint", "typecheck", "test"]) {
      if (!scripts[name]) continue;
      const r = await run("npm", name === "test" ? ["test"] : ["run", name], { cwd: dir, timeoutMs: this.config.checkTimeoutMs, env: { ...process.env, CI: "1" } });
      results.push({ name, ok: r.code === 0, tail: (r.timedOut ? "timed out\n" : "") + r.out.slice(-1500) });
    }
    return results;
  }

  async review({ worktree, folder, brief }: { worktree: string; folder: string; brief: string }): Promise<CheckOutcome["review"]> {
    const dir = mkdtempSync(join(tmpdir(), "heinzel-review-"));
    const outFile = join(dir, "review.txt");
    try {
      const r = await run(
        "tirion",
        ["-C", worktree, "--access", "auto", "--mode", "ask", "--prompt", reviewPrompt(folder, brief), "--format", "text", "-q", "-o", outFile],
        { timeoutMs: this.config.reviewTimeoutMs },
      );
      const text = existsSync(outFile) ? readFileSync(outFile, "utf8") : r.out;
      const review = parseReview(text);
      if (review.verdict === "unknown") review.reasons.push(r.timedOut ? "Tirion timed out" : `Tirion exited ${r.code}: ${r.out.slice(-200)}`);
      return review;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async sonar({ branch }: { branch: string }): Promise<string> {
    const base = `https://sonarcloud.io/api/qualitygates/project_status?projectKey=${encodeURIComponent(this.config.sonarProject)}`;
    try {
      const b = await this.fetchImpl(`${base}&branch=${encodeURIComponent(branch)}`);
      if (b.ok) {
        const json = (await b.json()) as { projectStatus?: { status?: string } };
        return `SonarQube quality gate on ${branch}: ${json.projectStatus?.status ?? "unknown"}`;
      }
      const m = await this.fetchImpl(base);
      const main = m.ok ? (((await m.json()) as { projectStatus?: { status?: string } }).projectStatus?.status ?? "unknown") : `HTTP ${m.status}`;
      return `SonarQube has no analysis for this branch (branch/PR analysis needs a paid plan); main is ${main}. Sonar on main after merge is the final gate.`;
    } catch (error) {
      return `SonarQube not reachable (${(error as Error).message}); Sonar on main after merge is the final gate.`;
    }
  }
}

export interface FakeToolsOptions {
  /** Per attempt (1-based index - 1): whether the checks pass. Default: all pass. */
  checksPass?: boolean[];
  delayMs?: number;
  /** What the branch changes (default: 2 files, 24 lines inside the project folder). */
  diff?: (folder: string, worktree: string) => DiffStat;
  /** Whether merging into main works (default: yes). */
  mergeWorks?: boolean;
  /** SonarQube's gate on the merge commit, per attempt (default: ok). */
  sonarGate?: (sha: string, attempt: number) => SonarGate["state"];
}

/** Pretend tools: nothing touches git, Claude Code or Tirion. `calls` counts every action for tests. */
export class FakeTools implements Tools {
  readonly kind = "fake";
  readonly calls: { action: string; key: string }[] = [];
  private readonly options: FakeToolsOptions;

  constructor(options: FakeToolsOptions = {}) {
    this.options = options;
  }

  private async act(action: string, key: string): Promise<void> {
    if (this.options.delayMs) await new Promise((r) => setTimeout(r, this.options.delayMs));
    this.calls.push({ action, key });
  }

  count(action: string): number {
    return this.calls.filter((c) => c.action === action).length;
  }

  async prepareWorktree({ branch, folder }: { branch: string; folder: string }) {
    await this.act("worktree", branch);
    return { worktree: `/tmp/fake-worktrees/${branch.replace(/\//g, "__")}`, note: `pretend worktree for ${folder}/` };
  }
  async diffStat({ worktree, folder }: { worktree: string; folder: string }): Promise<DiffStat> {
    await this.act("diffstat", worktree);
    return this.options.diff?.(folder, worktree) ?? { files: 2, changedLines: 24, paths: [`${folder}/lib/fix.ts`, `${folder}/tests/fix.test.ts`] };
  }
  async release({ branch }: { branch: string }): Promise<ReleaseOutcome> {
    await this.act("release", branch);
    if (this.options.mergeWorks === false) return { merged: false, sha: null, note: "pretend merge conflict with main" };
    return { merged: true, sha: `merge-${branch}`, note: "pretend merge into main (dry run)" };
  }
  async sonarGate({ sha, attempt }: { sha: string; attempt: number }): Promise<SonarGate> {
    await this.act("sonar-gate", sha);
    const state = this.options.sonarGate?.(sha, attempt) ?? "ok";
    const reason =
      state === "ok"
        ? "SonarQube quality gate OK on main (dry run)"
        : state === "error"
          ? "SonarQube quality gate ERROR on main (dry run): new_duplicated_lines_density 3.5 (limit GT 3)"
          : "no SonarQube analysis of the merge commit yet (dry run)";
    return { state, reason, analysis: state === "pending" ? null : `fake-analysis-${attempt}` };
  }
  async revert({ sha }: { sha: string }): Promise<RevertOutcome> {
    await this.act("revert", sha);
    return { reverted: true, sha: `revert-${sha}`, note: "pretend git revert -m 1 and push (dry run)" };
  }
  async fix({ worktree, previousReasons }: { worktree: string; previousReasons: string[] }): Promise<FixOutcome> {
    await this.act("fix", worktree);
    return { ok: true, summary: previousReasons.length ? `Pretend fix, second try: addressed ${previousReasons.length} reason(s).` : "Pretend fix: changed one file and added a test.", costUsd: 0 };
  }
  async commitAndPush({ branch, links }: { branch: string; links: Links }): Promise<PushOutcome> {
    await this.act("push", branch);
    return { committed: true, pushed: true, sha: "f00dbee", ...links, note: "pretend push (dry run)" };
  }
  async runChecks({ worktree, attempt }: { worktree: string; attempt: number }): Promise<CheckCommand[]> {
    await this.act("checks", worktree);
    const pass = this.options.checksPass?.[attempt - 1] ?? true;
    return [
      { name: "lint", ok: true, tail: "ok" },
      { name: "typecheck", ok: true, tail: "ok" },
      { name: "test", ok: pass, tail: pass ? "all tests passed" : "1 test failed: expected 87.5, got 85" },
    ];
  }
  async review({ worktree }: { worktree: string }): Promise<CheckOutcome["review"]> {
    await this.act("review", worktree);
    return { verdict: "pass", reasons: ["pretend review: matches the brief"] };
  }
  async sonar({ branch }: { branch: string }): Promise<string> {
    await this.act("sonar", branch);
    return "SonarQube (dry run): branch analysis not available on the free plan; Sonar on main after merge is the final gate.";
  }
}
