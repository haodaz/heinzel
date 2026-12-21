import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { VISITOR_LOOK_STORAGE_KEY } from "@/components/world/useVisitorLook";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest, RequestStatus } from "@/lib/types";
import { FEATURES } from "@/lib/world/features";

// This browser "has WebGL"; the three.js engine is replaced by a stand-in that records guided walks and previews.
type StubEvents = {
  onInteract: (target: unknown) => void;
  onNear: (target: unknown) => void;
  onHover?: (target: unknown, at: { x: number; y: number } | null) => void;
};
const engineCalls = vi.hoisted(() => ({
  guideTo: vi.fn(),
  setPreview: vi.fn(),
  created: 0,
  events: null as StubEvents | null,
}));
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
      engineCalls.created++;
    }
    setCreatorAwake() {}
    setLocale() {}
    setPreview(preview: boolean) {
      engineCalls.setPreview(preview);
    }
    async start() {}
    setRequests() {}
    setPaused() {}
    setStick() {}
    zoomBy() {}
    recentre() {}
    setLook() {}
    guideTo(target: unknown) {
      engineCalls.guideTo(target);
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
const navigation = vi.hoisted(() => ({ to: vi.fn() }));
vi.mock("@/lib/navigate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/navigate")>()),
  navigateTo: navigation.to,
}));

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

async function renderInbox(props: Parameters<typeof InboxView>[0] = {}) {
  render(
    <LanguageProvider>
      <InboxView {...props} />
    </LanguageProvider>,
  );
  await act(async () => undefined);
}

function views() {
  return within(screen.getByRole("navigation", { name: "Views" }));
}

/** Clicks through a dialogue box's lines until its choices show. */
function skipLines(box: ReturnType<typeof within>) {
  for (let i = 0; i < 12 && box.queryByRole("button", { name: "Next line" }); i++) {
    fireEvent.click(box.getByRole("button", { name: "Next line" }));
  }
}

