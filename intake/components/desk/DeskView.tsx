"use client";

import {
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ClipboardEvent,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ACCEPTED_EXTENSIONS, checkFiles, type AttachmentProblem } from "@/lib/attachments";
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
import { HANDLER_LABELS, ticketText } from "@/lib/desk/ticket";
import { myRequests } from "@/lib/dashboard";
import { navigateTo } from "@/lib/navigate";
import { fill } from "@/lib/office/bubbles";
import { filesFromPaste } from "@/lib/pastedFiles";
import { projectById, type ProjectId } from "@/lib/projects";
import { formatReceiptTime } from "@/lib/receipt";
import { submitRequest, failureOf } from "@/lib/submitRequest";
import type { IntakeRequest } from "@/lib/types";
import { REQUIREMENTS_PORTRAIT_URL } from "@/lib/world/manifest";
import { lineLength, typedText } from "@/lib/world/typewriter";
import { prefersReducedMotion } from "@/lib/world3d/support";
import { AppHeader } from "../AppHeader";
import { AttachmentChips, FILE_PROBLEM_MESSAGES, useFileDrop } from "../AttachmentChips";
import { EmptyState } from "../EmptyState";
import { useLanguage } from "../LanguageProvider";
import { NamePrompt } from "../NamePrompt";
import { RequestForm } from "../RequestForm";
import { useAccount } from "../useAccount";
import { useRequests } from "../useRequests";
import { useSenderName } from "../useSenderName";
import { DeskApps, type TicketItem } from "./DeskApps";
import { crewRunning } from "./LiveProgress";

const GREETING = {
  zh: "你好{name}！我是需求精灵。把你的想法告诉我，我一次问一个问题，帮你写成清楚的工单；也可以给好大壮留言，或者问问你的需求进度。截图、文档、表格可以用回形针附上，也可以直接粘贴或拖进来。",
  en: "Hi{name}! I'm the Requirements elf. Tell me your idea and I'll ask one question at a time and turn it into a clear ticket; you can also leave Hao Dazhuang a message or ask how your requests are doing. Attach screenshots, documents or spreadsheets with the paperclip, or paste or drop them in.",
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

/** Phones (and narrow windows): the app area is a bottom sheet that opens only when asked. */
function isNarrow(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 860px)").matches;
}

/** Quick starts above the input while nothing has been said in this turn: a prefill, or a question sent at once. */
const QUICK_REPLIES = [
  { label: "deskQuickBug", text: "deskQuickBugText", send: false },
  { label: "deskQuickFeature", text: "deskQuickFeatureText", send: false },
  { label: "deskQuickProgress", text: "deskQuickProgressText", send: true },
  { label: "deskQuickWhy", text: "deskQuickWhyText", send: false },
  { label: "deskQuickMessage", text: null, send: false },
] as const;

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
  /** The product chosen before coming here (?project= from a project page): she does not ask which one it is. */
  project?: ProjectId | null;
}

/**
 * The request desk, run by the 需求精灵 (Requirements elf, the AI intake specialist; the receptionist in the world
 * hands requests over to her). She presents herself like the in-world characters: under the top bar the page is one
 * full-bleed scene (the workshop painting, dimmed and soft), her large standing portrait bottom-left with the
 * dialogue-style name plate, her lines in warm paper dialogue boxes (the newest typed out, a click shows it whole),
 * the visitor's as light bubbles on the right, and one wide input bar below them with quick starts. No frames: the
 * way back sits top-left, new chat / history / form / app area as ghost buttons top-right. The app area (ticket
 * draft, receipt, live progress, product card, open requests, the plain form) is one floating paper card on the
 * right; phones get a small bust at the top and the card as a bottom sheet opened on demand. She asks one question at
 * a time and creates nothing until Submit. Recent conversations stay on the device (or on the account once migration
 * 0008 has run).
 */
