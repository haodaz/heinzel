// The night: requests move through the crew one step at a time. Every step writes its crew_steps row as "started"
// before the work and "done" after it, before the next step begins. On restart the crew reads the rows: finished
// steps are skipped, an unfinished one runs again at the same request and step.
//
// Per request:  triage -> brief -> worktree -> fix(n) -> push(n) -> check(n)   (n = 1, 2; a failed check sends it back)
//               -> decide (release-policy.json: auto or approve)
//               -> auto: release (merge into main) -> sonar(m) (quality gate of the merge commit) -> revert if not OK
//               (an owner's answer in the thread of a request the crew stopped at: answer(k), a notification)
// Per night:    analyst -> report

import { OmegaSpendBudgetExceededError } from "@future-agi/omega-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Crew, type ReporterNote } from "./agents.ts";
import type { Config } from "./config.ts";
import { fakeAnswer } from "./fakeBrain.ts";
import { readOwnerIntent } from "./intent.ts";
import { hz, type RunLog } from "./log.ts";
import { MODEL_ROLES, type CrewModel } from "./model.ts";
import { isKnownProject, loadProjects, productRef, projectFolder, projectName, routeProject } from "./projects.ts";
import { analystData, buildReport, reporterData, reportMarkdown, RULES_USE, type MorningReport } from "./report.ts";
import type { RequestSource, StateStore } from "./store.ts";
import { branchName, compareUrl, previewUrl, type Tools } from "./tools.ts";
import { buildNotice, type NoticeKind, type NoticeInput } from "./notify.ts";
import { decideRelease, loadPolicy, projectPolicy, type Decision, type ReleasePolicy } from "./policy.ts";
import type {
  AgentId,
  Brief,
  CheckCommand,
  CrewRequest,
  FixOutcome,
  ModelUse,
  PushOutcome,
  ReleaseInfo,
  ReleaseOutcome,
  RevertOutcome,
  RunRow,
  SonarGate,
  StepRow,
  TriageResult,
} from "./types.ts";

export const MAX_TRIES = 2;
/** SonarQube looks per release (each waits up to CREW_SONAR_WAIT_MIN); still nothing after that: released, unverified. */
export const SONAR_TRIES = 3;
const MAX_TRIAGES = 3;
const MAX_ANSWERS = 10;
const CREW_AUTHOR = "Heinzel 夜班 / night crew";

/** Thrown by a test hook to stand in for `kill -9` at a checkpoint. */
export class SimulatedKill extends Error {
  constructor(point: string) {
    super(`simulated kill at ${point}`);
    this.name = "SimulatedKill";
  }
}

export type Checkpoint = "before" | "after-work" | "done";

/** " · by <model>" for a step summary (the run log line), with why an earlier hop of the chain was passed over. */
export function answeredBy(use: ModelUse | undefined): string {
  if (!use) return "";
  const retried = use.retried?.length ? ` (retried once with the validation errors: ${use.retried.join(" | ")})` : "";
  return ` · by ${use.model}${use.note ? ` (fallback: ${use.note})` : ""}${retried}`;
}

export interface NightDeps {
  config: Config;
  requests: RequestSource;
  state: StateStore;
  tools: Tools;
  log: RunLog;
  /** Builds the model with the night's spend so far (the budget carries over a restart). */
  makeModel: (spentSoFarUsd: number) => CrewModel;
  mode: string;
  /** Called at every checkpoint; a test throws SimulatedKill here. */
  onCheckpoint?: (point: Checkpoint, step: StepRow) => void;
  now?: () => Date;
  /** The release policy (default: crew/release-policy.json). */
  policy?: ReleasePolicy;
}

export interface NextStep {
  step: string;
  agent: AgentId;
  attempt: number;
}

const doneRow = (steps: StepRow[], requestId: string, step: string, attempt: number) =>
  steps.find((s) => s.requestId === requestId && s.step === step && s.attempt === attempt && s.status === "done");
const lastDone = (steps: StepRow[], requestId: string, step: string) =>
  steps.filter((s) => s.requestId === requestId && s.step === step && s.status === "done").sort((a, b) => a.attempt - b.attempt).at(-1);

/** A reply from the owner in a request's thread (intake writes it with asked_by 'owner'). */
export function isOwnerMessage(m: CrewRequest["messages"][number]): boolean {
  return m.askedBy === "owner" || m.author === "好大壮";
}

/** Has the requester answered since the last triage asked (a message from someone other than the crew and the owner)? */
function answeredSince(request: CrewRequest, since: string): boolean {
  return request.messages.some((m) => m.author !== CREW_AUTHOR && !isOwnerMessage(m) && m.createdAt > since && m.body.trim().length > 0);
}

/** After a passing check: the release decision and, for auto, merge -> Sonar on main -> revert if the gate fails. */
function releaseStep(request: CrewRequest, mine: StepRow[]): NextStep | null {
  const decide = doneRow(mine, request.id, "decide", 1);
  if (!decide) return { step: "decide", agent: "checker", attempt: 1 };
  if ((decide.output as { decision: Decision }).decision.tier !== "auto") return null;
  const release = doneRow(mine, request.id, "release", 1);
  if (!release) return { step: "release", agent: "crew", attempt: 1 };
  if (!(release.output as { outcome: ReleaseOutcome }).outcome.merged) return null;
  for (let attempt = 1; attempt <= SONAR_TRIES; attempt++) {
    const sonar = doneRow(mine, request.id, "sonar", attempt);
    if (!sonar) return { step: "sonar", agent: "checker", attempt };
    const state = (sonar.output as { gate: SonarGate }).gate.state;
    if (state === "ok") return null;
    if (state === "error") return doneRow(mine, request.id, "revert", 1) ? null : { step: "revert", agent: "crew", attempt: 1 };
  }
  return null;
}

