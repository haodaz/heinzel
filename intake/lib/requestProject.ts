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

/** Marks a message for the Product Creator while the kind column (migration 0004) does not exist yet. */
const MESSAGE_NOTE = "—— 类型 / Kind: message";

/** The note appended (before any product note) to a message's text while the kind column is missing. */
export function messageNote(): string {
  return `\n\n${MESSAGE_NOTE}`;
}

/** Whether a request is a message for the Product Creator: its column, or the note in its text. */
export function isMessage(request: Pick<IntakeRequest, "kind" | "text">): boolean {
  if (request.kind) return request.kind === "message";
  const note = findNote(request.text);
  return (note ? request.text.slice(0, note.at) : request.text).trimEnd().endsWith(MESSAGE_NOTE);
}

/** The request text without the notes the server adds before the migrations run (product, message), for showing it. */
export function textWithoutNotes(text: string): string {
  const note = findNote(text);
  const rest = (note ? text.slice(0, note.at) : text).trimEnd();
  return rest.endsWith(MESSAGE_NOTE) ? rest.slice(0, -MESSAGE_NOTE.length).trimEnd() : rest;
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
