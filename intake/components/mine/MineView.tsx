"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { myRequests } from "@/lib/dashboard";
import { loadNotifications, markNotificationsRead, type NotificationList } from "@/lib/notifications";
import { fill } from "@/lib/office/bubbles";
import { releaseLinks, ticketStages } from "@/lib/progress";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { textWithoutNotes } from "@/lib/requestProject";
import { loadThread, sendFollowUp, type ThreadMessage } from "@/lib/threads";
import type { IntakeRequest } from "@/lib/types";
import { AppHeader } from "../AppHeader";
import { StageTimeline } from "../desk/StageTimeline";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { ProjectTag } from "../ProjectTag";
import { ReceiptDialog } from "../ReceiptDialog";
import { StatusBadge } from "../StatusBadge";
import { useAccount } from "../useAccount";
import { useRequests } from "../useRequests";
import { useSenderName } from "../useSenderName";

/**
 * My requests, a full page: the visitor's tickets as cards with their progress timeline (提交 → 分诊 → 修理中 →
 * 检查中 → 已上线 / 等好大壮), the thread under each (the crew's follow-up questions and answers; reply inline), links to
 * the preview and the live page, the receipt, and their notifications.
 */
export function MineView() {
  const { t } = useLanguage();
  const account = useAccount();
  const { name: localName } = useSenderName();
  const { state, reload } = useRequests();
  const name = account.user?.name ?? localName;
  const userId = account.user?.id ?? null;
  const [receipt, setReceipt] = useState<IntakeRequest | null>(null);
  const [notes, setNotes] = useState<NotificationList | null>(null);

  useEffect(() => {
    if (userId === null) return;
    let active = true;
    void loadNotifications().then((list) => {
      if (active) setNotes(list);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const mine = state.status === "ready" ? myRequests(state.requests, name, userId) : [];
  const toDesk = (
    <a className="button button-cta" href="/desk">
      {t("mineGoDesk")}
    </a>
  );

  let body;
  if (state.status === "loading") {
    body = <p className="hint">{t("listLoading")}</p>;
  } else if (state.status === "error") {
    body = (
      <p className="notice notice-error" role="alert">
        {t("listFailed")}
      </p>
    );
  } else if (name === null) {
    body = <EmptyState art="visitor_1" line={t("mineNoName")} action={toDesk} />;
  } else if (mine.length === 0) {
    body = <EmptyState art="triage" line={t("mineEmpty")} action={toDesk} />;
  } else {
    body = (
      <ul className="mine-cards">
        {mine.map((request) => (
          <li key={request.id}>
            <MineCard request={request} author={name} onReceipt={() => setReceipt(request)} onReplied={reload} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="app mine-app">
      <AppHeader />
      <main className="app-main page-main mine">
        <div className="page-head">
          <a className="chip chip-button" href="/inbox">
            <span aria-hidden="true">← </span>
            {t("deskBack")}
          </a>
          <h1 className="page-title">{t("mineTitle")}</h1>
          <a className="button button-small" href="/desk">
            {t("mineGoDesk")}
          </a>
        </div>
        <p className="hint">{t("mineIntro")}</p>
        <div className="mine-layout">
          <section className="mine-list-col" aria-label={t("mineTitle")}>
            {mine.length > 0 && <p className="caps">{fill(t("mineCount"), { count: mine.length })}</p>}
            {body}
          </section>
          <Notifications
            list={notes}
            onReadAll={() => {
              void markNotificationsRead("all").then((ok) => {
                if (ok && notes) setNotes({ notifications: notes.notifications.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })), unread: 0 });
              });
            }}
          />
        </div>
      </main>
      {receipt && <ReceiptDialog key={receipt.id} request={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function Notifications({ list, onReadAll }: Readonly<{ list: NotificationList | null; onReadAll: () => void }>) {
  const { t, locale } = useLanguage();
  const items = list?.notifications ?? [];
  return (
    <section id="notifications" className="panel mine-notes" aria-labelledby="mine-notes-title">
      <div className="mine-notes-head">
        <h2 id="mine-notes-title" className="caps">
          {t("mineNotifications")}
        </h2>
        {list && list.unread > 0 && (
          <button type="button" className="button button-small" onClick={onReadAll}>
            {t("mineMarkRead")}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <EmptyState art="reporter" line={t("mineNotificationsEmpty")} compact />
      ) : (
        <ul className="notes">
          {items.map((note) => (
            <li key={note.id} className={note.readAt ? "note" : "note is-unread"}>
              <strong>{note.title[locale]}</strong>
              {note.body[locale] && <p>{note.body[locale]}</p>}
              <span className="hint">{formatReceiptTime(note.createdAt, locale)}</span>
              {note.link && (
                <a href={note.link} target="_blank" rel="noreferrer">
                  {note.link}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface MineCardProps {
  request: IntakeRequest;
  author: string;
  onReceipt: () => void;
  onReplied: () => void;
}

/** One ticket: number, status, product, its text, the timeline, links, the thread with an inline reply. */
export function MineCard({ request, author, onReceipt, onReplied }: Readonly<MineCardProps>) {
  const { t, locale } = useLanguage();
  const id = useId();
  const [thread, setThread] = useState<ThreadMessage[] | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void loadThread(request.id).then((messages) => {
      if (active) setThread(messages);
    });
    return () => {
      active = false;
    };
  }, [request.id, version]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = reply.trim();
    if (!body) return;
    const lastQuestion = [...(thread ?? [])].reverse().find((message) => message.question)?.question ?? undefined;
    setSending("sending");
    try {
      await sendFollowUp(request.id, { author, askedBy: "visitor", question: lastQuestion, body });
      setReply("");
      setSending("sent");
      setVersion((n) => n + 1);
      onReplied();
    } catch {
      setSending("failed");
    }
  }

  const stages = ticketStages({ status: request.status, release: request.crewRelease ?? null });
  const links = releaseLinks(request.crewRelease ?? null);
  const lines = textWithoutNotes(request.text).split("\n");
  return (
    <article className="panel mine-card" aria-labelledby={`${id}-title`}>
      <div className="mine-card-head">
        <span className="request-number">{formatRequestNumber(request.requestNumber)}</span>
        <ProjectTag request={request} />
        <StatusBadge status={request.status} />
        <time className="hint" dateTime={request.createdAt}>
          {formatReceiptTime(request.createdAt, locale)}
        </time>
      </div>
      <h2 id={`${id}-title`} className="mine-card-title">
        {lines[0]}
      </h2>
      {lines.length > 1 && <p className="request-text">{lines.slice(1).join("\n").trim()}</p>}
      <StageTimeline stages={stages} />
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
        <h3 className="caps">{t("mineThread")}</h3>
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
        <form className="mine-reply" onSubmit={(event) => void send(event)}>
          <label className="visually-hidden" htmlFor={`${id}-reply`}>
            {t("mineReplyLabel")}
          </label>
          <textarea
            id={`${id}-reply`}
            className="textarea"
            rows={2}
            maxLength={5000}
            placeholder={t("mineReplyLabel")}
            value={reply}
            onChange={(event) => setReply(event.target.value)}
          />
          <button type="submit" className="button button-small" disabled={sending === "sending" || reply.trim() === ""}>
            {t("mineReply")}
          </button>
          {sending === "sent" && (
            <p className="hint" role="status">
              {t("mineReplySent")}
            </p>
          )}
          {sending === "failed" && (
            <p className="notice notice-error" role="alert">
              {t("mineReplyFailed")}
            </p>
          )}
        </form>
      </section>
      <div className="actions">
        <button type="button" className="button button-small" onClick={onReceipt}>
          {t("receiptView")}
        </button>
      </div>
    </article>
  );
}
