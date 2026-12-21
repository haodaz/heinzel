// Release tiers, per project, from crew/release-policy.json (the owner edits it; later from her workspace).
//   auto:    a small bug or copy/translation fix in a demo product that passed every check -> the crew merges it
//            into main itself, then SonarQube on main is the final gate (a failed gate reverts the merge).
//   approve: everything else stays on its branch with the preview and compare links and waits for 好大壮.
// The decision is pure: the same inputs give the same tier and reasons, which go into crew_steps and the report.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CREW_DIR } from "./config.ts";
import type { Kind } from "./types.ts";

export type Tier = "auto" | "approve";

export interface ProjectPolicy {
  tier: Tier;
  vercelProject: string | null;
  liveUrl: string | null;
}

export interface ReleasePolicy {
  version: number;
  autoRelease: boolean;
  vercelTeam: string;
  auto: { kinds: string[]; maxFiles: number; maxChangedLines: number };
  protectedPaths: string[];
  projects: Record<string, ProjectPolicy>;
}

export const POLICY_PATH = join(CREW_DIR, "release-policy.json");

const APPROVE_ONLY: ProjectPolicy = { tier: "approve", vercelProject: null, liveUrl: null };

/** Reads and checks the policy file; anything missing or odd falls back to the safe side (approve). */
export function parsePolicy(raw: unknown): ReleasePolicy {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const auto = (o.auto && typeof o.auto === "object" ? o.auto : {}) as Record<string, unknown>;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : d);
  const projects: Record<string, ProjectPolicy> = {};
  for (const [id, p] of Object.entries((o.projects ?? {}) as Record<string, Record<string, unknown>>)) {
    projects[id] = {
      tier: p?.tier === "auto" ? "auto" : "approve",
      vercelProject: typeof p?.vercelProject === "string" && p.vercelProject ? p.vercelProject : null,
      liveUrl: typeof p?.liveUrl === "string" && p.liveUrl.startsWith("https://") ? p.liveUrl : null,
    };
  }
  return {
    version: num(o.version, 1),
    autoRelease: o.autoRelease === true,
    vercelTeam: typeof o.vercelTeam === "string" && o.vercelTeam ? o.vercelTeam : "elodie1",
    auto: {
      kinds: Array.isArray(auto.kinds) ? auto.kinds.filter((k): k is string => typeof k === "string") : [],
      maxFiles: num(auto.maxFiles, 0),
      maxChangedLines: num(auto.maxChangedLines, 0),
    },
    protectedPaths: Array.isArray(o.protectedPaths) ? o.protectedPaths.filter((p): p is string => typeof p === "string") : [],
    projects,
  };
}

export function loadPolicy(path = POLICY_PATH): ReleasePolicy {
  return parsePolicy(JSON.parse(readFileSync(path, "utf8")));
}

export function projectPolicy(policy: ReleasePolicy, projectId: string): ProjectPolicy {
  return policy.projects[projectId] ?? APPROVE_ONLY;
}

export interface DiffStat {
  files: number;
  changedLines: number;
  paths: string[];
}

export interface DecisionInput {
  projectId: string;
  folder: string;
  kind: Kind;
  copy: boolean;
  checksPassed: boolean;
  reviewVerdict: "pass" | "fail" | "unknown";
  checkerConfident: boolean;
  diff: DiffStat;
}

export interface Decision {
  tier: Tier;
  /** Why: every rule that sent it to approval, or the reasons it may go out by itself. */
  reasons: string[];
  diff: DiffStat;
}

/** auto only when every rule allows it; each rule that does not adds its reason and makes it approve. */
export function decideRelease(policy: ReleasePolicy, input: DecisionInput): Decision {
  const project = projectPolicy(policy, input.projectId);
  const changeKind = input.copy ? "copy" : input.kind;
  const { files, changedLines, paths } = input.diff;
  const blockers: string[] = [];
  if (!policy.autoRelease) blockers.push("automatic releases are switched off in release-policy.json");
  if (project.tier !== "auto") blockers.push(`${input.projectId} always waits for approval`);
  if (!policy.auto.kinds.includes(changeKind)) blockers.push(`a ${changeKind === "iteration" ? "new feature or change" : changeKind} needs approval (auto: ${policy.auto.kinds.join(", ") || "none"})`);
  if (!input.checksPassed) blockers.push("lint, typecheck or tests did not pass");
  if (input.reviewVerdict !== "pass") blockers.push(`Tirion review: ${input.reviewVerdict}`);
  if (!input.checkerConfident) blockers.push("the checker is not sure");
  if (files === 0) blockers.push("no change to release");
  if (files > policy.auto.maxFiles) blockers.push(`${files} files changed (auto: at most ${policy.auto.maxFiles})`);
  if (changedLines > policy.auto.maxChangedLines) blockers.push(`${changedLines} lines changed (auto: at most ${policy.auto.maxChangedLines})`);
  const folder = `${input.folder.replace(/\/+$/, "")}/`;
  const outside = paths.filter((p) => !p.startsWith(folder));
  if (outside.length) blockers.push(`changes outside ${folder}: ${outside.slice(0, 3).join(", ")}`);
  const guarded = paths.filter((p) => policy.protectedPaths.some((g) => p === g || p.startsWith(g)));
  if (guarded.length) blockers.push(`touches protected paths: ${guarded.slice(0, 3).join(", ")}`);
  if (blockers.length) return { tier: "approve", reasons: blockers, diff: input.diff };
  return {
    tier: "auto",
    reasons: [
      `small ${changeKind === "copy" ? "copy/translation" : "bug"} fix in ${input.projectId}`,
      `${files} file(s), ${changedLines} line(s) (limits ${policy.auto.maxFiles} / ${policy.auto.maxChangedLines})`,
      "lint, typecheck, tests and the Tirion review passed",
    ],
    diff: input.diff,
  };
}
