"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { readDeviceValue, subscribeToDeviceValues, writeDeviceValue } from "@/lib/deviceStorage";
import { LOOK_COLORS_KEY, readColors, type LookColors } from "@/lib/world/appearance";
import { isVisitorLook, type VisitorLook } from "@/lib/world/manifest";

export const VISITOR_LOOK_STORAGE_KEY = "heinzel.visitorLook";

function getClientLook(): VisitorLook | null {
  const value = readDeviceValue(VISITOR_LOOK_STORAGE_KEY);
  return isVisitorLook(value) ? value : null;
}

function getServerLook(): VisitorLook | null {
  return null;
}

function getColorsText(): string | null {
  return readDeviceValue(LOOK_COLORS_KEY);
}

function getServerColors(): string | null {
  return null;
}

/** The look the visitor walks around the workshop in, and its colours, remembered on this device. */
export function useVisitorLook() {
  const look = useSyncExternalStore(subscribeToDeviceValues, getClientLook, getServerLook);
  const colorsText = useSyncExternalStore(subscribeToDeviceValues, getColorsText, getServerColors);
  const colors: LookColors | null = useMemo(() => readColors(colorsText), [colorsText]);
  const saveLook = useCallback((next: VisitorLook | null) => writeDeviceValue(VISITOR_LOOK_STORAGE_KEY, next), []);
  const saveColors = useCallback(
    (next: LookColors | null) => writeDeviceValue(LOOK_COLORS_KEY, next ? JSON.stringify(next) : null),
    [],
  );
  return { look, colors, saveLook, saveColors };
}
