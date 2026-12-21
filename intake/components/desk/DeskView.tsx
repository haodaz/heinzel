"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { ACCEPTED_EXTENSIONS, checkFiles } from "@/lib/attachments";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import {
  DESK_CHATS_KEY,
  conversationTitle,
  conversationsFromServer,
  historyRow,
  modelMessages,
  parseConversations,
  saveConversation,
  type Conversation,
  type DeskAnswer,
  type DeskItem,
} from "@/lib/desk/conversation";
import { HANDLER_LABELS, ticketText, type Ticket } from "@/lib/desk/ticket";
import { myRequests } from "@/lib/dashboard";
import { navigateTo } from "@/lib/navigate";
import { fill } from "@/lib/office/bubbles";
import { formatReceiptTime, formatRequestNumber } from "@/lib/receipt";
import { textWithoutNotes } from "@/lib/requestProject";
import { submitRequest, failureOf } from "@/lib/submitRequest";
import type { IntakeRequest } from "@/lib/types";
import { portraitUrl } from "@/lib/world/manifest";
import { sceneStyle } from "@/lib/ui/scenes";
import { PixelIcon, StringLights } from "../ui/kit";
import { AppHeader } from "../AppHeader";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { NamePrompt } from "../NamePrompt";
import { ProjectTag } from "../ProjectTag";
import { RequestForm } from "../RequestForm";
import { StatusBadge } from "../StatusBadge";
import { useAccount } from "../useAccount";
import { useRequests } from "../useRequests";
import { useSenderName } from "../useSenderName";
import { LiveProgress, crewRunning } from "./LiveProgress";
import { TicketCard } from "./TicketCard";

const GREETING = {
  zh: "你好{name}！我是前台精灵。想让夜班做什么、给好大壮留言，或者问问你的需求进度，都可以跟我说。截图、文档、表格可以用回形针附上。",
  en: "Hi{name}! I'm the reception elf. Tell me what the night crew should do, leave a message for Hao Dazhuang, or ask how your requests are doing. Attach screenshots, documents or spreadsheets with the paperclip.",
};
const MESSAGE_PREFILL = { zh: "给好大壮留言：", en: "A message for Hao Dazhuang: " };

let idCounter = 0;

/** An id for a chat item: a uuid (also the conversation id stored on the account), or a local counter without crypto. */
function newId(): string {
  idCounter += 1;
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `local-${Date.now()}-${idCounter}`;
}

/** The first line of a new conversation: shown in the current language and with the current name. */
const GREETING_ID = "greeting";

function fresh(greeting: string): Conversation {
  return {
    id: newId(),
    updatedAt: new Date().toISOString(),
    items: [{ id: GREETING_ID, kind: "say", role: "assistant", text: greeting }],
    turnStart: 1,
  };
}

function getChats(): string | null {
  return readDeviceValue(DESK_CHATS_KEY);
}

function getNoChats(): string | null {
  return null;
}

function PaperclipIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21 11.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l8.6-8.6a3.7 3.7 0 015.2 5.2l-8.6 8.6a1.8 1.8 0 01-2.6-2.6l7.9-7.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface DeskViewProps {
  /** The product page the visitor came from (already checked). */
  source?: string | null;
  /** "message": opened to leave 好大壮 a message (the input starts with it). */
  topic?: "message" | null;
}

/**
 * The request desk: a full page in the workshop's dark theme. The receptionist (portrait and name in the header)
 * talks in plain words, asks one question at a time, drafts a ticket card in the chat, and creates nothing until
 * Submit; the card then becomes the receipt. While the night crew runs, a live progress panel opens beside the chat.
 * Recent conversations stay on the device (or on the account once migration 0008 has run).
 */
