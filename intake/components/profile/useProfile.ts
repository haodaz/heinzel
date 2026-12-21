"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { loadNotifications, type NotificationList } from "@/lib/notifications";
import { PROFILE_STORAGE_KEY, filterNotifications, readStoredProfile, sanitizeProfile, type Profile, type ProfilePrefs } from "@/lib/profile";

function getProfileText(): string | null {
  return readDeviceValue(PROFILE_STORAGE_KEY);
}

function getServerProfileText(): string | null {
  return null;
}

/** The profile mirrored on this device (what the notification filter and a guest's page read). */
export function useStoredProfile(): Profile {
  const text = useSyncExternalStore(subscribeToDeviceValues, getProfileText, getServerProfileText);
  return useMemo(() => readStoredProfile(text), [text]);
}

export type SaveState = "idle" | "saving" | "saved" | "device" | "failed";

/**
 * The visitor's profile: read from the account (/api/profile, migration 0009) when there is one and it is stored
 * there, otherwise from the device; every change is written to the device at once and to the account shortly after
 * (auto-save, 600 ms after the last keystroke).
 */
export function useProfile(signedIn: boolean) {
  const stored = useStoredProfile();
  const [member, setMember] = useState<number | null>(null);
  const [state, setState] = useState<SaveState>("idle");
  const pending = useRef<Partial<{ about: string; prefs: ProfilePrefs }>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    fetch("/api/profile", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || !active) return;
        const body = (await response.json()) as { profile?: unknown; member?: unknown };
        if (!active) return;
        if (typeof body.member === "number") setMember(body.member);
        // the account is the source of truth once it stores the profile: mirror it on the device
        if (body.profile) writeDeviceValue(PROFILE_STORAGE_KEY, JSON.stringify(sanitizeProfile(body.profile)));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [signedIn]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const flush = useCallback(async () => {
    const changes = pending.current;
    pending.current = {};
    if (!signedIn || Object.keys(changes).length === 0) {
      setState("device");
      return;
    }
    setState("saving");
    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const body = (await response.json().catch(() => ({}))) as { stored?: string };
      if (!response.ok) setState("failed");
      else setState(body.stored === "account" ? "saved" : "device");
    } catch {
      setState("failed");
    }
  }, [signedIn]);

  const update = useCallback(
    (change: Partial<Profile>) => {
      const next = sanitizeProfile({ ...stored, ...change, prefs: { ...stored.prefs, ...change.prefs } });
      writeDeviceValue(PROFILE_STORAGE_KEY, JSON.stringify(next));
      if (change.about !== undefined) pending.current.about = next.about;
      if (change.prefs !== undefined) pending.current.prefs = next.prefs;
      if (timer.current) clearTimeout(timer.current);
      setState("saving");
      timer.current = setTimeout(() => void flush(), 600);
    },
    [stored, flush],
  );

  return { profile: stored, member, state, update };
}

/** The notifications, without the kinds the visitor switched off on the profile page (unread counted again). */
export async function loadWantedNotifications(): Promise<NotificationList> {
  const list = await loadNotifications();
  const prefs = readStoredProfile(readDeviceValue(PROFILE_STORAGE_KEY)).prefs;
  const notifications = filterNotifications(list.notifications, prefs);
  return { notifications, unread: notifications.filter((n) => n.readAt === null).length };
}
