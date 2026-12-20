// Browser side of sending a request to the API.

import type { Locale } from "./i18n/locale";

export type SubmitFailure = "unauthorized" | "invalid" | "failed";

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

export async function submitRequest(input: NewRequestInput): Promise<void> {
  await postJson("/api/requests", input);
}

/** The failure reason of any error thrown while submitting; network errors count as "failed". */
export function failureOf(error: unknown): SubmitFailure {
  return error instanceof SubmitError ? error.reason : "failed";
}
