// The crew as Omega agents in one app. Work moves between them with Omega's omega_handoff tool:
//   triage -> dispatcher -> fixer -> checker -> (fixer again | done)
// analyst and reporter close the night. The fixer is Claude Code, plugged in as its own Omega model provider, so it is
// a crew member like the others (and outside the Meta spend budget: it runs on the owner's subscription).
// Every agent answers in JSON; an unusable answer falls back to the deterministic rules and says so.

import { agent, createOmega, type ModelProvider, type ModelRequest } from "@future-agi/omega-core";
import type { CrewModel } from "./model.ts";
import { dataOf } from "./model.ts";
import { classifyText, isCopyFix } from "./fakeBrain.ts";
import { KINDS, type Brief, type CheckOutcome, type FixOutcome, type Kind, type TriageResult } from "./types.ts";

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
  analyst:
    "You are the old analyst of Heinzel's night crew. You get every request so far with its kind, product, sender and status, and themes counted by the crew. " +
    "Find signals (things several people say), conflicts (requests that pull in opposite directions), 3-5 product insights, and 3-5 ranked recommendations " +
    "for the Product Creator 好大壮, each with evidence (quotes or HZ numbers) and effort S/M/L. " +
    `${JSON_ONLY} Shape: {"insights":["..."],"signals":["..."],"conflicts":["..."],"recommendations":[{"rank":1,"title":"...","why":"...","evidence":["..."],"effort":"S"}]}`,
  reporter:
    "You are the reporter of Heinzel's night crew. Write a two-sentence headline of the night for the morning report, once in Chinese and once in English, " +
    `from the numbers you are given. ${JSON_ONLY} Shape: {"headline":{"zh":"...","en":"..."}}`,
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
}

export class Crew {
  private readonly model: CrewModel;
  private readonly app: ReturnType<typeof createOmega>;

  constructor(model: CrewModel, fixRunner: FixRunner) {
    this.model = model;
    const id = model.provider.id;
    this.app = createOmega({
      providers: [model.provider, claudeCodeProvider(fixRunner)],
      agents: [
        agent({ id: "triage", name: "Triage", instructions: INSTRUCTIONS.triage, model: id, handoffs: ["dispatcher"] }),
        agent({ id: "dispatcher", name: "Dispatcher", instructions: INSTRUCTIONS.dispatcher, model: id, handoffs: ["fixer"] }),
        agent({ id: "fixer", name: "Fixer (Claude Code)", instructions: INSTRUCTIONS.fixer, model: "claude-code", handoffs: ["checker"] }),
        agent({ id: "checker", name: "Checker", instructions: INSTRUCTIONS.checker, model: id, handoffs: ["fixer"] }),
        agent({ id: "analyst", name: "Analyst", instructions: INSTRUCTIONS.analyst, model: id }),
        agent({ id: "reporter", name: "Reporter", instructions: INSTRUCTIONS.reporter, model: id }),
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
      (error as { costUsd?: number }).costUsd = this.model.spentUsd() - before;
      throw error;
    }
  }

  async triage(input: { hz: string; request: unknown; text: string; suggestedProject: string; projects: string[] }): Promise<AgentCall<TriageResult>> {
    const { json, costUsd, handoff } = await this.call("triage", `Triage request ${input.hz}.`, input);
    const kind = KINDS.includes(json?.kind as Kind) ? (json?.kind as Kind) : null;
    const rules = classifyText(input.text);
    const value: TriageResult = {
      kind: kind ?? rules.kind,
      projectId: typeof json?.projectId === "string" && input.projects.includes(json.projectId) ? json.projectId : input.suggestedProject,
      small: typeof json?.small === "boolean" ? json.small : rules.small,
      copy: typeof json?.copy === "boolean" ? json.copy : isCopyFix(input.text),
      reason: typeof json?.reason === "string" && json.reason ? json.reason.slice(0, 500) : `rules: ${rules.kind}`,
      question: typeof json?.question === "string" && json.question.trim() ? json.question.slice(0, 1000) : null,
    };
    return { value, costUsd, handoff, fallback: kind === null };
  }

  async dispatch(input: { hz: string; kind: Kind; projectId: string; folder: string; request: unknown; branch: string }): Promise<AgentCall<Brief>> {
    const { json, costUsd, handoff } = await this.call("dispatcher", `Write the brief for ${input.hz}.`, input);
    const ok = typeof json?.brief === "string" && json.brief.length > 20;
    const req = input.request as { text?: string; sender?: string };
    const value: Brief = {
      branch: input.branch,
      title: typeof json?.title === "string" ? json.title.slice(0, 120) : `Fix ${input.hz}`,
      brief: ok
        ? (json?.brief as string).slice(0, 6000)
        : `Request ${input.hz} (${input.kind}) from ${req.sender}:\n${req.text ?? ""}\n\nMake one focused change that resolves it, with a test.`,
      doneWhen: strings(json?.doneWhen).length ? strings(json?.doneWhen) : ["The request is resolved", "lint, typecheck and tests pass"],
    };
    return { value, costUsd, handoff, fallback: !ok };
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
    const { json, costUsd, handoff } = await this.call("checker", `Check the work on ${input.hz}.`, { brief: input.brief, ...input.check });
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
    };
  }

  async analyze(data: unknown): Promise<AgentCall<Record<string, unknown>>> {
    const { json, costUsd, handoff } = await this.call("analyst", "Write the insight brief from all requests so far.", data);
    return { value: json ?? {}, costUsd, handoff, fallback: json === null };
  }

  async headline(data: unknown): Promise<AgentCall<{ zh: string; en: string } | null>> {
    const { json, costUsd, handoff } = await this.call("reporter", "Write the headline of the night.", data);
    const h = json?.headline as { zh?: unknown; en?: unknown } | undefined;
    const value = h && typeof h.zh === "string" && typeof h.en === "string" ? { zh: h.zh, en: h.en } : null;
    return { value, costUsd, handoff, fallback: value === null };
  }
}
