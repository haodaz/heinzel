import "server-only";
// Reads 好大壮's product intent (content/owner-intent.md) once per server process and keeps it: the desk's system prompt,
// the rules' answers and /studio all use the cached copy. A missing or unreadable file means no note (null), never an
// error for the visitor.

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseOwnerIntent, type OwnerIntent } from "./ownerIntent";

export interface LoadedOwnerIntent extends OwnerIntent {
  /** When the file was last changed (ISO), from its modification time. */
  updatedAt: string | null;
}

/** Where the note lives, from the intake folder (the server's working directory). */
export function ownerIntentPath(): string {
  return join(process.cwd(), "content", "owner-intent.md");
}

let cache: { path: string; value: LoadedOwnerIntent | null } | null = null;

export function loadOwnerIntent(path: string = ownerIntentPath()): LoadedOwnerIntent | null {
  if (cache?.path === path) return cache.value;
  let value: LoadedOwnerIntent | null = null;
  try {
    const text = readFileSync(path, "utf8");
    let updatedAt: string | null = null;
    try {
      updatedAt = statSync(path).mtime.toISOString();
    } catch {
      updatedAt = null;
    }
    value = text.trim() ? { ...parseOwnerIntent(text), updatedAt } : null;
  } catch {
    value = null;
  }
  cache = { path, value };
  return value;
}

/** Forgets the cached note (tests). */
export function resetOwnerIntentCache(): void {
  cache = null;
}
