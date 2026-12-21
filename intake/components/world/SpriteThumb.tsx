"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { parseSheet, sheetBase, type CharacterId, type SheetFrame } from "@/lib/world/manifest";

interface Loaded {
  base: string;
  frame: SheetFrame;
  width: number;
  height: number;
}

async function loadFirstFrame(base: string): Promise<Loaded | null> {
  try {
    const response = await fetch(`${base}.json`);
    if (!response.ok) {
      return null;
    }
    const sheet = parseSheet(await response.json());
    if (!sheet) {
      return null;
    }
    const [from] = sheet.tags.get("Idle_F") ?? [0, 0];
    return { base, frame: sheet.frames[from], width: sheet.width, height: sheet.height };
  } catch {
    return null;
  }
}

interface SpriteThumbProps {
  id: CharacterId;
  /** Width in CSS pixels. */
  width: number;
  /** "figure": the whole frame; "portrait": head and shoulders, for the dialogue box. */
  crop?: "figure" | "portrait";
  className?: string;
}

/** The first front-facing frame of a character's sheet, cut out with CSS (pixel art kept crisp). */
export function SpriteThumb({ id, width, crop = "figure", className }: Readonly<SpriteThumbProps>) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const result = await loadFirstFrame(sheetBase(id));
      if (active) {
        setLoaded(result);
      }
    })().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [id]);

  if (!loaded) {
    return <span className={`sprite-thumb ${className ?? ""}`} style={{ width, height: width }} aria-hidden="true" />;
  }
  const { frame } = loaded;
  // the portrait keeps the middle half of the frame's width and its top 55 %
  const region =
    crop === "portrait"
      ? { x: frame.x + frame.w * 0.25, y: frame.y, w: frame.w * 0.5, h: frame.h * 0.55 }
      : { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
  const scale = width / region.w;
  const style: CSSProperties = {
    width,
    height: Math.round(region.h * scale),
    backgroundImage: `url(${loaded.base}.png)`,
    backgroundPosition: `${-region.x * scale}px ${-region.y * scale}px`,
    backgroundSize: `${loaded.width * scale}px ${loaded.height * scale}px`,
  };
  return <span className={`sprite-thumb ${className ?? ""}`} style={style} aria-hidden="true" />;
}
