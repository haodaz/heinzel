// Requests the profile area sends for the visitor: asking 好大壮 to delete the account (a message for her), and
// feedback on Heinzel itself from the mail slot (a request about project 'heinzel'). Both go through the normal
// request API, so they appear on the board, in /mine and in the morning report like everything else.

import type { Locale } from "@/lib/i18n/locale";
import { submitRequest } from "@/lib/submitRequest";
import type { IntakeRequest } from "@/lib/types";

/** The text of a deletion request: who asks, in both languages so 好大壮 reads it either way. */
export function deletionText(user: { name: string; login: string }): string {
  return `申请删除账号 / Request account deletion\n登录名 / Login: ${user.login}\n称呼 / Name: ${user.name}`;
}

/** Leaves 好大壮 a message asking her to delete the account; true when it was saved. */
export async function requestAccountDeletion(user: { name: string; login: string }, locale: Locale): Promise<boolean> {
  try {
    await submitRequest({ sender: user.name, text: deletionText(user), language: locale, kind: "message", projectId: "heinzel", projectSource: "picked" });
    return true;
  } catch {
    return false;
  }
}

/** Feedback on Heinzel (this workshop): a request about project 'heinzel'. Resolves to the saved request. */
export function sendHeinzelFeedback(sender: string, text: string, locale: Locale): Promise<IntakeRequest | null> {
  return submitRequest({ sender, text, language: locale, kind: "request", projectId: "heinzel", projectSource: "picked" });
}