/** The next step for a request, from its finished steps; null when the crew has nothing (more) to do for it. */
export function nextStep(request: CrewRequest, steps: StepRow[]): NextStep | null {
  const mine = steps.filter((s) => s.requestId === request.id);
  const triage = lastDone(mine, request.id, "triage");
  const startedTriage = mine.find((s) => s.step === "triage" && s.status === "started");
  if (startedTriage) return { step: "triage", agent: "triage", attempt: startedTriage.attempt };
  if (!triage) return request.status === "new" ? { step: "triage", agent: "triage", attempt: 1 } : null;
  const out = triage.output as { route: string; triage: TriageResult };
  if (out.route !== "dispatch") {
    // A vague request is triaged again once the requester has answered the follow-up question.
    if (out.triage.kind === "vague" && triage.attempt < MAX_TRIAGES && answeredSince(request, triage.endedAt ?? triage.startedAt)) {
      return { step: "triage", agent: "triage", attempt: triage.attempt + 1 };
    }
    // Each answer from the owner is passed on to the requester once.
    const answers = Math.min(request.messages.filter(isOwnerMessage).length, MAX_ANSWERS);
    for (let k = 1; k <= answers; k++) if (!doneRow(mine, request.id, "answer", k)) return { step: "answer", agent: "crew", attempt: k };
    return null;
  }
  if (!doneRow(mine, request.id, "brief", 1)) return { step: "brief", agent: "dispatcher", attempt: 1 };
  if (!doneRow(mine, request.id, "worktree", 1)) return { step: "worktree", agent: "dispatcher", attempt: 1 };
  for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
    const fix = doneRow(mine, request.id, "fix", attempt);
    if (!fix) return { step: "fix", agent: "fixer", attempt };
    if ((fix.output as { fix: FixOutcome }).fix.ok === false) {
      if (attempt < MAX_TRIES) continue;
      return null;
    }
    if (!doneRow(mine, request.id, "push", attempt)) return { step: "push", agent: "fixer", attempt };
    const check = doneRow(mine, request.id, "check", attempt);
    if (!check) return { step: "check", agent: "checker", attempt };
    if ((check.output as { pass: boolean }).pass) return releaseStep(request, mine);
  }
  return null;
}

export class Night {
  private readonly d: NightDeps;
  private readonly now: () => Date;
  run: RunRow | null = null;
  private model: CrewModel | null = null;
  private crew: Crew | null = null;
  private steps: StepRow[] = [];
  /** The runs of tonight's night (a resumed one, or another --once): they share the budget. */
  private nightRuns = new Set<string>();
  private readonly policy: ReleasePolicy;
  budgetStopped = false;

  constructor(deps: NightDeps) {
    this.d = deps;
    this.now = deps.now ?? (() => new Date());
    this.policy = deps.policy ?? loadPolicy();
  }

  private get spent(): number {
    return this.model?.spentUsd() ?? 0;
  }

  private say(agent: string, request: string, what: string): void {
    this.d.log.line(agent, request, what, this.spent);
  }

  /** Opens tonight's run, or resumes the one that was running when the process died. */
  async start(hours: number): Promise<RunRow> {
    const open = await this.d.state.openRun();
    this.steps = await this.d.state.listSteps();
    if (open) {
      this.run = open;
    } else {
      const startedAt = this.now();
      const night = startedAt.toISOString().slice(0, 10);
      this.run = {
        id: `night-${startedAt.toISOString().replace(/[-:]/g, "").slice(0, 15)}`,
        night,
        status: "running",
        startedAt: startedAt.toISOString(),
        endsAt: new Date(startedAt.getTime() + hours * 3_600_000).toISOString(),
        endedAt: null,
        budgetUsd: this.d.config.budgetUsd,
        mode: this.d.mode,
      };
      await this.d.state.putRun(this.run);
    }
    // The budget is per night: every run of the same night (a resumed one, or another --once) shares it.
    const sameNight = new Set((await this.d.state.listRuns()).filter((r) => r.night === this.run?.night).map((r) => r.id));
    sameNight.add(this.run.id);
    this.nightRuns = sameNight;
    const spentSoFar = this.steps.filter((s) => sameNight.has(s.runId)).reduce((sum, s) => sum + (s.costUsd || 0), 0);
    this.model = this.d.makeModel(spentSoFar);
    this.crew = new Crew(this.model, this.d.tools);
    const unfinished = this.steps.filter((s) => s.status === "started");
    if (open) {
      this.say("crew", "-", `resuming run ${open.id} (ends ${open.endsAt}); spent so far $${spentSoFar.toFixed(4)} of $${open.budgetUsd}`);
      for (const s of unfinished) this.say("crew", hz(s.requestNumber), `will resume at step ${s.step} (try ${s.attempt}), left unfinished at ${s.startedAt}`);
    } else {
      this.say("crew", "-", `night run ${this.run.id} starts (${this.d.mode}); until ${this.run.endsAt}; budget $${this.run.budgetUsd}`);
    }
    const qwen = this.model.qwen;
    if (qwen.off) this.say("crew", "-", `⚠ Qwen is off (${qwen.off}): the chains skip it`);
    const claudeOff = MODEL_ROLES.map((r) => this.model?.claude[r].off).find((o) => o);
    if (claudeOff) this.say("crew", "-", `⚠ Claude is off (${claudeOff}): every agent starts at the next model`);
    for (const role of MODEL_ROLES) {
      this.say(role, "-", `models: ${[...(this.crew as Crew).hops(role).map((h) => h.label), "rules"].join(" → ")} (all inside the budget)`);
    }
    return this.run;
  }

