import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { VISITOR_LOOK_STORAGE_KEY } from "@/components/world/useVisitorLook";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { FEATURES } from "@/lib/world/features";

// This browser "has WebGL"; the three.js engine is replaced by a stand-in that only records guided walks.
type StubEvents = {
  onInteract: (target: unknown) => void;
  onNear: (target: unknown) => void;
  onHover?: (target: unknown, at: { x: number; y: number } | null) => void;
};
const engineCalls = vi.hoisted(() => ({ guideTo: vi.fn(), events: null as StubEvents | null }));
vi.mock("@/lib/world3d/support", () => ({
  webglAvailable: () => true,
  isTouchDevice: () => false,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/world3d/engine", () => ({
  Workshop: class {
    private readonly events: StubEvents;
    constructor(_el: unknown, _prompt: unknown, events: StubEvents) {
      this.events = events;
      engineCalls.events = events;
    }
    setCreatorAwake() {}
    setLocale() {}
    setPreview() {}
    async start() {}
    setRequests() {}
    setPaused() {}
    setStick() {}
    zoomBy() {}
    recentre() {}
    setLook() {}
    guideTo(target: unknown) {
      engineCalls.guideTo(target);
      // the walk arrives at once
      this.events.onInteract(target);
    }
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

  it("shows the live banner and its button walks the visitor to reception", async () => {
    engineCalls.guideTo.mockClear();
    serve([request(2, "new"), request(1, "in_progress")]);
    await renderInbox();
    const banner = await screen.findByText("1 new in the in-tray · drop yours through the mail slot");
    fireEvent.click(within(banner.closest(".world-banner") as HTMLElement).getByRole("button", { name: "Drop a request" }));
    expect(engineCalls.guideTo).toHaveBeenCalledWith({ kind: "crew", role: "triage" });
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

  it("greets a first-time visitor at reception and checks them in (name and look) in a system card", async () => {
    window.localStorage.removeItem(VISITOR_LOOK_STORAGE_KEY);
    window.localStorage.removeItem(SENDER_NAME_STORAGE_KEY);
    await renderInbox();
    const talk = within(screen.getByRole("dialog", { name: "Reception elf" }));
    // she first says what she does, then asks the newcomer to check in
    expect(talk.getByText(/Reception elf here\. My job: welcomes you/)).toBeTruthy();
    fireEvent.click(talk.getByRole("button", { name: "Next line" }));
    fireEvent.click(talk.getByRole("button", { name: "Next line" }));
    expect(talk.getByText(/First time here\?/)).toBeTruthy();
    // the whole line at once ends typing, then the choices stand at the box's top-right
    fireEvent.click(talk.getByRole("button", { name: "Next line" }));
    fireEvent.click(talk.getByRole("button", { name: /Check in/ }));
    const card = within(screen.getByRole("form", { name: "Check in at reception" }));
    fireEvent.change(card.getByLabelText("Your name"), { target: { value: "Grace" } });
    fireEvent.click(card.getByRole("button", { name: "Look 3" }));
    fireEvent.click(card.getByRole("button", { name: "Check in" }));
    expect(window.localStorage.getItem(SENDER_NAME_STORAGE_KEY)).toBe("Grace");
    expect(window.localStorage.getItem(VISITOR_LOOK_STORAGE_KEY)).toBe("visitor_3");
    expect(within(screen.getByRole("dialog", { name: "Reception elf" })).getByText("All set, Grace! What can we do for you?")).toBeTruthy();
  });

  it("keeps the form reachable in the panel without walking, with the name asked there first", async () => {
    window.localStorage.removeItem(SENDER_NAME_STORAGE_KEY);
    await renderInbox();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.click(side().getByRole("tab", { name: "Send" }));
    expect(side().getByLabelText("Your name")).toBeTruthy();
  });
});

describe("InboxView: controls help, verbs, hover cards and panels", () => {
  it("shows the controls hint only on the first visit, then the ⓘ button opens the help card", async () => {
    await renderInbox();
    const hint = screen.getByRole("note");
    expect(hint.textContent).toContain("WASD");
    fireEvent.click(within(hint).getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("note")).toBeNull();
    expect(window.localStorage.getItem("heinzel.worldHintSeen")).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "Controls help" }));
    const card = within(screen.getByRole("region", { name: "How to get around" }));
    expect(card.getByText(/^Move: WASD/)).toBeTruthy();
    expect(card.getByText(/^Talk: walk up to someone/)).toBeTruthy();
    expect(card.getByText(/Mail slot: Drop a request; bell: Ring for Hao Dazhuang/)).toBeTruthy();
    expect(card.getByText(/^Zoom: mouse wheel, pinch/)).toBeTruthy();
    expect(card.getByText(/^Switch views/)).toBeTruthy();
    fireEvent.click(card.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "How to get around" })).toBeNull();

    // remembered on the device: the next visit opens without the hint
    cleanup();
    await renderInbox();
    expect(screen.queryByRole("note")).toBeNull();
    expect(screen.getByRole("button", { name: "Controls help" })).toBeTruthy();
  });

  it("puts a verb that fits the target in the floating prompt, with the key hint", async () => {
    await renderInbox();
    const prompt = () => document.querySelector(".world-talk") as HTMLButtonElement;
    const near = async (target: unknown) => act(async () => engineCalls.events?.onNear(target));
    await near({ kind: "spot", id: "INBOX" });
    expect(prompt().hidden).toBe(false);
    expect(prompt().textContent).toBe("Drop a requestE");
    await near({ kind: "spot", id: "BELL" });
    expect(prompt().textContent).toBe("Ring for Hao DazhuangE");
    await near({ kind: "spot", id: "CORKBOARD" });
    expect(prompt().textContent).toBe("ViewE");
    await near({ kind: "spot", id: "PRINTING_PRESS" });
    expect(prompt().textContent).toBe("Read the reportE");
    await near({ kind: "crew", role: "fixer" });
    expect(prompt().textContent).toBe("TalkE");
    await near({ kind: "creature", id: "owl" });
    expect(prompt().textContent).toBe("TalkE");
    await near({ kind: "spot", id: "ARCHIVE_DOOR" });
    expect(prompt().textContent).toBe("KnockE");
  });

  it("opens every feature's panel when the visitor uses it (the analysis wall included)", async () => {
    serve([request(1, "new")]);
    await renderInbox();
    const titles: Record<string, string> = {
      BELL: "Reception bell: ring for Hao Dazhuang",
      BOARD: "Project board",
      PRINTING_PRESS: "Printing press: the morning report",
      ARCHIVE_SHELF: "Archive shelf",
      CORKBOARD: "Analysis wall: the old analyst's themes",
      INSPECTION: "Inspection log",
    };
    for (const feature of FEATURES.filter((f) => f.panel !== "mailslot")) {
      await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: feature.spot }));
      const panel = screen.getByRole("dialog", { name: titles[feature.spot] });
      fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("dialog", { name: titles[feature.spot] })).toBeNull();
    }
    // the mail slot keeps its conversation with the form
    await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: "INBOX" }));
    expect(screen.getByRole("dialog", { name: "Brass mail slot" })).toBeTruthy();
  });

  it("shows a card over an NPC with portrait, name, job and what they are doing now", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onHover?.({ kind: "crew", role: "fixer" }, { x: 10, y: 10 }));
    const card = screen.getByRole("tooltip");
    expect(card.textContent).toContain("Fixer elf");
    expect(card.textContent).toContain("Changes the code: fixes bugs and makes small changes on a branch, with a preview");
    expect(card.textContent).toContain("Now: sharpening the tools, nothing to fix right now");
    await act(async () => engineCalls.events?.onHover?.({ kind: "spot", id: "CREATOR_BED" }, { x: 10, y: 10 }));
    // asleep or at work depends on the clock in New York
    expect(screen.getByRole("tooltip").textContent).toMatch(/Hao Dazhuang.*Now: (asleep in the bedroom|working heads-down at her desk)/);
  });
});

