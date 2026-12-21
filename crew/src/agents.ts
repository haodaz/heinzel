// The crew as Omega agents in one app. Work moves between them with Omega's omega_handoff tool:
//   triage -> dispatcher -> fixer -> checker -> (fixer again | done)
// analyst and reporter close the night, on Claude (Claude API, inside the spend budget). Every model call runs down a
// chain of hops, the same agent on the next model when a call fails or its answer is unusable, and says so:
//   analyst, reporter:           Claude -> Meta ("<role>-meta") -> Qwen ("<role>-qwen")
//   triage, dispatcher, checker: Meta -> Qwen ("<role>-qwen")
// Qwen (DashScope) is the last hop of each chain when DASHSCOPE_API_KEY is set. The fixer is Claude
// Code, plugged in as its own Omega model provider, so it is a crew member like the others (and outside the spend
// budget: it runs on the owner's subscription).
// Every agent answers in JSON; an unusable answer falls back to the deterministic rules and says so.

import { agent, createOmega, type ModelProvider, type ModelRequest } from "@future-agi/omega-core";
import { scrubError } from "./claude.ts";
import type { CrewModel } from "./model.ts";
import { dataOf } from "./model.ts";
import { classifyText, isCopyFix } from "./fakeBrain.ts";
import { KINDS, type Brief, type CheckOutcome, type FixOutcome, type ForYou, type Kind, type ModelUse, type TriageResult } from "./types.ts";

const JSON_ONLY = "Answer with one JSON object only, no prose around it.";

