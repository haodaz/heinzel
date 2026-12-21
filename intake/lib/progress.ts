// A ticket's progress timeline (提交 → 分诊 → 修理中 → 检查中 → 已上线 / 等好大壮), shared by the desk's live panel and
// /mine: from the request's status, the crew's release decision (requests.crew_release, migration 0006) and, while
// the night crew runs, its steps (crew_steps). Pure, tested.

import type { MessageKey } from "./i18n/dictionary";
import type { RequestStatus } from "./types";

/** The crew's release decision as intake reads it (only https links are kept). */
export interface CrewRelease {
  tier: "auto" | "approve" | null;
  state: "releasing" | "released" | "awaiting_approval" | "release_failed" | "reverted" | null;
  previewUrl: string | null;
  compareUrl: string | null;
  liveUrl: string | null;
}

/** One crew step for a request, as GET /api/crew/live sends it. */
export interface CrewStepView {
  step: string;
  status: "started" | "done" | "failed";
  at: string;
}

const https = (value: unknown): string | null =>
  typeof value === "string" && value.startsWith("https://") && value.length <= 500 ? value : null;

const TIERS = ["auto", "approve"] as const;
const STATES = ["releasing", "released", "awaiting_approval", "release_failed", "reverted"] as const;

export function parseCrewRelease(value: unknown): CrewRelease | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  return {
    tier: TIERS.find((tier) => tier === raw.tier) ?? null,
    state: STATES.find((state) => state === raw.state) ?? null,
    previewUrl: https(raw.previewUrl),
    compareUrl: https(raw.compareUrl),
    liveUrl: https(raw.liveUrl),
  };
}

export const STAGE_IDS = ["submitted", "triage", "fixing", "checking", "outcome"] as const;
export type StageId = (typeof STAGE_IDS)[number];

export interface Stage {
  id: StageId;
  label: MessageKey;
  state: "done" | "current" | "todo";
}

/** How far a status has got: the index of the stage it is in. */
const STATUS_STAGE: Record<RequestStatus, number> = {
  new: 1,
  triaged: 2,
  in_progress: 2,
  fixing: 2,
  checking: 3,
  needs_you: 4,
  done: 4,
};

/** The stage a crew step shows (later steps win). */
const STEP_STAGE: Record<string, number> = {
  triage: 1,
  brief: 2,
  worktree: 2,
  fix: 2,
  push: 2,
  check: 3,
  decide: 3,
  sonar: 3,
  release: 4,
  revert: 4,
  answer: 4,
  analyst: 2,
  report: 4,
};

function outcomeLabel(status: RequestStatus, release: CrewRelease | null, reached: boolean): MessageKey {
  if (!reached) return "stageOutcome";
  if (release?.state === "released") return "stageReleased";
  if (status === "needs_you" || release?.state === "awaiting_approval" || release?.state === "reverted" || release?.state === "release_failed") {
    return "stageWaiting";
  }
  return "stageDone";
}

export function ticketStages(input: {
  status: RequestStatus;
  release?: CrewRelease | null;
  steps?: readonly CrewStepView[];
}): Stage[] {
  const release = input.release ?? null;
  let at = STATUS_STAGE[input.status];
  for (const step of input.steps ?? []) at = Math.max(at, STEP_STAGE[step.step] ?? 0);
  if (release?.state === "released" || release?.state === "awaiting_approval") at = 4;
  // finished: done, or a decision only 好大壮 can make
  const finished = input.status === "done" || release?.state === "released";
  const labels: Record<StageId, MessageKey> = {
    submitted: "stageSubmitted",
    triage: "stageTriage",
    fixing: "stageFixing",
    checking: "stageChecking",
    outcome: outcomeLabel(input.status, release, at >= 4),
  };
  return STAGE_IDS.map((id, index) => {
    let state: Stage["state"] = "todo";
    if (index < at || (index === at && finished)) state = "done";
    else if (index === at) state = "current";
    return { id, label: labels[id], state };
  });
}

/** The links a requester can open: preview, live page, changes. */
export function releaseLinks(release: CrewRelease | null): { label: MessageKey; href: string }[] {
  if (!release) return [];
  const links: { label: MessageKey; href: string }[] = [];
  if (release.liveUrl && release.state === "released") links.push({ label: "liveLive", href: release.liveUrl });
  if (release.previewUrl) links.push({ label: "livePreview", href: release.previewUrl });
  if (release.compareUrl) links.push({ label: "liveCompare", href: release.compareUrl });
  return links;
}
