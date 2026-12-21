import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { ReceiptDialog } from "@/components/ReceiptDialog";
import type { IntakeRequest } from "@/lib/types";

const request: IntakeRequest = {
  id: "r1",
  requestNumber: 7,
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: "2026-12-20T10:00:00Z",
  sender: "Ada",
  text: "Fix the login button\nOn the sales page",
  language: "en",
  status: "new",
  attachments: [
    {
      id: "a1",
      fileName: "shot.png",
      kind: "image",
      mimeType: "image/png",
      sizeBytes: 2048,
      storagePath: "requests/r1/a1-shot.png",
    },
    {
      id: "a2",
      fileName: "data.csv",
      kind: "spreadsheet",
      mimeType: "text/csv",
      sizeBytes: 20,
      storagePath: "requests/r1/a2-data.csv",
    },
  ],
};

function renderReceipt(shown: IntakeRequest = request, onClose = vi.fn()) {
  render(
    <LanguageProvider>
      <LanguageSwitch />
      <ReceiptDialog request={shown} onClose={onClose} />
    </LanguageProvider>,
  );
  return onClose;
}

/** The text of the receipt field with the given label. */
function field(label: string): string {
  const term = screen.getByText(label, { selector: "dt" });
  return term.nextElementSibling?.textContent ?? "";
}

const PNG = "data:image/png;base64,AAAA";

/** jsdom has no canvas: hand out a context that draws nothing and a fixed PNG. */
function stubCanvas() {
  const ctx = new Proxy(
    { measureText: (text: string) => ({ width: text.length * 10 }) },
    { get: (target, prop) => Reflect.get(target, prop) ?? (() => undefined) },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(PNG);
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("ReceiptDialog", () => {
  it("shows the full receipt in English", () => {
    renderReceipt();

    const dialog = screen.getByRole("dialog", { name: "Request receipt" });
    expect(within(dialog).getByText("HZ-0007")).toBeTruthy();
    expect(within(dialog).getByText("Request number")).toBeTruthy();
    expect(field("Sender")).toBe("Ada");
    expect(field("Sent (China time, UTC+8)")).toMatch(/Dec 20, 2026.*6:00\sPM/);
    expect(dialog.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-20T10:00:00Z");
    expect(field("Status")).toBe("New");
    expect(field("Request")).toBe("Fix the login button\nOn the sales page");
    expect(within(dialog).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["shot.png", "data.csv"]);
    expect(within(dialog).getByText("What happens next")).toBeTruthy();
    expect(
      within(dialog).getByText("The night crew works on it tonight; the Product Creator reviews it in the morning"),
    ).toBeTruthy();
  });

  it("follows the current language", () => {
    renderReceipt({ ...request, status: "needs_you" });
    fireEvent.click(screen.getByRole("button", { name: "中文" }));

    const dialog = screen.getByRole("dialog", { name: "请求回执" });
    expect(within(dialog).getByText("请求编号")).toBeTruthy();
    expect(within(dialog).getByText("HZ-0007")).toBeTruthy();
    expect(field("提交人")).toBe("Ada");
    expect(field("提交时间（北京时间）")).toMatch(/2026年12月20日.*18:00/);
    expect(field("当前状态")).toBe("等好大壮决定");
    expect(field("请求内容")).toContain("Fix the login button");
    expect(field("附件")).toBe("shot.pngdata.csv");
    expect(within(dialog).getByText("接下来")).toBeTruthy();
    expect(within(dialog).getByText("夜班今晚处理，产品主创明早查看")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "关闭" })).toBeTruthy();
  });

  it("says when there are no attachments", () => {
    renderReceipt({ ...request, attachments: [] });
    expect(field("Attachments")).toBe("None");
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(field("附件")).toBe("无");
  });

  it("closes with the Close button", () => {
    const onClose = renderReceipt();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("saves the receipt as a PNG download in a normal browser", () => {
    stubCanvas();
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });
    renderReceipt();

    fireEvent.click(screen.getByRole("button", { name: "Save receipt" }));

    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe("heinzel-HZ-0007.png");
    expect(clicked[0].getAttribute("href")).toBe(PNG);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the image full size to long-press in WeChat, in Chinese", () => {
    stubCanvas();
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue(
      "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.47 NetType/WIFI Language/zh_CN",
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");
    renderReceipt();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));

    fireEvent.click(screen.getByRole("button", { name: "保存回执" }));

    expect(click).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "请求回执" });
    expect(within(dialog).getByRole("img", { name: "回执图片" }).getAttribute("src")).toBe(PNG);
    expect(within(dialog).getByText("长按图片保存")).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "返回回执" }));
    expect(within(dialog).queryByRole("img")).toBeNull();
    expect(within(dialog).getByText("HZ-0007")).toBeTruthy();
  });

  it("shows the long-press hint in English too", () => {
    stubCanvas();
    vi.spyOn(window.navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14) MicroMessenger/8.0.47");
    renderReceipt();

    fireEvent.click(screen.getByRole("button", { name: "Save receipt" }));

    expect(screen.getByRole("img", { name: "Receipt image" })).toBeTruthy();
    expect(screen.getByText("Long-press the image to save")).toBeTruthy();
  });

  it("says so when the image cannot be created", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    renderReceipt();

    fireEvent.click(screen.getByRole("button", { name: "Save receipt" }));

    expect(screen.getByRole("alert").textContent).toBe("Could not create the image. Please take a screenshot instead.");
    expect(screen.getByText("HZ-0007")).toBeTruthy();
  });

  it("closes when the browser closes the dialog (Escape)", () => {
    const onClose = renderReceipt();
    fireEvent(screen.getByRole("dialog"), new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