export const INSTRUCTIONS = {
  triage:
    "You are the triage elf of Heinzel's night crew. Read one request a teammate dropped in the inbox (Chinese or English). " +
    "Classify its kind: bug (something is broken or wrong), iteration (a change or addition; small=true if one focused change can do it tonight), " +
    "taste (a matter of look and feel), vague (not clear where, what, or when it is done), question (asks something), message (a note to the owner 好大壮). " +
    "Set copy=true when it is only a copy or translation fix (wording, typo, a wrong translation). " +
    "Confirm or correct the product with an id from `projects` (use `suggestedProject` unless the text clearly says otherwise; 'other' if none fits). " +
    "Give a one-sentence reason. For vague, write a short follow-up question in the requester's language asking where, what it means, and how we know it is done. " +
    "For taste, say it is a matter of taste for the Product Creator 好大壮 and ask for references. Otherwise question is null. " +
    "If it is a bug or a small iteration on a known product, hand off to the dispatcher with omega_handoff. " +
    `${JSON_ONLY} Shape: {"kind":"bug|iteration|taste|vague|question|message","projectId":"...","small":true,"copy":false,"reason":"...","question":null}`,
  dispatcher:
    "You are the dispatcher of Heinzel's night crew. Write a task brief in English for a coding agent who will make one focused change in one project folder. " +
    "Say what is wrong or wanted, where to look if the request says, what not to touch, and how we know it is done. Ask for a test that shows the change. " +
    `Then hand off to the fixer with omega_handoff. ${JSON_ONLY} Shape: {"title":"short title","brief":"...","doneWhen":["..."]}`,
  checker:
    "You are the checker of Heinzel's night crew. You get the brief, the results of lint, typecheck and tests, a code review by Tirion and SonarQube's status. " +
    "Pass only if every command passed and the review found the brief done without new problems. If not, list concrete reasons the fixer can act on " +
    "and hand back to the fixer with omega_handoff. Set confident=false if you are not sure the change is right and safe to go live without the owner looking. " +
    `${JSON_ONLY} Shape: {"pass":true,"confident":true,"reasons":["..."],"summary":"one sentence"}`,
  analyst: [
    "You are the analyst of Heinzel's night crew. Each morning the Product Creator 好大壮 reads your insight brief first, before anything else, to decide what to build next. " +
      "Teammates of a small Chinese ed-tech studio send requests about its products in Chinese or English.",
    "You get DATA: `requests` (every request so far: hz, sender, createdAt, new = arrived since the last brief, kind and product from triage, status, " +
      "what the crew did, and the text), `ruleThemes` (the crew's mechanical grouping by product and kind, a starting point only), and `previousBrief` " +
      "(needs and recommendations of the last brief, or null on the first night).",
    "How to work:",
    "1. needs: group the requests by the underlying need, the job the person is trying to get done, not by product, screen or kind. Two complaints on " +
      "different screens can be one need; one screen can hold two needs. Every request hz goes into exactly one need (a lone request is its own need). " +
      "Name each need in plain words as the user would feel it, Chinese then English ('家长找不到老师的回复 / Parents cannot find the teacher's replies').",
    "2. newSinceLastNight: what changed since previousBrief: new needs, needs that grew, requests that were resolved or answered. If previousBrief is null, " +
      "say this is the first brief and name the biggest needs. Be specific with hz numbers; no generic 'more requests came in'.",
    "3. conflicts: requests that pull in opposite directions (one wants more, another less; two people want different behaviour of the same thing), " +
      "naming both sides with hz numbers and the decision 好大壮 has to make. An empty list is fine; do not invent tension.",
    "4. signals: patterns across people (several people, repeated over days, the same product again and again), with the count.",
    "5. insights: 3 to 5 product insights, each one sentence that says something 好大壮 could not see by reading the list (a root cause, a user group " +
      "left out, a feature that is misunderstood rather than missing), with the hz numbers it rests on.",
    "6. recommendations: 3 to 5, ranked by value for users against effort. Each: a title that is an action ('把…放到… / Move … to …'), why (the user " +
      "impact in one or two sentences), evidence (hz numbers with who asked and a short verbatim quote from DATA, like `HZ-0101 王老师: \"…\"`), " +
      "effort S (under half a day), M (a day or two) or L (more), and what to watch out for if relevant.",
    "Rules: be honest and concrete. Only use requests, names and words that are in DATA; quotes must be verbatim (shortened with … is fine). " +
      "If there is too little data for a section, say so in one short item instead of padding. Write every text Chinese first, then ' / ', then English. " +
      "Warm, plain and short: no filler, no praise, no marketing words.",
    `${JSON_ONLY} Shape: {"needs":[{"need":"中文 / English","requests":["HZ-0101"],"summary":"中文 / English"}],"newSinceLastNight":["..."],` +
      `"conflicts":["..."],"signals":["..."],"insights":["..."],"recommendations":[{"rank":1,"title":"...","why":"...","evidence":["..."],"effort":"S","risk":"..."}]}`,
  ].join("\n"),
  reporter: [
    "You are the reporter of Heinzel's night crew. You write the top of the morning report for the Product Creator 好大壮, who reads it with the first coffee.",
    "You get DATA: `summary` (the night's counts and cost, exact), `details` (each request the crew touched: outcome, why, links), and `insight` " +
      "(the analyst's needs, conflicts and recommendations).",
    "Write:",
    "1. headline: two sentences, once in Chinese (zh) and once in English (en). Sentence one: what the night means for the products (the most important " +
      "thing that went live or the biggest need). Sentence two: what is waiting for 好大壮. Numbers exactly as in summary; say plainly if something failed, " +
      "was reverted or the budget ran out.",
    "2. forYou: up to 5 concrete things 好大壮 should do this morning, most important first, each tied to a request hz when there is one: approve or " +
      "reject a preview, answer a question, decide a conflict, look at a failure. Each item: one sentence in zh and in en saying what to do and why it matters. " +
      "Nothing waiting: an empty list.",
    "Rules: only facts from DATA, no invented links or numbers. Warm, direct and short; no filler, no greetings, no praise of the crew.",
    `${JSON_ONLY} Shape: {"headline":{"zh":"...","en":"..."},"forYou":[{"hz":"HZ-0102","zh":"...","en":"..."}]}`,
  ].join("\n"),
  fixer: "You are the fixer. You run Claude Code headless in the request's worktree and hand the result to the checker.",
};

