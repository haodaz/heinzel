// Follow-up answers under a request. With migration 0003 they are thread entries (request_messages); before it they
// are appended to the request text as a note in this format.

import { formatReceiptTime } from "./receipt";

export interface FollowUp {
  author: string;
  /** Who asked: fixer, analyst, reporter, creator or reception. */
  askedBy: string;
  question?: string;
  body: string;
  at: Date;
}

/** The note appended to a request's text (two blank lines, then a labelled block with Beijing time). */
export function followUpNote(entry: FollowUp): string {
  const when = formatReceiptTime(entry.at.toISOString(), "zh");
  const lines = [`—— 补充 / Follow-up (${entry.askedBy}, ${entry.author}, ${when} 北京时间)`];
  if (entry.question) lines.push(`问 / Q: ${entry.question}`);
  lines.push(`答 / A: ${entry.body}`);
  return `\n\n${lines.join("\n")}`;
}

export interface ThreadMessage {
  id: string;
  createdAt: string;
  author: string;
  askedBy: string;
  question: string | null;
  body: string;
}

/** The thread under a request (empty when there is none yet, or the server could not say). */
export async function loadThread(requestId: string): Promise<ThreadMessage[]> {
  try {
    const response = await fetch(`/api/requests/${requestId}/messages`, { cache: "no-store" });
    if (!response.ok) return [];
    const body = (await response.json()) as { messages?: ThreadMessage[] };
    return Array.isArray(body.messages) ? body.messages : [];
  } catch {
    return [];
  }
}

/** Sends a follow-up answer; resolves to where it was kept, or rejects. */
export async function sendFollowUp(
  requestId: string,
  entry: Omit<FollowUp, "at">,
): Promise<"thread" | "note"> {
  const response = await fetch(`/api/requests/${requestId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(entry),
  });
  if (!response.ok) throw new Error(`follow-up ${response.status}`);
  const body = (await response.json()) as { stored?: "thread" | "note" };
  return body.stored ?? "thread";
}
