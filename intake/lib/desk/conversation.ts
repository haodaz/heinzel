// The request desk's conversation in the browser: its items (chat lines, ticket cards, progress lists, notices), what
// part of it goes to the model, and the recent conversations kept on the device until migration 0008 stores them
// on the account. Pure, tested.

import type { IntakeRequest } from "../types";
import type { ChatMessage } from "./rules";
import type { DeskIntent, Ticket } from "./ticket";

export type TicketState = "draft" | "editing" | "submitting" | "submitted" | "dismissed" | "failed";

export type DeskItem =
  | { id: string; kind: "say"; role: "user" | "assistant"; text: string; files?: string[] }
  | { id: string; kind: "ticket"; ticket: Ticket; state: TicketState; request?: IntakeRequest }
  | { id: string; kind: "progress" }
  | { id: string; kind: "notice"; text: string };

export interface Conversation {
  id: string;
  updatedAt: string;
  items: DeskItem[];
  /** Index of the first item of the current request: earlier turns ended with a ticket or "Not now". */
  turnStart: number;
}

export interface DeskAnswer {
  reply: string;
  intent: DeskIntent;
  ticket: Ticket | null;
  provider: string;
}

export const DESK_CHATS_KEY = "heinzel.deskChats";
export const MAX_CONVERSATIONS = 8;
export const MAX_ITEMS = 80;

/** What the model sees: the chat lines of the current request (cards, lists and notices stay out). */
export function modelMessages(conversation: Conversation): ChatMessage[] {
  return conversation.items
    .slice(conversation.turnStart)
    .filter((item): item is Extract<DeskItem, { kind: "say" }> => item.kind === "say")
    .map((item) => ({
      role: item.role,
      content: item.files?.length ? `${item.text}\n[${item.files.join(", ")}]` : item.text,
    }))
    .slice(-40);
}

/** A short title for the history list: the visitor's first line. */
export function conversationTitle(conversation: Conversation): string {
  const first = conversation.items.find((item) => item.kind === "say" && item.role === "user");
  const text = first?.kind === "say" ? first.text.split("\n")[0] : "";
  const chars = Array.from(text.trim());
  return chars.length > 32 ? `${chars.slice(0, 31).join("")}…` : chars.join("");
}

function isItem(value: unknown): value is DeskItem {
  const item = value as Partial<DeskItem> | null;
  if (typeof item?.id !== "string") return false;
  switch (item.kind) {
    case "say":
      return (item.role === "user" || item.role === "assistant") && typeof item.text === "string";
    case "ticket":
      return typeof item.ticket === "object" && item.ticket !== null && typeof item.state === "string";
    case "progress":
      return true;
    case "notice":
      return typeof item.text === "string";
    default:
      return false;
  }
}

/** Conversations stored on the device, checked; anything broken is dropped. */
export function parseConversations(text: string | null): Conversation[] {
  if (!text) return [];
  try {
    const list = JSON.parse(text) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((c): c is Conversation => typeof c?.id === "string" && typeof c.updatedAt === "string" && Array.isArray(c.items))
      .map((c) => {
        // a card that was mid-way when the page closed reads as a draft again
        const items = c.items.filter(isItem).map((item) =>
          item.kind === "ticket" && (item.state === "submitting" || item.state === "editing") ? { ...item, state: "draft" as const } : item,
        );
        return { ...c, items, turnStart: Math.min(Number(c.turnStart) || 0, items.length) };
      })
      .filter((c) => c.items.length > 0)
      .slice(0, MAX_CONVERSATIONS);
  } catch {
    return [];
  }
}

/** The list with this conversation saved first (newest), within the limits. */
export function saveConversation(list: readonly Conversation[], conversation: Conversation): Conversation[] {
  const items = conversation.items.slice(-MAX_ITEMS);
  const trimmed = { ...conversation, items, turnStart: Math.max(0, conversation.turnStart - (conversation.items.length - items.length)) };
  if (!items.some((item) => item.kind === "say" && item.role === "user")) return [...list];
  return [trimmed, ...list.filter((c) => c.id !== conversation.id)].slice(0, MAX_CONVERSATIONS);
}

/** Conversations from the account's desk_messages (GET /api/desk/history). */
export function conversationsFromServer(body: unknown): Conversation[] | null {
  const data = body as { available?: unknown; conversations?: unknown } | null;
  if (data?.available !== true || !Array.isArray(data.conversations)) return null;
  return (data.conversations as { id?: unknown; updatedAt?: unknown; messages?: unknown }[])
    .filter((c) => typeof c.id === "string" && typeof c.updatedAt === "string" && Array.isArray(c.messages))
    .map((c) => {
      const items = (c.messages as { role?: unknown; body?: unknown; card?: unknown }[]).map((m, index): DeskItem | null => {
        if (isItem(m.card)) return m.card;
        if ((m.role === "user" || m.role === "assistant") && typeof m.body === "string") {
          return { id: `${String(c.id)}:${index}`, kind: "say", role: m.role, text: m.body };
        }
        return null;
      });
      const kept = items.filter((item): item is DeskItem => item !== null);
      return { id: c.id as string, updatedAt: c.updatedAt as string, items: kept, turnStart: kept.length };
    })
    .slice(0, MAX_CONVERSATIONS);
}

/** How an item is stored as a desk_messages row: chat lines as text, cards with their JSON. */
export function historyRow(item: DeskItem, locale: "zh" | "en"): { role: "user" | "assistant"; body: string; card: DeskItem | null } | null {
  if (item.kind === "say") return { role: item.role, body: item.text, card: null };
  if (item.kind === "ticket") return { role: "assistant", body: item.ticket.title, card: item };
  if (item.kind === "progress") return { role: "assistant", body: locale === "zh" ? "需求进度" : "Request progress", card: item };
  return null;
}
