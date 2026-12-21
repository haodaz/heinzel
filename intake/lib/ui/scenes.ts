// Illustrated card backgrounds: crops of the painted workshop (art-workshop.jpg, 1200 × 670) and the crew line-up
// (art-cast.png), as CSS background position and zoom. Each card shows its own corner of the room under a dark
// gradient, with a centred icon and label (Merry Shipmas style).

import type { PixelIconName } from "./pixelIcons";

export interface Scene {
  image: string;
  /** background-position, in percent of the free space (0 % left/top … 100 % right/bottom). */
  x: number;
  y: number;
  /** How many times the card's width the image is drawn. */
  zoom: number;
}

const WORKSHOP = "/world/art-workshop.jpg";
const CAST = "/world/art-cast.png";

export const SCENES = {
  workshop: { image: WORKSHOP, x: 50, y: 45, zoom: 1.05 },
  reception: { image: WORKSHOP, x: 8, y: 60, zoom: 3 },
  board: { image: WORKSHOP, x: 45, y: 22, zoom: 3.2 },
  workbench: { image: WORKSHOP, x: 47, y: 52, zoom: 2.6 },
  inspection: { image: WORKSHOP, x: 66, y: 72, zoom: 3 },
  report: { image: WORKSHOP, x: 75, y: 46, zoom: 3 },
  moon: { image: WORKSHOP, x: 77, y: 25, zoom: 3.4 },
  bedroom: { image: WORKSHOP, x: 95, y: 40, zoom: 3.4 },
  dragon: { image: WORKSHOP, x: 31, y: 30, zoom: 3.6 },
  lounge: { image: WORKSHOP, x: 92, y: 66, zoom: 3.4 },
  mushrooms: { image: WORKSHOP, x: 20, y: 76, zoom: 3.6 },
  cast: { image: CAST, x: 50, y: 20, zoom: 1.1 },
  triage: { image: CAST, x: 4, y: 18, zoom: 4 },
  fixer: { image: CAST, x: 30, y: 15, zoom: 4 },
  checker: { image: CAST, x: 51, y: 16, zoom: 4 },
  analyst: { image: CAST, x: 72, y: 15, zoom: 4 },
  reporter: { image: CAST, x: 96, y: 16, zoom: 4 },
} as const satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;

/** The CSS for a scene as a card background. */
export function sceneStyle(name: SceneName): { backgroundImage: string; backgroundPosition: string; backgroundSize: string } {
  const scene: Scene = SCENES[name];
  return {
    backgroundImage: `url(${scene.image})`,
    backgroundPosition: `${scene.x}% ${scene.y}%`,
    backgroundSize: `${Math.round(scene.zoom * 100)}% auto`,
  };
}

/** The icon each place in the workshop uses everywhere (zone plaques, panel headers, page headers). */
export const ZONE_ICONS = {
  report: "quill",
  checks: "magnifier",
  fixer: "gear",
  reception: "envelope",
  analysis: "chart",
  pantry: "teapot",
  bedroom: "bed",
  board: "board",
  meeting: "chat",
  lounge: "heart",
  creator: "star",
} as const satisfies Record<string, PixelIconName>;
