// Which product a request is about. With migration 0003 it is the request's project_id; before it, the server keeps
// the choice as a note at the end of the request text, in this format, and the app reads it back from there.

import { isProjectId, PROJECT_SOURCES, type ProjectId, type ProjectSource } from "./projects";
import type { IntakeRequest } from "./types";

const NOTE = /\n*—— 产品 \/ Product: ([a-z0-9-]{1,40}) \((guessed|picked)\)\s*$/;

/** The note appended to the request text while the project columns do not exist yet. */
export function projectNote(project: ProjectId, source: ProjectSource): string {
  return `\n\n—— 产品 / Product: ${project} (${source})`;
}

/** The request's product: its column, or the note at the end of its text, or null for older requests. */
export function projectOf(request: Pick<IntakeRequest, "projectId" | "text">): ProjectId | null {
  if (request.projectId && isProjectId(request.projectId)) return request.projectId;
  const match = NOTE.exec(request.text);
  return match && isProjectId(match[1]) ? match[1] : null;
}

/** The request text without the product note (for showing it). */
export function textWithoutProjectNote(text: string): string {
  return text.replace(NOTE, "");
}

export function isProjectSource(value: unknown): value is ProjectSource {
  return typeof value === "string" && (PROJECT_SOURCES as readonly string[]).includes(value);
}