export function DeskView({ source = null, topic = null, project = null }: Readonly<DeskViewProps>) {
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
  const [fileProblem, setFileProblem] = useState<AttachmentProblem | null>(null);
  /** The plain form: its own card in the app area (never inside the chat), the text it starts with, a fresh key. */
  const [plainForm, setPlainForm] = useState(false);
  const [formText, setFormText] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  /** The form opened the app area (closing the form closes it again), and the chat input wants focus back. */
  const formOpenedApp = useRef(false);
  const focusChat = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const [live, setLive] = useState<IntakeRequest | null>(null);
  /** The app area: open (a bottom sheet on phones), widened to the whole chat area, and whether progress was asked. */
  const [appOpen, setAppOpen] = useState(false);
  const [appFull, setAppFull] = useState(false);
  const [progressAsked, setProgressAsked] = useState(false);
  /** Her line being typed out (the newest one), or null when every line shows whole. */
  const [typingId, setTypingId] = useState<string | null>(GREETING_ID);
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

  // cancelling the plain form hands the focus back to the chat input
  useEffect(() => {
    if (plainForm || !focusChat.current) return;
    focusChat.current = false;
    input.current?.focus();
  }, [plainForm, appOpen]);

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

  /** Something new to show in the app area: it opens by itself on wide screens; phones keep the entry in the chat. */
  function reveal() {
    if (!isNarrow()) setAppOpen(true);
  }

  function append(...items: DeskItem[]) {
    update((current) => ({ ...current, items: [...current.items, ...items] }));
  }

  function setItem(id: string, change: (item: DeskItem) => DeskItem) {
    update((current) => ({ ...current, items: current.items.map((item) => (item.id === id ? change(item) : item)) }));
  }

  async function send(event?: FormEvent<HTMLFormElement>, override?: string) {
    event?.preventDefault();
    const said = (override ?? text).trim();
    if (!said || busy) return;
    const attached = [...files, ...pending];
    const userItem: DeskItem = { id: newId(), kind: "say", role: "user", text: said, files: pending.map((file) => file.name) };
    const next = { ...conversation, items: [...conversation.items, userItem], updatedAt: new Date().toISOString() };
    setConversation(next);
    if (override === undefined) setText("");
    setFiles(attached);
    setPending([]);
    setTypingId(null);
    setBusy(true);
    try {
      const response = await fetch("/api/desk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: modelMessages(next), locale, from: source, project, attachments: attached.map((file) => file.name) }),
      });
      if (response.status === 401) {
        navigateTo("/");
        return;
      }
      if (response.status === 429) {
        // the daily limit: say so in the chat and open the plain form card beside it, starting with what was said
        append({ id: newId(), kind: "notice", text: t("deskLimit") });
        openForm(said);
        return;
      }
      if (!response.ok) throw new Error(`desk ${response.status}`);
      const answer = (await response.json()) as DeskAnswer;
      const items: DeskItem[] = [{ id: newId(), kind: "say", role: "assistant", text: answer.reply }];
      if (answer.intent === "progress") items.push({ id: newId(), kind: "progress" });
      if (answer.ticket) items.push({ id: newId(), kind: "ticket", ticket: answer.ticket, state: "draft" });
      append(...items);
      setTypingId(items[0].id);
      setProgressAsked(answer.intent === "progress");
      if (answer.intent === "progress" || answer.ticket) reveal();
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

  /** Files from the paperclip, a paste or a drop: they wait above the input and go with the next message. */
  function addPending(chosen: readonly File[]) {
    const known = new Set(pending.map((file) => `${file.name}:${file.size}:${file.lastModified}`));
    const next = [...pending, ...chosen.filter((file) => !known.has(`${file.name}:${file.size}:${file.lastModified}`))];
    const problem = checkFiles([...files, ...next]);
    if (problem === null) setPending(next);
    setFileProblem(problem);
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = "";
    addPending(chosen);
  }

  /** Ctrl/Cmd+V of a screenshot or a copied file attaches it; pasted text stays text. */
  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = filesFromPaste(event.clipboardData);
    if (pasted.length === 0) return;
    event.preventDefault();
    addPending(pasted);
  }

  const { dropping, dropProps } = useFileDrop(addPending);

  /** Opens the plain form as its own card in the app area (the bottom sheet on phones); the chat stays as it is. */
  function openForm(prefill: string | null = null) {
    if (!plainForm) {
      setFormText(prefill);
      setFormKey((key) => key + 1);
      formOpenedApp.current = !appOpen;
    }
    setPlainForm(true);
    setAppOpen(true);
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
      const lineId = newId();
      setTypingId(lineId);
      update((current) => ({
        ...current,
        items: [
          ...current.items.map((entry) =>
            entry.id === item.id ? ({ ...entry, state: "submitted", ...(created ? { request: created } : {}) } as DeskItem) : entry,
          ),
          { id: lineId, kind: "say", role: "assistant", text: `${handoff} ${t("deskMore")}` },
        ],
        turnStart: current.items.length + 1,
      }));
      setFiles([]);
      reload();
      if (running && created) {
        setLive(created);
        reveal();
      }
    } catch (error) {
      if (failureOf(error) === "unauthorized") {
        navigateTo("/");
        return;
      }
      setItem(item.id, (current) => ({ ...current, state: "failed" }) as DeskItem);
    }
  }

  function dismiss(item: Extract<DeskItem, { kind: "ticket" }>) {
    const lineId = newId();
    setTypingId(lineId);
    update((current) => ({
      ...current,
      items: [
        ...current.items.map((entry) => (entry.id === item.id ? ({ ...entry, state: "dismissed" } as DeskItem) : entry)),
        { id: lineId, kind: "say", role: "assistant", text: t("deskNotNowLine") },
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
    setProgressAsked(false);
    setAppOpen(false);
    setTypingId(GREETING_ID);
  }

  function open(saved: Conversation) {
    setConversation({ ...saved, turnStart: saved.items.length });
    setFiles([]);
    setLive(null);
    setProgressAsked(false);
    setTypingId(null);
  }

  /** A quick start: prefills the input (and focuses it), or sends its question at once. */
  function quick(reply: (typeof QUICK_REPLIES)[number]) {
    const said = reply.text === null ? MESSAGE_PREFILL[locale] : t(reply.text);
    if (reply.send) {
      void send(undefined, said);
      return;
    }
    setText(said);
    input.current?.focus();
  }

  const requests = requestsState.status === "ready" ? requestsState.requests : [];
  const mine = myRequests(requests, name, userId);
  const deviceHistory = parseConversations(deviceChats);
  const known = new Set(deviceHistory.map((c) => c.id));
  const history = [...deviceHistory, ...(serverHistory ?? []).filter((c) => !known.has(c.id))].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const others = history.filter((c) => c.id !== conversation.id);
  // the card in the app area: the conversation's latest ticket, unless it was put aside with "先不了"
  const lastTicket = [...conversation.items].reverse().find((item): item is TicketItem => item.kind === "ticket") ?? null;
  const ticket = lastTicket && lastTicket.state !== "dismissed" ? lastTicket : null;
  const showApps = appOpen;
  const openApps = () => setAppOpen(true);
  // quick starts while nothing has been said in this turn (and the input is empty)
  const saidThisTurn = conversation.items.slice(conversation.turnStart).some((item) => item.kind === "say" && item.role === "user");
  const awaitingTicket = ticket !== null && (ticket.state === "draft" || ticket.state === "editing");
  const showQuick = !busy && !saidThisTurn && !awaitingTicket && text.trim() === "" && name !== null;

  /** Cancel: the form card closes (and the app area, if the form opened it with nothing else to show); focus back to the chat. */
  function closeForm() {
    setPlainForm(false);
    if (formOpenedApp.current && ticket === null && live === null && !progressAsked) {
      setAppOpen(false);
      setAppFull(false);
    }
    formOpenedApp.current = false;
    focusChat.current = true;
  }

  return (
    <div className="app desk-app">
      <AppHeader />
      <main className={`desk desk-scene${showApps ? " has-apps" : ""}${showApps && appFull ? " is-app-full" : ""}`}>
        {/* the scene: the workshop painting, soft and dimmed, full bleed under the top bar */}
        <div className="desk-backdrop" aria-hidden="true" />
        <a className="desk-ghost desk-back" href="/inbox">
          <span aria-hidden="true">← </span>
          {t("deskBack")}
        </a>
        <figure className="desk-speaker">
          {/* eslint-disable-next-line @next/next/no-img-element -- her cut-out portrait from the art manifest */}
          <img className="desk-portrait" src={REQUIREMENTS_PORTRAIT_URL} alt="" />
          <figcaption className="desk-plate">
            <p className="desk-plate-head">{t("deskElfHead")}</p>
            <h1 className="desk-name">{t("deskElfName")}</h1>
            <p className="desk-name-other" lang={locale === "zh" ? "en" : "zh"}>
              {t("deskElfOtherName")}
            </p>
            <p className="desk-job">{t("deskElfJob")}</p>
            {project !== null && (
              <a className="project-tag desk-project" href={`/projects/${project}`} style={{ "--tag": projectById(project).color } as CSSProperties}>
                {fill(t("deskProjectChip"), { name: projectById(project).name[locale] })}
              </a>
            )}
          </figcaption>
        </figure>
        <div className="desk-controls" role="group" aria-label={t("deskControls")}>
          <button type="button" className="desk-ghost" onClick={startNew}>
            {t("deskNewChat")}
          </button>
          <details className="desk-history">
            <summary className="desk-ghost">{t("deskHistory")}</summary>
            <div className="desk-history-panel paper">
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
          <div className="desk-display" role="group" aria-label={t("deskAppArea")}>
            <button type="button" className="desk-ghost desk-display-form" title={t("deskUseFormHint")} aria-pressed={showApps && plainForm} onClick={() => openForm()}>
              {t("deskUseForm")}
            </button>
            <button type="button" className="desk-ghost desk-display-apps" aria-pressed={showApps} onClick={() => setAppOpen((value) => !value)}>
              <span aria-hidden="true">◫</span> {t(showApps ? "deskAppClose" : "deskAppOpen")}
            </button>
          </div>
        </div>

        <section className={`desk-body${showApps ? " has-apps" : ""}${showApps && appFull ? " is-app-full" : ""}`} aria-label={t("deskTitle")}>
          <div className={`desk-flow paper${dropping ? " is-dropping" : ""}`} {...dropProps}>
            {dropping && (
              <p className="drop-hint" aria-hidden="true">
                {t("dropToAttach")}
              </p>
            )}
            {name === null && (
              <div className="panel desk-name-card">
                <p className="caps">{t("deskNameTitle")}</p>
                <NamePrompt startEditing />
              </div>
            )}
            <ol className="desk-msgs" aria-live="polite">
              {conversation.items.map((item) => (
                <li key={item.id} className={`desk-msg ${item.kind === "say" ? `is-${item.role}` : `is-${item.kind}`}`}>
                  <DeskMessage
                    item={item}
                    greeting={greeting}
                    current={item.id === ticket?.id}
                    onOpenApps={openApps}
                    typing={item.id === typingId}
                    onTyped={() => setTypingId(null)}
                  />
                </li>
              ))}
              {busy && (
                <li className="desk-msg is-assistant is-typing" role="status">
                  <p className="desk-bubble">
                    {t("deskThinking")}
                    <span className="desk-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </p>
                </li>
              )}
              <li ref={end} className="desk-end" aria-hidden="true" />
            </ol>

            <form className="desk-composer" onSubmit={(event) => void send(event)}>
              {showQuick && (
                <div className="desk-quick" role="group" aria-label={t("deskQuickLabel")}>
                  {QUICK_REPLIES.map((reply) => (
                    <button key={reply.label} type="button" className="desk-quick-chip" onClick={() => quick(reply)}>
                      {t(reply.label)}
                    </button>
                  ))}
                </div>
              )}
              <AttachmentChips
                files={pending}
                removeLabel={t("deskRemoveFile")}
                onRemove={(file) => {
                  setPending((list) => list.filter((f) => f !== file));
                  setFileProblem(null);
                }}
              />
              {fileProblem !== null && (
                <p className="notice notice-error" role="alert">
                  {t(FILE_PROBLEM_MESSAGES[fileProblem])}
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
                  ref={input}
                  id={inputId}
                  className="textarea desk-input"
                  rows={2}
                  maxLength={4000}
                  placeholder={t("deskPlaceholder")}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={onKeyDown}
                  onPaste={onPaste}
                  onFocus={() => setTypingId(null)}
                />
                <button type="submit" className="button button-cta" disabled={busy || text.trim() === ""}>
                  {t("deskSend")}
                </button>
              </div>
            </form>
          </div>
          {showApps && (
            <>
              {/* phones: a dim backdrop behind the bottom sheet; a tap closes it */}
              <button type="button" className="desk-sheet-backdrop" aria-label={t("deskAppClose")} tabIndex={-1} onClick={() => setAppOpen(false)} />
              <DeskApps
                ticket={ticket}
                live={live}
                onHideLive={() => setLive(null)}
                mine={mine}
                progress={progressAsked}
                expanded={appFull}
                onToggleExpand={() => setAppFull((value) => !value)}
                onClose={() => setAppOpen(false)}
                onSubmit={submit}
                onDismiss={dismiss}
                onEdit={(item) => setItem(item.id, (current) => ({ ...current, state: "editing" }) as DeskItem)}
                onSave={(id, next) => setItem(id, (current) => ({ ...current, ticket: next, state: "draft" }) as DeskItem)}
                onCancelEdit={(item) => setItem(item.id, (current) => ({ ...current, state: "draft" }) as DeskItem)}
                plainForm={
                  plainForm ? (
                    <RequestForm
                      key={formKey}
                      embedded
                      source={source}
                      project={project}
                      initialText={formText}
                      cancelLabel={t("deskPlainCancel")}
                      onCancel={closeForm}
                      onSubmitted={() => reload()}
                    />
                  ) : null
                }
                onCancelForm={closeForm}
              />
            </>
          )}
        </section>
      </main>
    </div>
  );
}

interface DeskMessageProps {
  item: DeskItem;
  /** The greeting in the current language (the first line follows a language switch). */
  greeting: string;
  /** This ticket is the one shown in the app area. */
  current: boolean;
  onOpenApps: () => void;
  /** Her newest line, being typed out. */
  typing: boolean;
  /** The line shows whole (typed out, or a click). */
  onTyped: () => void;
}

/**
 * The typed part of a line, drawn over the whole (transparent) text with the same box, so the line takes its full
 * space from the start and wraps the same way. The text sits in a CSS `content: attr()`, never in the document: screen
 * readers and searches see the whole line once.
 */
function TypedOverlay({ text, onDone }: Readonly<{ text: string; onDone: () => void }>) {
  const [elapsed, setElapsed] = useState(0);
  const shown = typedText(text, elapsed);
  const done = lineLength(shown) >= lineLength(text);
  const finish = useEffectEvent(onDone);
  useEffect(() => {
    if (done || prefersReducedMotion()) {
      finish();
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      setElapsed(now - start);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [done]);
  return <span className="desk-typed" data-typed={shown} aria-hidden="true" />;
}

/** One line of the chat flow; tickets and progress answers leave an entry here and open in the app area. */
function DeskMessage({ item, greeting, current, onOpenApps, typing, onTyped }: Readonly<DeskMessageProps>) {
  const { t } = useLanguage();
  switch (item.kind) {
    case "say": {
      const said = item.id === GREETING_ID ? greeting : item.text;
      if (item.role === "assistant") {
        return (
          <p className={`desk-line${typing ? " is-typing" : ""}`}>
            {said}
            {typing && (
              <>
                <TypedOverlay text={said} onDone={onTyped} />
                {/* a click anywhere on the line shows it whole */}
                <button type="button" className="desk-line-skip" aria-label={t("deskSkipTyping")} tabIndex={-1} onClick={onTyped} />
              </>
            )}
          </p>
        );
      }
      return (
        <div className="desk-bubble-wrap">
          <p className="desk-bubble">{said}</p>
          {item.files && item.files.length > 0 && <p className="hint desk-bubble-files">📎 {item.files.join(", ")}</p>}
        </div>
      );
    }
    case "notice":
      return <p className="desk-bubble is-notice">{item.text}</p>;
    case "progress":
      return (
        <button type="button" className="desk-entry" onClick={onOpenApps}>
          <span className="desk-entry-kind">{t("deskProgressTitle")}</span>
          <span className="desk-entry-go">{t("deskSeeRequests")} →</span>
        </button>
      );
    case "ticket": {
      const kind = item.state === "submitted" ? t("deskAppReceipt") : t("deskAppTicket");
      return (
        <button type="button" className={`desk-entry is-${item.state}`} onClick={onOpenApps} disabled={!current}>
          <span className="desk-entry-kind">{kind}</span>
          <span className="desk-entry-title">{item.ticket.title}</span>
          {item.state === "dismissed" && <span className="desk-entry-note">{t("ticketDismissed")}</span>}
          {current && <span className="desk-entry-go">{t("deskSeeTicket")} →</span>}
        </button>
      );
    }
  }
}
