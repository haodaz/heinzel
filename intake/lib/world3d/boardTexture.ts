// Draws the project board (看板墙) on a canvas used as the board's texture in the room: the title and the product
// row on top, the columns with their counts, and a small pinned card per request in its product's colour. The
// layout comes from lib/world/board.ts (tested); this file only paints it. Client only.
import * as THREE from "three";
import { projectById } from "../projects";
import { BOARD_COLUMNS, TEXTURE_SIZE, boardColumns, projectCounts, textureLayout } from "../world/board";
import type { IntakeRequest } from "../types";

const FONT = `-apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** Paints the board for these requests onto the canvas. */
export function paintBoard(canvas: HTMLCanvasElement, requests: readonly IntakeRequest[]): void {
  const c = canvas.getContext("2d");
  if (!c) return;
  const { w, h } = TEXTURE_SIZE;
  const columns = boardColumns(requests);
  const layout = textureLayout(columns, projectCounts(requests));

  // cork-coloured felt
  c.fillStyle = "#6b4a2e";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#7a5636";
  for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2);

  c.textBaseline = "middle";
  c.fillStyle = "#fff3d6";
  c.font = `bold 44px ${FONT}`;
  c.fillText("看板墙 · Board", layout.title.x, layout.title.y + layout.title.h / 2);

  for (const chip of layout.projects) {
    const project = projectById(chip.id);
    roundRect(c, chip.x, chip.y, chip.w, chip.h, 10);
    c.fillStyle = "#2a1d12";
    c.fill();
    c.fillStyle = project.color;
    c.fillRect(chip.x, chip.y + 8, 8, chip.h - 16);
    c.fillStyle = "#fff3d6";
    c.font = `bold 26px ${FONT}`;
    c.fillText(project.short.zh, chip.x + 20, chip.y + chip.h / 2);
    c.textAlign = "right";
    c.fillStyle = project.color;
    c.font = `bold 30px ${FONT}`;
    c.fillText(String(chip.count), chip.x + chip.w - 14, chip.y + chip.h / 2);
    c.textAlign = "left";
  }

  layout.columns.forEach((column, i) => {
    const label = BOARD_COLUMNS[i].label;
    roundRect(c, column.x, column.y, column.w, column.h, 10);
    c.fillStyle = column.id === "messages" ? "rgba(242, 155, 184, 0.16)" : "rgba(20, 14, 8, 0.35)";
    c.fill();
    const head = column.header;
    roundRect(c, head.x, head.y, head.w, head.h, 10);
    c.fillStyle = column.id === "needs_you" ? "#e8642c" : "#2a1d12";
    c.fill();
    c.fillStyle = "#fff3d6";
    c.font = `bold 28px ${FONT}`;
    c.fillText(label.zh, head.x + 12, head.y + 24);
    c.fillStyle = "#d9c4a0";
    c.font = `18px ${FONT}`;
    c.fillText(label.en, head.x + 12, head.y + 54);
    c.textAlign = "right";
    c.fillStyle = "#fff3d6";
    c.font = `bold 34px ${FONT}`;
    c.fillText(String(column.count), head.x + head.w - 12, head.y + head.h / 2);
    c.textAlign = "left";

    for (const card of column.cards) {
      roundRect(c, card.x, card.y, card.w, card.h, 4);
      c.fillStyle = "#faf2df";
      c.fill();
      c.fillStyle = card.card.color;
      c.fillRect(card.x, card.y, 10, card.h);
      c.fillStyle = "#c0392b"; // the pin
      c.beginPath();
      c.arc(card.x + card.w - 12, card.y + 9, 5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#2a1d12";
      c.font = `bold 20px ${FONT}`;
      c.fillText(card.card.label, card.x + 18, card.y + card.h / 2 + 1);
    }
    if (column.overflow > 0) {
      const last = column.cards.at(-1);
      const y = (last ? last.y + last.h : head.y + head.h) + 22;
      c.fillStyle = "#fff3d6";
      c.font = `bold 22px ${FONT}`;
      c.fillText(`+${column.overflow}`, column.x + 14, y);
    }
  });
}

/** A canvas texture for the board, crisp at a distance; repaint with `update`. */
export function createBoardTexture(): { texture: THREE.CanvasTexture; update: (requests: readonly IntakeRequest[]) => void } {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE.w;
  canvas.height = TEXTURE_SIZE.h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const update = (requests: readonly IntakeRequest[]) => {
    paintBoard(canvas, requests);
    texture.needsUpdate = true;
  };
  update([]);
  return { texture, update };
}
