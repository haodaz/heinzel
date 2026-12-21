// The night: requests move through the crew one step at a time. Every step writes its crew_steps row as "started"
// before the work and "done" after it, before the next step begins. On restart the crew reads the rows: finished
// steps are skipped, an unfinished one runs again at the same request and step.
//
// Per request:  triage -> brief -> worktree -> fix(n) -> push(n) -> check(n)   (n = 1, 2; a failed check sends it back)
// Per night:    analyst -> report

import { OmegaSpendBudgetExceededError } from "@future-agi/omega-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Crew } from "./agents.ts";
import type { Config } from "./config.ts";
import { fakeAnswer } from "./fakeBrain.ts";
import { hz, type RunLog } from "./log.ts";
import type { CrewModel } from "./model.ts";
import { isKnownProject, loadProjects, projectFolder, projectName, routeProject } from "./projects.ts";
import { analystData, buildReport, reportMarkdown, type MorningReport } from "./report.ts";
import type { RequestSource, StateStore } from "./store.ts";
import { branchName, type Tools } from "./tools.ts";
import type { AgentId, Brief, CheckCommand, CrewRequest, FixOutcome, PushOutcome, RunRow, StepRow, TriageResult } from "./types.ts";

export const MAX_TRIES = 2;
const MAX_TRIAGES = 3;
const CREW_AUTHOR = "Heinzel 夜班 / night crew";

/** Thrown by a test hook to stand in for `kill -9` at a checkpoint. */
export class SimulatedKill extends Error {
  constructor(point: string) {
    super(`simulated kill at ${point}`);
    this.name = "SimulatedKill";
  }
}

export type Checkpoint = "before" | "after-work" | "done";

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

