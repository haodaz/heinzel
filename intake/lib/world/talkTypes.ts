// Shared shapes and helpers for the NPC dialogue trees (lib/world/npcs/). Every line is written in both languages
// ({ zh, en }); `say` picks the visitor's language and fills {placeholders} from live data.

import type { MessageKey } from "../i18n/dictionary";
import type { Locale } from "../i18n/locale";
import { fill } from "../office/bubbles";
import type { StationId } from "../office/stations";
import { formatRequestNumber } from "../receipt";
import { STATUS_MESSAGES } from "../status";
import type { ProjectGuess } from "../projectGuess";
import type { ProjectId, ProjectSource } from "../projects";
import type { IntakeRequest } from "../types";
import type { PortraitRole } from "./manifest";
import type { CreatureId } from "./creatures";
import type { RequestKind } from "./triage";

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
  | "mailslot"
  | "door"
  | CreatureId;

/** The panels a conversation can open (the bell's message card, the analysis wall, the report, the check log). */
export type TalkPanel = "message" | "board" | "report" | "archive" | "themes" | "checks";

/** What a choice does: go to another topic, or act (open a system card, the list, walk somewhere, leave). */
export type TalkAction =
  | { kind: "node"; node: string }
  | { kind: "send" }
  | { kind: "register" }
  | { kind: "list" }
  | { kind: "leave" }
  | { kind: "receipt"; requestId: string }
  | { kind: "guide"; to: NpcId; node: string }
  | { kind: "answer"; requestId: string; question: string }
  | { kind: "project"; project: ProjectId; source: ProjectSource }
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
  /** The name we call the visitor (an account's display name), or null before check-in. */
  name: string | null;
  /** Accounts sign in with a login apart from the display name (migration 0004): check-in asks for both. */
  logins?: boolean;
  creatorAwake: boolean;
  /** The request the visitor just dropped at reception, with the receptionist's first read of it. */
  last: { request: IntakeRequest; kind: RequestKind } | null;
  /** While a request is being sent: her guess at its product, before she asks which product it is about. */
  asking?: ProjectGuess | null;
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
  later: { zh: "先不了", en: "Not now" },
  answer: { zh: "回答", en: "Answer" },
  back: { zh: "还有别的", en: "Something else" },
  noName: {
    zh: "先去前台登记名字，我们才查得到你的需求。",
    en: "Check in at reception with your name first, then we can find your requests.",
  },
  none: { zh: "{name}，你名下还没有需求。", en: "{name}, there is nothing under your name yet." },
  some: { zh: "{name}，你名下有 {count} 件：{list}。", en: "{name}, you have {count}: {list}." },
  more: { zh: "还有 {count} 件在清单里。", en: "{count} more in the list." },
  waitingForHer: { zh: "等好大壮决定", en: "waiting for Hao Dazhuang's decision" },
  thanks: {
    zh: "记下了，夜里大家都会看到。谢谢你！",
    en: "Noted. The whole night crew will see it. Thank you!",
  },
};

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
  return { lines, choices: [choice(ctx.t("choiceList"), { kind: "list" }), ...leave] };
}

/** After a follow-up answer was sent. */
export function thanksNode(_ctx: TalkContext, say: Say): NodeBody {
  return { lines: [say(T.thanks)], choices: [choice(say(T.back), go("root")), choice(say(T.bye), LEAVE)] };
}

/** A follow-up question about the request just dropped, answered in a system card. */
export function followUpNode(ctx: TalkContext, say: Say, intro: Text, question: Text): NodeBody {
  const last = ctx.last;
  // nothing was dropped at reception yet: just the question, nothing to attach an answer to
  if (!last) return { lines: [say(question)], choices: commonChoices(say, true) };
  const asked = say(question);
  return {
    lines: [say(intro, { number: formatRequestNumber(last.request.requestNumber) }), asked],
    choices: [
      choice(say(T.answer), { kind: "answer", requestId: last.request.id, question: asked }),
      choice(say(T.later), LEAVE),
    ],
  };
}
