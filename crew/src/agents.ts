// The crew as Omega agents in one app. Work moves between them with Omega's omega_handoff tool:
//   triage -> dispatcher -> fixer -> checker -> (fixer again | done)
// analyst and reporter close the night. Every model call runs down one chain of hops, the same agent on the next
// model when a call fails or its answer is unusable, and says so:
//   Claude ("<role>", Claude API, CREW_<ROLE>_MODEL) -> Qwen ("<role>-qwen", DashScope) -> Meta ("<role>-meta") -> rules
// A hop whose model is off (no key) is left out. All of them are inside the night's hard spend budget. The fixer is
// Claude Code, plugged in as its own Omega model provider, so it is a crew member like the others (and outside the
// spend budget: it runs on the owner's subscription).
// Every agent answers in JSON. The triage and the dispatcher answer strictly: the answer is checked against a schema
// and, when it fails, sent back to the same model once with the errors before the next hop takes over; an answer
// still unusable at the end of the chain falls back to the deterministic rules and says so.

import { agent, createOmega, type ModelProvider, type ModelRequest } from "@future-agi/omega-core";
import { composeBrief, ruleBriefFields } from "./brief.ts";
import { scrubError } from "./claude.ts";
import type { CrewModel, ModelRole } from "./model.ts";
import { MODEL_ROLES, dataOf } from "./model.ts";
import { classifyText, isCopyFix } from "./fakeBrain.ts";
import { readOwnerIntent } from "./intent.ts";
import { productRef, type ProductRef } from "./projects.ts";
import { type Brief, type CheckOutcome, type FixOutcome, type ForYou, type Kind, type ModelUse, type TriageResult } from "./types.ts";
import { briefFieldsOf, parseStrictJson, validateBrief, validateTriage } from "./validate.ts";

export type { ModelRole } from "./model.ts";

const JSON_ONLY = "Answer with one JSON object only, no prose around it.";
const STRICT_JSON = "Answer with exactly one JSON object and nothing else: no prose, no code fence, every key present.";

