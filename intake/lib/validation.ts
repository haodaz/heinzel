import { z } from "zod";
import { LOCALES } from "./i18n/locale";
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

export const newRequestSchema = z.object({
  sender: senderSchema,
  text: textSchema,
  language: z.enum(LOCALES),
});

export type NewRequest = z.output<typeof newRequestSchema>;

/** Field paths of the failed checks, e.g. ["text"], for the 400 response. */
export function issuePaths(error: z.ZodError): string[] {
  return [...new Set(error.issues.map((issue) => issue.path.map(String).join(".")))];
}
