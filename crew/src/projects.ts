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

let cached: RegistryProject[] | null = null;

export function loadProjects(path = join(REPO_DIR, "projects.json")): RegistryProject[] {
  if (cached && path === join(REPO_DIR, "projects.json")) return cached;
  const parsed = JSON.parse(readFileSync(path, "utf8")) as { projects: RegistryProject[] };
  const list = parsed.projects.map((p) => ({ id: p.id, name: p.name, url: p.url, folder: p.folder, keywords: p.keywords ?? [] }));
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
