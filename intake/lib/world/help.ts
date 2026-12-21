// The controls hint over the workshop shows only on the first visit (dismissible, remembered on this device);
// afterwards the ⓘ button beside the camera buttons opens the help card. Pure, tested.

import type { Locale } from "../i18n/locale";
import { fill } from "../office/bubbles";
import { VERBS } from "./verbs";

export const HINT_SEEN_KEY = "heinzel.worldHintSeen";

/** Whether the first-visit hint was already dismissed on this device (a stored "1"). */
export function hintSeen(stored: string | null): boolean {
  return stored === "1";
}

/** The values the help card's lines fill in: the same verbs the floating prompt shows. */
export function helpVerbs(locale: Locale): Record<string, string> {
  return {
    verb: VERBS.talk[locale],
    drop: VERBS.feedback[locale],
    view: VERBS.view[locale],
    report: VERBS.readReport[locale],
    past: VERBS.past[locale],
    checks: VERBS.checkLog[locale],
    knock: VERBS.knock[locale],
  };
}

/** One help line with its verbs filled in. */
export function helpLine(template: string, locale: Locale): string {
  return fill(template, helpVerbs(locale));
}
