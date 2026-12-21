// Conversations with the NPCs: which NPC a target in the room is, and the topic (node) to show, built in the
// visitor's language from live data. The trees themselves live in lib/world/npcs/.

import type { TalkTarget } from "./dialogue";
import { ANALYST, CHECKER, CREATOR, CREATURE_NPCS, DOOR, FIXER, MAILSLOT, REPORTER } from "./npcs/crew";
import { RECEPTION } from "./npcs/reception";
import { sayer, type NpcDef, type NpcId, type TalkContext, type TalkNode } from "./talkTypes";

export type { NpcId, TalkAction, TalkChoice, TalkContext, TalkNode } from "./talkTypes";

export const NPCS: Record<NpcId, NpcDef> = {
  reception: RECEPTION,
  fixer: FIXER,
  checker: CHECKER,
  analyst: ANALYST,
  reporter: REPORTER,
  creator: CREATOR,
  mailslot: MAILSLOT,
  door: DOOR,
  ...CREATURE_NPCS,
};

/** A conversation in progress: who, and which topic. */
export interface TalkState {
  npc: NpcId;
  node: string;
}

/** Who you talk to when you talk to something in the room, and the topic it opens on. */
export function talkFor(target: TalkTarget): TalkState {
  if (target.kind === "crew") return { npc: target.role === "triage" ? "reception" : target.role, node: "root" };
  if (target.kind === "creature") return { npc: target.id, node: "root" };
  switch (target.id) {
    case "PRESS_DOOR":
      return { npc: "door", node: "press" };
    case "ARCHIVE_DOOR":
      return { npc: "door", node: "archive" };
    case "INBOX":
      return { npc: "mailslot", node: "root" };
    case "TRIAGE":
      return { npc: "reception", node: "root" };
    case "CREATOR_DESK":
      return { npc: "creator", node: "root" };
    case "CREATOR_BED":
      return { npc: "creator", node: "bed" };
    default: {
      // the crew's desks speak for their elf; the features (bell, board, …) open panels and never get here
      const id = target.id.toLowerCase();
      return { npc: Object.hasOwn(NPCS, id) ? (id as NpcId) : "reception", node: "root" };
    }
  }
}

/** Where to walk to reach an NPC (the guide action): the crew member themselves, or the desk. */
export function targetFor(npc: NpcId): TalkTarget {
  switch (npc) {
    case "reception":
      return { kind: "crew", role: "triage" };
    case "mailslot":
      return { kind: "spot", id: "INBOX" };
    case "creator":
      return { kind: "spot", id: "CREATOR_DESK" };
    case "door":
      return { kind: "spot", id: "PRESS_DOOR" };
    case "dragon":
    case "fox":
    case "owl":
    case "rabbit":
      return { kind: "creature", id: npc };
    default:
      return { kind: "crew", role: npc };
  }
}

/** The topic to show; an unknown topic falls back to the NPC's opening. */
export function buildTalk(state: TalkState, ctx: TalkContext): TalkNode {
  const npc = NPCS[state.npc];
  const say = sayer(ctx.locale);
  const node = Object.hasOwn(npc.nodes, state.node) ? state.node : "root";
  const body = npc.nodes[node](ctx, say);
  return {
    npc: npc.id,
    node,
    heading: body.heading ?? say(npc.heading),
    name: body.name ?? say(npc.name),
    color: npc.color,
    portrait: npc.portrait,
    lines: body.lines,
    choices: body.choices,
  };
}
