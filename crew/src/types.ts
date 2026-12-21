// Shared shapes of the night crew.

export const KINDS = ["bug", "iteration", "taste", "vague", "question", "message"] as const;
export type Kind = (typeof KINDS)[number];

export const AGENTS = ["triage", "dispatcher", "fixer", "checker", "analyst", "reporter", "crew"] as const;
export type AgentId = (typeof AGENTS)[number];

/** A request as the intake app stores it (columns from migrations 0001–0003; the 0003 ones may be missing). */
export interface CrewRequest {
  id: string;
  requestNumber: number | null;
  createdAt: string;
  sender: string;
  text: string;
  language: "zh" | "en";
  status: string;
  statusNote: string | null;
  projectId: string | null;
  attachments: string[];
  /** Thread under the request (empty before migration 0003). */
  messages: { askedBy: string; author: string; question: string | null; body: string; createdAt: string }[];
  /** The requester's account (migration 0003), for notifications. */
  userId?: string | null;
  /** The crew's release decision (requests.crew_release, migration 0006). */
  release?: ReleaseInfo | null;
}

export type ReleaseState = "releasing" | "released" | "awaiting_approval" | "release_failed" | "reverted";

/** What the crew decided and did about going live; kept on the request so intake can say it in words. */
export interface ReleaseInfo {
  tier: "auto" | "approve";
  state: ReleaseState;
  reasons: string[];
  branch: string;
  previewUrl: string | null;
  compareUrl: string;
  liveUrl: string | null;
  mergeSha: string | null;
  revertSha: string | null;
  sonar: string | null;
  at: string;
}

export interface ReleaseOutcome {
  merged: boolean;
  sha: string | null;
  note: string;
}

export interface SonarGate {
  state: "ok" | "error" | "pending";
  reason: string;
  analysis: string | null;
}

export interface RevertOutcome {
  reverted: boolean;
  sha: string | null;
  note: string;
}

export interface TriageResult {
  kind: Kind;
  projectId: string;
  /** For iterations: small enough for one change tonight. */
  small: boolean;
  /** A copy or translation fix (wording, typo, translation). */
  copy: boolean;
  reason: string;
  /** A follow-up question for the requester (vague, taste), or null. */
  question: string | null;
}

/** One thing for 好大壮 to do this morning, written by the reporter. */
export interface ForYou {
  hz: string | null;
  zh: string;
  en: string;
}

/** Which model wrote a part of the report, and why a fallback was used. */
export interface ModelUse {
  /** "Claude claude-sonnet-5-5", "Meta muse-ember-1.0", "Qwen qwen-plus", "fake model" or "rules". */
  model: string;
  /** Set when the planned model was not used (an earlier hop failed, answered unusably or is off): said in the log and the report. */
  note: string | null;
  claudeCostUsd: number;
  /** The Qwen (DashScope) part of the call's cost (absent in rows written before Qwen was added). */
  qwenCostUsd?: number;
  /** Answers that failed validation and were asked again on the same model, with the validation errors. */
  retried?: string[];
}

export interface Brief {
  branch: string;
  title: string;
  brief: string;
  doneWhen: string[];
}

export interface FixOutcome {
  ok: boolean;
  summary: string;
  costUsd: number;
}

export interface PushOutcome {
  committed: boolean;
  pushed: boolean;
  sha: string | null;
  compareUrl: string;
  previewUrl: string | null;
  note: string;
}

export interface CheckCommand {
  name: string;
  ok: boolean;
  tail: string;
}

export interface CheckOutcome {
  pass: boolean;
  commands: CheckCommand[];
  review: { verdict: "pass" | "fail" | "unknown"; reasons: string[] };
  sonar: string;
  reasons: string[];
}

export type StepStatus = "started" | "done" | "failed";

/** One row of crew_steps: written as "started" before the work, "done"/"failed" after. */
export interface StepRow {
  id: string;
  runId: string;
  requestId: string | null;
  requestNumber: number | null;
  agent: AgentId;
  step: string;
  attempt: number;
  status: StepStatus;
  startedAt: string;
  endedAt: string | null;
  summary: string | null;
  output: unknown;
  costUsd: number;
}

export interface RunRow {
  id: string;
  night: string;
  status: "running" | "finished";
  startedAt: string;
  endsAt: string;
  endedAt: string | null;
  budgetUsd: number;
  mode: string;
}

export interface ReportRow {
  runId: string;
  createdAt: string;
  insight: unknown;
  report: unknown;
  markdown: string;
}
