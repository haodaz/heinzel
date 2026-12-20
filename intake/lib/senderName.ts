export const SENDER_NAME_STORAGE_KEY = "heinzel.senderName";
export const MAX_SENDER_NAME_LENGTH = 60;

/** Trims, drops control characters and folds runs of spaces; returns null if the result is not 1-60 characters. */
export function normalizeSenderName(input: string | null | undefined): string | null {
  if (typeof input !== "string") {
    return null;
  }
  const name = input.replaceAll(/\p{Cc}/gu, " ").replaceAll(/\s+/gu, " ").trim();
  const length = Array.from(name).length;
  if (length === 0 || length > MAX_SENDER_NAME_LENGTH) {
    return null;
  }
  return name;
}
