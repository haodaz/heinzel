// What an elf says when tapped: who it is and what it is doing, in the current language.

import type { MessageKey } from "../i18n/dictionary";
import { formatRequestNumber } from "../receipt";
import type { IntakeRequest } from "../types";
import type { ElfRole } from "./stations";

type Translate = (key: MessageKey) => string;

const ELF_MESSAGES: Record<ElfRole, { name: MessageKey; work: MessageKey; idle: MessageKey }> = {
  triage: { name: "elfTriageName", work: "elfTriageWork", idle: "elfTriageIdle" },
  fixer: { name: "elfFixerName", work: "elfFixerWork", idle: "elfFixerIdle" },
  checker: { name: "elfCheckerName", work: "elfCheckerWork", idle: "elfCheckerIdle" },
  analyst: { name: "elfAnalystName", work: "elfAnalystWork", idle: "elfAnalystIdle" },
  reporter: { name: "elfReporterName", work: "elfReporterWork", idle: "elfReporterIdle" },
};

/** Fills {placeholders} in a dictionary string. */
export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replaceAll(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : match,
  );
}

export function elfName(role: ElfRole, t: Translate): string {
  return t(ELF_MESSAGES[role].name);
}

/**
 * The bubble of one elf. `cards` are the requests at its station, top of the stack first:
 * the elf works on the first one and says how many more are waiting.
 */
export function elfBubble(role: ElfRole, cards: readonly IntakeRequest[], t: Translate): string {
  const messages = ELF_MESSAGES[role];
  let line: string;
  if (cards.length === 0) {
    line = t(messages.idle);
  } else {
    line = fill(t(messages.work), { number: formatRequestNumber(cards[0].requestNumber) });
    if (cards.length > 1) {
      line = fill(t("officeMore"), { line, count: cards.length - 1 });
    }
  }
  return fill(t("officeSays"), { name: t(messages.name), line });
}
