// Shared shapes of a request, in the app (camelCase) and in the database (snake_case).

import type { Locale } from "./i18n/locale";
import { parseCrewRelease, type CrewRelease } from "./progress";

export const MAX_TEXT_LENGTH = 10_000;

// fixing and checking come with migration 0004 (the night crew may set them; nothing does yet).
export const REQUEST_STATUSES = ["new", "triaged", "fixing", "in_progress", "checking", "done", "needs_you"] as const;

/** A request about a product, or a message left for the Product Creator with the reception bell. */
export const REQUEST_KINDS = ["request", "message"] as const;
export type RequestKindColumn = (typeof REQUEST_KINDS)[number];
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const ATTACHMENT_KINDS = ["image", "document", "spreadsheet"] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export interface Attachment {
  id: string;
  fileName: string;
  kind: AttachmentKind;
  mimeType: string;
  sizeBytes: number;
  /** requests/<requestId>/<attachmentId>-<safeName> in the private bucket. */
  storagePath: string;
}

export interface IntakeRequest {
  id: string;
  /** Assigned by the database (identity column); shown as HZ-0007. */
  requestNumber: number;
  createdAt: string;
  updatedAt: string;
  sender: string;
  text: string;
  language: Locale;
  status: RequestStatus;
  statusNote?: string;
  /** The account that sent it (absent for requests from before accounts, or before migration 0003). */
  userId?: string;
  /** The product it is about (an id from lib/projects.ts; read it with projectOf, which also knows the old note). */
  projectId?: string;
  projectSource?: "guessed" | "picked";
  /** "message" for a message left with the reception bell (read it with isMessage, which also knows the old note). */
  kind?: RequestKindColumn;
  /** The night crew's release decision (migration 0006): preview, live and compare links. */
  crewRelease?: CrewRelease;
  attachments: Attachment[];
}

export interface AttachmentRow {
  id: string;
  request_id: string;
  created_at: string;
  file_name: string;
  kind: AttachmentKind;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
}

export interface RequestRow {
  id: string;
  request_number: number;
  created_at: string;
  updated_at: string;
  sender: string;
  text: string;
  language: Locale;
  status: RequestStatus;
  status_note: string | null;
  user_id?: string | null;
  project_id?: string | null;
  project_source?: "guessed" | "picked" | null;
  kind?: RequestKindColumn | null;
  crew_release?: unknown;
}

/** Columns selected from the database, matching RequestRow and AttachmentRow. */
export const REQUEST_COLUMNS = "id, request_number, created_at, updated_at, sender, text, language, status, status_note";
/** The same with the columns migration 0003 adds: the sender's account and the request's product. */
export const REQUEST_COLUMNS_WITH_USER = `${REQUEST_COLUMNS}, user_id, project_id, project_source`;
/** The same with the kind column migration 0004 adds. */
export const REQUEST_COLUMNS_WITH_KIND = `${REQUEST_COLUMNS_WITH_USER}, kind`;
/** The same with the crew's release decision migration 0006 adds. */
export const REQUEST_COLUMNS_WITH_RELEASE = `${REQUEST_COLUMNS_WITH_KIND}, crew_release`;
export const ATTACHMENT_COLUMNS = "id, request_id, created_at, file_name, kind, mime_type, size_bytes, storage_path";

export function toAttachment(row: AttachmentRow): Attachment {
  return {
    id: row.id,
    fileName: row.file_name,
    kind: row.kind,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    storagePath: row.storage_path,
  };
}

export function toIntakeRequest(row: RequestRow, attachments: readonly AttachmentRow[] = []): IntakeRequest {
  const crewRelease = parseCrewRelease(row.crew_release);
  return {
    id: row.id,
    requestNumber: row.request_number,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sender: row.sender,
    text: row.text,
    language: row.language,
    status: row.status,
    ...(row.status_note ? { statusNote: row.status_note } : {}),
    ...(row.user_id ? { userId: row.user_id } : {}),
    ...(row.project_id ? { projectId: row.project_id } : {}),
    ...(row.project_source ? { projectSource: row.project_source } : {}),
    ...(row.kind ? { kind: row.kind } : {}),
    ...(crewRelease ? { crewRelease } : {}),
    attachments: attachments.map(toAttachment),
  };
}