  /** One step: row "started" -> work -> row "done", each write on storage before going on. */
  private async step(
    request: CrewRequest | null,
    next: NextStep,
    work: (row: StepRow) => Promise<{ summary: string; output: unknown; costUsd?: number }>,
  ): Promise<StepRow> {
    const run = this.run as RunRow;
    const key = request ? request.id : run.id;
    const id = `${key}:${next.step}:${next.attempt}`;
    const existing = this.steps.find((s) => s.id === id);
    const row: StepRow = existing
      ? { ...existing, runId: run.id }
      : {
          id,
          runId: run.id,
          requestId: request?.id ?? null,
          requestNumber: request?.requestNumber ?? null,
          agent: next.agent,
          step: next.step,
          attempt: next.attempt,
          status: "started",
          startedAt: this.now().toISOString(),
          endedAt: null,
          summary: null,
          output: null,
          costUsd: 0,
        };
    if (existing) this.say(next.agent, hz(row.requestNumber), `resuming ${next.step} (try ${next.attempt})`);
    await this.save(row);
    this.d.onCheckpoint?.("before", row);
    const before = this.spent;
    let result: { summary: string; output: unknown; costUsd?: number };
    try {
      result = await work(row);
    } catch (error) {
      if (error instanceof OmegaSpendBudgetExceededError) {
        row.costUsd = (existing?.costUsd ?? 0) + (this.spent - before);
        row.summary = `stopped: budget reached (${error.message.slice(0, 160)})`;
        await this.save(row);
      }
      throw error;
    }
    this.d.onCheckpoint?.("after-work", row);
    row.status = "done";
    row.endedAt = this.now().toISOString();
    row.summary = result.summary.slice(0, 2000);
    row.output = result.output;
    row.costUsd = (existing?.costUsd ?? 0) + Math.max(result.costUsd ?? 0, this.spent - before);
    await this.save(row);
    this.say(next.agent, hz(row.requestNumber), result.summary);
    this.d.onCheckpoint?.("done", row);
    return row;
  }

  private async save(row: StepRow): Promise<void> {
    await this.d.state.putStep(row);
    const i = this.steps.findIndex((s) => s.id === row.id);
    if (i >= 0) this.steps[i] = { ...row };
    else this.steps.push({ ...row });
  }

  /** Processes every request that has work, until each is waiting, finished, or the budget is gone. */
  async cycle(): Promise<number> {
    let done = 0;
    if (this.budgetStopped) return 0;
    const requests = await this.d.requests.listRequests();
    for (const request of requests) {
      for (let next = nextStep(request, this.steps); next; next = nextStep(request, this.steps)) {
        try {
          await this.runRequestStep(request, next);
          done += 1;
        } catch (error) {
          if (error instanceof OmegaSpendBudgetExceededError) {
            this.budgetStopped = true;
            this.say("crew", hz(request.requestNumber), `budget of $${this.run?.budgetUsd} reached: model work stops for tonight; the rest stays as it is and resumes next run`);
            return done;
          }
          throw error;
        }
      }
    }
    return done;
  }

  private async setStatus(request: CrewRequest, status: string, note: string): Promise<void> {
    const set = await this.d.requests.setStatus(request.id, status, note);
    request.status = set;
    request.statusNote = note;
  }

  private briefOf(request: CrewRequest): Brief {
    return (lastDone(this.steps, request.id, "brief")?.output as { brief: Brief }).brief;
  }

  private triageOf(request: CrewRequest): TriageResult {
    return (lastDone(this.steps, request.id, "triage")?.output as { triage: TriageResult }).triage;
  }

  private worktreeOf(request: CrewRequest): string {
    return (lastDone(this.steps, request.id, "worktree")?.output as { worktree: string }).worktree;
  }

  /** Writes a notification for the requester (once per key) and says what happened, for the step summary. */
  private async notify(request: CrewRequest, kind: NoticeKind, input: NoticeInput): Promise<string> {
    const result = await this.d.requests.notify(buildNotice(kind, request, input, this.now()));
    return result === "skipped" ? `notification ${kind} not written (needs migration 0006)` : `requester notified (${kind})`;
  }

  /** The newest release record of a request, from its decide / release / sonar / revert steps. */
  private releaseInfoOf(request: CrewRequest): ReleaseInfo {
    for (const name of ["revert", "sonar", "release", "decide"]) {
      const info = (lastDone(this.steps, request.id, name)?.output as { info?: ReleaseInfo } | undefined)?.info;
      if (info) return { ...info, reasons: [...info.reasons] };
    }
    throw new Error(`no release decision for ${request.id}`);
  }

  private async saveRelease(request: CrewRequest, info: ReleaseInfo): Promise<void> {
    await this.d.requests.setRelease(request.id, info);
    request.release = info;
  }

