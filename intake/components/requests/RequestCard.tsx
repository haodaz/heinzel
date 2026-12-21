"use client";

import { useEffect, useId, useState } from "react";
import { releaseLinks, ticketStages } from "@/lib/progress";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { textWithoutNotes } from "@/lib/requestProject";
import { STATUS_MESSAGES } from "@/lib/status";
import { loadThread, sendFollowUp, type ThreadMessage } from "@/lib/threads";
import type { IntakeRequest } from "@/lib/types";
import { statusTone } from "@/lib/ui/statusTone";
import { StageTimeline } from "../desk/StageTimeline";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { ProjectTag } from "../ProjectTag";
import { Chip, Initials, ReplyBox, StatusDot } from "../ui/kit";

interface RequestCardProps {
  request: IntakeRequest;
  /** Who replies from this card (the visitor's name), or null: no reply box. */
  author: string | null;
  onReceipt?: (request: IntakeRequest) => void;
  onReplied?: () => void;
  defaultOpen?: boolean;
  /** Compact cards (the side panel): no timeline or thread until opened. */
  compact?: boolean;
}

/** The first line of a request's text (its title) and the rest. */
export function splitText(text: string): { title: string; rest: string } {
  const lines = textWithoutNotes(text).split("\n");
  return { title: lines[0] ?? "", rest: lines.slice(1).join("\n").trim() };
}

/**
 * One request as a Merry Shipmas list card: initials, @sender, HZ number, product and time chips, the first line and
 * a coloured status dot; open, it shows the whole text, the progress timeline, preview / live links, the thread and
 * a reply box with quick replies, and the receipt.
 */
export function RequestCard({ request, author, onReceipt, onReplied, defaultOpen = false, compact = false }: Readonly<RequestCardProps>) {
  const { t, locale } = useLanguage();
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const [version, setVersion] = useState(0);
  const { title, rest } = splitText(request.text);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadThread(request.id).then((messages) => {
      if (active) setThread(messages);
    });
    return () => {
      active = false;
    };
  }, [open, request.id, version]);

  async function reply(body: string): Promise<boolean> {
    if (!author) return false;
    const lastQuestion = [...(thread ?? [])].reverse().find((message) => message.question)?.question ?? undefined;
    try {
      await sendFollowUp(request.id, { author, askedBy: "visitor", question: lastQuestion, body });
      setVersion((n) => n + 1);
      onReplied?.();
      return true;
    } catch {
      return false;
    }
  }

  const links = releaseLinks(request.crewRelease ?? null);
  const quick = t("uiQuickReplyLines").split("|");
  return (
    <article className={`mp-card request-card${open ? " is-open" : ""}${compact ? " is-compact" : ""}`} aria-labelledby={`${id}-title`}>
      <button type="button" className="mp-card-head" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((value) => !value)}>
        <Initials name={request.sender} />
        <span className="mp-card-main">
          <span className="mp-card-top">
            <span className="mp-card-name">@{request.sender}</span>
            <Chip tone="gold">{formatRequestNumber(request.requestNumber)}</Chip>
            <ProjectTag request={request} />
            <Chip>
              <time dateTime={request.createdAt}>{formatReceiptTime(request.createdAt, locale)}</time>
            </Chip>
          </span>
          <span id={`${id}-title`} className="mp-card-title">
            {title}
          </span>
        </span>
        <StatusDot tone={statusTone(request.status)} label={t(STATUS_MESSAGES[request.status])} />
      </button>
      {open && (
        <div id={`${id}-body`} className="mp-card-body">
          {rest && <p className="mp-card-text">{rest}</p>}
          <StageTimeline stages={ticketStages({ status: request.status, release: request.crewRelease ?? null })} />
          {links.length > 0 && (
            <ul className="live-links">
              {links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} target="_blank" rel="noreferrer">
                    {t(link.label)}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <section className="mine-thread" aria-label={t("mineThread")}>
            <h3 className="mp-section-title">{t("mineThread")}</h3>
            {thread === null && <p className="hint">{t("listLoading")}</p>}
            {thread?.length === 0 && <EmptyState art="fixer" line={t("mineThreadEmpty")} compact />}
            {thread && thread.length > 0 && (
              <ul className="thread">
                {thread.map((message) => (
                  <li key={message.id}>
                    <span className="hint">
                      {message.author} · {formatReceiptTime(message.createdAt, locale)}
                    </span>
                    {message.question && <p className="hint">{message.question}</p>}
                    <p>{message.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {author && <ReplyBox label={t("mineReplyLabel")} sendLabel={t("mineReply")} quick={quick} onSend={reply} />}
          {onReceipt && (
            <div className="actions">
              <button type="button" className="button button-small" onClick={() => onReceipt(request)}>
                {t("receiptView")}
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
