// The product registry for the crew: `projects.json` at the repository root (generated from intake/lib/projects.ts).
// Routing decides which folder a fix runs in; "other" and unknown ids have no folder, so they are never dispatched.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_DIR } from "./config.ts";

export interface RegistryProject {
  id: string;
  name: { zh: string; en: string };
  url: string | null;
  folder: string | null;
  keywords: string[];
}

/**
 * The products' current names, as the demo apps now call themselves (demo reworks 1-3): briefs, status notes and
 * reports use these. They win over older names still in the registry, which stay keywords, so a request that
 * uses either name is still routed.
 */
export const CURRENT_NAMES: Record<string, { zh: string; en: string; keywords: string[] }> = {
  "edu-dashboard": { zh: "云溪学情雷达", en: "Yunxi Learning Radar", keywords: ["学情雷达", "learning radar"] },
  notice: { zh: "云溪家校信使", en: "Yunxi Parent Messenger", keywords: ["家校信使", "parent messenger"] },
  afterschool: { zh: "云溪课后伙伴", en: "Yunxi After-school Buddy", keywords: ["课后伙伴", "after-school buddy"] },
};

let cached: RegistryProject[] | null = null;

export function loadProjects(path = join(REPO_DIR, "projects.json")): RegistryProject[] {
  if (cached && path === join(REPO_DIR, "projects.json")) return cached;
  const parsed = JSON.parse(readFileSync(path, "utf8")) as { projects: RegistryProject[] };
  const list = parsed.projects.map((p) => {
    const current = CURRENT_NAMES[p.id];
    const keywords = p.keywords ?? [];
    if (!current) return { id: p.id, name: p.name, url: p.url, folder: p.folder, keywords };
    const extra = [current.zh, current.en, p.name.zh, p.name.en, ...current.keywords].filter((k) => !keywords.includes(k));
    return { id: p.id, name: { zh: current.zh, en: current.en }, url: p.url, folder: p.folder, keywords: [...keywords, ...extra] };
  });
  if (path === join(REPO_DIR, "projects.json")) cached = list;
  return list;
}

export function isKnownProject(id: string | null | undefined, projects = loadProjects()): boolean {
  return !!id && projects.some((p) => p.id === id);
}

/** The folder a fix for this product runs in (relative to the repository root, no trailing slash), or null. */
export function projectFolder(id: string | null | undefined, projects = loadProjects()): string | null {
  const folder = projects.find((p) => p.id === id)?.folder ?? null;
  return folder ? folder.replace(/\/+$/, "") : null;
}

export function projectName(id: string | null | undefined, lang: "zh" | "en" = "en", projects = loadProjects()): string {
  return projects.find((p) => p.id === id)?.name[lang] ?? id ?? "?";
}

/** What the triage and the dispatcher are told about a product: id, current names, live URL and folder. */
export interface ProductRef {
  id: string;
  zh: string;
  en: string;
  url: string | null;
  folder: string | null;
}

export function productRef(id: string, projects = loadProjects()): ProductRef {
  const p = projects.find((x) => x.id === id);
  return { id, zh: p?.name.zh ?? id, en: p?.name.en ?? id, url: p?.url ?? null, folder: p?.folder ? p.folder.replace(/\/+$/, "") : null };
}

/** The product a request text points at: a page line's host, else keywords naming exactly one product, else null. */
export function guessProjectFromText(text: string, projects = loadProjects()): string | null {
  for (const match of text.matchAll(/https:\/\/[^\s/]+/g)) {
    const host = match[0].slice("https://".length).toLowerCase();
    const hit = projects.find((p) => p.url && new URL(p.url).host === host);
    if (hit) return hit.id;
  }
  const lower = text.toLowerCase();
  const scored = projects
    .map((p) => ({ id: p.id, hits: p.keywords.filter((k) => lower.includes(k.toLowerCase())).length }))
    .filter((p) => p.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  if (scored.length === 0) return null;
  if (scored.length > 1 && scored[0].hits === scored[1].hits) return null;
  return scored[0].id;
}

/** The product id a request is about: confirmed by triage if known, else the requester's choice, else a guess, else other. */
export function routeProject(triageProject: string | null | undefined, requested: string | null, text: string, projects = loadProjects()): string {
  if (isKnownProject(triageProject, projects)) return triageProject as string;
  if (isKnownProject(requested, projects)) return requested as string;
  return guessProjectFromText(text, projects) ?? "other";
}