  private async runRequestStep(request: CrewRequest, next: NextStep): Promise<void> {
    const crew = this.crew as Crew;
    const tag = hz(request.requestNumber);
    const reqData = { hz: tag, sender: request.sender, language: request.language, text: request.text, projectId: request.projectId, attachments: request.attachments, messages: request.messages };
    switch (next.step) {
      case "triage": {
        await this.step(request, next, async () => {
          const projects = loadProjects().map((p) => p.id);
          const suggestedProject = routeProject(null, request.projectId, request.text);
          const products = projects.map((id) => productRef(id));
          const call = await crew.triage({ hz: tag, request: reqData, text: request.text, suggestedProject, projects, products });
          const t = { ...call.value, projectId: routeProject(call.value.projectId, request.projectId, request.text) };
          const known = isKnownProject(t.projectId) && projectFolder(t.projectId) !== null;
          const fixable = known && (t.kind === "bug" || (t.kind === "iteration" && t.small));
          const route = fixable ? "dispatch" : "stop";
          const name = projectName(t.projectId, request.language);
          if (t.projectId !== request.projectId && isKnownProject(t.projectId)) await this.d.requests.setProject(request.id, t.projectId);
          let question = t.question;
          if (t.kind === "vague" && !question) {
            question = request.language === "zh" ? "能说具体一点吗？在哪里、是什么意思、怎样算改好了？" : "Could you say more: where, what it means, and how we know it is done?";
          }
          if (t.kind === "taste" && !question) {
            question = request.language === "zh" ? "这是审美选择，交给产品主创好大壮决定。有参考图或链接吗？" : "A matter of taste for the Product Creator 好大壮. Any references?";
          }
          t.question = t.kind === "vague" || t.kind === "taste" ? question : null;
          let posted = "";
          if (t.question) {
            posted = await this.d.requests.postMessage(request.id, { askedBy: "triage", author: CREW_AUTHOR, question: t.question, body: t.question });
          }
          t.copy = t.copy === true;
          const zh = request.language === "zh";
          let status: string;
          let note: string;
          if (fixable) {
            status = "triaged";
            note = zh ? `${name} · ${t.kind}：${t.reason}。已交给调度。` : `${name} · ${t.kind}: ${t.reason}. Handed to the dispatcher.`;
          } else if (t.kind === "vague") {
            status = "triaged";
            note = zh ? `需要多一点信息：${t.question}` : `We need a little more: ${t.question}`;
          } else if (t.kind === "taste") {
            status = "needs_you";
            note = zh ? `审美选择，交给好大壮。${t.question}` : `A matter of taste for 好大壮. ${t.question}`;
          } else if (t.kind === "message") {
            status = "needs_you";
            note = zh ? "给好大壮的留言，已放到她桌上。" : "A message for 好大壮, left on her desk.";
          } else if (t.kind === "question") {
            status = "needs_you";
            note = zh ? `问题，等好大壮回答：${t.reason}` : `A question for 好大壮: ${t.reason}`;
          } else {
            status = "needs_you";
            note = zh
              ? `${name} · ${t.kind}：${t.reason}。${known ? "改动太大，一晚做不完，" : "不确定是哪个产品，"}等好大壮决定。`
              : `${name} · ${t.kind}: ${t.reason}. ${known ? "Too big for one night" : "Product unclear"}; waiting for 好大壮.`;
          }
          await this.setStatus(request, status, note);
          let notified = "";
          if (t.question) notified = await this.notify(request, "question", { key: `question:${next.attempt}`, detail: t.question });
          else if (status === "needs_you") notified = await this.notify(request, "needs_owner", { key: `needs_owner:triage:${next.attempt}`, detail: note });
          const handoffNote = call.handoff ? `handoff → ${call.handoff.toAgentId}` : fixable ? "routed to dispatcher by policy (no handoff call)" : "no handoff";
          return {
            summary: `${t.kind}${t.kind === "iteration" ? (t.small ? " (small)" : " (large)") : ""}${t.copy ? " (copy)" : ""} · ${t.projectId} · ${t.reason}${t.question ? ` · asked: ${t.question}${posted === "noted" ? " (in status note; threads need migration 0003)" : ""}` : ""} · ${handoffNote} · status ${request.status}${notified ? ` · ${notified}` : ""}${call.fallback ? " · (model answer unusable, rules used)" : ""}${answeredBy(call.use)}`,
            output: { route, triage: t, handoff: call.handoff, fallback: call.fallback, use: call.use },
            costUsd: call.costUsd,
          };
        });
        return;
      }
      case "brief": {
        await this.step(request, next, async () => {
          const t = this.triageOf(request);
          const draft = branchName(request.requestNumber, "", t.kind);
          const folder = projectFolder(t.projectId) as string;
          const product = { ...productRef(t.projectId), folder };
          const ownerIntent = readOwnerIntent(this.d.config.repoDir);
          const call = await crew.dispatch({ hz: tag, kind: t.kind, projectId: t.projectId, folder, request: reqData, branch: draft, product, ownerIntent });
          const branch = branchName(request.requestNumber, call.value.title, t.kind);
          const brief = { ...call.value, branch };
          await this.setStatus(request, "in_progress", request.language === "zh" ? `任务说明已写好：${brief.title}（分支 ${branch}）` : `Brief written: ${brief.title} (branch ${branch})`);
          return {
            summary: `brief "${brief.title}" for ${projectFolder(t.projectId)}/ on ${branch}${call.handoff ? ` · handoff → ${call.handoff.toAgentId}` : ""}${call.fallback ? " · (fallback brief)" : ""}${answeredBy(call.use)}`,
            output: { brief, handoff: call.handoff, use: call.use },
            costUsd: call.costUsd,
          };
        });
        return;
      }
      case "worktree": {
        await this.step(request, next, async () => {
          const t = this.triageOf(request);
          const brief = this.briefOf(request);
          const folder = projectFolder(t.projectId) as string;
          const { worktree, note } = await this.d.tools.prepareWorktree({ branch: brief.branch, folder });
          return { summary: `worktree ${worktree} (${folder}/): ${note}`, output: { worktree, folder, branch: brief.branch } };
        });
        return;
      }
      case "fix": {
        await this.step(request, next, async () => {
          const t = this.triageOf(request);
          const brief = this.briefOf(request);
          const folder = projectFolder(t.projectId) as string;
          const previous = next.attempt > 1 ? this.reasonsBefore(request, next.attempt) : [];
          const zh = request.language === "zh";
          await this.setStatus(request, "fixing", zh ? `Claude Code 正在 ${brief.branch} 上修改（第 ${next.attempt} 次）` : `Claude Code is working on ${brief.branch} (try ${next.attempt})`);
          const briefText = `${brief.title}\n\n${brief.brief}\n\nDone when:\n${brief.doneWhen.map((d) => `- ${d}`).join("\n")}`;
          const notified = next.attempt === 1 ? await this.notify(request, "fixing", { key: "fixing" }) : "";
          const call = await crew.fix({ hz: tag, worktree: this.worktreeOf(request), folder, brief: briefText, previousReasons: previous });
          let failedNote = "";
          if (!call.value.ok && next.attempt >= MAX_TRIES) {
            await this.setStatus(request, "needs_you", zh ? `Claude Code 两次都没完成：${call.value.summary.slice(0, 300)}` : `Claude Code did not finish twice: ${call.value.summary.slice(0, 300)}`);
            failedNote = await this.notify(request, "failed", { key: "failed", detail: call.value.summary.slice(0, 300) });
          }
          return {
            summary: `Claude Code try ${next.attempt}: ${call.value.ok ? "finished" : "did not finish"} · ${call.value.summary.replace(/\s+/g, " ").slice(0, 240)}${call.handoff ? ` · handoff → ${call.handoff.toAgentId}` : ""}${notified ? ` · ${notified}` : ""}${failedNote ? ` · ${failedNote}` : ""}`,
            output: { fix: call.value, previousReasons: previous, handoff: call.handoff },
          };
        });
        return;
      }
      case "push": {
        await this.step(request, next, async () => {
          const t = this.triageOf(request);
          const brief = this.briefOf(request);
          const folder = projectFolder(t.projectId) as string;
          const push = await this.d.tools.commitAndPush({
            worktree: this.worktreeOf(request),
            folder,
            branch: brief.branch,
            message: `${brief.title} (${tag})\n\nHeinzel night crew, try ${next.attempt}. Requested by ${request.sender}.`,
            links: {
              compareUrl: compareUrl(this.d.config.githubRepo, brief.branch),
              previewUrl: previewUrl(this.d.config.previewPattern, projectPolicy(this.policy, t.projectId).vercelProject, brief.branch, this.policy.vercelTeam),
            },
          });
          return { summary: `${push.committed ? `committed ${push.sha}` : "nothing new to commit"} · ${push.note} · ${push.compareUrl}`, output: { push } };
        });
        return;
      }
      case "check": {
        await this.step(request, next, async () => {
          const t = this.triageOf(request);
          const brief = this.briefOf(request);
          const folder = projectFolder(t.projectId) as string;
          const worktree = this.worktreeOf(request);
          const push = (doneRow(this.steps, request.id, "push", next.attempt)?.output as { push: PushOutcome }).push;
          const zh = request.language === "zh";
          await this.setStatus(request, "checking", zh ? `检查中：lint、类型检查、测试、Tirion 审查（第 ${next.attempt} 次）` : `Checking: lint, typecheck, tests, Tirion review (try ${next.attempt})`);
          let commands: CheckCommand[] = [];
          let review: { verdict: "pass" | "fail" | "unknown"; reasons: string[] } = { verdict: "fail", reasons: ["the fixer made no change"] };
          let sonar = "";
          let pass = false;
          let reasons: string[] = ["the fixer made no change"];
          let summaryLine = "";
          let cost = 0;
          let confident = false;
          let use: ModelUse | undefined;
          if (push.sha) {
            commands = await this.d.tools.runChecks({ worktree, folder, attempt: next.attempt });
            review = await this.d.tools.review({ worktree, folder, brief: brief.brief });
            sonar = await this.d.tools.sonar({ branch: brief.branch });
            const call = await (this.crew as Crew).verdict({ hz: tag, brief: brief.brief, check: { commands, review, sonar } });
            pass = call.value.pass;
            reasons = call.value.reasons;
            summaryLine = call.value.summary;
            cost = call.costUsd;
            confident = call.value.confident;
            use = call.use;
          }
          let notified = "";
          if (pass) {
            await this.setStatus(request, "checking", zh ? "检查都通过了，正在按发布规则决定是否直接上线" : "All checks passed; deciding by the release policy whether it can go live by itself");
          } else if (next.attempt < MAX_TRIES) {
            await this.setStatus(request, "fixing", zh ? `检查没通过，退回修改：${reasons.join("；").slice(0, 400)}` : `Checks failed, back to the fixer: ${reasons.join("; ").slice(0, 400)}`);
          } else {
            await this.setStatus(request, "needs_you", zh ? `两次检查都没通过：${reasons.join("；").slice(0, 400)} · 分支 ${brief.branch}` : `Failed checks twice: ${reasons.join("; ").slice(0, 400)} · branch ${brief.branch}`);
            notified = await this.notify(request, "failed", { key: "failed", detail: reasons.join("; ").slice(0, 400), link: push.previewUrl ?? push.compareUrl });
          }
          const cmdLine = commands.map((c) => `${c.name} ${c.ok ? "ok" : "FAILED"}`).join(", ") || "no commands run";
          return {
            summary: `${pass ? "PASS → release decision next" : next.attempt < MAX_TRIES ? "FAIL → back to fixer" : "FAIL twice → needs you"} · ${cmdLine} · Tirion ${review.verdict} · ${sonar.slice(0, 120)}${reasons.length && !pass ? ` · reasons: ${reasons.join("; ").slice(0, 300)}` : ""}${summaryLine ? ` · ${summaryLine.slice(0, 160)}` : ""}${notified ? ` · ${notified}` : ""}${answeredBy(use)}`,
            output: { pass, confident, reasons, commands, review, sonar, use },
            costUsd: cost,
          };
        });
        return;
      }
      case "decide":
        await this.step(request, next, () => this.decide(request));
        return;
      case "release":
        await this.step(request, next, () => this.release(request, tag));
        return;
      case "sonar":
        await this.step(request, next, () => this.sonarOnMain(request, next.attempt));
        return;
      case "revert":
        await this.step(request, next, () => this.revertRelease(request, tag));
        return;
      case "answer": {
        await this.step(request, next, async () => {
          const answer = request.messages.filter(isOwnerMessage)[next.attempt - 1];
          const notified = await this.notify(request, "answered", { key: `answered:${next.attempt}`, detail: answer?.body.slice(0, 600) ?? "" });
          return { summary: `好大壮 answered in the thread · ${notified}`, output: { answer: answer?.body.slice(0, 600) ?? null } };
        });
        return;
      }
      default:
        throw new Error(`unknown step ${next.step}`);
    }
  }

