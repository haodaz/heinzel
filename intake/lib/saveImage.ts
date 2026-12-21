// Browser side of saving the receipt image: download where the browser allows it, otherwise show it for long-press.

/** WeChat's built-in browser blocks downloads; its user agent contains "MicroMessenger". */
export function isWeChatBrowser(userAgent: string): boolean {
  return /MicroMessenger/i.test(userAgent);
}

/** Starts a download of a data URL under the given file name. */
export function downloadDataUrl(dataUrl: string, fileName: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
