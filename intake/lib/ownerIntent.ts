// 好大壮's product intent (intake/content/owner-intent.md), parsed: a title, an intro and one section per product with
// its points. The Requirements elf answers "why is it like this?" from it, /studio shows it, and the night crew passes
// the matching section to Claude Code. Pure (the file is read in ownerIntent.server.ts). Tested.

import type { Locale } from "./i18n/locale";
import { PROJECTS, type ProjectId } from "./projects";

export interface IntentSection {
  heading: string;
  /** The product the section is about ("heinzel" for the workshop itself), or null when no product name matches. */
  projectId: ProjectId | null;
  /** One entry per "- " point; wrapped lines are joined with a space. */
  points: string[];
}

export interface OwnerIntent {
  title: string;
  intro: string;
  sections: IntentSection[];
  /** The note as written (what the models read). */
  text: string;
}

/** Which product a section heading names: the workshop, or a product by its Chinese or English name. */
export function sectionProject(heading: string): ProjectId | null {
  const lower = heading.toLowerCase();
  if (lower.includes("heinzel")) return "heinzel";
  const named = PROJECTS.find(
    (p) => p.id !== "heinzel" && p.id !== "other" && [p.name.zh, p.name.en].some((name) => lower.includes(name.toLowerCase())),
  );
  return named?.id ?? null;
}

/** Splits the Markdown note into its title, intro and "## " sections with their "- " points. */
export function parseOwnerIntent(text: string): OwnerIntent {
  let title = "";
  const intro: string[] = [];
  const sections: IntentSection[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const current = sections.at(-1);
    if (line.startsWith("## ")) {
      const heading = line.slice(3).trim();
      sections.push({ heading, projectId: sectionProject(heading), points: [] });
    } else if (line.startsWith("# ") && !title && sections.length === 0) {
      title = line.slice(2).trim();
    } else if (!current) {
      intro.push(line);
    } else if (line.startsWith("- ")) {
      current.points.push(line.slice(2).trim());
    } else if (current.points.length > 0) {
      current.points[current.points.length - 1] += ` ${line}`;
    } else {
      current.points.push(line);
    }
  }
  return { title, intro: intro.join(" "), sections, text: text.trim() };
}

/** The workshop's section and the product's section (in that order, without repeats). */
export function sectionsFor(intent: OwnerIntent, projectId: ProjectId | null): IntentSection[] {
  const wanted: ProjectId[] = projectId && projectId !== "heinzel" ? ["heinzel", projectId] : ["heinzel"];
  return wanted.map((id) => intent.sections.find((s) => s.projectId === id)).filter((s): s is IntentSection => s !== undefined);
}

/**
 * A question about why something is designed the way it is, or whether something is planned. Narrow on purpose: "为什么点了
 * 没反应 / why doesn't it load" is a bug report, not a question about intent.
 */
export const INTENT_QUESTION =
  /(为(什么|啥)(要|会)?(这样|这么|如此)(设计|做|定|安排)|这样设计|设计成这样|是(不是)?故意的|有没有计划|有计划(吗|做|加|支持)|计划(中|做|加|支持)|打算(做|加|支持)|以后会(不会)?(加|做|支持)|designed (this|that) way|why (is|was) it (designed|built|like this|this way)|\bby design\b|is (this|that|it) intended|on the roadmap|is (this|that|it) planned|any plans? (to|for)|plans? to add)/i;

function words(text: string): Set<string> {
  const lower = text.toLowerCase();
  const out = new Set<string>();
  for (const word of lower.match(/[a-z0-9]{3,}/g) ?? []) out.add(word);
  // Chinese: character pairs
  for (const run of lower.match(/[\u4e00-\u9fff]+/g) ?? []) {
    const chars = Array.from(run);
    for (let i = 0; i + 1 < chars.length; i++) out.add(chars[i] + chars[i + 1]);
  }
  return out;
}

const STOP = new Set(["the", "and", "why", "this", "that", "for", "are", "with", "not", "its", "can", "has", "was", "is", "it", "为什", "什么", "这样", "设计", "计划"]);

/** The point of the note that best matches the question (shared words), or null when none shares a word. */
export function bestPoint(intent: OwnerIntent, question: string, projectId: ProjectId | null): { section: IntentSection; point: string } | null {
  const asked = [...words(question)].filter((w) => !STOP.has(w));
  if (asked.length === 0) return null;
  let best: { section: IntentSection; point: string; score: number } | null = null;
  const pool = projectId ? sectionsFor(intent, projectId) : intent.sections;
  for (const section of pool) {
    for (const point of section.points) {
      const have = words(`${section.heading} ${point}`);
      const score = asked.filter((w) => have.has(w)).length;
      if (score > 0 && (best === null || score > best.score)) best = { section, point, score };
    }
  }
  return best && { section: best.section, point: best.point };
}

/**
 * The rules' answer to a "why / is it planned" question (no model answered): the matching point of the note, said to
 * be 好大壮's intent, or plainly that the note does not say (never a guess).
 */
export function intentReply(intent: OwnerIntent, question: string, projectId: ProjectId | null, locale: Locale): string {
  const found = bestPoint(intent, question, projectId);
  if (!found) {
    return locale === "zh"
      ? "这一点好大壮的意图记录里没有写，我不乱猜。想让她看看的话，告诉我你的想法，我原话记成一张建议单给她。"
      : "Hao Dazhuang's notes don't cover that, and I won't guess. If you'd like her to look at it, tell me your idea and I'll put it on a suggestion ticket for her in your words.";
  }
  return locale === "zh"
    ? `好大壮之前定过（${found.section.heading}）：${found.point} 如果你有不同的想法，告诉我，我原话记成建议单留给她决定。`
    : `Hao Dazhuang decided earlier that (${found.section.heading}): ${found.point} If you see it differently, tell me and I'll write it up as a suggestion for her to decide, in your words.`;
}
