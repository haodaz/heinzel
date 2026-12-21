// Full-page navigation in one place (tests replace it): the desk, My requests and the workshop are separate pages.

import { withFeedbackSource } from "./feedbackSource";

export function navigateTo(href: string): void {
  window.location.assign(href);
}

/** The request desk's address: ?from= the product page, ?topic=message to leave 好大壮 a message. */
export function deskHref(source: string | null = null, topic: "message" | null = null): string {
  const base = withFeedbackSource("/desk", source);
  if (topic === null) return base;
  return `${base}${base.includes("?") ? "&" : "?"}topic=${topic}`;
}
