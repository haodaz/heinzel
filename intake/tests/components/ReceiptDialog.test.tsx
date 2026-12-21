import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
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

beforeEach(() => {
  vi.spyOn(window.navigator, "language", "get").mockReturnValue("en-US");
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
    expect(field("当前状态")).toBe("需要你处理");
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

  it("closes when the browser closes the dialog (Escape)", () => {
    const onClose = renderReceipt();
    fireEvent(screen.getByRole("dialog"), new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
