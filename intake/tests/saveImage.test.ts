import { describe, expect, it, vi } from "vitest";
import { downloadDataUrl, isWeChatBrowser } from "@/lib/saveImage";

describe("isWeChatBrowser", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.47(0x18002f2c) NetType/WIFI Language/zh_CN",
      true,
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; V2309A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0 Mobile Safari/537.36 XWEB/1160065 MMWEBSDK/20231202 MicroMessenger/8.0.47.2560(0x28002F30) WeChat/arm64 Weixin",
      true,
    ],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1", false],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36", false],
  ])("recognises %s", (userAgent, expected) => {
    expect(isWeChatBrowser(userAgent)).toBe(expected);
  });
});

describe("downloadDataUrl", () => {
  it("clicks a temporary download link", () => {
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });

    downloadDataUrl("data:image/png;base64,AAAA", "heinzel-HZ-0007.png");

    expect(clicked).toHaveLength(1);
    expect(clicked[0].getAttribute("href")).toBe("data:image/png;base64,AAAA");
    expect(clicked[0].download).toBe("heinzel-HZ-0007.png");
    expect(document.querySelector("a[download]")).toBeNull();
  });
});
