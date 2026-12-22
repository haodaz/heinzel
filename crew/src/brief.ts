// The dispatcher's brief for the fixer: what is wrong, where, the expected behaviour and the acceptance test, with
// the request quoted and the product named as it is called now. The model fills in the fields; the rules write
// them from the request text when no model gave a valid brief.

import { briefAppendix } from "./intent.ts";
import type { ProductRef } from "./projects.ts";
import type { Kind } from "./types.ts";
import type { BriefFields } from "./validate.ts";

export interface BriefContext {
  hz: string;
  kind: Kind | string;
  product: ProductRef;
  sender: string;
  text: string;
}

const PAGE_LINE = /^(?:页面|Page)[ \t]*[:：][ \t]*(https?:\/\/\S+)/;
const PRODUCT_NOTE = "—— 产品 / Product:";

/** The request text without the page line and the pre-migration product note, and the page URL if there is one. */
export function requestParts(text: string): { body: string; page: string | null } {
  let page: string | null = null;
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const match = PAGE_LINE.exec(line);
    if (match) {
      page ??= match[1];
      continue;
    }
    if (line.startsWith(PRODUCT_NOTE)) continue;
    lines.push(raw);
  }
  return { body: lines.join("\n").trim(), page };
}

const folderOf = (product: ProductRef) => (product.folder ? `${product.folder}/` : "the product folder");

/** A brief from the request text alone (no model answered with a valid one). */
export function ruleBriefFields(ctx: BriefContext): BriefFields {
  const { body, page } = requestParts(ctx.text);
  const first = (body.split(/\n/).find((line) => line.trim()) ?? "").trim();
  const short = first.length > 70 ? `${first.slice(0, 69)}…` : first;
  const folder = folderOf(ctx.product);
  const quote = body.length > 600 ? `${body.slice(0, 599)}…` : body;
  const bug = ctx.kind === "bug";
  return {
    title: short ? `${short} (${ctx.product.zh})` : `${ctx.product.en}: request ${ctx.hz}`,
    problem: bug ? `${ctx.sender} reports in ${ctx.product.zh} / ${ctx.product.en}: "${quote}"` : `${ctx.sender} asks in ${ctx.product.zh} / ${ctx.product.en} for: "${quote}"`,
    where: page
      ? `The page ${page}, in ${folder}. Find the route and the component that render it.`
      : `Somewhere in ${folder}: the request does not say which page. Search the code for the words the request uses and find the screen that shows them.`,
    expected: bug
      ? "It works the way the request says it should: what the requester expects to see is there and behaves correctly; everything else stays as it is."
      : "What the request asks for works on that page, in both languages if the page has two; everything else stays as it is.",
    acceptanceTest: `Add a test in ${folder} that reproduces the request ("${short || ctx.hz}"): it fails before the change and passes after it.`,
    doNotTouch: `Anything outside ${folder}; unrelated pages, styles and the seeded data.`,
    doneWhen: ["The described problem no longer happens", "A test covers the change", "lint, typecheck and tests pass"],
  };
}

/**
 * The brief text the fixer and the checker read: the dispatcher's parts (capped at 8000 characters), then the owner's
 * intent for this product (from intake/content/owner-intent.md, null: not available) and the requester's words verbatim.
 */
export function composeBrief(fields: BriefFields, ctx: BriefContext, ownerIntent: string | null = null): string {
  const { body } = requestParts(ctx.text);
  const folder = folderOf(ctx.product);
  const core = [
    fields.title,
    "",
    `Product: ${ctx.product.zh} / ${ctx.product.en} (${ctx.product.id}). Work only in ${folder}.${ctx.product.url ? ` Live: ${ctx.product.url}` : ""}`,
    `Request ${ctx.hz} (${ctx.kind}) from ${ctx.sender}; their words are quoted at the end.`,
    "",
    `What is wrong: ${fields.problem}`,
    `Where: ${fields.where}`,
    `Expected behaviour: ${fields.expected}`,
    `Acceptance test: ${fields.acceptanceTest}`,
    ...(fields.doNotTouch ? [`Do not touch: ${fields.doNotTouch}`] : []),
    "Done when:",
    ...fields.doneWhen.map((d) => `- ${d}`),
  ]
    .join("\n")
    .slice(0, 8000);
  return `${core}\n\n${briefAppendix(ownerIntent, ctx.product, ctx.sender, body)}`;
}
