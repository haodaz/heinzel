// The gate page's memory on this device: whether someone has come in here before (then "已有账号 · 登录" is the
// first tab; on a new device or in a private window it is "第一次来 · 注册").

import { SENDER_NAME_STORAGE_KEY } from "./senderName";

export const SIGNED_IN_KEY = "heinzel.signedInBefore";

/** Keys any earlier visit leaves behind (the gate's own mark, the sender's name, the picked look). */
const VISIT_KEYS = [SIGNED_IN_KEY, SENDER_NAME_STORAGE_KEY, "heinzel.visitorLook"] as const;

export type GateTab = "signup" | "signin";

/** The tab the gate opens on, from what this device remembers. */
export function defaultGateTab(read: (key: string) => string | null): GateTab {
  return VISIT_KEYS.some((key) => read(key) !== null) ? "signin" : "signup";
}
