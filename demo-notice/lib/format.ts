// Number and date formatting for the UI language (tag is a BCP 47 tag such as "zh-CN").

import type { Locale } from "./i18n/locale";

export const SCHOOL_TIME_ZONE = "Asia/Shanghai";

export function formatNumber(value: number, tag: string): string {
  return new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(value);
}

/** A ratio as a percentage, whole numbers by default, e.g. "86%". */
export function formatPercent(ratio: number, tag: string, options = { maximumFractionDigits: 0 }): string {
  return new Intl.NumberFormat(tag, { style: "percent", ...options }).format(ratio);
}

/** The time of day in China, such as "07:30". */
export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: SCHOOL_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

/** When a notice was sent, as schools read it: "2026-12-18 17:15" (China time). */
export function formatNoticeDate(iso: string, locale: Locale): string {
  const day = new Date(iso).toISOString().slice(0, 10);
  const time = formatTime(iso);
  return locale === "zh" ? `${day} ${time}` : `${day}, ${time}`;
}
