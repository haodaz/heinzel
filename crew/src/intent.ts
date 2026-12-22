// 好大壮's product intent (intake/content/owner-intent.md) for the fixer: read from the repository checkout every time a
// brief is written (so tonight's brief follows tonight's note), cut to the workshop's section and the product's
// section, and appended to the brief under "Owner's intent (follow it)".

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_DIR } from "./config.ts";
import type { ProductRef } from "./projects.ts";

export const OWNER_INTENT_FILE = join("intake", "content", "owner-intent.md");

/** The note from the checkout, or null when it is missing or empty. */
export function readOwnerIntent(repoDir: string = REPO_DIR): string | null {
  try {
    const text = readFileSync(join(repoDir, OWNER_INTENT_FILE), "utf8").trim();
    return text || null;
  } catch {
    return null;
  }
}

interface Section {
  heading: string;
  body: string;
}

function sections(note: string): Section[] {
  const out: Section[] = [];
  for (const line of note.split(/\r?\n/)) {
    if (line.startsWith("## ")) out.push({ heading: line.slice(3).trim(), body: "" });
    else if (out.length > 0) out[out.length - 1].body += `${line}\n`;
  }
  return out.map((s) => ({ heading: s.heading, body: s.body.trim() }));
}

/** The workshop's section (heading names Heinzel) and the product's section (heading names it), as Markdown. */
export function intentSectionsFor(note: string, product: Pick<ProductRef, "id" | "zh" | "en">): string[] {
  const all = sections(note);
  const names = [product.zh, product.en].filter(Boolean).map((n) => n.toLowerCase());
  const heinzel = all.find((s) => s.heading.toLowerCase().includes("heinzel"));
  const own = product.id === "heinzel" ? undefined : all.find((s) => s !== heinzel && names.some((n) => s.heading.toLowerCase().includes(n)));
  return [heinzel, own].filter((s): s is Section => s !== undefined).map((s) => `### ${s.heading}\n${s.body}`);
}

/** The brief's closing parts: the owner's intent for this product and the requester's words, verbatim. */
export function briefAppendix(note: string | null, product: Pick<ProductRef, "id" | "zh" | "en">, sender: string, words: string): string {
  const parts = note ? intentSectionsFor(note, product) : [];
  const intent = parts.length > 0 ? parts.join("\n\n") : "(The owner's intent note is not available; follow the brief.)";
  const quoted = (words.trim() || "(no text)").split(/\r?\n/).map((line) => `> ${line}`).join("\n");
  return [
    "Owner's intent (follow it):",
    "好大壮 (the owner) wrote this about the product. Keep the change in line with it; if the request conflicts with it, do the smallest change that respects it and say so in your summary.",
    "",
    intent,
    "",
    `Requester's words (${sender}, verbatim):`,
    quoted,
  ].join("\n");
}
