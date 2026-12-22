import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "@/components/SiteHeader";
import { translator } from "@/lib/i18n/dictionary";

vi.mock("@/app/actions", () => ({ setLocale: vi.fn() }));

const css = readFileSync(path.resolve(process.cwd(), "app/globals.css"), "utf8");

/** Parses "rgb(1, 2, 3)" or "#rrggbb" into [r, g, b]. */
function toRgb(color: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (hex?.[1]) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const parts = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(color);
  if (!parts) throw new Error(`Unparsed colour: ${color}`);
  return [Number(parts[1]), Number(parts[2]), Number(parts[3])];
}

function luminance([r, g, b]: [number, number, number]): number {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("SiteHeader top-left text contrast", () => {
  let style: HTMLStyleElement;

  beforeEach(() => {
    style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
  });

  afterEach(() => {
    style.remove();
  });

  it("shows the brand subtitle in light blue, readable on the black header", () => {
    render(<SiteHeader locale="zh" t={translator("zh")} />);
    const eyebrow = screen.getByTestId("brand-eyebrow");
    expect(eyebrow.textContent).toBe("学情数据挖掘 · 云溪区");

    const color = getComputedStyle(eyebrow).color;
    expect(toRgb(color)).toEqual(toRgb("#60a5fa"));

    const night = /--night:\s*(#[0-9a-f]{6})/i.exec(css)?.[1];
    expect(night).toBe("#050a18");
    expect(contrast(color, night ?? "")).toBeGreaterThanOrEqual(4.5);
  });
});
