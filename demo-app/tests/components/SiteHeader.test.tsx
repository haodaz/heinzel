import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SiteHeader } from "@/components/SiteHeader";
import { translator } from "@/lib/i18n/dictionary";

vi.mock("@/app/actions", () => ({ setLocale: vi.fn() }));

describe("SiteHeader", () => {
  it("shows the app in English with English pressed", () => {
    render(<SiteHeader locale="en" t={translator("en")} />);
    expect(screen.getByRole("link", { name: "Yunxi Learning Radar" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "Ask the data" }).getAttribute("href")).toBe("/ask");
    expect(screen.getByRole("link", { name: "Cockpit" }).getAttribute("href")).toBe("/overview");
    expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "中文" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("shows the app in Chinese with 中文 pressed", () => {
    render(<SiteHeader locale="zh" t={translator("zh")} />);
    expect(screen.getByRole("link", { name: "云溪学情雷达" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "问数据" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "首页" })).toBeTruthy();
    expect(screen.getByRole("form", { name: "语言" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "中文" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("has a feedback button to the intake app in both languages", () => {
    render(<SiteHeader locale="en" t={translator("en")} />);
    expect(screen.getByRole("link", { name: "Send feedback" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
    cleanup();

    render(<SiteHeader locale="zh" t={translator("zh")} />);
    expect(screen.getByRole("link", { name: "提需求" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
  });

  it("sends the chosen language with each button", () => {
    render(<SiteHeader locale="en" t={translator("en")} />);
    const button = screen.getByRole("button", { name: "中文" });
    expect(button.getAttribute("name")).toBe("locale");
    expect(button.getAttribute("value")).toBe("zh");
  });
});
