"use client";

import { fill } from "@/lib/office/bubbles";
import type { ElfRole } from "@/lib/office/stations";
import { creature } from "@/lib/world/creatures";
import { doingLine, type TalkTarget } from "@/lib/world/dialogue";
import { featureForSpot } from "@/lib/world/features";
import { portraitFor, type PortraitRole } from "@/lib/world/manifest";
import { ROLE_JOBS, type RoleId } from "@/lib/world/roles";
import { NPCS, talkFor, type TalkContext } from "@/lib/world/talk";
import { verbFor } from "@/lib/world/verbs";

const ELF_ROLE: Record<ElfRole, RoleId> = {
  triage: "reception",
  fixer: "fixer",
  checker: "checker",
  analyst: "analyst",
  reporter: "reporter",
};

const DESK_ROLE: Partial<Record<string, ElfRole>> = {
  TRIAGE: "triage",
  FIXER: "fixer",
  CHECKER: "checker",
  ANALYST: "analyst",
  REPORTER: "reporter",
};

export interface HoverState {
  target: TalkTarget;
  x: number;
  y: number;
}

interface Person {
  portrait: PortraitRole;
  name: string;
  job: string;
  doing: string;
}

/** Who the pointer rests on, if it is a person (an elf, or the Product Creator at her desk or in bed). */
export function personFor(target: TalkTarget, context: TalkContext): Person | null {
  const { locale, t } = context;
  // an elf's desk stands for its elf
  const role = target.kind === "crew" ? target.role : target.kind === "spot" ? DESK_ROLE[target.id] : undefined;
  if (role) {
    const npc = NPCS[talkFor({ kind: "crew", role }).npc];
    return {
      portrait: role,
      name: npc.name[locale],
      job: ROLE_JOBS[ELF_ROLE[role]][locale],
      doing: fill(t("npcDoing"), { what: doingLine(role, context, t) }),
    };
  }
  if (target.kind === "spot" && (target.id === "CREATOR_DESK" || target.id === "CREATOR_BED")) {
    return {
      portrait: "creator",
      name: NPCS.creator.name[locale],
      job: ROLE_JOBS.creator[locale],
      doing: fill(t("npcDoing"), { what: t(context.creatorAwake ? "creatorDoingAwake" : "creatorDoingAsleep") }),
    };
  }
  return null;
}

/**
 * What shows while the pointer rests on something in the room: a card for a person (portrait, name, job line,
 * "正在做：…"), the hint of a feature, or the name of a creature or a closed door with its verb.
 */
export function HoverCard({ hover, context }: Readonly<{ hover: HoverState; context: TalkContext }>) {
  const { target } = hover;
  const { locale } = context;
  const style = { left: hover.x, top: hover.y };
  const person = personFor(target, context);
  if (person) {
    return (
      <div className="npc-card" role="tooltip" style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a cut-out PNG from the art manifest, shown as is */}
        <img className="npc-card-portrait" src={portraitFor(person.portrait, context.creatorAwake)} alt="" />
        <div>
          <p className="npc-card-name">{person.name}</p>
          <p className="npc-card-job">{person.job}</p>
          <p className="npc-card-doing">{person.doing}</p>
        </div>
      </div>
    );
  }
  let text: string | null = null;
  if (target.kind === "creature") {
    text = `${creature(target.id).name[locale]} · ${verbFor(target, { creatorAwake: context.creatorAwake })[locale]}`;
  } else if (target.kind === "spot") {
    const feature = featureForSpot(target.id);
    if (feature) text = feature.hint[locale];
    else if (target.id === "PRESS_DOOR" || target.id === "ARCHIVE_DOOR") {
      const verb = verbFor(target, { creatorAwake: context.creatorAwake })[locale];
      text = locale === "zh" ? `即将开放 · ${verb}` : `Coming soon · ${verb}`;
    }
  }
  if (text === null) return null;
  return (
    <p className="feature-hint" role="tooltip" style={style}>
      {text}
    </p>
  );
}