describe("InboxView: the receptionist asks which product a request is about", () => {
  it("guesses the product from the request, lets the visitor confirm it and sends it with the request", async () => {
    const created = { ...request(42, "new"), text: "Parents never see the announcement", projectId: "notice" };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/requests" && init?.method === "POST") return Response.json({ request: created }, { status: 201 });
      if (url === "/api/requests") return Response.json({ requests: [] });
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    await renderInbox();

    fireEvent.click(screen.getByRole("button", { name: "Drop a request" }));
    const dialog = () => within(screen.getByRole("dialog", { name: "Reception elf" }));
    // her job line, then the welcome: two lines before the choices
    for (let i = 0; i < 3; i++) fireEvent.click(dialog().getByRole("button", { name: "Next line" }));
    fireEvent.click(dialog().getByRole("button", { name: /Drop a request/ }));

    const card = within(document.querySelector(".talk-card") as HTMLElement);
    expect(card.queryByLabelText("Which product is it about?")).toBeNull();
    fireEvent.change(card.getByLabelText("What should the night crew do?"), {
      target: { value: "Parents never see the announcement" },
    });
    await act(async () => {
      fireEvent.click(card.getByRole("button", { name: "Send request" }));
    });

    expect(dialog().getByText("Sounds like it's about Notices, right?")).toBeTruthy();
    expect((document.querySelector(".talk-card") as HTMLElement).hidden).toBe(true);
    fireEvent.click(dialog().getByRole("button", { name: "Next line" }));
    await act(async () => {
      fireEvent.click(dialog().getByRole("button", { name: /Yes, Notices/ }));
    });

    const post = fetchMock.mock.calls.find(([url, init]) => url === "/api/requests" && init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ projectId: "notice", projectSource: "guessed" });
    expect(await screen.findByText("Got it! Your receipt number is HZ-0042; I'll keep it safe.")).toBeTruthy();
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

  it("leads from the hero's call to action into the workshop and over to reception", async () => {
    engineCalls.guideTo.mockClear();
    await renderInbox();
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));
    fireEvent.click(screen.getByRole("button", { name: "Drop a request" }));
    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
    await act(async () => undefined);
    expect(engineCalls.guideTo).toHaveBeenCalledWith({ kind: "crew", role: "triage" });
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
