// Feedback goes to the Heinzel intake app, with the page it is about (the same link pattern as every Yunxi demo
// product: https://www.aiyeban.com/inbox?from=<page URL>, see intake/lib/projects.ts).

/** The intake inbox; its gate asks for the team code first and then comes back here. */
export const FEEDBACK_INBOX = "https://www.aiyeban.com/inbox";

/** The intake link for feedback about one page, such as https://www.aiyeban.com/inbox?from=https%3A%2F%2F… */
export function feedbackHref(pageUrl: string): string {
  const url = new URL(FEEDBACK_INBOX);
  url.searchParams.set("from", pageUrl);
  return url.href;
}