  /** The release decision (release-policy.json), written to the step, the request and, for approval, a notification. */
  private async decide(request: CrewRequest): Promise<{ summary: string; output: unknown }> {
    const t = this.triageOf(request);
    const brief = this.briefOf(request);
    const folder = projectFolder(t.projectId) as string;
    const checkRow = lastDone(this.steps, request.id, "check") as StepRow;
    const check = checkRow.output as { commands: CheckCommand[]; review: { verdict: "pass" | "fail" | "unknown" }; confident?: boolean };
    const push = (doneRow(this.steps, request.id, "push", checkRow.attempt)?.output as { push: PushOutcome }).push;
    const diff = await this.d.tools.diffStat({ worktree: this.worktreeOf(request), folder });
    const decision = decideRelease(this.policy, {
      projectId: t.projectId,
      folder,
      kind: t.kind,
      copy: t.copy === true,
      checksPassed: check.commands.length > 0 && check.commands.every((c) => c.ok),
      reviewVerdict: check.review.verdict,
      checkerConfident: check.confident === true,
      diff,
    });
    const info: ReleaseInfo = {
      tier: decision.tier,
      state: decision.tier === "auto" ? "releasing" : "awaiting_approval",
      reasons: decision.reasons,
      branch: brief.branch,
      previewUrl: push.previewUrl,
      compareUrl: push.compareUrl,
      liveUrl: projectPolicy(this.policy, t.projectId).liveUrl,
      mergeSha: null,
      revertSha: null,
      sonar: null,
      at: this.now().toISOString(),
    };
    await this.saveRelease(request, info);
    const zh = request.language === "zh";
    let notified = "";
    if (decision.tier === "approve") {
      const links = `${push.previewUrl ? `${zh ? "预览" : "preview"} ${push.previewUrl} · ` : ""}${zh ? "对比" : "compare"} ${push.compareUrl}`;
      await this.setStatus(
        request,
        "needs_you",
        zh ? `检查都通过了，这个要等好大壮看过再上线（${decision.reasons.join("；")}）· ${links}` : `All checks passed; this one goes live after 好大壮 approves (${decision.reasons.join("; ")}) · ${links}`,
      );
      notified = await this.notify(request, "preview", { key: "preview", detail: decision.reasons[0], link: push.previewUrl ?? push.compareUrl });
    } else {
      await this.setStatus(request, "checking", zh ? "小修，检查都过了，按规则直接上线中" : "A small fix that passed every check: going live by the release policy");
    }
    return {
      summary: `release decision: ${decision.tier === "auto" ? "AUTO (the crew releases it)" : "APPROVE (waits for 好大壮)"} · ${decision.reasons.join("; ")} · diff ${diff.files} file(s), ${diff.changedLines} line(s)${notified ? ` · ${notified}` : ""}`,
      output: { decision, info },
    };
  }

