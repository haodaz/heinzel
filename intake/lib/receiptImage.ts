// Draws the receipt as a PNG with the browser's own Canvas 2D API: no library, nothing loaded from outside.
// Layout is a pure function (testable); painting only replays the computed operations onto a canvas.

import type { MessageKey } from "./i18n/dictionary";
import type { Locale } from "./i18n/locale";
import { projectById } from "./projects";
import { formatReceiptTime, formatRequestNumber } from "./receipt";
import { projectOf, textWithoutProjectNote } from "./requestProject";
import { STATUS_COLORS, STATUS_MESSAGES } from "./status";
import type { IntakeRequest, RequestStatus } from "./types";

export const RECEIPT_SITE = "www.aiyeban.com";

export interface ReceiptField {
  label: string;
  value: string;
  /** Set on the status field, which is drawn as a coloured badge. */
  status?: RequestStatus;
}

export interface ReceiptContent {
  appName: string;
  title: string;
  numberLabel: string;
  number: string;
  fields: ReceiptField[];
  nextTitle: string;
  next: string;
  site: string;
}

/** The product's full name for the receipt ("其他 / 不确定" for older requests without one). */
export function projectNameOf(request: Pick<IntakeRequest, "projectId" | "text">, locale: Locale): string {
  return projectById(projectOf(request) ?? "other").name[locale];
}

/** Everything the receipt says, in the given language; the card on screen and the image show the same. */
export function buildReceiptContent(
  request: IntakeRequest,
  t: (key: MessageKey) => string,
  locale: Locale,
): ReceiptContent {
  const attachmentNames = request.attachments.map((attachment) => attachment.fileName);
  return {
    appName: t("appName"),
    title: t("receiptTitle"),
    numberLabel: t("receiptNumber"),
    number: formatRequestNumber(request.requestNumber),
    fields: [
      { label: t("receiptProject"), value: projectNameOf(request, locale) },
      { label: t("receiptSender"), value: request.sender },
      { label: t("receiptTime"), value: formatReceiptTime(request.createdAt, locale) },
      { label: t("receiptStatus"), value: t(STATUS_MESSAGES[request.status]), status: request.status },
      { label: t("receiptText"), value: textWithoutProjectNote(request.text) },
      {
        label: t("receiptAttachments"),
        value: attachmentNames.length > 0 ? attachmentNames.join("\n") : t("receiptNoAttachments"),
      },
    ],
    nextTitle: t("receiptNextTitle"),
    next: t("receiptNext"),
    site: RECEIPT_SITE,
  };
}

/** Width of a text in a CSS font. */
export type Measure = (text: string, font: string) => number;

const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

export function receiptFont(size: number, weight = 400): string {
  return `${weight} ${size}px ${FONT_STACK}`;
}

// CJK characters may break anywhere; other text breaks between words.
const CJK = String.raw`\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u303F`;
const TOKEN = new RegExp(String.raw`[${CJK}]|[^\s${CJK}]+\s*|\s+`, "g");

/** Splits one over-long word into pieces that each fit. */
function splitLongToken(token: string, maxWidth: number, width: (text: string) => number): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const char of token) {
    if (piece !== "" && width(piece + char) > maxWidth) {
      pieces.push(piece);
      piece = char;
    } else {
      piece += char;
    }
  }
  pieces.push(piece);
  return pieces;
}

