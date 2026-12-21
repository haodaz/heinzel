// The product pages link to /inbox?from=<page URL> so a request starts with the page it is about (see the link
// pattern in lib/projects.ts). `from` comes from the address bar: only an https URL on a registered product's
// host is used, and only as plain text.

import { FEEDBACK_HOSTS } from "./projects";

export const FEEDBACK_SOURCE_HOST = "demo.aiyeban.com";
export const FEEDBACK_SOURCE_PARAM = "from";
const MAX_SOURCE_LENGTH = 2000;

/** What Next.js passes to a page that reads the query string. */
export interface SearchParamsProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The product page a request comes from, normalized, or null for anything but an https URL on a product's host. */
export function parseFeedbackSource(from: unknown): string | null {
  if (typeof from !== "string" || from.length > MAX_SOURCE_LENGTH || !URL.canParse(from)) {
    return null;
  }
  const url = new URL(from);
  const plainDemoUrl =
    url.protocol === "https:" && FEEDBACK_HOSTS.includes(url.host) && url.username === "" && url.password === "";
  return plainDemoUrl ? url.href : null;
}

/** A path that keeps the source page, such as /inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2Fquery. */
export function withFeedbackSource(path: string, source: string | null): string {
  return source === null ? path : `${path}?${new URLSearchParams({ [FEEDBACK_SOURCE_PARAM]: source })}`;
}

/** The first lines of the request text: "Page: <url>" and an empty line, or nothing without a source. */
export function feedbackPrefill(source: string | null, pageLabel: string): string {
  return source === null ? "" : `${pageLabel}: ${source}\n\n`;
}
