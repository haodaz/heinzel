// The visitor's profile page: "about you" (what they work on, max 120 characters), which notifications they want,
// the language for receipts and notices, and achievements computed from what they have done. The fields live on
// the account (users.about, users.prefs, migration 0009, feature-detected) and are mirrored on the device, so guests
// and accounts before the migration keep them too. Pure parts here, tested.

import type { Locale } from "./i18n/locale";
import { NOTIFICATION_KINDS, type Notification, type NotificationKind } from "./notifications";
import { isMessage, projectOf } from "./requestProject";
import type { IntakeRequest } from "./types";
import { classifyRequest } from "./world/triage";

export const ABOUT_MAX = 120;
export const PROFILE_STORAGE_KEY = "heinzel.profile";

/** The notification groups a visitor can switch off (each covers one or more notification kinds). */
export const NOTIFY_GROUPS = ["questions", "progress", "released", "decisions", "problems"] as const;
export type NotifyGroup = (typeof NOTIFY_GROUPS)[number];

export const NOTIFY_GROUP_KINDS: Readonly<Record<NotifyGroup, readonly NotificationKind[]>> = {
  questions: ["question", "answered"],
  progress: ["fixing", "preview"],
  released: ["released"],
  decisions: ["needs_owner"],
  problems: ["failed", "reverted"],
};

export interface ProfilePrefs {
  notify: Record<NotifyGroup, boolean>;
  /** The language receipts and notices are written in. */
  locale: Locale;
}

export interface Profile {
  about: string;
  prefs: ProfilePrefs;
}

export const DEFAULT_PREFS: ProfilePrefs = {
  notify: { questions: true, progress: true, released: true, decisions: true, problems: true },
  locale: "zh",
};

export const EMPTY_PROFILE: Profile = { about: "", prefs: DEFAULT_PREFS };

/** "About you", cleaned: trimmed, inner runs of spaces kept as typed, at most ABOUT_MAX characters. */
export function cleanAbout(value: unknown): string {
  if (typeof value !== "string") return "";
  return [...value.trim()].slice(0, ABOUT_MAX).join("");
}

/** Preferences from stored JSON, every missing or odd value back to its default. */
export function sanitizePrefs(value: unknown): ProfilePrefs {
  const raw = (typeof value === "object" && value !== null ? value : {}) as { notify?: unknown; locale?: unknown };
  const notifyRaw = (typeof raw.notify === "object" && raw.notify !== null ? raw.notify : {}) as Record<string, unknown>;
  const notify = Object.fromEntries(
    NOTIFY_GROUPS.map((group) => [group, typeof notifyRaw[group] === "boolean" ? notifyRaw[group] : DEFAULT_PREFS.notify[group]]),
  ) as Record<NotifyGroup, boolean>;
  return { notify, locale: raw.locale === "en" ? "en" : "zh" };
}

export function sanitizeProfile(value: unknown): Profile {
  const raw = (typeof value === "object" && value !== null ? value : {}) as { about?: unknown; prefs?: unknown };
  return { about: cleanAbout(raw.about), prefs: sanitizePrefs(raw.prefs) };
}

/** The profile kept on the device (JSON), or the empty one. */
export function readStoredProfile(text: string | null): Profile {
  if (!text) return EMPTY_PROFILE;
  try {
    return sanitizeProfile(JSON.parse(text));
  } catch {
    return EMPTY_PROFILE;
  }
}

/** Whether a notification kind is switched on. */
export function wantsNotification(prefs: ProfilePrefs, kind: NotificationKind): boolean {
  const group = NOTIFY_GROUPS.find((g) => NOTIFY_GROUP_KINDS[g].includes(kind));
  return group === undefined ? true : prefs.notify[group];
}

/** Only the notifications the visitor wants to see. */
export function filterNotifications<T extends Pick<Notification, "kind" | "readAt">>(list: readonly T[], prefs: ProfilePrefs): T[] {
  return list.filter((n) => wantsNotification(prefs, n.kind));
}

/** Every notification kind is in exactly one group (checked by a test). */
export const ALL_KINDS_GROUPED = NOTIFICATION_KINDS.every((kind) => NOTIFY_GROUPS.some((g) => NOTIFY_GROUP_KINDS[g].includes(kind)));

export const ACHIEVEMENT_IDS = ["first_request", "five_requests", "first_release", "taste_reference", "two_products", "night_owl"] as const;
export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

export interface Achievement {
  id: AchievementId;
  earned: boolean;
  /** How far along (for "3 / 5"), when it counts something. */
  progress?: { have: number; need: number };
}

const URL_PATTERN = /https?:\/\/\S+/;

/** Whether a request gives a reference: a link, or an image attached. */
function hasReference(request: IntakeRequest): boolean {
  return URL_PATTERN.test(request.text) || request.attachments.some((file) => file.kind === "image");
}

/** The hour (0–23) a request was sent in the given time zone. */
function hourOf(iso: string, timeZone: string): number {
  const text = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(new Date(iso));
  return Number(text) % 24;
}

/**
 * The simple badges earned from the visitor's own requests: first request, five requests, a fix released, a reference
 * given for a taste request, requests about two products, a request sent at night (22:00–06:00).
 */
export function achievementsFor(mine: readonly IntakeRequest[], timeZone = "Asia/Shanghai"): Achievement[] {
  const requests = mine.filter((request) => !isMessage(request));
  const released = requests.some((r) => r.status === "done" || r.crewRelease?.state === "released");
  const taste = requests.some((r) => classifyRequest(r.text) === "taste" && hasReference(r));
  const products = new Set(requests.map((r) => projectOf(r)).filter((id) => id !== null && id !== "other"));
  const night = requests.some((r) => {
    const hour = hourOf(r.createdAt, timeZone);
    return hour >= 22 || hour < 6;
  });
  return [
    { id: "first_request", earned: requests.length >= 1 },
    { id: "five_requests", earned: requests.length >= 5, progress: { have: Math.min(requests.length, 5), need: 5 } },
    { id: "first_release", earned: released },
    { id: "taste_reference", earned: taste },
    { id: "two_products", earned: products.size >= 2, progress: { have: Math.min(products.size, 2), need: 2 } },
    { id: "night_owl", earned: night },
  ];
}

/** The member number shown on the profile ("Heinzel 第 0001 位访客"), four digits. */
export function memberLabel(n: number | null): string | null {
  return n === null || !Number.isFinite(n) || n < 1 ? null : String(Math.floor(n)).padStart(4, "0");
}
