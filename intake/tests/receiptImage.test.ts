import { describe, expect, it, vi } from "vitest";
import { dictionary } from "@/lib/i18n/dictionary";
import type { Locale } from "@/lib/i18n/locale";
import {
  MAX_TEXT_LINES,
  RECEIPT_SCALE,
  RECEIPT_WIDTH,
  buildReceiptContent,
  layoutReceipt,
  limitLines,
  paintReceipt,
  receiptFont,
  renderReceiptPng,
  wrapText,
  type DrawOp,
  type Measure,
} from "@/lib/receiptImage";
import type { IntakeRequest } from "@/lib/types";

/** Every character is 10 px wide, whatever the font. */
const measure: Measure = (text) => [...text].length * 10;

const request: IntakeRequest = {
  id: "r1",
  requestNumber: 7,
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: "2026-12-20T10:00:00Z",
  sender: "王小明",
  text: "修复登录按钮",
  language: "zh",
  status: "in_progress",
  attachments: [
    { id: "a1", fileName: "shot.png", kind: "image", mimeType: "image/png", sizeBytes: 2, storagePath: "p1" },
    { id: "a2", fileName: "data.csv", kind: "spreadsheet", mimeType: "text/csv", sizeBytes: 2, storagePath: "p2" },
  ],
};

function contentIn(locale: Locale, shown: IntakeRequest = request) {
  return buildReceiptContent(shown, (key) => dictionary[locale][key], locale);
}

function texts(ops: readonly DrawOp[]): string[] {
  return ops.flatMap((op) => (op.kind === "text" ? [op.text] : []));
}

describe("buildReceiptContent", () => {
  it("holds every part of the receipt in Chinese", () => {
    const content = contentIn("zh");
    expect(content.title).toBe("请求回执");
    expect(content.number).toBe("HZ-0007");
    expect(content.fields.map(({ label, value }) => [label, value])).toEqual([
      ["产品", "其他 / 不确定"],
      ["提交人", "王小明"],
      ["提交时间（北京时间）", expect.stringMatching(/2026年12月20日.*18:00/)],
      ["当前状态", "处理中"],
      ["请求内容", "修复登录按钮"],
      ["附件", "shot.png\ndata.csv"],
    ]);
    expect(content.fields[3].status).toBe("in_progress");
    expect(content.next).toBe("夜班今晚处理，产品主创明早查看");
    expect(content.site).toBe("www.aiyeban.com");
  });

  it("holds every part of the receipt in English, with no attachments", () => {
    const content = contentIn("en", { ...request, attachments: [], status: "done" });
    expect(content.title).toBe("Request receipt");
    expect(content.fields.map(({ label }) => label)).toEqual([
      "Product",
      "Sender",
      "Sent (China time, UTC+8)",
      "Status",
      "Request",
      "Attachments",
    ]);
    expect(content.fields[2].value).toMatch(/Dec 20, 2026.*6:00\sPM/);
    expect(content.fields[3].value).toBe("Done");
    expect(content.fields[5].value).toBe("None");
    expect(content.next).toBe("The night crew works on it tonight; the Product Creator reviews it in the morning");
  });
});

describe("the product on the receipt", () => {
  it("names the request's product, and hides the product note from the text", () => {
    const zh = contentIn("zh", { ...request, projectId: "notice" });
    expect(zh.fields[0]).toEqual({ label: "产品", value: "云溪家校通知" });
    const noted = contentIn("en", { ...request, text: "Fix it\n\n—— 产品 / Product: afterschool (picked)" });
    expect(noted.fields[0].value).toBe("Yunxi After-school Sign-up");
    expect(noted.fields.find((field) => field.label === "Request")?.value).toBe("Fix it");
  });
});

describe("wrapText", () => {
  const font = receiptFont(16);

  it("breaks Chinese anywhere", () => {
    expect(wrapText("一二三四五六七", 30, font, measure)).toEqual(["一二三", "四五六", "七"]);
  });

  it("breaks English between words", () => {
    expect(wrapText("fix the login button", 100, font, measure)).toEqual(["fix the", "login", "button"]);
  });

  it("keeps the text's own line breaks, including empty lines", () => {
    expect(wrapText("one\n\ntwo", 100, font, measure)).toEqual(["one", "", "two"]);
  });

  it("splits a word that is longer than a line", () => {
    expect(wrapText("abcdefgh ij", 30, font, measure)).toEqual(["abc", "def", "gh", "ij"]);
  });

  it("mixes Chinese and English", () => {
    expect(wrapText("导出 CSV 按钮", 60, font, measure)).toEqual(["导出 CSV", "按钮"]);
  });
});

