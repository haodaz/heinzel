// What the workshop page says about the live request list: the banner over the world, "my requests", the
// workshop feed and the crew panel. Pure, so both languages are tested.

import type { MessageKey } from "./i18n/dictionary";
import { fill } from "./office/bubbles";
import { ELF_ROLES, ELF_WORK_STATIONS, cardsByStation, type ElfRole } from "./office/stations";
import { formatRequestNumber } from "./receipt";
import { normalizeSenderName } from "./senderName";
import type { IntakeRequest } from "./types";

type Translate = (key: MessageKey) => string;

/** The two views of the page after the gate. */
export const VIEWS = ["world", "dashboard"] as const;
export type View = (typeof VIEWS)[number];

/** The view named in the address (`?view=dashboard`); anything else opens the world. */
export function parseView(value: string | string[] | undefined | null): View {
  const first = Array.isArray(value) ? value[0] : value;
  return first === "dashboard" ? "dashboard" : "world";
}

/** The address for a view, keeping every other parameter (the world is the default and needs none). */
export function viewHref(href: string, view: View): string {
  const url = new URL(href, "http://localhost");
  if (view === "world") url.searchParams.delete("view");
  else url.searchParams.set("view", view);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The tabs of the panel docked beside the world. */
export const SIDE_TABS = ["requests", "send"] as const;
export type SideTab = (typeof SIDE_TABS)[number];

export interface BannerLine {
  text: string;
  /** What the orange button does: open the form, or the request list. */
  action: SideTab;
  cta: string;
}

function numbers(requests: readonly IntakeRequest[]): string {
  const said = requests.slice(0, 3).map((request) => formatRequestNumber(request.requestNumber));
  return requests.length > 3 ? `${said.join(", ")}…` : said.join(", ");
}

/**
 * The most useful live line for the banner over the world, for the person who brings requests, most urgent first:
 * the visitor's own requests waiting for Hao Dazhuang's decision (never everyone's queue), new letters in the
 * in-tray, work in progress, finished work, then an invitation to send the first one.
 */
export function bannerLine(
  requests: readonly IntakeRequest[],
  t: Translate,
  mine: readonly IntakeRequest[] = [],
): BannerLine {
  const stacks = cardsByStation(requests);
  const send = (text: string): BannerLine => ({ text, action: "send", cta: t("bannerSend") });
  const list = (text: string): BannerLine => ({ text, action: "requests", cta: t("bannerList") });
  const waiting = [...mine].filter((request) => request.status === "needs_you").sort((a, b) => a.requestNumber - b.requestNumber);
  if (waiting.length > 0) {
    return list(fill(t("bannerNeedsYou"), { count: waiting.length, numbers: numbers(waiting) }));
  }
  if (stacks.inbox.length > 0) {
    return send(fill(t("bannerInbox"), { count: stacks.inbox.length }));
  }
  const working = [...stacks.fixer, ...stacks.triage, ...stacks.checker, ...stacks.analyst];
  if (working.length > 0) {
    return list(
      fill(t("bannerWorking"), { count: working.length, number: formatRequestNumber(working[0].requestNumber) }),
    );
  }
  if (stacks.reporter.length > 0) {
    return list(fill(t("bannerDone"), { count: stacks.reporter.length }));
  }
  return send(t("bannerEmpty"));
}

function senderKey(name: string | null | undefined): string | null {
  return normalizeSenderName(name)?.toLocaleLowerCase() ?? null;
}

/**
 * The visitor's own requests, newest first: signed in to an account, the ones sent from that account; otherwise the
 * ones sent under this device's name (same name ignoring case and extra spaces).
 */
export function myRequests(
  requests: readonly IntakeRequest[],
  name: string | null,
  userId: string | null = null,
): IntakeRequest[] {
  const key = senderKey(name);
  const mine = (request: IntakeRequest) =>
    userId !== null ? request.userId === userId : key !== null && senderKey(request.sender) === key;
  if (userId === null && key === null) {
    return [];
  }
  return requests.filter(mine).sort((a, b) => b.requestNumber - a.requestNumber);
}

export interface FeedItem {
  request: IntakeRequest;
  /** "sent": a new request arrived; "status": the crew moved it on. */
  kind: "sent" | "status";
  at: string;
}

/** The workshop feed: the newest arrivals and status changes, newest first. */
export function feedItems(requests: readonly IntakeRequest[], limit = 8): FeedItem[] {
  return requests
    .map((request): FeedItem => {
      const moved = request.status !== "new" && Date.parse(request.updatedAt) > Date.parse(request.createdAt);
      return { request, kind: moved ? "status" : "sent", at: moved ? request.updatedAt : request.createdAt };
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.request.requestNumber - a.request.requestNumber)
    .slice(0, Math.max(0, limit));
}

export interface CrewSummary {
  role: ElfRole;
  /** Cards keeping this elf busy (the triage elf also counts the in-tray). */
  count: number;
  /** The card in its hands now: the oldest at its own desk, or the next letter to fetch. */
  holding: IntakeRequest | null;
}

/** One line per elf for the crew panel. */
export function crewSummary(requests: readonly IntakeRequest[]): CrewSummary[] {
  const stacks = cardsByStation(requests);
  return ELF_ROLES.map((role) => {
    const cards = ELF_WORK_STATIONS[role].flatMap((station) => stacks[station]);
    return { role, count: cards.length, holding: cards[0] ?? null };
  });
}