function wrapParagraph(paragraph: string, maxWidth: number, width: (text: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  const tokens = (paragraph.match(TOKEN) ?? []).flatMap((token) =>
    width(token.trimEnd()) > maxWidth ? splitLongToken(token, maxWidth, width) : [token],
  );
  for (const token of tokens) {
    if (line !== "" && width((line + token).trimEnd()) > maxWidth) {
      lines.push(line.trimEnd());
      line = token.trimStart();
    } else {
      line += token;
    }
  }
  lines.push(line.trimEnd());
  return lines;
}

/** Wraps text (keeping its own line breaks) into lines no wider than maxWidth. */
export function wrapText(text: string, maxWidth: number, font: string, measure: Measure): string[] {
  const width = (part: string) => measure(part, font);
  return text.split(/\r?\n/).flatMap((paragraph) => wrapParagraph(paragraph, maxWidth, width));
}

/** Keeps at most maxLines lines, ending the last kept line with "…" when something was cut. */
export function limitLines(lines: readonly string[], maxLines: number): string[] {
  if (lines.length <= maxLines) {
    return [...lines];
  }
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
  return kept;
}

export type DrawOp =
  | { kind: "rect"; x: number; y: number; width: number; height: number; radius: number; fill?: string; stroke?: string }
  | { kind: "text"; text: string; x: number; y: number; font: string; color: string; align: "left" | "center" }
  | { kind: "dash"; x1: number; x2: number; y: number; color: string };

export interface ReceiptLayout {
  width: number;
  height: number;
  ops: DrawOp[];
}

export const RECEIPT_WIDTH = 600;
/** Long request texts are cut in the image (the card on screen shows everything). */
export const MAX_TEXT_LINES = 30;

const PADDING = 40;
const INNER = RECEIPT_WIDTH - PADDING * 2;
const COLORS = {
  ink: "#3a2a1c",
  faint: "#7c6650",
  line: "#edd8b0",
  tint: "#fdf8ee",
  amber: "#9c5b22",
  deep: "#6b3a14",
  white: "#fffdf8",
};
const LABEL_FONT = receiptFont(14);
const VALUE_FONT = receiptFont(17);
const VALUE_LINE = 27;
const BADGE_FONT = receiptFont(15, 600);

function text(value: string, x: number, y: number, font: string, color: string, align: "left" | "center" = "left"): DrawOp {
  return { kind: "text", text: value, x, y, font, color, align };
}

function layoutHeader(ops: DrawOp[], content: ReceiptContent, top: number): number {
  ops.push(
    { kind: "rect", x: PADDING, y: top, width: 44, height: 44, radius: 12, fill: COLORS.amber },
    text("H", PADDING + 22, top + 30, receiptFont(22, 700), COLORS.white, "center"),
    text(content.appName, PADDING + 58, top + 16, LABEL_FONT, COLORS.faint),
    text(content.title, PADDING + 58, top + 41, receiptFont(20, 700), COLORS.ink),
  );
  const lineY = top + 44 + 18;
  ops.push({ kind: "dash", x1: PADDING, x2: PADDING + INNER, y: lineY, color: COLORS.line });
  return lineY + 22;
}

function layoutNumber(ops: DrawOp[], content: ReceiptContent, top: number): number {
  const center = RECEIPT_WIDTH / 2;
  ops.push(
    { kind: "rect", x: PADDING, y: top, width: INNER, height: 96, radius: 12, fill: COLORS.tint },
    text(content.numberLabel, center, top + 30, LABEL_FONT, COLORS.faint, "center"),
    text(content.number, center, top + 76, receiptFont(38, 700), COLORS.deep, "center"),
  );
  return top + 96 + 24;
}

function layoutField(ops: DrawOp[], field: ReceiptField, top: number, measure: Measure): number {
  ops.push(text(field.label, PADDING, top + 14, LABEL_FONT, COLORS.faint));
  const valueTop = top + 24;
  if (field.status) {
    const colors = STATUS_COLORS[field.status];
    const badgeWidth = measure(field.value, BADGE_FONT) + 28;
    ops.push(
      { kind: "rect", x: PADDING, y: valueTop, width: badgeWidth, height: 30, radius: 15, fill: colors.background },
      text(field.value, PADDING + 14, valueTop + 21, BADGE_FONT, colors.color),
    );
    return valueTop + 30 + 18;
  }
  const lines = limitLines(wrapText(field.value, INNER, VALUE_FONT, measure), MAX_TEXT_LINES);
  lines.forEach((line, index) => ops.push(text(line, PADDING, valueTop + 20 + index * VALUE_LINE, VALUE_FONT, COLORS.ink)));
  return valueTop + lines.length * VALUE_LINE + 18;
}

function layoutNext(ops: DrawOp[], content: ReceiptContent, top: number, measure: Measure): number {
  const font = receiptFont(16);
  const lines = wrapText(content.next, INNER - 36, font, measure);
  const height = 16 + 20 + lines.length * 26 + 14;
  ops.push(
    { kind: "rect", x: PADDING, y: top, width: INNER, height, radius: 10, fill: COLORS.tint },
    { kind: "rect", x: PADDING, y: top, width: 4, height, radius: 2, fill: COLORS.amber },
    text(content.nextTitle, PADDING + 20, top + 30, LABEL_FONT, COLORS.faint),
  );
  lines.forEach((line, index) => ops.push(text(line, PADDING + 20, top + 58 + index * 26, font, COLORS.ink)));
  return top + height + 22;
}

/** Positions every box and line of the receipt image, in CSS pixels. */
export function layoutReceipt(content: ReceiptContent, measure: Measure): ReceiptLayout {
  const ops: DrawOp[] = [];
  let y = layoutHeader(ops, content, PADDING);
  y = layoutNumber(ops, content, y);
  for (const field of content.fields) {
    y = layoutField(ops, field, y, measure);
  }
  y = layoutNext(ops, content, y, measure);
  ops.push(text(content.site, RECEIPT_WIDTH / 2, y + 12, receiptFont(13), COLORS.faint, "center"));
  const height = y + 12 + PADDING;
  const frame: DrawOp[] = [
    { kind: "rect", x: 0, y: 0, width: RECEIPT_WIDTH, height, radius: 0, fill: COLORS.white },
    { kind: "rect", x: 12, y: 12, width: RECEIPT_WIDTH - 24, height: height - 24, radius: 16, stroke: COLORS.line },
  ];
  return { width: RECEIPT_WIDTH, height, ops: [...frame, ...ops] };
}

type Context2D = Pick<
  CanvasRenderingContext2D,
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "arcTo"
  | "closePath"
  | "fill"
  | "stroke"
  | "fillText"
  | "setLineDash"
  | "scale"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "font"
  | "textAlign"
  | "textBaseline"
>;

/** A rounded rectangle path drawn with arcTo, which older in-app browsers support (roundRect is newer). */
function roundedRect(ctx: Context2D, op: Extract<DrawOp, { kind: "rect" }>) {
  const radius = Math.min(op.radius, op.width / 2, op.height / 2);
  const right = op.x + op.width;
  const bottom = op.y + op.height;
  ctx.beginPath();
  ctx.moveTo(op.x + radius, op.y);
  ctx.arcTo(right, op.y, right, bottom, radius);
  ctx.arcTo(right, bottom, op.x, bottom, radius);
  ctx.arcTo(op.x, bottom, op.x, op.y, radius);
  ctx.arcTo(op.x, op.y, right, op.y, radius);
  ctx.closePath();
}

function paintOp(ctx: Context2D, op: DrawOp) {
  if (op.kind === "rect") {
    roundedRect(ctx, op);
    if (op.fill) {
      ctx.fillStyle = op.fill;
      ctx.fill();
    }
    if (op.stroke) {
      ctx.strokeStyle = op.stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  } else if (op.kind === "text") {
    ctx.font = op.font;
    ctx.fillStyle = op.color;
    ctx.textAlign = op.align;
    ctx.fillText(op.text, op.x, op.y);
  } else {
    ctx.beginPath();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = op.color;
    ctx.lineWidth = 1.5;
    ctx.moveTo(op.x1, op.y);
    ctx.lineTo(op.x2, op.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** Replays the layout onto a canvas context, scaled for sharp text on phone screens. */
export function paintReceipt(ctx: Context2D, layout: ReceiptLayout, scale: number): void {
  ctx.scale(scale, scale);
  ctx.textBaseline = "alphabetic";
  for (const op of layout.ops) {
    paintOp(ctx, op);
  }
}

/** Image scale: 2× is sharp on phones and keeps the file small enough for chat apps. */
export const RECEIPT_SCALE = 2;

/** Draws the receipt and returns it as a PNG data URL. Throws if the browser has no canvas. */
export function renderReceiptPng(content: ReceiptContent): string {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("canvas 2d is not available");
  }
  const measure: Measure = (part, font) => {
    ctx.font = font;
    return ctx.measureText(part).width;
  };
  const layout = layoutReceipt(content, measure);
  canvas.width = Math.ceil(layout.width * RECEIPT_SCALE);
  canvas.height = Math.ceil(layout.height * RECEIPT_SCALE);
  // Resizing resets the context, so painting starts from a clean state.
  paintReceipt(ctx, layout, RECEIPT_SCALE);
  return canvas.toDataURL("image/png");
}
