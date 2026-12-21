"use client";

// Small values kept on this device (localStorage): the draft being written, the child's class, confirmed notices.
// Components read them with useStoredValue, which re-renders on changes here or in another tab.

import { useCallback, useSyncExternalStore } from "react";

const CHANGE_EVENT = "notice-storage";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // private mode or full storage: the value only lives until the page closes
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}

/** The stored string for a key (null when nothing is saved, and on the server). */
export function useStoredValue(key: string): [string | null, (value: string | null) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const save = useCallback((next: string | null) => writeStored(key, next), [key]);
  return [value, save];
}

/** Parses a stored JSON list of strings; anything else is an empty list. */
export function parseIdList(value: string | null): string[] {
  if (value === null) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}
