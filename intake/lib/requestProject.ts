// Which product a request is about. With migration 0003 it is the request's project_id; before it, the server keeps
// the choice as a note at the end of the request text, in this format, and the app reads it back from there.

import type { Locale } from "./i18n/locale";
import { isProjectId, projectById, PROJECT_SOURCES, type ProjectId, type ProjectSource } from "./projects";
import { formatRequestNumber } from "./receipt";
import type { IntakeRequest } from "./types";

const NOTE_START = "—— 产品 / Product: ";
const NOTE = /^—— 产品 \/ Product: ([a-z0-9-]{1,40}) \((guessed|picked)\)$/;

/** Where the product note starts in the text and what it names, or null (no regex scan over the whole text). */
function findNote(text: string): { at: number; project: string } | null {
  const at = text.lastIndexOf(NOTE_START);
  if (at < 0) return null;
  const match = NOTE.exec(text.slice(at).trimEnd());
  return match ? { at, project: match[1] } : null;
}

/** The note appended to the request text while the project columns do not exist yet. */
export function projectNote(project: ProjectId, source: ProjectSource): string {
  return `\n\n—— 产品 / Product: ${project} (${source})`;
}

/** The request's product: its column, or the note at the end of its text, or null for older requests. */
export function projectOf(request: Pick<IntakeRequest, "projectId" | "text">): ProjectId | null {
  if (request.projectId && isProjectId(request.projectId)) return request.projectId;
  const note = findNote(request.text);
  return note && isProjectId(note.project) ? note.project : null;
}

/** The request text without the product note (for showing it). */
export function textWithoutProjectNote(text: string): string {
  const note = findNote(text);
  return note ? text.slice(0, note.at).trimEnd() : text;
}

/** "家校通知 · HZ-0009" for crew lines; just the number when the product is unknown or "other". */
export function cardLabel(request: Pick<IntakeRequest, "projectId" | "text" | "requestNumber">, locale: Locale): string {
  const number = formatRequestNumber(request.requestNumber);
  const project = projectOf(request);
  return project === null || project === "other" ? number : `${projectById(project).short[locale]} · ${number}`;
}

export function isProjectSource(value: unknown): value is ProjectSource {
  return typeof value === "string" && (PROJECT_SOURCES as readonly string[]).includes(value);
}