function side() {
  return within(screen.getByRole("complementary", { name: "Requests and form" }));
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  window.localStorage.setItem(VISITOR_LOOK_STORAGE_KEY, "visitor_2");
  navigation.to.mockReset();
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

  it("has no form of its own in the panel: the Send tab leads to the reception elf's desk", async () => {
    await renderInbox();
    fireEvent.click(side().getByRole("tab", { name: "Send" }));
    const tab = within(side().getByRole("tabpanel", { name: "Send" }));
    expect(tab.queryByLabelText("What should the night crew do?")).toBeNull();
    fireEvent.click(tab.getByRole("button", { name: "Go to the desk" }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");

    fireEvent.keyDown(side().getByRole("tab", { name: "Send" }), { key: "ArrowRight" });
    expect(side().getByRole("tab", { name: "Requests" }).getAttribute("aria-selected")).toBe("true");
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

  it("shows the live banner and its button opens the request desk", async () => {
    serve([request(2, "new"), request(1, "in_progress")]);
    await renderInbox({ source: "https://demo.aiyeban.com/scores" });
    const banner = await screen.findByText("1 new in the in-tray · bring yours to the reception elf");
    fireEvent.click(within(banner.closest(".world-banner") as HTMLElement).getByRole("button", { name: "Drop a request" }));
    expect(navigation.to).toHaveBeenCalledWith(`/desk?from=${encodeURIComponent("https://demo.aiyeban.com/scores")}`);
  });

  it("has no stray chips over the world: no look chip, no list or send chips", async () => {
    await renderInbox();
    expect(screen.queryByRole("button", { name: "Change look" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open the request list and form without walking" })).toBeNull();
    expect(document.querySelector(".world-tools")).toBeNull();
  });

  it("changes the sender's name from the chip in the top bar (visitors without an account)", async () => {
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
});

describe("InboxView: one way in, the reception elf", () => {
  it("opens the request desk when the visitor talks to the reception elf (no popup in the world)", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onInteract({ kind: "crew", role: "triage" }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");
    expect(screen.queryByRole("dialog", { name: "Reception elf" })).toBeNull();
    // her desk too
    await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: "TRIAGE" }));
    expect(navigation.to).toHaveBeenCalledTimes(2);
  });

  it("lets the mail slot be only a shortcut to the desk", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: "INBOX" }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");
  });

  it("has the other elves point to the reception elf, and 好大壮's bed lead to the desk for a message", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onInteract({ kind: "crew", role: "fixer" }));
    const talk = within(screen.getByRole("dialog", { name: "Fixer elf" }));
    skipLines(talk);
    fireEvent.click(talk.getByRole("button", { name: /Tell the reception elf/ }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");

    await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: "CREATOR_BED" }));
    const bed = within(screen.getByRole("dialog", { name: "Hao Dazhuang" }));
    skipLines(bed);
    fireEvent.click(bed.getByRole("button", { name: /(Leave her a message|Leave a message)/ }));
    expect(navigation.to).toHaveBeenLastCalledWith("/desk?topic=message");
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
    expect(card.getByText(/Anything new goes to the reception elf \(mail slot: Drop → reception\)/)).toBeTruthy();
    expect(card.getByText(/archive shelf: See past issues; check rack: See the check log/)).toBeTruthy();
    expect(card.getByText(/^Zoom: mouse wheel, pinch/)).toBeTruthy();
    expect(card.getByText(/^Switch views/)).toBeTruthy();
    fireEvent.click(card.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "How to get around" })).toBeNull();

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
    expect(prompt().textContent).toBe("Drop → receptionE");
    await near({ kind: "spot", id: "CORKBOARD" });
    expect(prompt().textContent).toBe("ViewE");
    await near({ kind: "spot", id: "PRINTING_PRESS" });
    expect(prompt().textContent).toBe("Read the reportE");
    await near({ kind: "spot", id: "ARCHIVE_SHELF" });
    expect(prompt().textContent).toBe("See past issuesE");
    await near({ kind: "crew", role: "fixer" });
    expect(prompt().textContent).toBe("TalkE");
    await near({ kind: "creature", id: "owl" });
    expect(prompt().textContent).toBe("TalkE");
    await near({ kind: "spot", id: "ARCHIVE_DOOR" });
    expect(prompt().textContent).toBe("KnockE");
  });

  it("opens each prop's one panel when the visitor uses it (the analysis wall included)", async () => {
    serve([request(1, "new")]);
    await renderInbox();
    const titles: Record<string, string> = {
      BOARD: "Project board",
      PRINTING_PRESS: "Printing press: the morning report",
      ARCHIVE_SHELF: "Archive shelf",
      CORKBOARD: "Analysis wall: the old analyst's themes",
      INSPECTION: "Inspection log",
    };
    for (const feature of FEATURES.filter((f) => f.panel !== "desk")) {
      await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: feature.spot }));
      const panel = screen.getByRole("dialog", { name: titles[feature.spot] });
      fireEvent.click(within(panel).getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("dialog", { name: titles[feature.spot] })).toBeNull();
    }
    expect(navigation.to).not.toHaveBeenCalled();
  });

  it("shows a card over an NPC with portrait, name, job and what they are doing now", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onHover?.({ kind: "crew", role: "fixer" }, { x: 10, y: 10 }));
    const card = screen.getByRole("tooltip");
    expect(card.textContent).toContain("Fixer elf");
    expect(card.textContent).toContain("Changes the code: fixes bugs and makes small changes on a branch, with a preview");
    expect(card.textContent).toContain("Now: sharpening the tools, nothing to fix right now");
    await act(async () => engineCalls.events?.onHover?.({ kind: "spot", id: "CREATOR_BED" }, { x: 10, y: 10 }));
    expect(screen.getByRole("tooltip").textContent).toMatch(/Hao Dazhuang.*Now: (asleep in the bedroom|working heads-down at her desk)/);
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
    await renderInbox({ editMode: true });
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
  it("keeps the same full-size world under panels docked over its edges, and Enter the workshop hides them", async () => {
    engineCalls.created = 0;
    await renderInbox();
    const world = screen.getByRole("region", { name: "The night workshop, walkable" });
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));

    expect(views().getByRole("button", { name: "Dashboard" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("heading", { name: "Hand the work to the night crew" })).toBeTruthy();
    // the same world, not a small preview card: one engine, the same element, still in the full stage
    expect(screen.getByRole("region", { name: "The night workshop, walkable" })).toBe(world);
    expect(engineCalls.created).toBe(1);
    expect(world.closest(".shell-stage")?.parentElement?.classList.contains("shell-dashboard")).toBe(true);
    expect(document.querySelector(".dash-overlay")).toBeTruthy();
    expect(document.querySelector(".world-preview-bar")).toBeNull();
    expect(screen.queryByRole("complementary", { name: "Requests and form" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Camera" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Enter the workshop" }));
    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector(".dash-overlay")).toBeNull();
    expect(screen.getByRole("group", { name: "Camera" })).toBeTruthy();
  });

  it("returns to the world view when the visitor clicks the world between the panels, not when clicking a panel", async () => {
    await renderInbox({ initialView: "dashboard" });
    fireEvent.click(screen.getByRole("heading", { name: "Hand the work to the night crew" }));
    expect(views().getByRole("button", { name: "Dashboard" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(document.querySelector(".world-stage") as HTMLElement);
    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("opens on the dashboard from ?view=dashboard and writes the view into the address", async () => {
    await renderInbox({ initialView: "dashboard" });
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

  it("leads from the hero's call to action to the request desk", async () => {
    await renderInbox();
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));
    fireEvent.click(screen.getByRole("button", { name: "Drop a request" }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");
  });

  it("lists only this sender's requests under My requests, and the crew's work", async () => {
    serve([request(1, "new", "Ada"), request(2, "in_progress", "Grace"), request(3, "done", "ada")]);
    await renderInbox();
    fireEvent.click(views().getByRole("button", { name: "Dashboard" }));

    const mine = within(await screen.findByRole("region", { name: "My requests" }));
    expect(mine.getByText("request 3")).toBeTruthy();
    expect(mine.getByText("request 1")).toBeTruthy();
    expect(mine.queryByText("request 2")).toBeNull();
    expect(mine.getByRole("link", { name: "Open My requests" }).getAttribute("href")).toBe("/mine");
    fireEvent.click(mine.getAllByRole("button", { name: "View receipt" })[0]);
    expect(within(screen.getByRole("dialog", { name: "Request receipt" })).getByText("HZ-0003")).toBeTruthy();

    const crew = within(screen.getByRole("region", { name: "Night crew" }));
    expect(crew.getByText("Holding HZ-0002")).toBeTruthy();
  });

  it("shows illustrated empty states on the dashboard's panels", async () => {
    window.localStorage.removeItem(SENDER_NAME_STORAGE_KEY);
    await renderInbox({ initialView: "dashboard" });
    for (const name of ["Workshop feed", "My requests", "Morning report"]) {
      const panel = screen.getByRole("region", { name });
      expect(panel.querySelector(".empty-state .sprite-thumb"), name).toBeTruthy();
    }
    const mine = within(screen.getByRole("region", { name: "My requests" }));
    fireEvent.click(mine.getByRole("button", { name: "Go to the desk" }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");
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
