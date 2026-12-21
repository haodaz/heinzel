// The coloured status dot of a request (Merry Shipmas "● 未解决"): one tone per status, shared by every list card.

import type { RequestStatus } from "../types";

export type StatusTone = "open" | "progress" | "check" | "waiting" | "done" | "failed" | "info";

export const STATUS_TONES: Readonly<Record<RequestStatus, StatusTone>> = {
  new: "open",
  triaged: "progress",
  fixing: "progress",
  in_progress: "progress",
  checking: "check",
  needs_you: "waiting",
  done: "done",
};

/** The tone of a status, "info" for one this build does not know. */
export function statusTone(status: string): StatusTone {
  return Object.hasOwn(STATUS_TONES, status) ? STATUS_TONES[status as RequestStatus] : "info";
}