/** Has the requester answered since the last triage asked (a message from someone other than the crew)? */
function answeredSince(request: CrewRequest, since: string): boolean {
  return request.messages.some((m) => m.author !== CREW_AUTHOR && m.createdAt > since && m.body.trim().length > 0);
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
    if ((check.output as { pass: boolean }).pass) return null;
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
  budgetStopped = false;

  constructor(deps: NightDeps) {
    this.d = deps;
    this.now = deps.now ?? (() => new Date());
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

  private async runRequestStep(request: CrewRequest, next: NextStep): Promise<void> {
    const crew = this.crew as Crew;
    const tag = hz(request.requestNumber);
    const reqData = { hz: tag, sender: request.sender, language: request.language, text: request.text, projectId: request.projectId, attachments: request.attachments, messages: request.messages };
    switch (next.step) {
      case "triage": {
        await this.step(request, next, async () => {
          const projects = loadProjects().map((p) => p.id);
          const suggestedProject = routeProject(null, request.projectId, request.text);
          const call = await crew.triage({ hz: tag, request: reqData, text: request.text, suggestedProject, projects });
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
          const handoffNote = call.handoff ? `handoff → ${call.handoff.toAgentId}` : fixable ? "routed to dispatcher by policy (no handoff call)" : "no handoff";
          return {
            summary: `${t.kind}${t.kind === "iteration" ? (t.small ? " (small)" : " (large)") : ""} · ${t.projectId} · ${t.reason}${t.question ? ` · asked: ${t.question}${posted === "noted" ? " (in status note; threads need migration 0003)" : ""}` : ""} · ${handoffNote} · status ${request.status}${call.fallback ? " · (model answer unusable, rules used)" : ""}`,
            output: { route, triage: t, handoff: call.handoff, fallback: call.fallback },
            costUsd: call.costUsd,
          };
        });
        return;
      }
      case "brief": {
        await this.step(request, next, async () => {
          const t = this.triageOf(request);
          const draft = branchName(request.requestNumber, "", t.kind);
          const call = await crew.dispatch({ hz: tag, kind: t.kind, projectId: t.projectId, folder: projectFolder(t.projectId) as string, request: reqData, branch: draft });
          const branch = branchName(request.requestNumber, call.value.title, t.kind);
          const brief = { ...call.value, branch };
          await this.setStatus(request, "in_progress", request.language === "zh" ? `任务说明已写好：${brief.title}（分支 ${branch}）` : `Brief written: ${brief.title} (branch ${branch})`);
          return {
            summary: `brief "${brief.title}" for ${projectFolder(t.projectId)}/ on ${branch}${call.handoff ? ` · handoff → ${call.handoff.toAgentId}` : ""}${call.fallback ? " · (fallback brief)" : ""}`,
            output: { brief, handoff: call.handoff },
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
          const call = await crew.fix({ hz: tag, worktree: this.worktreeOf(request), folder, brief: briefText, previousReasons: previous });
          if (!call.value.ok && next.attempt >= MAX_TRIES) {
            await this.setStatus(request, "needs_you", zh ? `Claude Code 两次都没完成：${call.value.summary.slice(0, 300)}` : `Claude Code did not finish twice: ${call.value.summary.slice(0, 300)}`);
          }
          return {
            summary: `Claude Code try ${next.attempt}: ${call.value.ok ? "finished" : "did not finish"} · ${call.value.summary.replace(/\s+/g, " ").slice(0, 240)}${call.handoff ? ` · handoff → ${call.handoff.toAgentId}` : ""}`,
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
            projectId: t.projectId,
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
          if (push.sha) {
            commands = await this.d.tools.runChecks({ worktree, folder, attempt: next.attempt });
            review = await this.d.tools.review({ worktree, folder, brief: brief.brief });
            sonar = await this.d.tools.sonar({ branch: brief.branch });
            const call = await (this.crew as Crew).verdict({ hz: tag, brief: brief.brief, check: { commands, review, sonar } });
            pass = call.value.pass;
            reasons = call.value.reasons;
            summaryLine = call.value.summary;
            cost = call.costUsd;
          }
          if (pass) {
            await this.setStatus(
              request,
              "done",
              zh
                ? `已完成，等你合并：分支 ${brief.branch} · 对比 ${push.compareUrl} · 预览 ${push.previewUrl}`
                : `Shipped, waiting for your merge: branch ${brief.branch} · compare ${push.compareUrl} · preview ${push.previewUrl}`,
            );
          } else if (next.attempt < MAX_TRIES) {
            await this.setStatus(request, "fixing", zh ? `检查没通过，退回修改：${reasons.join("；").slice(0, 400)}` : `Checks failed, back to the fixer: ${reasons.join("; ").slice(0, 400)}`);
          } else {
            await this.setStatus(request, "needs_you", zh ? `两次检查都没通过：${reasons.join("；").slice(0, 400)} · 分支 ${brief.branch}` : `Failed checks twice: ${reasons.join("; ").slice(0, 400)} · branch ${brief.branch}`);
          }
          const cmdLine = commands.map((c) => `${c.name} ${c.ok ? "ok" : "FAILED"}`).join(", ") || "no commands run";
          return {
            summary: `${pass ? "PASS → shipped" : next.attempt < MAX_TRIES ? "FAIL → back to fixer" : "FAIL twice → needs you"} · ${cmdLine} · Tirion ${review.verdict} · ${sonar.slice(0, 120)}${reasons.length && !pass ? ` · reasons: ${reasons.join("; ").slice(0, 300)}` : ""}${summaryLine ? ` · ${summaryLine.slice(0, 160)}` : ""}`,
            output: { pass, reasons, commands, review, sonar },
            costUsd: cost,
          };
        });
        return;
      }
      default:
        throw new Error(`unknown step ${next.step}`);
    }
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
    const safeCall = async <T>(call: () => Promise<{ value: T; costUsd: number }>, fallback: () => T): Promise<{ value: T; costUsd: number; fallback: boolean }> => {
      if (this.budgetStopped) return { value: fallback(), costUsd: 0, fallback: true };
      try {
        return { ...(await call()), fallback: false };
      } catch (error) {
        if (!(error instanceof OmegaSpendBudgetExceededError)) throw error;
        this.budgetStopped = true;
        this.say("crew", "-", "budget reached: the report is written without the model");
        return { value: fallback(), costUsd: 0, fallback: true };
      }
    };
    let analystRow = runStep("analyst");
    if (!analystRow) {
      analystRow = await this.step(null, { step: "analyst", agent: "analyst", attempt: 1 }, async () => {
        const data = analystData(requests, this.steps);
        const r = await safeCall(() => (this.crew as Crew).analyze(data), () => fakeAnswer("analyst", data).json as Record<string, unknown>);
        const themes = data.themes.length;
        return { summary: `insight brief over all ${requests.length} requests: ${themes} themes${r.fallback ? " (rules, no model)" : ""}`, output: { analyst: r.value }, costUsd: r.costUsd };
      });
    }
    const analyst = (analystRow.output as { analyst: Record<string, unknown> }).analyst;
    let reportRow = runStep("report");
    if (!reportRow) {
      reportRow = await this.step(null, { step: "report", agent: "reporter", attempt: 1 }, async () => {
        const draft = buildReport({ run, requests, steps: this.steps, analyst, headline: null, costUsd: this.spent, budgetStopped: this.budgetStopped });
        const h = await safeCall(() => (this.crew as Crew).headline({ summary: draft.summary }), () => null);
        const report = { ...draft, headline: h.value ?? draft.headline, summary: { ...draft.summary, costUsd: Number(this.spent.toFixed(4)) } };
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
