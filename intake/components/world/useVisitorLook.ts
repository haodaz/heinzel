"use client";

import { useCallback, useSyncExternalStore } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { isVisitorLook, type VisitorLook } from "@/lib/world/manifest";

export const VISITOR_LOOK_STORAGE_KEY = "heinzel.visitorLook";

function getClientLook(): VisitorLook | null {
  const value = readDeviceValue(VISITOR_LOOK_STORAGE_KEY);
  return isVisitorLook(value) ? value : null;
}

function getServerLook(): VisitorLook | null {
  return null;
}

/** The look the visitor walks around the workshop in, remembered on this device. */
export function useVisitorLook() {
  const look = useSyncExternalStore(subscribeToDeviceValues, getClientLook, getServerLook);
  const saveLook = useCallback((next: VisitorLook | null) => writeDeviceValue(VISITOR_LOOK_STORAGE_KEY, next), []);
  return { look, saveLook };
}
