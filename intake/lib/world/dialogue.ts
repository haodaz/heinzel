// What is said when the visitor talks to an elf or uses a spot in the 3D workshop: built from live request data,
// in the current language. Pure, so both languages are tested.

import type { MessageKey } from "../i18n/dictionary";
import { fill } from "../office/bubbles";
import type { ElfRole, StationId } from "../office/stations";
import type { Locale } from "../i18n/locale";
import { formatRequestNumber } from "../receipt";
import { cardLabel } from "../requestProject";
import type { IntakeRequest } from "../types";
import type { HotspotId } from "./layout";
import type { PortraitRole } from "./manifest";

type Translate = (key: MessageKey) => string;

/** What the visitor can talk to: a spot in the room or one of the crew. */
export type TalkTarget = { kind: "spot"; id: HotspotId } | { kind: "crew"; role: ElfRole };

export type ChoiceId = "send" | "list" | "leave";

export interface DialogueChoice {
  id: ChoiceId;
  label: string;
}

export interface Dialogue {
  /** Whose portrait to show; null for things (the mail slot). */
  portrait: PortraitRole | null;
  name: string;
  line: string;
  choices: DialogueChoice[];
}

export interface DialogueContext {
  /** Cards at each station, top of the stack first (cardsByStation). */
  stacks: Readonly<Record<StationId, readonly IntakeRequest[]>>;
  creatorAwake: boolean;
  /** With the visitor's language, crew lines name the product too ("家校通知 · HZ-0009"). */
  locale?: Locale;
}

function label(request: IntakeRequest, context: DialogueContext): string {
  return context.locale ? cardLabel(request, context.locale) : formatRequestNumber(request.requestNumber);
}

const CREW_LINES: Record<ElfRole, { name: MessageKey; work: MessageKey; idle: MessageKey }> = {
  triage: { name: "elfTriageName", work: "dlgTriageWork", idle: "dlgTriageIdle" },
  fixer: { name: "elfFixerName", work: "dlgFixerWork", idle: "dlgFixerIdle" },
  checker: { name: "elfCheckerName", work: "dlgCheckerWork", idle: "dlgCheckerIdle" },
  analyst: { name: "elfAnalystName", work: "dlgAnalystWork", idle: "dlgAnalystIdle" },
  reporter: { name: "elfReporterName", work: "dlgReporterWork", idle: "dlgReporterIdle" },
};

const SPOT_CREW: Partial<Record<HotspotId, ElfRole>> = {
  TRIAGE: "triage",
  FIXER: "fixer",
  CHECKER: "checker",
  ANALYST: "analyst",
  REPORTER: "reporter",
};

/** How many request numbers are read out before "…". */
export const MAX_NUMBERS_SAID = 3;

/** "HZ-0001、HZ-0002" in Chinese, "HZ-0001, HZ-0002" in English, with "…" past MAX_NUMBERS_SAID. */
export function sayNumbers(requests: readonly IntakeRequest[], t: Translate): string {
  const said = requests.slice(0, MAX_NUMBERS_SAID).map((request) => formatRequestNumber(request.requestNumber));
  const list = said.join(t("dlgListSeparator"));
  return requests.length > MAX_NUMBERS_SAID ? `${list}…` : list;
}

function choices(ids: readonly ChoiceId[], t: Translate): DialogueChoice[] {
  const labels: Record<ChoiceId, MessageKey> = { send: "choiceSend", list: "choiceList", leave: "choiceLeave" };
  return ids.map((id) => ({ id, label: t(labels[id]) }));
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

function crewDialogue(role: ElfRole, context: DialogueContext, t: Translate): Dialogue {
  return {
    portrait: role,
    name: t(CREW_LINES[role].name),
    line: crewLine(role, context, t),
    choices: choices(["list", "leave"], t),
  };
}

/** What the brass mail slot "says": the in-tray's count and its top letter. */
export function inboxLine(context: DialogueContext, t: Translate): string {
  const cards = context.stacks.inbox;
  return cards.length === 0
    ? t("dlgInboxEmpty")
    : fill(t("dlgInbox"), { count: cards.length, number: formatRequestNumber(cards[0].requestNumber) });
}

function inboxDialogue(context: DialogueContext, t: Translate): Dialogue {
  const line = inboxLine(context, t);
  return { portrait: null, name: t("worldInboxName"), line, choices: choices(["send", "list", "leave"], t) };
}

function creatorLineKey(place: "desk" | "bed", awake: boolean, waiting: number): MessageKey {
  if (place === "bed" && awake) {
    return "dlgCreatorBedAwake";
  }
  const state = awake ? "Awake" : "Asleep";
  const where = place === "bed" ? "Bed" : "Desk";
  return `dlgCreator${where}${state}${waiting === 0 ? "Empty" : ""}` as MessageKey;
}

/** What is said at the Product Creator's desk or bed: awake or asleep, and what waits for her. */
export function creatorLine(place: "desk" | "bed", context: DialogueContext, t: Translate): string {
  const waiting = context.stacks.creator;
  return fill(t(creatorLineKey(place, context.creatorAwake, waiting.length)), {
    count: waiting.length,
    numbers: sayNumbers(waiting, t),
  });
}

function creatorDialogue(place: "desk" | "bed", context: DialogueContext, t: Translate): Dialogue {
  const line = creatorLine(place, context, t);
  return { portrait: "creator", name: t("creatorName"), line, choices: choices(["list", "leave"], t) };
}

/** The dialogue for a target, from the current request stacks and whether the Product Creator is awake. */
export function buildDialogue(target: TalkTarget, context: DialogueContext, t: Translate): Dialogue {
  if (target.kind === "crew") {
    return crewDialogue(target.role, context, t);
  }
  const crew = SPOT_CREW[target.id];
  if (crew) {
    return crewDialogue(crew, context, t);
  }
  if (target.id === "INBOX") {
    return inboxDialogue(context, t);
  }
  return creatorDialogue(target.id === "CREATOR_BED" ? "bed" : "desk", context, t);
}

/** A stable key for a target (React keys, "is this the same target" checks). */
export function targetKey(target: TalkTarget): string {
  return target.kind === "crew" ? `crew:${target.role}` : `spot:${target.id}`;
}
