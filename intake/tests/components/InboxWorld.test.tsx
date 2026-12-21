import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { VISITOR_LOOK_STORAGE_KEY } from "@/components/world/useVisitorLook";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest, RequestStatus } from "@/lib/types";

// This browser "has WebGL"; the three.js engine is replaced by a stand-in that does nothing.
vi.mock("@/lib/world3d/support", () => ({
  webglAvailable: () => true,
  isTouchDevice: () => false,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/world3d/engine", () => ({
  Workshop: class {
    setCreatorAwake() {}
    setPreview() {}
    async start() {}
    setRequests() {}
    setPaused() {}
    setStick() {}
    zoomBy() {}
    recentre() {}
    setEditMode() {}
    setEditSelection() {}
    setRoomLayout() {}
    talk() {}
    dispose() {}
  },
}));
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function request(requestNumber: number, status: RequestStatus, sender = "Ada"): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender,
    text: `request ${requestNumber}`,
    language: "en",
    status,
    attachments: [],
  };
}

function serve(requests: IntakeRequest[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url === "/api/requests" ? Response.json({ requests }) : new Response("{}", { status: 404 }),
    ),
  );
}

async function renderInbox() {
  render(
    <LanguageProvider>
      <InboxView />
    </LanguageProvider>,
  );
  await act(async () => undefined);
}

function views() {
  return within(screen.getByRole("navigation", { name: "Views" }));
}

function side() {
  return within(screen.getByRole("complementary", { name: "Requests and form" }));
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  window.localStorage.setItem(VISITOR_LOOK_STORAGE_KEY, "visitor_2");
  serve([]);
});

