// What is said when the visitor talks to an elf or uses a spot in the 3D workshop: built from live request data,
// in the current language. Pure, so both languages are tested.

import type { MessageKey } from "../i18n/dictionary";
import { fill } from "../office/bubbles";
import type { ElfRole, StationId } from "../office/stations";
import type { Locale } from "../i18n/locale";
import { formatRequestNumber } from "../receipt";
import { cardLabel } from "../requestProject";
import type { IntakeRequest } from "../types";
import type { CreatureId } from "./creatures";
import type { HotspotId } from "./layout";

type Translate = (key: MessageKey) => string;

/** What the visitor can talk to: a spot in the room, one of the crew, or one of the little creatures. */
export type TalkTarget =
  | { kind: "spot"; id: HotspotId }
  | { kind: "crew"; role: ElfRole }
  | { kind: "creature"; id: CreatureId };

export interface DialogueContext {
  /** Cards at each station, top of the stack first (cardsByStation). */
  stacks: Readonly<Record<StationId, readonly IntakeRequest[]>>;
  creatorAwake: boolean;
  /** With the visitor's language, crew lines name the product too ("家校信使 · HZ-0009"). */
  locale?: Locale;
}

function label(request: IntakeRequest, context: DialogueContext): string {
  return context.locale ? cardLabel(request, context.locale) : formatRequestNumber(request.requestNumber);
}

const CREW_LINES: Record<ElfRole, { work: MessageKey; idle: MessageKey }> = {
  triage: { work: "dlgTriageWork", idle: "dlgTriageIdle" },
  fixer: { work: "dlgFixerWork", idle: "dlgFixerIdle" },
  checker: { work: "dlgCheckerWork", idle: "dlgCheckerIdle" },
  analyst: { work: "dlgAnalystWork", idle: "dlgAnalystIdle" },
  reporter: { work: "dlgReporterWork", idle: "dlgReporterIdle" },
};

/** How many request numbers are read out before "…". */
export const MAX_NUMBERS_SAID = 3;

/** "HZ-0001、HZ-0002" in Chinese, "HZ-0001, HZ-0002" in English, with "…" past MAX_NUMBERS_SAID. */
export function sayNumbers(requests: readonly IntakeRequest[], t: Translate): string {
  const said = requests.slice(0, MAX_NUMBERS_SAID).map((request) => formatRequestNumber(request.requestNumber));
  const list = said.join(t("dlgListSeparator"));
  return requests.length > MAX_NUMBERS_SAID ? `${list}…` : list;
}

/** What an elf says about the work at its desk right now (the triage elf also counts the in-tray). */
export function crewLine(role: ElfRole, context: DialogueContext, t: Translate): string {
  const lines = CREW_LINES[role];
  const cards = context.stacks[role];
  // the triage elf also fetches the new letters waiting in the in-tray
  const inbox = role === "triage" ? context.stacks.inbox : [];
  if (cards.length === 0 && inbox.length === 0) {
    return t(lines.idle);
  }
  if (cards.length === 0) {
    return fill(t("dlgTriageInbox"), { inbox: inbox.length, number: label(inbox[0], context) });
  }
  const work = inbox.length === 0 ? lines.work : "dlgTriageWorkInbox";
  return fill(t(work), {
    count: cards.length,
    number: label(cards[0], context),
    inbox: inbox.length,
  });
}

/** What the brass mail slot "says": the in-tray's count and its top letter. */
export function inboxLine(context: DialogueContext, t: Translate): string {
  const cards = context.stacks.inbox;
  return cards.length === 0
    ? t("dlgInboxEmpty")
    : fill(t("dlgInbox"), { count: cards.length, number: formatRequestNumber(cards[0].requestNumber) });
}

const DOING: Record<ElfRole, { work: MessageKey; idle: MessageKey }> = {
  triage: { work: "elfTriageWork", idle: "elfTriageIdle" },
  fixer: { work: "elfFixerWork", idle: "elfFixerIdle" },
  checker: { work: "elfCheckerWork", idle: "elfCheckerIdle" },
  analyst: { work: "elfAnalystWork", idle: "elfAnalystIdle" },
  reporter: { work: "elfReporterWork", idle: "elfReporterIdle" },
};

/** What an elf is doing right now, for its hover card ("给 HZ-0005 分类" / "sorting HZ-0005"). */
export function doingLine(role: ElfRole, context: DialogueContext, t: Translate): string {
  const cards = role === "triage" && context.stacks.triage.length === 0 ? context.stacks.inbox : context.stacks[role];
  const line = cards.length === 0 ? t(DOING[role].idle) : fill(t(DOING[role].work), { number: label(cards[0], context) });
  // the Chinese lines start with 正在, already said by the card's "正在做："
  return line.replace(/^正在/, "");
}

/** A stable key for a target (React keys, "is this the same target" checks). */
export function targetKey(target: TalkTarget): string {
  if (target.kind === "crew") return `crew:${target.role}`;
  return `${target.kind}:${target.id}`;
}

/** Whether two targets are the same thing in the room. */
export function sameTarget(a: TalkTarget | null, b: TalkTarget | null): boolean {
  if (a === null || b === null) return a === b;
  return targetKey(a) === targetKey(b);
}
