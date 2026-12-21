import { z } from "zod";
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, MAX_FILE_NAME_LENGTH, cleanFileName, fileTypeOf } from "./attachments";
import { LOCALES } from "./i18n/locale";
import { PROJECT_IDS, PROJECT_SOURCES, type ProjectId } from "./projects";
import { REQUEST_KINDS } from "./types";

/** The products a message for the Product Creator can be filed under. */
export const MESSAGE_PROJECTS: readonly ProjectId[] = ["heinzel", "other"];
import { normalizeSenderName } from "./senderName";
import { MAX_TEXT_LENGTH } from "./types";

const senderSchema = z
  .string()
  .max(200)
  .transform((value, ctx) => {
    const name = normalizeSenderName(value);
    if (name === null) {
      ctx.addIssue({ code: "custom", message: "sender must be 1-60 characters" });
      return z.NEVER;
    }
    return name;
  });

// Postgres text cannot hold NUL characters, so they are dropped before the length check.
const textSchema = z
  .string()
  .transform((value) => value.replaceAll("\u0000", "").trim())
  .pipe(z.string().min(1).max(MAX_TEXT_LENGTH));

const fileNameSchema = z
  .string()
  .max(1000)
  .transform(cleanFileName)
  .pipe(z.string().min(1).max(MAX_FILE_NAME_LENGTH))
  .refine((name) => fileTypeOf(name) !== null, "file type is not allowed");

/** Body of POST /api/uploads: the files the browser is about to upload. */
export const uploadPlanSchema = z.object({
  files: z
    .array(
      z.object({
        fileName: fileNameSchema,
        sizeBytes: z.number().int().min(1).max(MAX_ATTACHMENT_BYTES),
      }),
    )
    .min(1)
    .max(MAX_ATTACHMENTS),
});

export const newRequestSchema = z
  .object({
    sender: senderSchema,
    text: textSchema,
    language: z.enum(LOCALES),
    /** The product the request is about, and whether the receptionist guessed it or the visitor picked it. */
    projectId: z.enum(PROJECT_IDS).optional(),
    projectSource: z.enum(PROJECT_SOURCES).optional(),
    /** "message": left with the reception bell for the Product Creator (about the workshop or nothing in particular). */
    kind: z.enum(REQUEST_KINDS).optional(),
    /** Set when files were uploaded first; it came from POST /api/uploads. */
    requestId: z.uuid().optional(),
    attachments: z
      .array(z.object({ attachmentId: z.uuid(), fileName: fileNameSchema }))
      .max(MAX_ATTACHMENTS)
      .default([]),
  })
  .superRefine((request, ctx) => {
    if (request.kind === "message" && request.projectId !== undefined && !MESSAGE_PROJECTS.includes(request.projectId)) {
      ctx.addIssue({ code: "custom", path: ["projectId"], message: "a message is about the workshop or nothing in particular" });
    }
    if (request.attachments.length > 0 && request.requestId === undefined) {
      ctx.addIssue({ code: "custom", path: ["requestId"], message: "attachments need the requestId of their upload" });
    }
    const ids = new Set(request.attachments.map((attachment) => attachment.attachmentId));
    if (ids.size !== request.attachments.length) {
      ctx.addIssue({ code: "custom", path: ["attachments"], message: "attachment ids must be unique" });
    }
  });

export type NewRequest = z.output<typeof newRequestSchema>;

/** Field paths of the failed checks, e.g. ["text"], for the 400 response. */
export function issuePaths(error: z.ZodError): string[] {
  return [...new Set(error.issues.map((issue) => issue.path.map(String).join(".")))];
}
