// The requester's notifications (written by the night crew into `notifications`, migration 0006), read by the
// profile menu (unread count) and /mine. Browser side; a failure reads as "nothing yet".

import type { Locale } from "./i18n/locale";

export const NOTIFICATION_KINDS = ["question", "fixing", "preview", "released", "needs_owner", "failed", "answered", "reverted"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface Notification {
  id: string;
  requestId: string;
  kind: NotificationKind;
  title: Record<Locale, string>;
  body: Record<Locale, string>;
  link: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationList {
  notifications: Notification[];
  unread: number;
}

const EMPTY: NotificationList = { notifications: [], unread: 0 };

function isNotification(value: unknown): value is Notification {
  const n = value as Partial<Notification> | null;
  return (
    typeof n?.id === "string" &&
    typeof n.requestId === "string" &&
    (NOTIFICATION_KINDS as readonly string[]).includes(String(n.kind)) &&
    typeof n.title?.zh === "string" &&
    typeof n.title.en === "string" &&
    typeof n.createdAt === "string"
  );
}

export function parseNotifications(body: unknown): NotificationList {
  const list = (body as { notifications?: unknown } | null)?.notifications;
  if (!Array.isArray(list)) return EMPTY;
  const notifications = list.filter(isNotification).map((n) => ({
    ...n,
    body: n.body ?? { zh: "", en: "" },
    link: typeof n.link === "string" && n.link.startsWith("https://") ? n.link : null,
    readAt: n.readAt ?? null,
  }));
  return { notifications, unread: notifications.filter((n) => n.readAt === null).length };
}

export async function loadNotifications(): Promise<NotificationList> {
  try {
    const response = await fetch("/api/notifications", { cache: "no-store" });
    return response.ok ? parseNotifications(await response.json()) : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Marks the given notifications (or all of them) read. */
export async function markNotificationsRead(ids: readonly string[] | "all"): Promise<boolean> {
  try {
    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids === "all" ? { all: true } : { ids }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