  /** Auto tier: merge the branch into main and push; Vercel deploys production from main. */
  private async release(request: CrewRequest, tag: string): Promise<{ summary: string; output: unknown }> {
    const brief = this.briefOf(request);
    const info = this.releaseInfoOf(request);
    const outcome = await this.d.tools.release({
      worktree: this.worktreeOf(request),
      branch: brief.branch,
      message: `Release ${brief.branch} (${tag}): ${brief.title}\n\nAuto release by the Heinzel night crew (release-policy.json): ${info.reasons.join("; ")}.\nRequested by ${request.sender}. SonarQube on main is the final gate.`,
    });
    const zh = request.language === "zh";
    let notified: string;
    if (outcome.merged) {
      Object.assign(info, { state: "released", mergeSha: outcome.sha, at: this.now().toISOString() });
      await this.saveRelease(request, info);
      await this.setStatus(
        request,
        "done",
        zh
          ? `这个小修已经直接上线了${info.liveUrl ? `：${info.liveUrl}` : ""}（分支 ${brief.branch}）。SonarQube 正在复查 main。`
          : `This small fix is live${info.liveUrl ? `: ${info.liveUrl}` : ""} (branch ${brief.branch}). SonarQube is checking main.`,
      );
      notified = await this.notify(request, "released", { key: "released", link: info.liveUrl ?? info.previewUrl });
    } else {
      Object.assign(info, { state: "release_failed", reasons: [...info.reasons, `release failed: ${outcome.note}`], at: this.now().toISOString() });
      await this.saveRelease(request, info);
      await this.setStatus(
        request,
        "needs_you",
        zh ? `本可以直接上线，但合并到 main 没成功（${outcome.note}），等好大壮处理 · 对比 ${info.compareUrl}` : `Could have gone live, but merging into main failed (${outcome.note}); waiting for 好大壮 · compare ${info.compareUrl}`,
      );
      notified = await this.notify(request, "needs_owner", { key: "release_failed", detail: outcome.note, link: info.previewUrl ?? info.compareUrl });
    }
    return {
      summary: `${outcome.merged ? `RELEASED: merged into main as ${outcome.sha?.slice(0, 10)}` : "release FAILED → needs you"} · ${outcome.note} · ${notified}`,
      output: { outcome, info },
    };
  }

