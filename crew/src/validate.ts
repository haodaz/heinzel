// Strict answers: the triage and the dispatcher must answer with exactly one JSON object in the asked shape. A model
// answer is parsed strictly and checked against the schema; the errors are sent back to the same model once
// (see Crew.chain) before the next model, and in the end the rules, take over.

import { reportsMissing } from "./fakeBrain.ts";
import { KINDS, type Kind } from "./types.ts";

export interface Parsed {
  json: Record<string, unknown> | null;
  /** Why the answer is not one plain JSON object (null when it is). */
  error: string | null;
}

/** One JSON object and nothing else (a ```json fence around it is tolerated); otherwise the reason. */
export function parseStrictJson(content: unknown): Parsed {
  if (content !== null && typeof content === "object" && !Array.isArray(content)) return { json: content as Record<string, unknown>, error: null };
  let text = typeof content === "string" ? content.trim() : "";
  if (text.startsWith("```")) {
    const newline = text.indexOf("\n");
    text = newline < 0 ? "" : text.slice(newline + 1).trim();
    if (text.endsWith("```")) text = text.slice(0, -3).trim();
  }
  if (!text) return { json: null, error: "the answer is empty: send one JSON object" };
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return { json: parsed as Record<string, unknown>, error: null };
    return { json: null, error: "the answer is JSON but not an object: send one JSON object" };
  } catch (error) {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        JSON.parse(text.slice(start, end + 1));
        return { json: null, error: "there is prose around the JSON object: send the object only" };
      } catch {
        // fall through: the object itself is broken
      }
    }
    return { json: null, error: `the answer is not valid JSON (${(error as Error).message.slice(0, 120)})` };
  }
}

const nonEmpty = (v: unknown, min = 1): v is string => typeof v === "string" && v.trim().length >= min;

/**
 * Schema of the triage answer. `challenge` adds the bug rule's check (a text that says something the product should
 * already have is missing or broken, classified as an iteration): asked once, so a model that keeps "iteration" on
 * the retry, with its reason, is believed.
 */
export function validateTriage(json: Record<string, unknown> | null, projects: string[], text: string, challenge: boolean): string[] {
  if (!json) return ["no JSON object"];
  const errors: string[] = [];
  const kind = json.kind as Kind;
  if (!KINDS.includes(kind)) errors.push(`"kind" must be one of ${KINDS.join(", ")}`);
  if (typeof json.projectId !== "string" || !projects.includes(json.projectId)) errors.push(`"projectId" must be one of ${projects.join(", ")}`);
  if (typeof json.small !== "boolean") errors.push(`"small" must be true or false`);
  if (typeof json.copy !== "boolean") errors.push(`"copy" must be true or false`);
  if (!nonEmpty(json.reason, 4)) errors.push(`"reason" must be one sentence`);
  if (json.question !== null && typeof json.question !== "string") errors.push(`"question" must be a string or null`);
  if ((kind === "vague" || kind === "taste") && !nonEmpty(json.question)) errors.push(`"question" is required for ${kind}`);
  if (challenge && kind === "iteration" && reportsMissing(text)) {
    errors.push(
      "the request says something the product should already have is missing or not working; by our rules that is a bug, not an iteration " +
        "(a filter missing a weekday, a button that does nothing). Re-check the kind; keep iteration only if it really asks for something new",
    );
  }
  return errors;
}

/** The fields of a dispatcher brief. */
export interface BriefFields {
  title: string;
  problem: string;
  where: string;
  expected: string;
  acceptanceTest: string;
  doNotTouch: string;
  doneWhen: string[];
}

const GENERIC_TITLE = /^(fix|resolve|handle|work on)\s+(hz-?\d+|the request|the reported problem|it)\.?$/i;

/** Schema of the dispatcher answer: a real brief, not a placeholder. */
export function validateBrief(json: Record<string, unknown> | null): string[] {
  if (!json) return ["no JSON object"];
  const errors: string[] = [];
  const title = typeof json.title === "string" ? json.title.trim() : "";
  if (title.length < 8 || title.length > 120) errors.push(`"title" must say what changes, 8 to 120 characters`);
  else if (GENERIC_TITLE.test(title) || /^hz-?\d+$/i.test(title)) errors.push(`"title" must say what is wrong, not only "Fix HZ-…"`);
  if (!nonEmpty(json.problem, 15)) errors.push(`"problem" must say what is wrong (or wanted), concretely`);
  if (!nonEmpty(json.where, 3)) errors.push(`"where" must name the page, route, component or file (or say how to find it)`);
  if (!nonEmpty(json.expected, 10)) errors.push(`"expected" must describe the expected behaviour`);
  if (!nonEmpty(json.acceptanceTest, 20)) errors.push(`"acceptanceTest" must describe the automated test to add (setup, action, assertion)`);
  if (json.doNotTouch !== undefined && typeof json.doNotTouch !== "string") errors.push(`"doNotTouch" must be a string`);
  const doneWhen = Array.isArray(json.doneWhen) ? json.doneWhen.filter((d) => nonEmpty(d, 3)) : [];
  if (doneWhen.length === 0) errors.push(`"doneWhen" must list at least one check`);
  return errors;
}

/** The brief fields of a valid answer (call validateBrief first). */
export function briefFieldsOf(json: Record<string, unknown>): BriefFields {
  const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  return {
    title: s(json.title, 120),
    problem: s(json.problem, 1500),
    where: s(json.where, 800),
    expected: s(json.expected, 1500),
    acceptanceTest: s(json.acceptanceTest, 1500),
    doNotTouch: s(json.doNotTouch, 800),
    doneWhen: (Array.isArray(json.doneWhen) ? json.doneWhen : []).filter((d): d is string => nonEmpty(d, 3)).map((d) => d.trim().slice(0, 300)).slice(0, 8),
  };
}
