"use client";

import { useSyncExternalStore } from "react";
import { CREATOR_AWAKE_HOURS, isCreatorAwake } from "@/lib/world/awake";

/** Re-checked every half minute so the header and the workshop follow her hours while the page is open. */
const CHECK_MS = 30_000;

function subscribe(listener: () => void): () => void {
  const timer = window.setInterval(listener, CHECK_MS);
  return () => window.clearInterval(timer);
}

function getClientAwake(): boolean {
  return isCreatorAwake(new Date(), CREATOR_AWAKE_HOURS);
}

/** On the server the time zone of the visitor is unknown; the page then shows her asleep until it hydrates. */
function getServerAwake(): boolean {
  return false;
}

/** Whether the Product Creator is awake now (NEXT_PUBLIC_CREATOR_AWAKE, default 08:00–23:00 New York time). */
export function useCreatorAwake(): boolean {
  return useSyncExternalStore(subscribe, getClientAwake, getServerAwake);
}
