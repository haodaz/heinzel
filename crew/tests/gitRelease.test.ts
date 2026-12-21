// RealTools' release and revert against a throwaway git "origin" (a bare repository in a temp folder), and its
// SonarQube gate against a fake SonarCloud API. Nothing touches the real remote.

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RealTools } from "../src/tools.ts";
import { testConfig } from "./helpers.ts";

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

function setUp() {
  for (const [k, v] of Object.entries({ GIT_AUTHOR_NAME: "Crew Test", GIT_AUTHOR_EMAIL: "crew@test.invalid", GIT_COMMITTER_NAME: "Crew Test", GIT_COMMITTER_EMAIL: "crew@test.invalid" })) vi.stubEnv(k, v);
  const dir = mkdtempSync(join(tmpdir(), "crew-git-"));
  const origin = join(dir, "origin.git");
  const work = join(dir, "work");
  git(dir, "init", "--quiet", "--bare", "--initial-branch=main", origin);
  git(dir, "clone", "--quiet", origin, work);
  git(work, "symbolic-ref", "HEAD", "refs/heads/main");
  writeFileSync(join(work, "page.txt"), "Recieved\n");
  git(work, "add", ".");
  git(work, "commit", "--quiet", "-m", "start");
  git(work, "push", "--quiet", "origin", "main");
  const branch = "heinzel/HZ-0110-fix-typo";
  git(work, "checkout", "--quiet", "-b", branch);
  writeFileSync(join(work, "page.txt"), "Received\n");
  git(work, "commit", "--quiet", "-am", "Fix typo (HZ-0110)");
  return { origin, work, branch };
}

describe("RealTools release and revert (temp git origin)", () => {
  let repo: ReturnType<typeof setUp>;
  beforeEach(() => {
    repo = setUp();
  });

  it("measures the diff, merges with --no-ff into main, reverts with -m 1, and does neither twice", async () => {
    const tools = new RealTools(testConfig());
    expect(await tools.diffStat({ worktree: repo.work, folder: "." })).toEqual({ files: 1, changedLines: 2, paths: ["page.txt"] });

    const message = `Release ${repo.branch} (HZ-0110): Fix typo\n\nAuto release.`;
    const released = await tools.release({ worktree: repo.work, branch: repo.branch, message });
    expect(released).toMatchObject({ merged: true });
    const mainHead = git(repo.origin, "rev-parse", "main");
    expect(mainHead).toBe(released.sha);
    expect(git(repo.origin, "rev-list", "--parents", "-n", "1", "main").split(" ")).toHaveLength(3); // a real merge commit
    expect(git(repo.origin, "show", "main:page.txt")).toBe("Received");
    expect(git(repo.work, "rev-parse", "--abbrev-ref", "HEAD")).toBe(repo.branch); // back on its branch

    const again = await tools.release({ worktree: repo.work, branch: repo.branch, message });
    expect(again).toMatchObject({ merged: true, sha: mainHead, note: expect.stringMatching(/already merged/) });

    const reverted = await tools.revert({ worktree: repo.work, branch: repo.branch, sha: mainHead, message: "Revert: SonarQube gate failed" });
    expect(reverted).toMatchObject({ reverted: true });
    expect(git(repo.origin, "show", "main:page.txt")).toBe("Recieved");
    expect(git(repo.origin, "log", "-1", "--format=%B", "main")).toContain(`This reverts commit ${mainHead}`);

    const twice = await tools.revert({ worktree: repo.work, branch: repo.branch, sha: mainHead, message: "Revert: SonarQube gate failed" });
    expect(twice).toMatchObject({ reverted: true, sha: reverted.sha, note: expect.stringMatching(/already reverted/) });
    expect(git(repo.origin, "rev-list", "--count", "main")).toBe("4");
  });

  it("aborts and reports a merge conflict without touching main", async () => {
    git(repo.work, "checkout", "--quiet", "main");
    writeFileSync(join(repo.work, "page.txt"), "Recevied\n");
    git(repo.work, "commit", "--quiet", "-am", "someone else");
    git(repo.work, "push", "--quiet", "origin", "main");
    git(repo.work, "checkout", "--quiet", repo.branch);
    const before = git(repo.origin, "rev-parse", "main");
    const result = await new RealTools(testConfig()).release({ worktree: repo.work, branch: repo.branch, message: "Release x" });
    expect(result).toMatchObject({ merged: false, note: expect.stringMatching(/merge with main failed/) });
    expect(git(repo.origin, "rev-parse", "main")).toBe(before);
    expect(git(repo.work, "rev-parse", "--abbrev-ref", "HEAD")).toBe(repo.branch);
  });
});

describe("RealTools SonarQube gate on main (fake SonarCloud)", () => {
  const sonar = (analyses: { key: string; revision: string }[], status: string) =>
    vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.includes("project_analyses/search")) {
        expect(url).toContain("project=haodaz_heinzel&branch=main");
        return new Response(JSON.stringify({ analyses: analyses.map((a) => ({ ...a, date: "2026-12-21" })) }));
      }
      expect(url).toContain("qualitygates/project_status?analysisId=A2");
      return new Response(
        JSON.stringify({ projectStatus: { status, conditions: [{ status: "ERROR", metricKey: "new_duplicated_lines_density", comparator: "GT", errorThreshold: "3", actualValue: "3.5" }] } }),
      );
    });

  it("reads the gate of the analysis of exactly the merge commit", async () => {
    const tools = new RealTools(testConfig(), { fetchImpl: sonar([{ key: "A1", revision: "old" }, { key: "A2", revision: "abc1234def" }], "OK") });
    expect(await tools.sonarGateOnce("abc1234def")).toMatchObject({ state: "ok", analysis: "A2" });
  });

  it("gives the failed conditions as the reason", async () => {
    const tools = new RealTools(testConfig(), { fetchImpl: sonar([{ key: "A2", revision: "abc1234def" }], "ERROR") });
    const gate = await tools.sonarGateOnce("abc1234def");
    expect(gate.state).toBe("error");
    expect(gate.reason).toMatch(/new_duplicated_lines_density 3\.5 \(limit GT 3\)/);
  });

  it("waits and looks again while there is no analysis, then says pending", async () => {
    const fetchImpl = sonar([{ key: "A1", revision: "old" }], "OK");
    const sleep = vi.fn(async () => {});
    const tools = new RealTools(testConfig({ sonarWaitMs: 90_000, sonarPollMs: 30_000 }), { fetchImpl, sleep });
    const gate = await tools.sonarGate({ sha: "abc1234def", attempt: 1 });
    expect(gate.state).toBe("pending");
    expect(sleep).toHaveBeenCalled();
  });
});
