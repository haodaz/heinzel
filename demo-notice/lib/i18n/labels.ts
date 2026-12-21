import type { MessageKey, Translate } from "./dictionary";

/** Translates a set of labels for a client component, e.g. { send: "newSend" } → { send: "发送通知" }. */
export function pickLabels<Label extends string>(t: Translate, keys: Readonly<Record<Label, MessageKey>>): Record<Label, string> {
  const entries = Object.entries<MessageKey>(keys).map(([label, key]) => [label, t(key)]);
  return Object.fromEntries(entries) as Record<Label, string>;
}
