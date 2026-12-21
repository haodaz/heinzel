"use client";

import { STATUS_MESSAGES } from "@/lib/status";
import type { RequestStatus } from "@/lib/types";
import { useLanguage } from "./LanguageProvider";

export function StatusBadge({ status }: Readonly<{ status: RequestStatus }>) {
  const { t } = useLanguage();
  return <span className={`status-badge status-${status}`}>{t(STATUS_MESSAGES[status])}</span>;
}
