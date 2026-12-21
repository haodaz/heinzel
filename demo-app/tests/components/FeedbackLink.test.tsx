import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FeedbackLink } from "@/components/FeedbackLink";
import { SiteFooter } from "@/components/SiteFooter";
import { translator } from "@/lib/i18n/dictionary";

// jsdom cannot navigate; stop the click after React has handled it.
function stayOnPage(event: Event) {
  event.preventDefault();
}

beforeEach(() => {
  document.addEventListener("click", stayOnPage);
  window.history.replaceState(null, "", "/query?school=3&subject=math");
});

afterEach(() => {
  document.removeEventListener("click", stayOnPage);
  window.history.replaceState(null, "", "/");
});

describe("FeedbackLink", () => {
  it("opens the intake inbox in the same tab", () => {
    render(<FeedbackLink>Send feedback</FeedbackLink>);
    const link = screen.getByRole("link", { name: "Send feedback" });
    expect(link.getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
    expect(link.getAttribute("target")).toBeNull();
  });

  it("adds the current page, filters included, when used", () => {
    render(<FeedbackLink>Send feedback</FeedbackLink>);
    const link = screen.getByRole("link", { name: "Send feedback" });

    fireEvent.click(link);

    const target = new URL(link.getAttribute("href") ?? "");
    expect(`${target.origin}${target.pathname}`).toBe("https://www.aiyeban.com/inbox");
    expect(target.searchParams.get("from")).toBe(`${window.location.origin}/query?school=3&subject=math`);
  });

  it("also adds the page when opened from the context menu", () => {
    render(<FeedbackLink>Send feedback</FeedbackLink>);
    const link = screen.getByRole("link", { name: "Send feedback" });

    fireEvent.contextMenu(link);

    expect(new URL(link.getAttribute("href") ?? "").searchParams.get("from")).toBe(window.location.href);
  });
});

describe("SiteFooter", () => {
  it("invites feedback in English", () => {
    render(<SiteFooter t={translator("en")} />);
    const footer = screen.getByRole("contentinfo");
    expect(footer.textContent).toContain("Found a problem or want a new analysis? Send feedback");
    expect(screen.getByRole("link", { name: "Send feedback" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
  });

  it("invites feedback in Chinese", () => {
    render(<SiteFooter t={translator("zh")} />);
    expect(screen.getByRole("contentinfo").textContent).toContain("发现问题或想看新的分析？");
    expect(screen.getByRole("link", { name: "去提需求" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
  });
});
