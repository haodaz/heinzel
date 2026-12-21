// What the floating prompt says over the thing the visitor is next to: a verb that fits it, plus the key hint.
// People and creatures are talked to, things you read are viewed, things you operate have their own action. The ⓘ
// help card lists the same verbs. Pure, tested in both languages.

import type { TalkTarget } from "./dialogue";
import { featureForSpot } from "./features";

export interface Verb {
  zh: string;
  en: string;
}

export const VERBS = {
  talk: { zh: "交谈", en: "Talk" },
  view: { zh: "查看", en: "View" },
  drop: { zh: "投递", en: "Drop a request" },
  ring: { zh: "摇铃找好大壮", en: "Ring for Hao Dazhuang" },
  readReport: { zh: "看晨报", en: "Read the report" },
  checkLog: { zh: "看检查记录", en: "See the check log" },
  place: { zh: "摆放", en: "Place" },
  knock: { zh: "敲门", en: "Knock" },
} as const satisfies Record<string, Verb>;

export type VerbId = keyof typeof VERBS;

export interface VerbContext {
  creatorAwake: boolean;
  /** The owner's place mode (?edit=1): everything is furniture to place. */
  editMode?: boolean;
}

/** The verb for a target in the room. */
export function verbIdFor(target: TalkTarget, context: VerbContext): VerbId {
  if (context.editMode) return "place";
  if (target.kind !== "spot") return "talk";
  const feature = featureForSpot(target.id);
  if (feature) return feature.verb;
  switch (target.id) {
    case "PRESS_DOOR":
    case "ARCHIVE_DOOR":
      return "knock";
    case "CREATOR_DESK":
      // she does not chat at her desk: awake she works heads-down, asleep the desk is empty
      return "view";
    case "CREATOR_BED":
      return context.creatorAwake ? "view" : "talk";
    default:
      return "talk";
  }
}

export function verbFor(target: TalkTarget, context: VerbContext): Verb {
  return VERBS[verbIdFor(target, context)];
}
