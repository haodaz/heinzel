// Browser side of sending a request to the API.

import type { PreparedUpload } from "./attachments";
import type { Locale } from "./i18n/locale";
import type { ProjectId, ProjectSource } from "./projects";
import type { IntakeRequest } from "./types";

export type SubmitFailure = "unauthorized" | "invalid" | "upload_failed" | "failed";

export class SubmitError extends Error {
  readonly reason: SubmitFailure;

  constructor(reason: SubmitFailure) {
    super(`request failed: ${reason}`);
    this.name = "SubmitError";
    this.reason = reason;
  }
}

export interface NewRequestInput {
  sender: string;
  text: string;
  language: Locale;
  /** The product it is about, and whether it was guessed or picked (left out when unknown). */
  projectId?: ProjectId;
  projectSource?: ProjectSource;
  /** "message": a message for the Product Creator from the reception bell. */
  kind?: "request" | "message";
  files?: readonly File[];
}

interface UploadPlan {
  requestId: string;
  uploads: PreparedUpload[];
}

function failureFor(status: number): SubmitFailure {
  if (status === 401) {
    return "unauthorized";
  }
  if (status === 400 || status === 413) {
    return "invalid";
  }
  return "failed";
}

export async function postJson(url: string, body: unknown): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new SubmitError(failureFor(response.status));
  }
  return response.json();
}

/** Sends the file straight to Supabase Storage through its signed upload URL. */
async function uploadFile(upload: PreparedUpload, file: File): Promise<void> {
  const response = await fetch(upload.signedUrl, {
    method: "PUT",
    headers: { "Content-Type": upload.mimeType, "x-upsert": "false" },
    body: file,
  });
  if (!response.ok) {
    throw new SubmitError("upload_failed");
  }
}

/** The saved request from the API's answer, or null when the answer does not hold one with its number. */
export function createdRequestFrom(body: unknown): IntakeRequest | null {
  if (typeof body !== "object" || body === null || !("request" in body)) {
    return null;
  }
  const request = body.request as Partial<IntakeRequest> | null;
  const complete =
    typeof request?.id === "string" &&
    typeof request.requestNumber === "number" &&
    typeof request.createdAt === "string" &&
    Array.isArray(request.attachments);
  return complete ? (request as IntakeRequest) : null;
}

/**
 * Without files: one POST. With files: get upload URLs, upload, then create the request.
 * Resolves to the saved request (for the receipt), or null if the answer did not include it.
 */
export async function submitRequest({ files = [], ...request }: NewRequestInput): Promise<IntakeRequest | null> {
  if (files.length === 0) {
    return createdRequestFrom(await postJson("/api/requests", request));
  }

  const plan = (await postJson("/api/uploads", {
    files: files.map((file) => ({ fileName: file.name, sizeBytes: file.size })),
  })) as UploadPlan;
  await Promise.all(plan.uploads.map((upload, index) => uploadFile(upload, files[index])));
  const created = await postJson("/api/requests", {
    ...request,
    requestId: plan.requestId,
    attachments: plan.uploads.map(({ attachmentId, fileName }) => ({ attachmentId, fileName })),
  });
  return createdRequestFrom(created);
}

/** The failure reason of any error thrown while submitting; network errors count as "failed". */
export function failureOf(error: unknown): SubmitFailure {
  return error instanceof SubmitError ? error.reason : "failed";
}
