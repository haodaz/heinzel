"use client";

// Small values kept on this device (localStorage). Components read them with useStoredValue, which re-renders on
// changes here or in another tab.

import { useCallback, useSyncExternalStore } from "react";

const CHANGE_EVENT = "afterschool-storage";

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
