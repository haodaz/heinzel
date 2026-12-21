// Shared shapes and helpers for the NPC dialogue trees (lib/world/npcs/). Every line is written in both languages
// ({ zh, en }); `say` picks the visitor's language and fills {placeholders} from live data.

import type { MessageKey } from "../i18n/dictionary";
import type { Locale } from "../i18n/locale";
import { fill } from "../office/bubbles";
import type { StationId } from "../office/stations";
import { formatRequestNumber } from "../receipt";
import { STATUS_MESSAGES } from "../status";
import type { IntakeRequest } from "../types";
import type { PortraitRole } from "./manifest";
import type { CreatureId } from "./creatures";

export interface Text {
  zh: string;
  en: string;
}

export type NpcId =
  | "reception"
  | "fixer"
  | "checker"
  | "analyst"
  | "reporter"
  | "creator"
  | "door"
  | CreatureId;

/** The panels a conversation can open (the board, the report, the archive, the analysis wall, the check log). */
export type TalkPanel = "board" | "report" | "archive" | "themes" | "checks";

/**
 * What a choice does: go to another topic, or act: the request desk (the one way in for anything new; "message" opens
 * it to leave 好大壮 a message), the request list, a panel, My requests, or leave.
 */
export type TalkAction =
  | { kind: "node"; node: string }
  | { kind: "desk"; topic?: "message" }
  | { kind: "message" }
  | { kind: "list" }
  | { kind: "mine" }
  | { kind: "leave" }
  | { kind: "panel"; panel: TalkPanel };

export interface TalkChoice {
  label: string;
  action: TalkAction;
}

/** One step of a conversation, already in the visitor's language. */
export interface TalkNode {
  npc: NpcId;
  node: string;
  heading: string;
  name: string;
  /** The speaker's colour (name and the box's edge). */
  color: string;
  portrait: PortraitRole | null;
  lines: string[];
  choices: TalkChoice[];
}

export interface TalkContext {
  locale: Locale;
  t: (key: MessageKey) => string;
  /** Cards at each station, top of the stack first. */
  stacks: Readonly<Record<StationId, readonly IntakeRequest[]>>;
  all: readonly IntakeRequest[];
  /** The visitor's own requests (by account or name), newest first. */
  mine: readonly IntakeRequest[];
  /** The name we call the visitor (an account's display name), or null before they gave one. */
  name: string | null;
  creatorAwake: boolean;
  /** The number of the message just left at reception (HZ-0012), for her thank-you line. */
  lastNumber?: string | null;
}

export type Say = (text: Text, values?: Record<string, string | number>) => string;

export interface NodeBody {
  lines: string[];
  choices: TalkChoice[];
  /** Overrides the NPC's heading, name or portrait for this topic (the Product Creator's bed, the guest book). */
  heading?: string;
  name?: string;
}

export interface NpcDef {
  id: NpcId;
  name: Text;
  heading: Text;
  color: string;
  portrait: PortraitRole | null;
  /** Topic id → what is said; "root" opens the conversation. */
  nodes: Record<string, (ctx: TalkContext, say: Say) => NodeBody>;
}

export function sayer(locale: Locale): Say {
  return (text, values) => fill(text[locale], values ?? {});
}

export const choice = (label: string, action: TalkAction): TalkChoice => ({ label, action });
export const go = (node: string): TalkAction => ({ kind: "node", node });
export const LEAVE: TalkAction = { kind: "leave" };

const T = {
  progress: { zh: "我的需求进度", en: "How are my requests?" },
  bye: { zh: "再见", en: "Goodbye" },
  back: { zh: "还有别的", en: "Something else" },
  noName: {
    zh: "先在前台留下称呼（或登录），我们才查得到你的需求。",
    en: "Give the reception elf your name (or sign in) first, then we can find your requests.",
  },
  mine: { zh: "打开我的需求", en: "Open My requests" },
  tellReception: { zh: "去前台说", en: "Tell the reception elf" },
  pointer: {
    zh: "有新需求、想给好大壮留言，都去前台找前台精灵。需求她会交给需求精灵问清楚、写成工单，再到我们手里。",
    en: "For anything new, or a message for Hao Dazhuang, go to the reception elf. She hands requests to the Requirements elf, who asks the right questions and writes the ticket that reaches us.",
  },
  none: { zh: "{name}，你名下还没有需求。", en: "{name}, there is nothing under your name yet." },
  some: { zh: "{name}，你名下有 {count} 件：{list}。", en: "{name}, you have {count}: {list}." },
  more: { zh: "还有 {count} 件在清单里。", en: "{count} more in the list." },
  waitingForHer: { zh: "等好大壮决定", en: "waiting for Hao Dazhuang's decision" },
};

/** The line every crew member says to send new things to the reception elf. */
export function pointerLine(say: Say): string {
  return say(T.pointer);
}

/** "去前台说": opens the request desk. */
export function deskChoice(say: Say): TalkChoice {
  return choice(say(T.tellReception), { kind: "desk" });
}

/** The always-available topics at the end of every NPC's choices. */
export function commonChoices(say: Say, back = false): TalkChoice[] {
  return [
    ...(back ? [choice(say(T.back), go("root"))] : []),
    choice(say(T.progress), go("progress")),
    choice(say(T.bye), LEAVE),
  ];
}

/** \"How are my requests?\": the visitor's requests and their status (every NPC can answer). */
export function progressNode(ctx: TalkContext, say: Say): NodeBody {
  const leave = [choice(say(T.back), go("root")), choice(say(T.bye), LEAVE)];
  if (ctx.name === null) return { lines: [say(T.noName)], choices: leave };
  if (ctx.mine.length === 0) return { lines: [say(T.none, { name: ctx.name })], choices: leave };
  const shown = ctx.mine.slice(0, 4);
  const separator = ctx.locale === "zh" ? "、" : ", ";
  // a request waiting for the Product Creator reads "等好大壮决定" here: the visitor only waits for her decision
  const status = (request: IntakeRequest) =>
    request.status === "needs_you" ? say(T.waitingForHer) : ctx.t(STATUS_MESSAGES[request.status]);
  const list = shown.map((request) => `${formatRequestNumber(request.requestNumber)} ${status(request)}`).join(separator);
  const lines = [say(T.some, { name: ctx.name, count: ctx.mine.length, list })];
  if (ctx.mine.length > shown.length) lines.push(say(T.more, { count: ctx.mine.length - shown.length }));
  return { lines, choices: [choice(say(T.mine), { kind: "mine" }), ...leave] };
}
