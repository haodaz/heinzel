"use client";

import type { MessageKey } from "@/lib/i18n/dictionary";
import type { RequestStatus } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";

const STATUS_MESSAGES: Record<RequestStatus, MessageKey> = {
  new: "statusNew",
  triaged: "statusTriaged",
  in_progress: "statusInProgress",
  done: "statusDone",
  needs_you: "statusNeedsYou",
};

export function StatusBadge({ status }: Readonly<{ status: RequestStatus }>) {
  const { t } = useLanguage();
  return <span className={`status-badge status-${status}`}>{t(STATUS_MESSAGES[status])}</span>;
}
