// What the crew does outside the model: git worktrees, Claude Code, the project's checks, Tirion and SonarQube.
// RealTools runs the programs; FakeTools pretends (dry runs and tests) and counts what it was asked to do.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Config } from "./config.ts";
import type { FixRunner } from "./agents.ts";
import type { CheckCommand, CheckOutcome, FixOutcome, PushOutcome } from "./types.ts";

export interface Tools extends FixRunner {
  readonly kind: string;
  prepareWorktree(input: { branch: string; folder: string }): Promise<{ worktree: string; note: string }>;
  commitAndPush(input: { worktree: string; folder: string; branch: string; message: string; projectId: string }): Promise<PushOutcome>;
  runChecks(input: { worktree: string; folder: string; attempt: number }): Promise<CheckCommand[]>;
  review(input: { worktree: string; folder: string; brief: string }): Promise<CheckOutcome["review"]>;
  sonar(input: { branch: string }): Promise<string>;
}

export function compareUrl(repo: string, branch: string): string {
  return `https://github.com/${repo}/compare/main...${branch}`;
}

/** Vercel's preview address for a branch: the pattern with {project} and {branch} (slashes and odd characters become dashes). */
export function previewUrl(pattern: string, projectId: string, branch: string): string {
  const slug = branch.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return pattern.replace("{project}", projectId).replace("{branch}", slug);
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

  constructor(config: Config) {
    this.config = config;
  }

  private git(args: string[], cwd = this.config.repoDir, timeoutMs = 120_000) {
    return run("git", args, { cwd, timeoutMs });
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

  async commitAndPush({ worktree, folder, branch, message, projectId }: { worktree: string; folder: string; branch: string; message: string; projectId: string }): Promise<PushOutcome> {
    const links = { compareUrl: compareUrl(this.config.githubRepo, branch), previewUrl: previewUrl(this.config.previewPattern, projectId, branch) };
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
      const b = await fetch(`${base}&branch=${encodeURIComponent(branch)}`);
      if (b.ok) {
        const json = (await b.json()) as { projectStatus?: { status?: string } };
        return `SonarQube quality gate on ${branch}: ${json.projectStatus?.status ?? "unknown"}`;
      }
      const m = await fetch(base);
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
  repo?: string;
  previewPattern?: string;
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
  async fix({ worktree, previousReasons }: { worktree: string; previousReasons: string[] }): Promise<FixOutcome> {
    await this.act("fix", worktree);
    return { ok: true, summary: previousReasons.length ? `Pretend fix, second try: addressed ${previousReasons.length} reason(s).` : "Pretend fix: changed one file and added a test.", costUsd: 0 };
  }
  async commitAndPush({ branch, projectId }: { branch: string; projectId: string }): Promise<PushOutcome> {
    await this.act("push", branch);
    return {
      committed: true,
      pushed: true,
      sha: "f00dbee",
      compareUrl: compareUrl(this.options.repo ?? "haodaz/heinzel", branch),
      previewUrl: previewUrl(this.options.previewPattern ?? "https://{project}-git-{branch}-haodaz.vercel.app", projectId, branch),
      note: "pretend push (dry run)",
    };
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
