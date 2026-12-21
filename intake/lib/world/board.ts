// The project board (看板墙) on the hall's back wall: which column each request is in, and where its pinned card
// goes on the board's canvas texture. Pure, so the mapping and the layout are tested; lib/world3d/boardTexture.ts
// draws it, components/world/BoardPanel.tsx shows the same columns full size.

import { PRODUCTS, projectById, type ProjectId } from "../projects";
import { formatRequestNumber } from "../receipt";
import { isMessage, projectOf } from "../requestProject";
import type { IntakeRequest, RequestStatus } from "../types";

export const BOARD_COLUMN_IDS = ["new", "triage", "fixing", "checking", "needs_you", "done", "messages"] as const;
export type BoardColumnId = (typeof BOARD_COLUMN_IDS)[number];

export interface BoardColumn {
  id: BoardColumnId;
  label: { zh: string; en: string };
}

export const BOARD_COLUMNS: readonly BoardColumn[] = [
  { id: "new", label: { zh: "新信", en: "New" } },
  { id: "triage", label: { zh: "分诊中", en: "Triage" } },
  { id: "fixing", label: { zh: "修理中", en: "Fixing" } },
  { id: "checking", label: { zh: "检查中", en: "Checking" } },
  { id: "needs_you", label: { zh: "等好大壮", en: "Her decision" } },
  { id: "done", label: { zh: "完成", en: "Done" } },
  { id: "messages", label: { zh: "留言", en: "Messages" } },
];

/**
 * THE mapping from request status to board column (one table; TypeScript insists every status is in it).
 * Messages for the Product Creator are not in it: they always sit in their own lane.
 */
export const STATUS_COLUMNS: Readonly<Record<RequestStatus, Exclude<BoardColumnId, "messages">>> = {
  new: "new",
  triaged: "triage",
  fixing: "fixing",
  in_progress: "fixing",
  checking: "checking",
  needs_you: "needs_you",
  done: "done",
};

/** The products shown in the board's header row (the open ones, everything but "other"). */
export const BOARD_PROJECTS: readonly ProjectId[] = PRODUCTS.map((project) => project.id);

/** The column a request is pinned in; a status this build does not know yet counts as new. */
export function columnFor(request: Pick<IntakeRequest, "status" | "kind" | "text">): BoardColumnId {
  if (isMessage(request)) return "messages";
  return Object.hasOwn(STATUS_COLUMNS, request.status) ? STATUS_COLUMNS[request.status] : "new";
}

export interface BoardCard {
  request: IntakeRequest;
  label: string;
  color: string;
  project: ProjectId | null;
}

export interface BoardColumnCards {
  column: BoardColumn;
  cards: BoardCard[];
}

/** Every column with its cards, oldest first; with `project`, only that product's cards. */
export function boardColumns(requests: readonly IntakeRequest[], project: ProjectId | null = null): BoardColumnCards[] {
  const byColumn = new Map<BoardColumnId, BoardCard[]>(BOARD_COLUMN_IDS.map((id) => [id, []]));
  const sorted = [...requests].sort((a, b) => a.requestNumber - b.requestNumber);
  for (const request of sorted) {
    const own = projectOf(request);
    if (project !== null && own !== project) continue;
    byColumn.get(columnFor(request))?.push({
      request,
      label: formatRequestNumber(request.requestNumber),
      color: projectById(own ?? "other").color,
      project: own,
    });
  }
  return BOARD_COLUMNS.map((column) => ({ column, cards: byColumn.get(column.id) ?? [] }));
}

/** How many requests each product has on the board (for the header row). */
export function projectCounts(requests: readonly IntakeRequest[]): Record<ProjectId, number> {
  const counts = Object.fromEntries(PRODUCTS.map((p) => [p.id, 0]).concat([["other", 0]])) as Record<ProjectId, number>;
  for (const request of requests) counts[projectOf(request) ?? "other"]++;
  return counts;
}

// ---------- the canvas texture's layout ----------

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TextureColumn extends Rect {
  id: BoardColumnId;
  header: Rect;
  count: number;
  cards: (Rect & { card: BoardCard })[];
  /** Cards that did not fit: drawn as "+N" at the column's foot. */
  overflow: number;
}

export interface TextureLayout {
  title: Rect;
  projects: (Rect & { id: ProjectId; count: number })[];
  columns: TextureColumn[];
}

export const TEXTURE_SIZE = { w: 1536, h: 832 } as const;
const PAD = 24;
const TITLE_H = 72;
const HEADER_H = 76;
const CARD_H = 34;
const CARD_GAP = 8;
const GAP = 10;

/** Where everything goes on the board's canvas: the title and project row on top, the columns below. */
export function textureLayout(
  columns: readonly BoardColumnCards[],
  counts: Readonly<Record<ProjectId, number>>,
  size: { w: number; h: number } = TEXTURE_SIZE,
): TextureLayout {
  const title = { x: PAD, y: PAD, w: size.w * 0.34, h: TITLE_H - PAD / 2 };
  const chipsX = title.x + title.w + GAP;
  const chipW = (size.w - PAD - chipsX - GAP * (BOARD_PROJECTS.length - 1)) / BOARD_PROJECTS.length;
  const projects = BOARD_PROJECTS.map((id, i) => ({
    id,
    count: counts[id] ?? 0,
    x: chipsX + i * (chipW + GAP),
    y: PAD,
    w: chipW,
    h: TITLE_H - PAD / 2,
  }));
  const top = PAD + TITLE_H;
  const count = Math.max(1, columns.length);
  const colW = (size.w - 2 * PAD - GAP * (count - 1)) / count;
  const colH = size.h - top - PAD;
  const cardSpace = colH - HEADER_H - CARD_GAP;
  const slots = Math.max(0, Math.floor((cardSpace + CARD_GAP) / (CARD_H + CARD_GAP)));
  return {
    title,
    projects,
    columns: columns.map(({ column, cards }, i) => {
      const x = PAD + i * (colW + GAP);
      const fits = cards.length <= slots ? cards.length : Math.max(0, slots - 1); // keep a row for "+N"
      return {
        id: column.id,
        x,
        y: top,
        w: colW,
        h: colH,
        header: { x, y: top, w: colW, h: HEADER_H },
        count: cards.length,
        cards: cards.slice(0, fits).map((card, row) => ({
          card,
          x: x + 8,
          y: top + HEADER_H + CARD_GAP + row * (CARD_H + CARD_GAP),
          w: colW - 16,
          h: CARD_H,
        })),
        overflow: cards.length - fits,
      };
    }),
  };
}