export const INSTRUCTIONS = {
  triage: [
    "You are the triage elf of Heinzel's night crew. Read one request a teammate dropped in the inbox (Chinese or English) about one of our products " +
      "(`products`: id, current Chinese and English name, live URL).",
    "Classify its kind:",
    "- bug: something is broken, wrong, or missing that the product clearly should already have. A filter that lacks a weekday " +
      '("星期筛选里没有周五"), a button that does nothing, a wrong number, a page that errors, a missing or wrong translation: all bugs, ' +
      "even when the fix means adding the missing option.",
    "- iteration: something genuinely new or a change of how it is meant to work (small=true if one focused change can do it tonight).",
    "- taste: a matter of look and feel. vague: not clear where, what, or when it is done. question: asks something. message: a note to the owner 好大壮.",
    "Set copy=true when it is only a copy or translation fix (wording, typo, a wrong translation). small is about the size of the change for every kind.",
    "projectId: an id from `projects` (use `suggestedProject` unless the text clearly says otherwise; 'other' if none fits).",
    "reason: one sentence, naming the product by its current name.",
    "question: for vague, a short follow-up question in the requester's language asking where, what it means, and how we know it is done; " +
      "for taste, say it is a matter of taste for the Product Creator 好大壮 and ask for references; otherwise null.",
    "If it is a bug or a small iteration on a known product, hand off to the dispatcher with omega_handoff when you can call tools.",
    'Examples: "星期筛选里没有周五" -> {"kind":"bug","small":true,"copy":false}; "学校对比页面能不能加一个按出勤率排序？" -> ' +
      '{"kind":"iteration","small":true}; "整个看板重做" -> {"kind":"iteration","small":false}.',
    `${STRICT_JSON} Shape: {"kind":"bug|iteration|taste|vague|question|message","projectId":"...","small":true,"copy":false,"reason":"...","question":null}`,
  ].join("\n"),
  dispatcher: [
    "You are the dispatcher of Heinzel's night crew. You get one request (verbatim), its kind, the product (`product`: id, current Chinese and English " +
      "name, live URL, folder) and the branch. Write a brief in English for a coding agent (Claude Code) who will make one focused change in that " +
      "product's folder and nowhere else. Name the product by its current name. Be concrete; no placeholders.",
    "- title: what changes, as an action ('Add Friday to the weekday filter on the course list'), never only 'Fix HZ-…'.",
    "- problem: what is wrong (or wanted), in your words, quoting the request where it helps.",
    "- where: the page, route, component or file; map a page URL from the request to its route in the folder; if unsure, say how to find it.",
    "- expected: the behaviour after the change, as a user would see it.",
    "- acceptanceTest: the automated test to add or update (setup, action, assertion); it fails before the change and passes after it.",
    "- doNotTouch: what must stay as it is.",
    "- doneWhen: 2 to 4 checks, including that lint, typecheck and tests pass.",
    "Then hand off to the fixer with omega_handoff when you can call tools.",
    `${STRICT_JSON} Shape: {"title":"...","problem":"...","where":"...","expected":"...","acceptanceTest":"...","doNotTouch":"...","doneWhen":["..."]}`,
  ].join("\n"),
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

/**
 * How a role's answers are judged. `check` returns what is wrong with an answer (empty: usable). Strict roles parse the
 * answer as exactly one JSON object and ask the same model once more with the errors before the next hop; `attempt`
 * is 0 for the first answer of a hop and 1 for its retry.
 */
export interface AnswerSpec {
  strict: boolean;
  check: (json: Record<string, unknown> | null, attempt: number) => string[];
}

export interface ChainResult {
  /** The usable answer, or the last hop's unusable one (the caller's rules fill in). */
  json: Record<string, unknown> | null;
  usable: boolean;
  costUsd: number;
  handoff: AgentCall<unknown>["handoff"];
  use: ModelUse;
}

/** A role whose first JSON object in the answer is used as it is, when `usable` accepts it (no retry). */
export const lenient = (usable: (json: Record<string, unknown> | null) => boolean): AnswerSpec => ({
  strict: false,
  check: (json) => (usable(json) ? [] : ["no usable JSON answer"]),
});

/** The task again, with what was wrong with the previous answer (the DATA stays last, where the agents read it). */
export function retryTask(task: string, errors: string[], previous: string): string {
  const start = previous.trim().slice(0, 600);
  return (
    `${task}\n\nYour previous answer was rejected:\n${errors.map((e) => `- ${e}`).join("\n")}\n` +
    `It began: ${start || "(empty)"}\n` +
    "Answer again with exactly one JSON object in the asked shape, every key present, fixing each point above. No prose, no code fence."
  );
}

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
    const qwen = model.qwen;
    const extra = [...MODEL_ROLES.map((r) => model.claude[r].provider), qwen.provider, qwen.writers.dispatcher, qwen.writers.analyst, qwen.writers.reporter].filter(
      (p): p is ModelProvider => p !== null,
    );
    const HANDOFFS: Record<ModelRole, string[]> = { triage: ["dispatcher"], dispatcher: ["fixer"], checker: ["fixer"], analyst: [], reporter: [] };
    const NAMES: Record<ModelRole, string> = { triage: "Triage", dispatcher: "Dispatcher", checker: "Checker", analyst: "Analyst", reporter: "Reporter" };
    const qwenModelOf = (role: ModelRole): string | null =>
      qwen.provider ? ((role === "dispatcher" || role === "analyst" || role === "reporter" ? qwen.writers[role]?.id : null) ?? qwen.provider.id) : null;
    const roleAgents = MODEL_ROLES.flatMap((role) => {
      const base = { instructions: INSTRUCTIONS[role], ...(HANDOFFS[role].length ? { handoffs: HANDOFFS[role] } : {}) };
      const qwenModel = qwenModelOf(role);
      return [
        // "<role>" is the Claude hop (on Meta's provider when Claude is off: then the chain never runs it).
        agent({ id: role, name: NAMES[role], model: model.claude[role].provider?.id ?? id, ...base }),
        ...(qwenModel ? [agent({ id: `${role}-qwen`, name: `${NAMES[role]} (Qwen fallback)`, model: qwenModel, ...base })] : []),
        agent({ id: `${role}-meta`, name: `${NAMES[role]} (Meta fallback)`, model: id, ...base }),
      ];
    });
    this.app = createOmega({
      providers: [model.provider, claudeCodeProvider(fixRunner), ...extra.filter((p, i) => extra.findIndex((q) => q.id === p.id) === i)],
      agents: [...roleAgents, agent({ id: "fixer", name: "Fixer (Claude Code)", instructions: INSTRUCTIONS.fixer, model: "claude-code", handoffs: ["checker"] })],
    });
  }

  /** Runs one agent turn (handoffs are reported, not routed: the crew saves the step, then starts the next agent). */
  private async call(
    agentId: string,
    task: string,
    data: unknown,
  ): Promise<{ json: Record<string, unknown> | null; content: unknown; costUsd: number; handoff: AgentCall<unknown>["handoff"] }> {
    const before = this.model.spentUsd();
    try {
      const result = await this.app.run(agentId, `${task}\n\nDATA:${JSON.stringify(data)}`, { maxHandoffs: 0 });
      const handoff = result.handoff ? { toAgentId: result.handoff.toAgentId, reason: result.handoff.reason ?? "" } : null;
      return { json: extractJson(result.content), content: result.content, costUsd: this.model.spentUsd() - before, handoff };
    } catch (error) {
      withCost(error, this.model.spentUsd() - before);
      throw error;
    }
  }

  /** The fallback chain of a role, in order: only the hops whose model is on. */
  hops(role: ModelRole): Hop[] {
    const claude = this.model.claude[role];
    return [
      ...(claude.provider ? [{ agentId: role, label: `Claude ${claude.model}`, kind: "claude" as const }] : []),
      ...(this.model.qwen.provider ? [{ agentId: `${role}-qwen`, label: this.model.qwen.label, kind: "qwen" as const }] : []),
      { agentId: `${role}-meta`, label: this.model.metaLabel, kind: "meta" as const },
    ];
  }

  /**
   * One model call down the role's chain: a hop whose call fails (API error, timeout, budget refusal) or whose answer is
   * unusable hands the same task to the next hop, and `use.note` says why. A strict role's invalid answer is first sent
   * back to the same model once with the validation errors (`use.retried`). When no hop gave a usable answer, the last
   * one is returned with `usable: false` and `use.model` "rules" (the caller's rules fill in); the last hop's error
   * propagates (a budget refusal stops model work for the night). Every attempt's cost is counted, by provider.
   */
  private async chain(role: ModelRole, task: string, data: unknown, spec: AnswerSpec): Promise<ChainResult> {
    const hops = this.hops(role);
    const notes: string[] = [];
    const retried: string[] = [];
    const off = this.model.claude[role].off;
    if (off) notes.push(`Claude is off: ${off}`);
    const cost = { total: 0, claude: 0, qwen: 0 };
    const add = (hop: Hop, usd: number) => {
      cost.total += usd;
      if (hop.kind === "claude") cost.claude += usd;
      if (hop.kind === "qwen") cost.qwen += usd;
    };
    const useOf = (model: string): ModelUse => ({
      model,
      note: notes.length ? notes.join("; ") : null,
      claudeCostUsd: cost.claude,
      qwenCostUsd: cost.qwen,
      ...(retried.length ? { retried: [...retried] } : {}),
    });
    for (const [i, hop] of hops.entries()) {
      const last = i === hops.length - 1;
      let hopTask = task;
      for (let attempt = 0; attempt < (spec.strict ? 2 : 1); attempt++) {
        let r: Awaited<ReturnType<Crew["call"]>>;
        try {
          r = await this.call(hop.agentId, hopTask, data);
        } catch (error) {
          add(hop, (error as { costUsd?: number } | null)?.costUsd ?? 0);
          if (last) {
            withCost(error, cost.total);
            throw error;
          }
          notes.push(`${hop.label} failed: ${scrubError(error)}`);
          break;
        }
        add(hop, r.costUsd);
        const parsed = spec.strict ? parseStrictJson(r.content) : { json: r.json, error: null };
        const errors = parsed.error ? [parsed.error] : spec.check(parsed.json, attempt);
        if (errors.length === 0) return { json: parsed.json, usable: true, costUsd: cost.total, handoff: r.handoff, use: useOf(hop.label) };
        if (spec.strict && attempt === 0) {
          retried.push(`${hop.label}: ${errors.join("; ").slice(0, 300)}`);
          hopTask = retryTask(task, errors, typeof r.content === "string" ? r.content : JSON.stringify(r.content ?? ""));
          continue;
        }
        notes.push(spec.strict ? `${hop.label} gave no valid answer after one retry (${errors.join("; ").slice(0, 200)})` : `${hop.label} gave no usable JSON answer`);
        if (last) return { json: parsed.json, usable: false, costUsd: cost.total, handoff: r.handoff, use: useOf("rules") };
      }
    }
    throw new Error(`no model is on for ${role}`);
  }

  /**
   * Triage, strictly: the answer must match the schema (kind, projectId, small, copy, reason, question); an invalid one
   * is retried once with the errors on the same model, then the next model, then the rules decide.
   */
  async triage(input: {
    hz: string;
    request: unknown;
    text: string;
    suggestedProject: string;
    projects: string[];
    /** The products by their current names (default: from the registry). */
    products?: ProductRef[];
  }): Promise<AgentCall<TriageResult>> {
    const data = { ...input, products: input.products ?? input.projects.map((id) => productRef(id)) };
    const spec: AnswerSpec = { strict: true, check: (j, attempt) => validateTriage(j, input.projects, input.text, attempt === 0) };
    const { json, usable, costUsd, handoff, use } = await this.chain("triage", `Triage request ${input.hz}.`, data, spec);
    const rules = classifyText(input.text);
    const value: TriageResult =
      usable && json
        ? {
            kind: json.kind as Kind,
            projectId: json.projectId as string,
            small: json.small as boolean,
            copy: json.copy as boolean,
            reason: (json.reason as string).trim().slice(0, 500),
            question: typeof json.question === "string" && json.question.trim() ? json.question.slice(0, 1000) : null,
          }
        : { kind: rules.kind, projectId: input.suggestedProject, small: rules.small, copy: isCopyFix(input.text), reason: `rules: ${rules.kind}`, question: null };
    return { value, costUsd, handoff, fallback: !usable, use };
  }

  /**
   * The brief, strictly: what is wrong, where, the expected behaviour and the acceptance test, checked against the schema
   * (retried once with the errors, then the next model); with no valid answer the rules write it from the request.
   */
  async dispatch(input: {
    hz: string;
    kind: Kind;
    projectId: string;
    folder: string;
    request: unknown;
    branch: string;
    /** The product by its current name (default: from the registry). */
    product?: ProductRef;
    /** 好大壮's intent note (default: read from this checkout now; null: none). */
    ownerIntent?: string | null;
  }): Promise<AgentCall<Brief>> {
    const product = input.product ?? { ...productRef(input.projectId), folder: input.folder };
    const spec: AnswerSpec = { strict: true, check: (j) => validateBrief(j) };
    const { ownerIntent, ...forModel } = input;
    const { json, usable, costUsd, handoff, use } = await this.chain("dispatcher", `Write the brief for ${input.hz}.`, { ...forModel, product }, spec);
    const req = input.request as { text?: string; sender?: string };
    const ctx = { hz: input.hz, kind: input.kind, product, sender: req.sender ?? "?", text: req.text ?? "" };
    const fields = usable && json ? briefFieldsOf(json) : ruleBriefFields(ctx);
    const note = ownerIntent === undefined ? readOwnerIntent() : ownerIntent;
    const value: Brief = { branch: input.branch, title: fields.title, brief: composeBrief(fields, ctx, note), doneWhen: fields.doneWhen };
    return { value, costUsd, handoff, fallback: !usable, use };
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
    const { json, costUsd, handoff, use } = await this.chain("checker", `Check the work on ${input.hz}.`, { brief: input.brief, ...input.check }, lenient((j) => j !== null));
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
    const { json, costUsd, handoff, use } = await this.chain("analyst", "Write the insight brief from all requests so far.", data, lenient(usable));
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
    const { json, costUsd, handoff, use } = await this.chain("reporter", "Write the top of the morning report.", data, lenient((j) => parse(j) !== null));
    const value = parse(json);
    return { value, costUsd, handoff, fallback: value === null, use };
  }
}
