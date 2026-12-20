import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";
import { buildStoragePath, requireFileType, type PreparedUpload } from "./attachments";
import { jsonError, logDbError } from "./http.server";
import { ATTACHMENTS_BUCKET } from "./supabase.server";
import { ATTACHMENT_COLUMNS, type AttachmentRow } from "./types";

export type NewAttachmentRow = Omit<AttachmentRow, "created_at">;

/** Picks a new request id and creates one signed upload URL per file, or returns null if signing fails. */
export async function prepareUploads(
  supabase: SupabaseClient,
  files: readonly { fileName: string }[],
): Promise<{ requestId: string; uploads: PreparedUpload[] } | null> {
  const requestId = randomUUID();
  const bucket = supabase.storage.from(ATTACHMENTS_BUCKET);
  const results = await Promise.all(
    files.map(async ({ fileName }): Promise<PreparedUpload | null> => {
      const attachmentId = randomUUID();
      const { data, error } = await bucket.createSignedUploadUrl(buildStoragePath(requestId, attachmentId, fileName));
      if (error || !data) {
        logDbError("sign upload", error);
        return null;
      }
      return { attachmentId, fileName, mimeType: requireFileType(fileName).mimeType, signedUrl: data.signedUrl };
    }),
  );
  const uploads = results.filter((upload): upload is PreparedUpload => upload !== null);
  return uploads.length === files.length ? { requestId, uploads } : null;
}

/**
 * Builds attachment rows from the files that really are in storage under requests/<requestId>/.
 * Sizes come from storage, kinds from the file extension; nothing is taken on trust from the browser.
 */
export async function collectAttachmentRows(
  supabase: SupabaseClient,
  requestId: string,
  attachments: readonly { attachmentId: string; fileName: string }[],
): Promise<{ ok: true; rows: NewAttachmentRow[] } | { ok: false; response: NextResponse }> {
  if (attachments.length === 0) {
    return { ok: true, rows: [] };
  }

  const folder = `requests/${requestId}`;
  const { data, error } = await supabase.storage.from(ATTACHMENTS_BUCKET).list(folder, { limit: 100 });
  if (error) {
    logDbError("list uploads", error);
    return { ok: false, response: jsonError("save_failed", 500) };
  }
  const sizes = new Map<string, number>();
  for (const object of data ?? []) {
    const size: unknown = object.metadata?.size;
    if (typeof size === "number") {
      sizes.set(`${folder}/${object.name}`, size);
    }
  }

  const rows: NewAttachmentRow[] = [];
  for (const { attachmentId, fileName } of attachments) {
    const storagePath = buildStoragePath(requestId, attachmentId, fileName);
    const size = sizes.get(storagePath);
    if (size === undefined) {
      return { ok: false, response: jsonError("attachment_missing", 400) };
    }
    const { kind, mimeType } = requireFileType(fileName);
    rows.push({
      id: attachmentId,
      request_id: requestId,
      file_name: fileName,
      kind,
      mime_type: mimeType,
      size_bytes: size,
      storage_path: storagePath,
    });
  }
  return { ok: true, rows };
}

/** Inserts the attachment rows; if that fails, removes the request again so no half-saved request remains. */
export async function saveAttachments(
  supabase: SupabaseClient,
  requestId: string,
  rows: readonly NewAttachmentRow[],
): Promise<AttachmentRow[] | null> {
  if (rows.length === 0) {
    return [];
  }
  const { data, error } = await supabase.from("attachments").insert(rows).select(ATTACHMENT_COLUMNS);
  if (!error) {
    const saved: AttachmentRow[] = data ?? [];
    return saved;
  }
  logDbError("create attachments", error);
  const rollback = await supabase.from("requests").delete().eq("id", requestId);
  if (rollback.error) {
    logDbError("remove half-saved request", rollback.error);
  }
  return null;
}
