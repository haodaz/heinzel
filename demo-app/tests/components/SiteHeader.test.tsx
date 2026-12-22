import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "@/components/SiteHeader";
import { translator } from "@/lib/i18n/dictionary";

vi.mock("@/app/actions", () => ({ setLocale: vi.fn() }));

// The current route, as the router would report it after a click on a tab.
let currentPath = "/";
vi.mock("next/navigation", () => ({ usePathname: () => currentPath }));

const ZH_TABS: Array<[string, string]> = [
  ["首页", "/"],
  ["驾驶舱", "/overview"],
  ["问数据", "/ask"],
  ["成绩查询", "/query"],
  ["成绩趋势", "/analysis/score-trend"],
  ["学校对比", "/analysis/school-comparison"],
  ["反馈主题", "/analysis/feedback-themes"],
];

describe("SiteHeader tab highlight", () => {
  // Stand in for the router: a click on a tab moves to its route, then the layout re-renders.
  let rerenderHeader: () => void;
  const navigate = (event: MouseEvent) => {
    const link = (event.target as Element).closest("a");
    if (!link) return;
    event.preventDefault();
    currentPath = link.getAttribute("href") ?? "/";
    rerenderHeader();
  };

  beforeEach(() => {
    document.addEventListener("click", navigate, true);
  });
  afterEach(() => {
    document.removeEventListener("click", navigate, true);
    currentPath = "/";
  });

  function renderAt(path: string) {
    currentPath = path;
    const view = render(<SiteHeader locale="zh" t={translator("zh")} />);
    rerenderHeader = () => view.rerender(<SiteHeader locale="zh" t={translator("zh")} />);
    return within(screen.getByRole("navigation", { name: "云溪学情雷达" }));
  }

  function activeTabs(nav: ReturnType<typeof within>) {
    return nav.getAllByRole("link").filter((link: HTMLElement) => link.getAttribute("aria-current") === "page");
  }

  it("moves the highlight from 问数据 to 成绩趋势", () => {
    const nav = renderAt("/ask");
    expect(nav.getByRole("link", { name: /问数据/ }).getAttribute("aria-current")).toBe("page");
    expect(nav.getByRole("link", { name: /问数据/ }).className).toContain("nav-active");

    fireEvent.click(nav.getByRole("link", { name: "成绩趋势" }));

    const trend = nav.getByRole("link", { name: "成绩趋势" });
    expect(trend.getAttribute("aria-current")).toBe("page");
    expect(trend.className).toContain("nav-active");
    const ask = nav.getByRole("link", { name: /问数据/ });
    expect(ask.getAttribute("aria-current")).toBeNull();
    expect(ask.className).not.toContain("nav-active");
    expect(activeTabs(nav)).toEqual([trend]);
  });

  it("highlights only the clicked tab, for every tab in both directions", () => {
    const nav = renderAt("/ask");
    const order = [...ZH_TABS, ...[...ZH_TABS].reverse()];
    for (const [label, href] of order) {
      const name = label === "问数据" ? /问数据/ : label;
      fireEvent.click(nav.getByRole("link", { name }));
      const tab = nav.getByRole("link", { name });
      expect(tab.getAttribute("href")).toBe(href);
      expect(activeTabs(nav)).toEqual([tab]);
      expect(nav.getAllByRole("link").filter((link) => link.className.includes("nav-active"))).toEqual([tab]);
    }
  });

  it("keeps the tab highlighted on its sub-pages, and not 首页", () => {
    const nav = renderAt("/analysis/score-trend/details");
    expect(activeTabs(nav)).toEqual([nav.getByRole("link", { name: "成绩趋势" })]);
  });
});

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