  /** After an auto release: SonarQube's quality gate on the merge commit is the final gate. */
  private async sonarOnMain(request: CrewRequest, attempt: number): Promise<{ summary: string; output: unknown }> {
    const info = this.releaseInfoOf(request);
    const gate = await this.d.tools.sonarGate({ sha: info.mergeSha as string, attempt });
    const zh = request.language === "zh";
    if (gate.state === "ok") {
      info.sonar = gate.reason;
      await this.saveRelease(request, info);
      await this.setStatus(request, "done", zh ? `已经上线，SonarQube 复查通过${info.liveUrl ? `：${info.liveUrl}` : ""}` : `Live, and SonarQube's check on main passed${info.liveUrl ? `: ${info.liveUrl}` : ""}`);
    } else if (gate.state === "error") {
      info.sonar = gate.reason;
      await this.saveRelease(request, info);
    } else if (attempt >= SONAR_TRIES) {
      info.sonar = `SonarQube did not report on the merge commit after ${SONAR_TRIES} looks (${gate.reason}); the release stays, check SonarCloud by hand`;
      await this.saveRelease(request, info);
    }
    const what =
      gate.state === "ok"
        ? "final gate passed, the release stays"
        : gate.state === "error"
          ? "final gate FAILED → reverting the release"
          : attempt >= SONAR_TRIES
            ? "no analysis yet; release stays UNVERIFIED"
            : "no analysis yet; looking again";
    let freed = "";
    if (gate.state === "ok" || (gate.state !== "error" && attempt >= SONAR_TRIES)) {
      try {
        await this.d.tools.removeWorktree?.(this.worktreeOf(request));
        freed = " · worktree removed to free disk (branch kept)";
      } catch {
        freed = " · worktree could not be removed";
      }
    }
    return { summary: `SonarQube on main (look ${attempt}): ${gate.state.toUpperCase()} · ${gate.reason} · ${what}${freed}`, output: { gate, info } };
  }

  /** The final gate failed: revert the merge commit on main, the request goes to the owner. */
  private async revertRelease(request: CrewRequest, tag: string): Promise<{ summary: string; output: unknown }> {
    const brief = this.briefOf(request);
    const info = this.releaseInfoOf(request);
    const outcome: RevertOutcome = await this.d.tools.revert({
      worktree: this.worktreeOf(request),
      branch: brief.branch,
      sha: info.mergeSha as string,
      message: `Revert ${brief.branch} (${tag}): SonarQube quality gate failed on main`,
    });
    const zh = request.language === "zh";
    const sonar = info.sonar ?? "SonarQube quality gate failed";
    let notified: string;
    if (outcome.reverted) {
      Object.assign(info, { state: "reverted", revertSha: outcome.sha, at: this.now().toISOString() });
      await this.saveRelease(request, info);
      await this.setStatus(
        request,
        "needs_you",
        zh
          ? `上线后 SonarQube 复查没通过（${sonar}），已撤回上线。分支还在：${info.previewUrl ?? info.compareUrl}`
          : `SonarQube's check on main failed after release (${sonar}); the release was reverted. The branch is still there: ${info.previewUrl ?? info.compareUrl}`,
      );
      notified = await this.notify(request, "reverted", { key: "reverted", detail: sonar, link: info.previewUrl ?? info.compareUrl });
    } else {
      Object.assign(info, { reasons: [...info.reasons, `revert failed: ${outcome.note}`], at: this.now().toISOString() });
      await this.saveRelease(request, info);
      await this.setStatus(
        request,
        "needs_you",
        zh
          ? `SonarQube 没通过（${sonar}），自动撤回也失败了（${outcome.note}）：请手动 git revert -m 1 ${info.mergeSha}`
          : `SonarQube failed (${sonar}) and the automatic revert failed too (${outcome.note}): please run git revert -m 1 ${info.mergeSha}`,
      );
      notified = await this.notify(request, "needs_owner", { key: "revert_failed", detail: sonar, link: info.compareUrl });
    }
    return {
      summary: `${outcome.reverted ? `REVERTED the release on main (${outcome.sha?.slice(0, 10)})` : "revert FAILED, the change is still live → needs you"} · ${sonar} · ${outcome.note} · ${notified}`,
      output: { outcome, info },
    };
  }

  private reasonsBefore(request: CrewRequest, attempt: number): string[] {
    const check = doneRow(this.steps, request.id, "check", attempt - 1);
    if (check) return (check.output as { reasons: string[] }).reasons;
    const fix = doneRow(this.steps, request.id, "fix", attempt - 1);
    return fix ? [`the earlier Claude Code run did not finish: ${(fix.output as { fix: FixOutcome }).fix.summary.slice(0, 300)}`] : [];
  }