describe("limitLines", () => {
  it("keeps short texts as they are", () => {
    expect(limitLines(["a", "b"], 2)).toEqual(["a", "b"]);
  });

  it("cuts long texts and marks the cut", () => {
    expect(limitLines(["a", "b", "c"], 2)).toEqual(["a", "b…"]);
  });
});

describe("layoutReceipt", () => {
  it("draws every part of the receipt", () => {
    const layout = layoutReceipt(contentIn("zh"), measure);
    const drawn = texts(layout.ops);
    expect(layout.width).toBe(RECEIPT_WIDTH);
    for (const part of [
      "Heinzel 夜班工坊",
      "请求回执",
      "请求编号",
      "HZ-0007",
      "提交人",
      "王小明",
      "提交时间（北京时间）",
      "处理中",
      "修复登录按钮",
      "shot.png",
      "data.csv",
      "接下来",
      "夜班今晚处理，产品主创明早查看",
      "www.aiyeban.com",
    ]) {
      expect(drawn, part).toContain(part);
    }
  });

  it("keeps everything inside the image", () => {
    const layout = layoutReceipt(contentIn("en"), measure);
    for (const op of layout.ops) {
      if (op.kind === "text" && op.align === "left") {
        expect(op.x + measure(op.text, op.font), op.text).toBeLessThanOrEqual(RECEIPT_WIDTH - 40);
      }
      if (op.kind !== "dash") {
        expect(op.y).toBeLessThanOrEqual(layout.height);
      }
    }
  });

  it("grows with the text and cuts very long texts", () => {
    const short = layoutReceipt(contentIn("en"), measure);
    const long = layoutReceipt(contentIn("en", { ...request, text: "line\n".repeat(200) }), measure);
    expect(long.height).toBeGreaterThan(short.height);
    expect(texts(long.ops).filter((line) => line.startsWith("line"))).toHaveLength(MAX_TEXT_LINES);
    expect(texts(long.ops)).toContain("line…");
  });

  it("draws the status as a badge in its colours", () => {
    const layout = layoutReceipt(contentIn("en", { ...request, status: "needs_you" }), measure);
    expect(layout.ops).toContainEqual(expect.objectContaining({ kind: "rect", fill: "#8f4a17", height: 30 }));
    expect(layout.ops).toContainEqual(expect.objectContaining({ kind: "text", text: "Waiting for Hao Dazhuang", color: "#ffffff" }));
  });
});

function fakeContext() {
  return {
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    scale: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: [...text].length * 10 })),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "start",
    textBaseline: "top",
  };
}

describe("paintReceipt", () => {
  it("replays every operation, scaled", () => {
    const ctx = fakeContext();
    const layout = layoutReceipt(contentIn("en"), measure);

    paintReceipt(ctx as unknown as CanvasRenderingContext2D, layout, 2);

    expect(ctx.scale).toHaveBeenCalledWith(2, 2);
    expect(ctx.fillText.mock.calls.map(([text]) => text)).toEqual(texts(layout.ops));
    expect(ctx.arcTo).toHaveBeenCalled();
    expect(ctx.setLineDash).toHaveBeenCalledWith([6, 5]);
    expect(ctx.stroke).toHaveBeenCalled();
  });
});

describe("renderReceiptPng", () => {
  it("draws on a canvas at twice the size and returns a PNG", () => {
    const ctx = fakeContext();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, "toDataURL")
      .mockImplementation(function (this: HTMLCanvasElement) {
        return `data:image/png;base64,${this.width}x${this.height}`;
      });

    const png = renderReceiptPng(contentIn("zh"));

    expect(toDataURL).toHaveBeenCalledWith("image/png");
    const height = layoutReceipt(contentIn("zh"), measure).height;
    expect(png).toBe(`data:image/png;base64,${RECEIPT_WIDTH * RECEIPT_SCALE}x${Math.ceil(height * RECEIPT_SCALE)}`);
    expect(ctx.fillText).toHaveBeenCalledWith("HZ-0007", expect.any(Number), expect.any(Number));
  });

  it("fails when the browser has no canvas", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(() => renderReceiptPng(contentIn("en"))).toThrow("canvas 2d is not available");
  });
});
