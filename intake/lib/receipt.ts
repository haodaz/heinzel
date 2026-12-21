// What a receipt shows that is not plain request data: the short number, China time and the image file name.

import { formatDateTime } from "./format";
import { htmlLang, type Locale } from "./i18n/locale";

/** Receipts always show China time, whatever the device's own time zone is. */
export const RECEIPT_TIME_ZONE = "Asia/Shanghai";

/** The database's request number as people say it, such as HZ-0007. */
export function formatRequestNumber(requestNumber: number): string {
  return `HZ-${String(requestNumber).padStart(4, "0")}`;
}

/** When the request was sent, in China time, such as "2026年12月20日 18:00". */
export function formatReceiptTime(iso: string, locale: Locale): string {
  return formatDateTime(iso, htmlLang(locale), RECEIPT_TIME_ZONE);
}

/** File name of the saved receipt image, such as heinzel-HZ-0007.png. */
export function receiptFileName(requestNumber: number): string {
  return `heinzel-${formatRequestNumber(requestNumber)}.png`;
}
