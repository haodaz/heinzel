// The receptionist's guess at which product a request is about, before she asks: the "页面: <url>" line the
// product pages prefill (or the ?from= page) decides by its host; otherwise product names and keywords in the text,
// but only when they point at exactly one product. Anything else she asks. Pure, so tested.

import { PRODUCTS, projectById, projectForUrl, type ProjectId } from "./projects";

export interface ProjectGuess {
  /** The guessed product, or null when she should simply ask. */
  project: ProjectId | null;
  /** Confident guesses are said aloud ("听起来是家校信使的问题，对吗？"). */
  confident: boolean;
  reason: "page" | "keywords" | "ambiguous" | "none";
  /** Every product the text points at, most matches first. */
  candidates: ProjectId[];
}

const PAGE_LINE = /^[ \t]*(?:页面|Page)[ \t]*[:：][ \t]*(\S+)/gim;
const ASCII = /^[\x20-\x7e]+$/;

function escape(text: string): string {
  return text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}

function matches(text: string, keyword: string): boolean {
  const lower = keyword.toLowerCase();
  // latin keywords match whole words only ("notice" not in "noticeable"); Chinese ones anywhere
  return ASCII.test(lower) ? new RegExp(String.raw`(^|[^a-z0-9])${escape(lower)}($|[^a-z0-9])`).test(text) : text.includes(lower);
}

/** How many of each product's names and keywords the text holds, for products it mentions at all. */
function keywordCounts(text: string): [ProjectId, number][] {
  const lower = text.toLowerCase();
  return PRODUCTS.map((project): [ProjectId, number] => {
    const words = new Set(
      [project.name.zh, project.name.en, project.short.zh, project.short.en, ...project.keywords].map((word) =>
        word.toLowerCase(),
      ),
    );
    return [project.id, [...words].filter((word) => matches(lower, word)).length];
  })
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
}

/** Guesses the product of a request from its text and the page it came from (`source`, the ?from= URL). */
export function guessProject(text: string, source: string | null = null): ProjectGuess {
  const pages = [...text.matchAll(PAGE_LINE)].map((match) => match[1]);
  for (const page of [source, ...pages]) {
    const project = page ? projectForUrl(page) : null;
    if (project) return { project, confident: true, reason: "page", candidates: [project] };
  }
  const body = text.replaceAll(PAGE_LINE, " ");
  const counts = keywordCounts(body);
  const candidates = counts.map(([id]) => id);
  if (counts.length === 1) return { project: counts[0][0], confident: true, reason: "keywords", candidates };
  if (counts.length > 1) return { project: null, confident: false, reason: "ambiguous", candidates };
  return { project: null, confident: false, reason: "none", candidates };
}

/** The product's short name for a guess line, in the visitor's language. */
export function guessName(project: ProjectId, locale: "zh" | "en"): string {
  return projectById(project).short[locale];
}
