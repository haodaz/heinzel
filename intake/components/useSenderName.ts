"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { SENDER_NAME_STORAGE_KEY, normalizeSenderName } from "@/lib/senderName";

function getClientName(): string | null {
  return normalizeSenderName(readDeviceValue(SENDER_NAME_STORAGE_KEY));
}

function getServerName(): string | null {
  return null;
}

/** The sender's name, remembered on this device. */
export function useSenderName() {
  const name = useSyncExternalStore(subscribeToDeviceValues, getClientName, getServerName);

  /** Saves a valid name and returns it, or returns null and saves nothing. */
  const saveName = useCallback((input: string): string | null => {
    const normalized = normalizeSenderName(input);
    if (normalized !== null) {
      writeDeviceValue(SENDER_NAME_STORAGE_KEY, normalized);
    }
    return normalized;
  }, []);

  return { name, saveName };
}