export function DeskView({ source = null, topic = null }: Readonly<DeskViewProps>) {
  const { t, locale } = useLanguage();
  const account = useAccount();
  const { name: localName } = useSenderName();
  const { state: requestsState, reload } = useRequests();
  const name = account.user?.name ?? localName;
  const greeting = fill(GREETING[locale], { name: name ? (locale === "zh" ? `，${name}` : `, ${name}`) : "" });
  const [conversation, setConversation] = useState<Conversation>(() => fresh(greeting));
  const deviceChats = useSyncExternalStore(subscribeToDeviceValues, getChats, getNoChats);
  const [serverHistory, setServerHistory] = useState<Conversation[] | null>(null);
  const [text, setText] = useState(topic === "message" ? MESSAGE_PREFILL[locale] : "");
  const [pending, setPending] = useState<File[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [fileProblem, setFileProblem] = useState(false);
  const [plainForm, setPlainForm] = useState(false);
  const [live, setLive] = useState<IntakeRequest | null>(null);
  const posted = useRef(new Set<string>());
  const userId = account.user?.id ?? null;
  const end = useRef<HTMLLIElement>(null);
  const inputId = useId();
  const filesId = useId();

  // the account's conversations once migration 0008 has run (otherwise only this device's)
  useEffect(() => {
    let active = true;
    fetch("/api/desk/history", { cache: "no-store" })
      .then(async (response) => (response.ok ? conversationsFromServer(await response.json()) : null))
      .then((server) => {
        if (active && server) setServerHistory(server);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [conversation.items.length, busy]);

  // Saves the conversation on the device, and its finished lines on the account (ignored before migration 0008).
  useEffect(() => {
    if (!conversation.items.some((item) => item.kind === "say" && item.role === "user")) return;
    const saved = saveConversation(parseConversations(readDeviceValue(DESK_CHATS_KEY)), conversation);
    writeDeviceValue(DESK_CHATS_KEY, JSON.stringify(saved));
    if (userId === null) return;
    // a ticket card is stored once it is settled (submitted or not), never half-way
    const settled = conversation.items.filter(
      (item) =>
        item.id !== GREETING_ID &&
        !posted.current.has(item.id) &&
        (item.kind !== "ticket" || item.state === "submitted" || item.state === "dismissed"),
    );
    const rows = settled.map((item) => historyRow(item, locale)).filter((row) => row !== null);
    for (const item of settled) posted.current.add(item.id);
    for (let i = 0; i < rows.length; i += 10) {
      void fetch("/api/desk/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: conversation.id, messages: rows.slice(i, i + 10) }),
      }).catch(() => undefined);
    }
  }, [conversation, userId, locale]);

  function update(change: (current: Conversation) => Conversation) {
    setConversation((current) => ({ ...change(current), updatedAt: new Date().toISOString() }));
  }

  function append(...items: DeskItem[]) {
    update((current) => ({ ...current, items: [...current.items, ...items] }));
  }

  function setItem(id: string, change: (item: DeskItem) => DeskItem) {
    update((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? change(item) : item)) }));
  }

  async function send(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const said = text.trim();
    if (!said || busy) return;
    const attached = [...files, ...pending];
    const userItem: DeskItem = { id: newId(), kind: "say", role: "user", text: said, files: pending.map((file) => file.name) };
    const next = { ...conversation, items: [...conversation.items, userItem], updatedAt: new Date().toISOString() };
    setConversation(next);
    setText("");
    setFiles(attached);
    setPending([]);
    setBusy(true);
    try {
      const response = await fetch("/api/desk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: modelMessages(next), locale, from: source, attachments: attached.map((file) => file.name) }),
      });
      if (response.status === 401) {
        navigateTo("/");
        return;
      }
      if (response.status === 429) {
        append({ id: newId(), kind: "notice", text: t("deskLimit") });
        setPlainForm(true);
        return;
      }
      if (!response.ok) throw new Error(`desk ${response.status}`);
      const answer = (await response.json()) as DeskAnswer;
      const items: DeskItem[] = [{ id: newId(), kind: "say", role: "assistant", text: answer.reply }];
      if (answer.intent === "progress") items.push({ id: newId(), kind: "progress" });
      if (answer.ticket) items.push({ id: newId(), kind: "ticket", ticket: answer.ticket, state: "draft" });
      append(...items);
    } catch {
      append({ id: newId(), kind: "notice", text: t("deskFailed") });
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    const next = [...pending, ...chosen];
    if (checkFiles([...files, ...next]) === null) {
      setPending(next);
      setFileProblem(false);
    } else {
      setFileProblem(true);
    }
  }

  async function submit(item: Extract<DeskItem, { kind: "ticket" }>) {
    const sender = name ?? t("visitorFallbackName");
    setItem(item.id, (current) => ({ ...current, state: "submitting" }) as DeskItem);
    try {
      const created = await submitRequest({
        sender,
        text: ticketText(item.ticket, locale),
        language: locale,
        projectId: item.ticket.projectId,
        projectSource: "picked",
        kind: item.ticket.type === "message" ? "message" : "request",
        files,
      });
      const running = await crewRunning();
      const when = t(running ? "deskWhenNow" : "deskWhenTonight");
      const handoff = fill(t("deskHandoff"), { handler: HANDLER_LABELS[item.ticket.handler][locale], when });
      update((current) => ({
        ...current,
        items: [
          ...current.items.map((entry) =>
            entry.id === item.id ? ({ ...entry, state: "submitted", ...(created ? { request: created } : {}) } as DeskItem) : entry,
          ),
          { id: newId(), kind: "say", role: "assistant", text: `${handoff} ${t("deskMore")}` },
        ],
        turnStart: current.items.length + 1,
      }));
      setFiles([]);
      reload();
      if (running && created) setLive(created);
    } catch (error) {
      if (failureOf(error) === "unauthorized") {
        navigateTo("/");
        return;
      }
      setItem(item.id, (current) => ({ ...current, state: "failed" }) as DeskItem);
    }
  }

  function dismiss(item: Extract<DeskItem, { kind: "ticket" }>) {
    update((current) => ({
      ...current,
      items: [
        ...current.items.map((entry) => (entry.id === item.id ? ({ ...entry, state: "dismissed" } as DeskItem) : entry)),
        { id: newId(), kind: "say", role: "assistant", text: t("deskNotNowLine") },
      ],
      turnStart: current.items.length + 1,
    }));
    setFiles([]);
  }

  function startNew() {
    setConversation(fresh(greeting));
    setFiles([]);
    setPending([]);
    setLive(null);
  }

  function open(saved: Conversation) {
    setConversation({ ...saved, turnStart: saved.items.length });
    setFiles([]);
    setLive(null);
  }

  const requests = requestsState.status === "ready" ? requestsState.requests : [];
  const mine = myRequests(requests, name, userId);
  const deviceHistory = parseConversations(deviceChats);
  const known = new Set(deviceHistory.map((c) => c.id));
  const history = [...deviceHistory, ...(serverHistory ?? []).filter((c) => !known.has(c.id))].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const others = history.filter((c) => c.id !== conversation.id);

  return (
    <div className="app desk-app">
      <AppHeader />
      <main className="desk">
        <header className="desk-head mp-strip desk-strip" style={sceneStyle("reception")}>
          <span className="mp-scene-shade" aria-hidden="true" />
          <a className="chip chip-button desk-back" href="/inbox">
            <span aria-hidden="true">← </span>
            {t("deskBack")}
          </a>
          {/* eslint-disable-next-line @next/next/no-img-element -- a cut-out portrait from the art manifest */}
          <img className="desk-portrait" src={portraitUrl("triage")} alt="" />
          <div className="desk-who">
            <h1 className="desk-name">{locale === "zh" ? "前台精灵" : "Reception elf"}</h1>
            <p className="hint">{t("deskTitle")} · {locale === "zh" ? "登记与分诊" : "check-in and triage"}</p>
          </div>
          <div className="desk-head-actions">
            <button type="button" className="button button-small" onClick={startNew}>
              {t("deskNewChat")}
            </button>
            <details className="desk-history">
              <summary className="button button-small">{t("deskHistory")}</summary>
              <div className="desk-history-panel">
                {others.length === 0 ? (
                  <EmptyState art="triage" line={t("deskHistoryEmpty")} compact />
                ) : (
                  <ul>
                    {others.map((saved) => (
                      <li key={saved.id}>
                        <button type="button" className="desk-history-item" onClick={() => open(saved)}>
                          <span>{conversationTitle(saved) || "…"}</span>
                          <time className="hint" dateTime={saved.updatedAt}>
                            {formatReceiptTime(saved.updatedAt, locale)}
                          </time>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {serverHistory === null && <p className="hint">{t("deskHistoryDevice")}</p>}
              </div>
            </details>
          </div>
        </header>

        <div className={`desk-body${live ? " has-live" : ""}`}>
          <section className="desk-chat mp-panel desk-chat-frame" aria-label={t("deskTitle")}>
            <div className="mp-panel-head desk-chat-head" aria-hidden="true">
              <PixelIcon name="envelope" size={22} />
              <span className="mp-panel-title">{t("deskChatTitle")}</span>
              <StringLights count={6} />
            </div>
            {name === null && (
              <div className="panel desk-name-card">
                <p className="caps">{t("deskNameTitle")}</p>
                <NamePrompt startEditing />
              </div>
            )}
            <ol className="desk-msgs" aria-live="polite">
              {conversation.items.map((item) => (
                <li key={item.id} className={`desk-msg ${item.kind === "say" ? `is-${item.role}` : `is-${item.kind}`}`}>
                  {item.kind !== "say" || item.role === "assistant" ? (
                    // eslint-disable-next-line @next/next/no-img-element -- her portrait beside her messages
                    <img className="desk-msg-portrait" src={portraitUrl("triage")} alt="" />
                  ) : null}
                  <DeskMessage
                    item={item}
                    mine={mine}
                    onSubmit={submit}
                    onDismiss={dismiss}
                    greeting={greeting}
                    onEdit={(ticket) => setItem(ticket.id, (current) => ({ ...current, state: "editing" }) as DeskItem)}
                    onSave={(id, ticket) => setItem(id, (current) => ({ ...current, ticket, state: "draft" }) as DeskItem)}
                  />
                </li>
              ))}
              {busy && (
                <li className="desk-msg is-assistant is-typing" role="status">
                  {/* eslint-disable-next-line @next/next/no-img-element -- her portrait */}
                  <img className="desk-msg-portrait" src={portraitUrl("triage")} alt="" />
                  <p className="desk-bubble">{t("deskThinking")}</p>
                </li>
              )}
              <li ref={end} className="desk-end" aria-hidden="true" />
            </ol>

            <form className="desk-composer" onSubmit={(event) => void send(event)}>
              {pending.length > 0 && (
                <ul className="desk-files">
                  {pending.map((file) => (
                    <li key={`${file.name}:${file.size}`} className="chip">
                      {file.name}
                      <button
                        type="button"
                        className="button button-small"
                        aria-label={`${t("deskRemoveFile")}: ${file.name}`}
                        onClick={() => setPending((list) => list.filter((f) => f !== file))}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {fileProblem && (
                <p className="notice notice-error" role="alert">
                  {t("formFilesBadType")}
                </p>
              )}
              <div className="desk-input-row">
                <input
                  id={filesId}
                  className="visually-hidden"
                  type="file"
                  multiple
                  accept={ACCEPTED_EXTENSIONS}
                  onChange={addFiles}
                />
                <label className="desk-attach" htmlFor={filesId} title={t("deskAttachHint")}>
                  <PaperclipIcon />
                  <span className="visually-hidden">
                    {t("deskAttach")} ({t("deskAttachHint")})
                  </span>
                </label>
                <label className="visually-hidden" htmlFor={inputId}>
                  {t("deskInputLabel")}
                </label>
                <textarea
                  id={inputId}
                  className="textarea desk-input"
                  rows={2}
                  maxLength={4000}
                  placeholder={t("deskPlaceholder")}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={onKeyDown}
                />
                <button type="submit" className="button button-cta" disabled={busy || text.trim() === ""}>
                  {t("deskSend")}
                </button>
              </div>
              <button type="button" className="button button-link desk-plain-toggle" onClick={() => setPlainForm((value) => !value)}>
                {plainForm ? t("deskPlainFormClose") : t("deskPlainForm")}
              </button>
            </form>
            {plainForm && <RequestForm source={source} onSubmitted={() => reload()} />}
          </section>
          {live && <LiveProgress request={live} onHide={() => setLive(null)} />}
        </div>
      </main>
    </div>
  );
}

interface DeskMessageProps {
  item: DeskItem;
  /** The greeting in the current language (the first line follows a language switch). */
  greeting: string;
  mine: readonly IntakeRequest[];
  onSubmit: (item: Extract<DeskItem, { kind: "ticket" }>) => void;
  onDismiss: (item: Extract<DeskItem, { kind: "ticket" }>) => void;
  onEdit: (item: Extract<DeskItem, { kind: "ticket" }>) => void;
  onSave: (id: string, ticket: Ticket) => void;
}

function DeskMessage({ item, greeting, mine, onSubmit, onDismiss, onEdit, onSave }: Readonly<DeskMessageProps>) {
  const { t } = useLanguage();
  switch (item.kind) {
    case "say":
      return (
        <div className="desk-bubble-wrap">
          <p className="desk-bubble">{item.id === GREETING_ID ? greeting : item.text}</p>
          {item.files && item.files.length > 0 && <p className="hint desk-bubble-files">📎 {item.files.join(", ")}</p>}
        </div>
      );
    case "notice":
      return <p className="desk-bubble is-notice">{item.text}</p>;
    case "progress":
      return (
        <section className="desk-progress panel" aria-label={t("deskProgressTitle")}>
          <h3 className="caps">{t("deskProgressTitle")}</h3>
          {mine.length === 0 ? (
            <EmptyState art="reporter" line={t("deskProgressEmpty")} compact />
          ) : (
            <ul className="mine-list">
              {mine.slice(0, 6).map((request) => (
                <li key={request.id} className="mine-item">
                  <span className="request-number">{formatRequestNumber(request.requestNumber)}</span>
                  <StatusBadge status={request.status} />
                  <span className="mine-text">
                    <ProjectTag request={request} /> {textWithoutNotes(request.text).split("\n")[0]}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <a className="button button-small" href="/mine">
            {t("deskSeeMine")}
          </a>
        </section>
      );
    case "ticket":
      return (
        <TicketCard
          ticket={item.ticket}
          state={item.state}
          request={item.request}
          onSubmit={() => onSubmit(item)}
          onEdit={() => onEdit(item)}
          onSave={(ticket) => onSave(item.id, ticket)}
          onDismiss={() => onDismiss(item)}
        />
      );
  }
}