  /** Closes the night: the analyst reads every request so far, the reporter writes the morning report. */
  async finish(): Promise<MorningReport> {
    const run = this.run as RunRow;
    const requests = await this.d.requests.listRequests();
    const runStep = (name: string): StepRow | undefined => this.steps.find((s) => s.id === `${run.id}:${name}:1` && s.status === "done");
    const safeCall = async <T>(
      call: () => Promise<{ value: T; costUsd: number; use?: ModelUse }>,
      fallback: () => T,
    ): Promise<{ value: T; costUsd: number; fallback: boolean; use?: ModelUse }> => {
      if (this.budgetStopped) return { value: fallback(), costUsd: 0, fallback: true };
      try {
        // `fallback` here means "no model at all"; a Claude -> Qwen -> Meta fallback is in the call's own `use`.
        return { ...(await call()), fallback: false };
      } catch (error) {
        if (!(error instanceof OmegaSpendBudgetExceededError)) throw error;
        this.budgetStopped = true;
        this.say("crew", "-", "budget reached: the report is written without the model");
        return { value: fallback(), costUsd: 0, fallback: true };
      }
    };
    // Which model wrote it: Claude, Meta as its fallback (with why), or the rules when the budget is gone.
    const describe = (r: { fallback: boolean; use?: ModelUse }, budget: boolean): ModelUse =>
      budget ? { ...RULES_USE, note: "budget reached: written without a model" } : (r.use ?? RULES_USE);
    const useNote = (use: ModelUse) => answeredBy(use).slice(3);
    let analystRow = runStep("analyst");
    if (!analystRow) {
      analystRow = await this.step(null, { step: "analyst", agent: "analyst", attempt: 1 }, async () => {
        // The previous morning report (another run), so the analyst can say what is new since last night.
        const latest = await this.d.state.latestReport();
        const previous = latest && latest.runId !== run.id ? latest : null;
        const data = analystData(requests, this.steps, previous);
        const wasStopped = this.budgetStopped;
        const r = await safeCall<Record<string, unknown>>(
          () => (this.crew as Crew).analyze(data),
          () => fakeAnswer("analyst", data).json as Record<string, unknown>,
        );
        const use = describe(r, r.fallback && (wasStopped || this.budgetStopped));
        if (use.note) this.say("analyst", "-", `⚠ ${use.note}; the insight brief is written by ${use.model}`);
        const themes = data.themes.length;
        return {
          summary: `insight brief over all ${requests.length} requests (${themes} rule themes) ${useNote(use)}`,
          output: { analyst: r.value, use, since: data.since },
          costUsd: r.costUsd,
        };
      });
    }
    const analystOut = analystRow.output as { analyst: Record<string, unknown>; use?: ModelUse; since?: string | null };
    const analyst = analystOut.analyst;
    const analystUse = analystOut.use ?? RULES_USE;
    let reportRow = runStep("report");
    if (!reportRow) {
      reportRow = await this.step(null, { step: "report", agent: "reporter", attempt: 1 }, async () => {
        const c = this.d.config;
        const base = {
          run,
          requests,
          steps: this.steps,
          analyst,
          since: analystOut.since ?? null,
          budgetStopped: this.budgetStopped,
          pricesAssumed: c.metaPricesAssumed || c.claudePricesAssumed || (this.model?.qwen.provider ? c.qwenPricesAssumed : false),
        };
        // Claude's and Qwen's parts of the night: every finished step of tonight's runs that their hops answered or tried
        // (triage, brief, check and the analyst so far; Meta is the rest of the spend).
        const useOf = (s: StepRow) => (s.output as { use?: ModelUse } | null)?.use;
        const tonight = this.steps.filter((s) => this.nightRuns.has(s.runId));
        const claudeSoFar = tonight.reduce((sum, s) => sum + (useOf(s)?.claudeCostUsd ?? 0), 0);
        const qwenSoFar = tonight.reduce((sum, s) => sum + (useOf(s)?.qwenCostUsd ?? 0), 0);
        const draft = buildReport({ ...base, headline: null, costUsd: this.spent, claudeCostUsd: claudeSoFar, qwenCostUsd: qwenSoFar, models: { analyst: analystUse, reporter: RULES_USE } });
        const wasStopped = this.budgetStopped;
        const h = await safeCall<ReporterNote | null>(() => (this.crew as Crew).report(reporterData(draft)), () => null);
        const reporterUse = describe(h, h.fallback && (wasStopped || this.budgetStopped));
        if (reporterUse.note) this.say("reporter", "-", `⚠ ${reporterUse.note}; the report top is written by ${reporterUse.model}`);
        const report = buildReport({
          ...base,
          budgetStopped: this.budgetStopped,
          headline: h.value?.headline ?? null,
          forYou: h.value?.forYou ?? [],
          costUsd: this.spent,
          claudeCostUsd: claudeSoFar + reporterUse.claudeCostUsd,
          qwenCostUsd: qwenSoFar + (reporterUse.qwenCostUsd ?? 0),
          models: { analyst: analystUse, reporter: reporterUse },
        });
        const markdown = reportMarkdown(report);
        await this.d.state.putReport({ runId: run.id, createdAt: this.now().toISOString(), insight: report.insight, report, markdown });
        mkdirSync(this.d.config.logsDir, { recursive: true });
        const file = join(this.d.config.logsDir, `${run.night}-report.md`);
        writeFileSync(file, markdown);
        return {
          summary: `morning report written (${report.details.length} requests: ${report.summary.done} done, ${report.summary.needsYou} need you, ${report.summary.failed} failed) → ${file}`,
          output: { report },
          costUsd: h.costUsd,
        };
      });
    }
    run.status = "finished";
    run.endedAt = this.now().toISOString();
    await this.d.state.putRun(run);
    this.say("crew", "-", `night run ${run.id} finished; spent $${this.spent.toFixed(4)} of $${run.budgetUsd}`);
    return (reportRow.output as { report: MorningReport }).report;
  }

  /** The whole night: cycles every pollMinutes until the run's end time, then the report. */
  async loop({ once, sleep }: { once: boolean; sleep?: (ms: number) => Promise<void> }): Promise<MorningReport> {
    const wait = sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const run = this.run as RunRow;
    for (;;) {
      const n = await this.cycle();
      if (once || this.budgetStopped) break;
      const left = new Date(run.endsAt).getTime() - this.now().getTime();
      if (left <= 0) break;
      const pause = Math.min(left, this.d.config.pollMinutes * 60_000);
      this.say("crew", "-", `${n} step(s) this round; next look at the inbox in ${Math.round(pause / 60_000)} min (${Math.max(0, Math.round(left / 60_000))} min left)`);
      await wait(pause);
    }
    return this.finish();
  }
}