describe("InboxView: world view and the docked panel", () => {
  it("opens on the world with the request list in the panel beside it", async () => {
    serve([request(3, "done")]);
    await renderInbox();

    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("region", { name: "The night workshop, walkable" })).toBeTruthy();
    expect(side().getByRole("tab", { name: "Requests" }).getAttribute("aria-selected")).toBe("true");
    const panel = side().getByRole("tabpanel", { name: "Requests" });
    expect(await within(panel).findByText("request 3")).toBeTruthy();
    expect(side().queryByRole("tabpanel", { name: "Send" })).toBeNull();
  });

  it("switches the panel tabs by click and by arrow key, keeping the form mounted", async () => {
    await renderInbox();
    fireEvent.click(side().getByRole("tab", { name: "Send" }));
    const form = side().getByRole("tabpanel", { name: "Send" });
    fireEvent.change(within(form).getByLabelText("What should the night crew do?"), { target: { value: "draft" } });

    fireEvent.keyDown(side().getByRole("tab", { name: "Send" }), { key: "ArrowRight" });
    expect(side().getByRole("tab", { name: "Requests" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(side().getByRole("tab", { name: "Send" }));
    expect(side().getByLabelText("What should the night crew do?")).toHaveProperty("value", "draft");
  });

  it("folds the panel to an icon rail and opens it again", async () => {
    await renderInbox();
    fireEvent.click(side().getByRole("button", { name: "Collapse the panel" }));
    const aside = screen.getByRole("complementary", { name: "Requests and form" });
    expect(aside.classList.contains("is-collapsed")).toBe(true);
    fireEvent.click(within(aside).getByRole("button", { name: "Send" }));
    expect(aside.classList.contains("is-collapsed")).toBe(false);
    expect(side().getByRole("tab", { name: "Send" }).getAttribute("aria-selected")).toBe("true");
  });

  it("shows the live banner and its button opens the form", async () => {
    serve([request(2, "new"), request(1, "in_progress")]);
    await renderInbox();
    const banner = await screen.findByText("1 new in the in-tray · drop yours through the mail slot");
    fireEvent.click(within(banner.closest(".world-banner") as HTMLElement).getByRole("button", { name: "Drop a request" }));
    expect(side().getByRole("tab", { name: "Send" }).getAttribute("aria-selected")).toBe("true");
  });

  it("opens the list and the form from the chips over the world", async () => {
    await renderInbox();
    fireEvent.click(screen.getByRole("button", { name: "Open the request list and form without walking" }));
    expect(side().getByRole("tab", { name: "Requests" }).getAttribute("aria-selected")).toBe("true");
    const tools = screen.getByRole("button", { name: "Change look" }).parentElement as HTMLElement;
    fireEvent.click(within(tools).getByRole("button", { name: "Send" }));
    expect(side().getByRole("tab", { name: "Send" }).getAttribute("aria-selected")).toBe("true");
  });

  it("changes the sender's name from the chip in the top bar", async () => {
    await renderInbox();
    fireEvent.click(screen.getByRole("button", { name: "Sending as Ada. Change name" }));
    const dialog = screen.getByRole("dialog", { name: "Who is sending?" });
    const input = within(dialog).getByLabelText("Your name");
    expect(input).toHaveProperty("value", "Ada");
    fireEvent.change(input, { target: { value: "Grace" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(screen.getByRole("button", { name: "Sending as Grace. Change name" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Who is sending?" })).toBeNull();
  });

  it("keeps the form reachable in the panel while the look is being picked", async () => {
    window.localStorage.removeItem(VISITOR_LOOK_STORAGE_KEY);
    await renderInbox();
    expect(screen.getByRole("group", { name: "Pick your look" })).toBeTruthy();
    fireEvent.click(side().getByRole("tab", { name: "Send" }));
    expect(side().getByLabelText("What should the night crew do?")).toBeTruthy();
  });
});

describe("InboxView: place mode", () => {
  it("shows the place panel only with ?edit=1, and gives the layout JSON when the clipboard is refused", async () => {
    await renderInbox();
    expect(screen.queryByRole("complementary", { name: "Place mode" })).toBeNull();
    cleanup();

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
    });
    render(
      <LanguageProvider>
        <InboxView editMode />
      </LanguageProvider>,
    );
    await act(async () => undefined);
    const panel = within(screen.getByRole("complementary", { name: "Place mode" }));
    expect(panel.getByRole("option", { name: "Reception desk" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(panel.getByRole("button", { name: "Copy layout JSON" }));
    });
    const json = panel.getByRole("textbox", { name: "Copy layout JSON" }) as HTMLTextAreaElement;
    expect(JSON.parse(json.value).items.length).toBeGreaterThan(60);
  });
});

describe("InboxView: dashboard view", () => {
  it("switches to the dashboard and back, with the world as a live preview", async () => {
    await renderInbox();
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));

    expect(views().getByRole("button", { name: "Dashboard" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("heading", { name: "Hand the work to the night crew" })).toBeTruthy();
    expect(screen.queryByRole("complementary", { name: "Requests and form" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Camera" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Enter the workshop" }));
    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("group", { name: "Camera" })).toBeTruthy();
  });

  it("opens on the dashboard from ?view=dashboard and writes the view into the address", async () => {
    render(
      <LanguageProvider>
        <InboxView initialView="dashboard" />
      </LanguageProvider>,
    );
    await act(async () => undefined);
    expect(views().getByRole("button", { name: "Dashboard" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(views().getByRole("button", { name: "World" }));
    expect(window.location.search).toBe("");
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));
    expect(window.location.search).toBe("?view=dashboard");
    fireEvent.click(views().getByRole("button", { name: "World" }));
  });

  it("goes back to the dashboard from the chip over the world", async () => {
    await renderInbox();
    fireEvent.click(screen.getByText("Dashboard", { selector: ".world-back" }));
    expect(screen.getByRole("heading", { name: "Hand the work to the night crew" })).toBeTruthy();
  });

  it("opens the form in the world from the hero's call to action", async () => {
    await renderInbox();
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));
    fireEvent.click(screen.getByRole("button", { name: "Drop a request" }));
    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
    expect(side().getByRole("tab", { name: "Send" }).getAttribute("aria-selected")).toBe("true");
  });

  it("lists only this sender's requests under My requests, and the crew's work", async () => {
    serve([request(1, "new", "Ada"), request(2, "in_progress", "Grace"), request(3, "done", "ada")]);
    await renderInbox();
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));

    const mine = within(await screen.findByRole("region", { name: "My requests" }));
    expect(mine.getByText("request 3")).toBeTruthy();
    expect(mine.getByText("request 1")).toBeTruthy();
    expect(mine.queryByText("request 2")).toBeNull();
    fireEvent.click(mine.getAllByRole("button", { name: "View receipt" })[0]);
    expect(within(screen.getByRole("dialog", { name: "Request receipt" })).getByText("HZ-0003")).toBeTruthy();

    const crew = within(screen.getByRole("region", { name: "Night crew" }));
    expect(crew.getByText("Holding HZ-0002")).toBeTruthy();
  });

  it("names the views and panel tabs in Chinese", async () => {
    await renderInbox();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    const zhViews = within(screen.getByRole("navigation", { name: "视图" }));
    expect(zhViews.getByRole("button", { name: "看板" })).toBeTruthy();
    expect(zhViews.getByRole("button", { name: "工坊" })).toBeTruthy();
    const zhSide = within(screen.getByRole("complementary", { name: "需求和投递" }));
    expect(zhSide.getByRole("tab", { name: "需求" })).toBeTruthy();
    expect(zhSide.getByRole("tab", { name: "投递" })).toBeTruthy();
    expect(screen.getByText("工坊静悄悄 · 投递第一个需求吧")).toBeTruthy();
  });
});