/** The first JSON object in a model answer, or null. */
export function extractJson(content: unknown): Record<string, unknown> | null {
  const text = typeof content === "string" ? content : JSON.stringify(content ?? "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Keeps what a failed call cost on the error, for the step's accounting (primitives thrown cannot carry it). */
function withCost(error: unknown, costUsd: number): void {
  if (error !== null && typeof error === "object") (error as { costUsd?: number }).costUsd = costUsd;
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.slice(0, 500)) : []);

export interface FixRunner {
  fix(input: { worktree: string; folder: string; brief: string; previousReasons: string[] }): Promise<FixOutcome>;
}

/** Claude Code as an Omega model provider: one "model call" is one headless Claude Code run, which hands off to the checker. */
export function claudeCodeProvider(runner: FixRunner): ModelProvider {
  return {
    id: "claude-code",
    supports: ["text"],
    async generate(request: ModelRequest) {
      const data = dataOf(request) as { worktree: string; folder: string; brief: string; previousReasons: string[] };
      const outcome = await runner.fix(data);
      return {
        content: JSON.stringify(outcome),
        toolCalls: [{ id: "handoff-fixer", name: "omega_handoff", arguments: { agent: "checker", reason: outcome.summary.slice(0, 300) || "fix done" } }],
      };
    },
  };
}

export interface AgentCall<T> {
  value: T;
  costUsd: number;
  handoff: { toAgentId: string; reason: string } | null;
  fallback: boolean;
  /** Which model answered and why an earlier hop did not (absent for the fixer, which is not a model call). */
  use?: ModelUse;
}

export type ModelRole = "triage" | "dispatcher" | "checker" | "analyst" | "reporter";

/** One hop of a role's fallback chain: the Omega agent to run, the model's human name, and whose cost it is. */
export interface Hop {
  agentId: string;
  label: string;
  kind: "claude" | "meta" | "qwen";
}

/** A call of the analyst or reporter: which model answered, and why if not the planned one. */
export interface WriterCall<T> extends AgentCall<T> {
  use: ModelUse;
}

export interface ReporterNote {
  headline: { zh: string; en: string };
  forYou: ForYou[];
}

export class Crew {
  private readonly model: CrewModel;
  private readonly app: ReturnType<typeof createOmega>;

  constructor(model: CrewModel, fixRunner: FixRunner) {
    this.model = model;
    const id = model.provider.id;
    const extra = [
      model.claude.analyst.provider,
      model.claude.reporter.provider,
      model.qwen.provider,
      model.qwen.writers.analyst,
      model.qwen.writers.reporter,
    ].filter((p): p is ModelProvider => p !== null);
    const qwen = model.qwen;
    const qwenAgents = qwen.provider
      ? [
          agent({ id: "triage-qwen", name: "Triage (Qwen fallback)", instructions: INSTRUCTIONS.triage, model: qwen.provider.id, handoffs: ["dispatcher"] }),
          agent({ id: "dispatcher-qwen", name: "Dispatcher (Qwen fallback)", instructions: INSTRUCTIONS.dispatcher, model: qwen.provider.id, handoffs: ["fixer"] }),
          agent({ id: "checker-qwen", name: "Checker (Qwen fallback)", instructions: INSTRUCTIONS.checker, model: qwen.provider.id, handoffs: ["fixer"] }),
          agent({ id: "analyst-qwen", name: "Analyst (Qwen fallback)", instructions: INSTRUCTIONS.analyst, model: qwen.writers.analyst?.id ?? qwen.provider.id }),
          agent({ id: "reporter-qwen", name: "Reporter (Qwen fallback)", instructions: INSTRUCTIONS.reporter, model: qwen.writers.reporter?.id ?? qwen.provider.id }),
        ]
      : [];
    this.app = createOmega({
      providers: [model.provider, claudeCodeProvider(fixRunner), ...extra.filter((p, i) => extra.findIndex((q) => q.id === p.id) === i)],
      agents: [
        ...qwenAgents,
        agent({ id: "triage", name: "Triage", instructions: INSTRUCTIONS.triage, model: id, handoffs: ["dispatcher"] }),
        agent({ id: "dispatcher", name: "Dispatcher", instructions: INSTRUCTIONS.dispatcher, model: id, handoffs: ["fixer"] }),
        agent({ id: "fixer", name: "Fixer (Claude Code)", instructions: INSTRUCTIONS.fixer, model: "claude-code", handoffs: ["checker"] }),
        agent({ id: "checker", name: "Checker", instructions: INSTRUCTIONS.checker, model: id, handoffs: ["fixer"] }),
        agent({ id: "analyst", name: "Analyst", instructions: INSTRUCTIONS.analyst, model: model.claude.analyst.provider?.id ?? id }),
        agent({ id: "reporter", name: "Reporter", instructions: INSTRUCTIONS.reporter, model: model.claude.reporter.provider?.id ?? id }),
        agent({ id: "analyst-meta", name: "Analyst (Meta fallback)", instructions: INSTRUCTIONS.analyst, model: id }),
        agent({ id: "reporter-meta", name: "Reporter (Meta fallback)", instructions: INSTRUCTIONS.reporter, model: id }),
      ],
    });
  }

  /** Runs one agent turn (handoffs are reported, not routed: the crew saves the step, then starts the next agent). */
  private async call(agentId: string, task: string, data: unknown): Promise<{ json: Record<string, unknown> | null; costUsd: number; handoff: AgentCall<unknown>["handoff"] }> {
    const before = this.model.spentUsd();
    try {
      const result = await this.app.run(agentId, `${task}\n\nDATA:${JSON.stringify(data)}`, { maxHandoffs: 0 });
      const handoff = result.handoff ? { toAgentId: result.handoff.toAgentId, reason: result.handoff.reason ?? "" } : null;
      return { json: extractJson(result.content), costUsd: this.model.spentUsd() - before, handoff };
    } catch (error) {
      withCost(error, this.model.spentUsd() - before);
      throw error;
    }
  }

  /** The fallback chain of a role, in order: only the hops whose model is on. */
  hops(role: ModelRole): Hop[] {
    const meta: Hop = { agentId: role, label: this.model.metaLabel, kind: "meta" };
    const qwen: Hop | null = this.model.qwen.provider ? { agentId: `${role}-qwen`, label: this.model.qwen.label, kind: "qwen" } : null;
    if (role === "analyst" || role === "reporter") {
      const claude = this.model.claude[role];
      return [
        ...(claude.provider ? [{ agentId: role, label: `Claude ${claude.model}`, kind: "claude" as const }] : []),
        { ...meta, agentId: `${role}-meta` },
        ...(qwen ? [qwen] : []),
      ];
    }
    return [meta, ...(qwen ? [qwen] : [])];
  }

  /**
   * One model call down the role's chain: a hop whose call fails (API error, timeout, budget refusal) or whose answer is
   * unusable hands the same task to the next hop, and `use.note` says why. The last hop's answer is returned even if
   * unusable (the caller's rules fill in), and its error propagates (a budget refusal stops model work for the night).
   */
  private async chain(
    role: ModelRole,
    task: string,
    data: unknown,
    usable: (json: Record<string, unknown> | null) => boolean,
  ): Promise<{ json: Record<string, unknown> | null; costUsd: number; handoff: AgentCall<unknown>["handoff"]; use: ModelUse }> {
    const hops = this.hops(role);
    const notes: string[] = [];
    if (role === "analyst" || role === "reporter") {
      const off = this.model.claude[role].off;
      if (off) notes.push(`Claude is off: ${off}`);
    }
    const cost = { total: 0, claude: 0, qwen: 0 };
    const add = (hop: Hop, usd: number) => {
      cost.total += usd;
      if (hop.kind === "claude") cost.claude += usd;
      if (hop.kind === "qwen") cost.qwen += usd;
    };
    for (const [i, hop] of hops.entries()) {
      const last = i === hops.length - 1;
      try {
        const r = await this.call(hop.agentId, task, data);
        add(hop, r.costUsd);
        if (last || usable(r.json)) {
          const use: ModelUse = { model: hop.label, note: notes.length ? notes.join("; ") : null, claudeCostUsd: cost.claude, qwenCostUsd: cost.qwen };
          return { json: r.json, costUsd: cost.total, handoff: r.handoff, use };
        }
        notes.push(`${hop.label} gave no usable JSON answer`);
      } catch (error) {
        add(hop, (error as { costUsd?: number } | null)?.costUsd ?? 0);
        if (last) {
          withCost(error, cost.total);
          throw error;
        }
        notes.push(`${hop.label} failed: ${scrubError(error)}`);
      }
    }
    throw new Error(`no model is on for ${role}`);
  }

  async triage(input: { hz: string; request: unknown; text: string; suggestedProject: string; projects: string[] }): Promise<AgentCall<TriageResult>> {
    const known = (j: Record<string, unknown> | null) => KINDS.includes(j?.kind as Kind);
    const { json, costUsd, handoff, use } = await this.chain("triage", `Triage request ${input.hz}.`, input, known);
    const kind = known(json) ? (json?.kind as Kind) : null;
    const rules = classifyText(input.text);
    const value: TriageResult = {
      kind: kind ?? rules.kind,
      projectId: typeof json?.projectId === "string" && input.projects.includes(json.projectId) ? json.projectId : input.suggestedProject,
      small: typeof json?.small === "boolean" ? json.small : rules.small,
      copy: typeof json?.copy === "boolean" ? json.copy : isCopyFix(input.text),
      reason: typeof json?.reason === "string" && json.reason ? json.reason.slice(0, 500) : `rules: ${rules.kind}`,
      question: typeof json?.question === "string" && json.question.trim() ? json.question.slice(0, 1000) : null,
    };
    return { value, costUsd, handoff, fallback: kind === null, use };
  }

  async dispatch(input: { hz: string; kind: Kind; projectId: string; folder: string; request: unknown; branch: string }): Promise<AgentCall<Brief>> {
    const good = (j: Record<string, unknown> | null) => typeof j?.brief === "string" && j.brief.length > 20;
    const { json, costUsd, handoff, use } = await this.chain("dispatcher", `Write the brief for ${input.hz}.`, input, good);
    const ok = good(json);
    const req = input.request as { text?: string; sender?: string };
    const value: Brief = {
      branch: input.branch,
      title: typeof json?.title === "string" ? json.title.slice(0, 120) : `Fix ${input.hz}`,
      brief: ok
        ? (json?.brief as string).slice(0, 6000)
        : `Request ${input.hz} (${input.kind}) from ${req.sender}:\n${req.text ?? ""}\n\nMake one focused change that resolves it, with a test.`,
      doneWhen: strings(json?.doneWhen).length ? strings(json?.doneWhen) : ["The request is resolved", "lint, typecheck and tests pass"],
    };
    return { value, costUsd, handoff, fallback: !ok, use };
  }

  async fix(input: { hz: string; worktree: string; folder: string; brief: string; previousReasons: string[] }): Promise<AgentCall<FixOutcome>> {
    const { json, handoff } = await this.call("fixer", `Fix ${input.hz}.`, input);
    const value: FixOutcome = {
      ok: json?.ok === true,
      summary: typeof json?.summary === "string" ? json.summary : "no summary",
      costUsd: typeof json?.costUsd === "number" ? json.costUsd : 0,
    };
    return { value, costUsd: 0, handoff, fallback: false };
  }

  async verdict(input: {
    hz: string;
    brief: string;
    check: Omit<CheckOutcome, "pass" | "reasons">;
  }): Promise<AgentCall<{ pass: boolean; confident: boolean; reasons: string[]; summary: string }>> {
    const { json, costUsd, handoff, use } = await this.chain("checker", `Check the work on ${input.hz}.`, { brief: input.brief, ...input.check }, (j) => j !== null);
    // The commands and the review decide; the checker can only add reasons, never pass a failed command.
    const hardReasons = [
      ...input.check.commands.filter((c) => !c.ok).map((c) => `${c.name} failed: ${c.tail.slice(-300)}`),
      ...(input.check.review.verdict === "fail" ? input.check.review.reasons.map((r) => `review: ${r}`) : []),
      ...(input.check.review.verdict === "unknown" ? ["review: Tirion gave no verdict"] : []),
    ];
    const modelPass = json?.pass === true;
    // The model's own reasons count only when no command or review failed (otherwise they repeat the hard ones).
    const reasons = hardReasons.length ? hardReasons : modelPass ? [] : strings(json?.reasons);
    const pass = hardReasons.length === 0 && (json === null || modelPass);
    return {
      value: {
        pass,
        // Unsure unless the model said it is sure (an unusable answer is unsure too): unsure work never goes out by itself.
        confident: json !== null && json.confident !== false,
        reasons: pass ? [] : reasons.length ? reasons : ["checker did not pass it"],
        summary: typeof json?.summary === "string" ? json.summary : "",
      },
      costUsd,
      handoff,
      fallback: json === null,
      use,
    };
  }

  async analyze(data: unknown): Promise<WriterCall<Record<string, unknown>>> {
    const usable = (j: Record<string, unknown> | null) => j !== null && (Array.isArray(j.needs) || Array.isArray(j.insights) || Array.isArray(j.recommendations));
    const { json, costUsd, handoff, use } = await this.chain("analyst", "Write the insight brief from all requests so far.", data, usable);
    return { value: usable(json) ? (json as Record<string, unknown>) : {}, costUsd, handoff, fallback: !usable(json), use };
  }

  async report(data: { details?: { hz: string }[] } & Record<string, unknown>): Promise<WriterCall<ReporterNote | null>> {
    const known = new Set((data.details ?? []).map((d) => d.hz));
    const parse = (j: Record<string, unknown> | null): ReporterNote | null => {
      const h = j?.headline as { zh?: unknown; en?: unknown } | undefined;
      if (!h || typeof h.zh !== "string" || typeof h.en !== "string" || !h.zh.trim() || !h.en.trim()) return null;
      const forYou = (Array.isArray(j?.forYou) ? (j.forYou as Record<string, unknown>[]) : [])
        .filter((f) => f && typeof f.zh === "string" && typeof f.en === "string")
        .slice(0, 5)
        // A request number the crew did not touch tonight is dropped, never shown as a link.
        .map((f) => ({ hz: typeof f.hz === "string" && known.has(f.hz) ? f.hz : null, zh: String(f.zh).slice(0, 400), en: String(f.en).slice(0, 400) }));
      return { headline: { zh: h.zh.slice(0, 600), en: h.en.slice(0, 600) }, forYou };
    };
    const { json, costUsd, handoff, use } = await this.chain("reporter", "Write the top of the morning report.", data, (j) => parse(j) !== null);
    const value = parse(json);
    return { value, costUsd, handoff, fallback: value === null, use };
  }
}
