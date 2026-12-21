"use client";

import { useSyncExternalStore } from "react";
import { CREATOR_AWAKE_HOURS, CREATOR_AWAKE_UNTIL, creatorAwakeAt } from "@/lib/world/awake";

/** Re-checked every half minute so the header and the workshop follow her hours while the page is open. */
const CHECK_MS = 30_000;

function subscribe(listener: () => void): () => void {
  const timer = window.setInterval(listener, CHECK_MS);
  return () => window.clearInterval(timer);
}

function getClientAwake(): boolean {
  return creatorAwakeAt(new Date(), CREATOR_AWAKE_HOURS, CREATOR_AWAKE_UNTIL);
}

/** On the server the time zone of the visitor is unknown; the page then shows her asleep until it hydrates. */
function getServerAwake(): boolean {
  return false;
}

/**
 * Whether the Product Creator is awake now: NEXT_PUBLIC_CREATOR_AWAKE (default 08:00–20:00 New York time), or later
 * while her manual NEXT_PUBLIC_CREATOR_AWAKE_UNTIL has not run out. The header and the workshop both follow it.
 */
export function useCreatorAwake(): boolean {
  return useSyncExternalStore(subscribe, getClientAwake, getServerAwake);
}
