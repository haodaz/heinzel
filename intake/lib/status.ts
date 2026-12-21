import type { MessageKey } from "./i18n/dictionary";
import type { RequestStatus } from "./types";

/** The dictionary label of each request status. */
export const STATUS_MESSAGES: Record<RequestStatus, MessageKey> = {
  new: "statusNew",
  triaged: "statusTriaged",
  in_progress: "statusInProgress",
  done: "statusDone",
  needs_you: "statusNeedsYou",
};

/** Badge colours, the same as the .status-* classes in globals.css (used when drawing the receipt image). */
export const STATUS_COLORS: Record<RequestStatus, { background: string; color: string }> = {
  new: { background: "#f6ead2", color: "#7a5418" },
  triaged: { background: "#f3e2cf", color: "#7d4a24" },
  in_progress: { background: "#f8dfbf", color: "#874a10" },
  done: { background: "#e9ecd2", color: "#4f5c1f" },
  needs_you: { background: "#8f4a17", color: "#ffffff" },
};
