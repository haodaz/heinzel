"use client";

import type { MouseEvent, ReactNode } from "react";
import { FEEDBACK_INBOX, feedbackHref } from "@/lib/feedback";

interface FeedbackLinkProps {
  className?: string;
  children: ReactNode;
}

/** Opens the intake app in the same tab and tells it which page (with its filters) the person was on. */
export function FeedbackLink({ className, children }: Readonly<FeedbackLinkProps>) {
  // The address is read when the link is used, so it includes filters changed after the page loaded.
  function pointAtThisPage(event: MouseEvent<HTMLAnchorElement>) {
    event.currentTarget.href = feedbackHref(window.location.href);
  }

  return (
    <a
      href={FEEDBACK_INBOX}
      className={className}
      onClick={pointAtThisPage}
      onAuxClick={pointAtThisPage}
      onContextMenu={pointAtThisPage}
    >
      {children}
    </a>
  );
}
