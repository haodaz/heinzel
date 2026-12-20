// Attachment rules shared by the browser and the server.

import type { AttachmentKind } from "./types";

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_FILE_NAME_LENGTH = 255;

export interface FileType {
  kind: AttachmentKind;
  mimeType: string;
}

const FILE_TYPES: Readonly<Record<string, FileType>> = {
  png: { kind: "image", mimeType: "image/png" },
  jpg: { kind: "image", mimeType: "image/jpeg" },
  jpeg: { kind: "image", mimeType: "image/jpeg" },
  webp: { kind: "image", mimeType: "image/webp" },
  gif: { kind: "image", mimeType: "image/gif" },
  pdf: { kind: "document", mimeType: "application/pdf" },
  docx: { kind: "document", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  md: { kind: "document", mimeType: "text/markdown" },
  xlsx: { kind: "spreadsheet", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  csv: { kind: "spreadsheet", mimeType: "text/csv" },
};

/** Value for the file input's accept attribute. */
export const ACCEPTED_EXTENSIONS = Object.keys(FILE_TYPES)
  .map((extension) => `.${extension}`)
  .join(",");

/** A signed upload slot handed to the browser by POST /api/uploads. */
export interface PreparedUpload {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  signedUrl: string;
}

function splitName(fileName: string): { stem: string; extension: string } {
  const dot = fileName.lastIndexOf(".");
  if (dot < 0) {
    return { stem: fileName, extension: "" };
  }
  return { stem: fileName.slice(0, dot), extension: fileName.slice(dot + 1).toLowerCase() };
}

/** The file type, decided by the extension (browsers often misreport .md and .csv), or null if not allowed. */
export function fileTypeOf(fileName: string): FileType | null {
  return FILE_TYPES[splitName(fileName.trim()).extension] ?? null;
}

export function requireFileType(fileName: string): FileType {
  const type = fileTypeOf(fileName);
  if (type === null) {
    throw new Error("file type is not allowed");
  }
  return type;
}

/** Drops control characters and surrounding spaces from a file name as the browser reported it. */
export function cleanFileName(fileName: string): string {
  return fileName.replaceAll(/\p{Cc}/gu, "").trim();
}

/** An ASCII-only name that Supabase Storage accepts as part of an object key. */
export function safeFileName(fileName: string): string {
  const { stem, extension } = splitName(fileName.trim());
  const safeStem =
    stem
      .normalize("NFKD")
      .replaceAll(/\p{M}/gu, "")
      .replaceAll(/[^A-Za-z0-9-]/g, "_")
      .split("_")
      .filter(Boolean)
      .join("_")
      .slice(0, 80) || "file";
  return extension ? `${safeStem}.${extension}` : safeStem;
}

export function buildStoragePath(requestId: string, attachmentId: string, fileName: string): string {
  return `requests/${requestId}/${attachmentId}-${safeFileName(fileName)}`;
}

export type AttachmentProblem = "too_many" | "bad_type" | "empty" | "too_big";

/** The first rule a set of chosen files breaks, or null when they can be sent. */
export function checkFiles(files: readonly { name: string; size: number }[]): AttachmentProblem | null {
  if (files.length > MAX_ATTACHMENTS) {
    return "too_many";
  }
  for (const file of files) {
    if (fileTypeOf(file.name) === null) {
      return "bad_type";
    }
    if (file.size === 0) {
      return "empty";
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      return "too_big";
    }
  }
  return null;
}
