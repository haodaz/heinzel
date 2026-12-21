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
  new: { background: "#e8f0fe", color: "#2a56b0" },
  triaged: { background: "#ecebfb", color: "#4a44a8" },
  in_progress: { background: "#e2f3f8", color: "#11607a" },
  done: { background: "#e3f4ee", color: "#1c6b50" },
  needs_you: { background: "#24478f", color: "#ffffff" },
};
