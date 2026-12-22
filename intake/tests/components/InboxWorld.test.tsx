import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { AccountProvider } from "@/components/AccountProvider";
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
  setOwnerPresent: vi.fn(),
  setLook: vi.fn(),
  created: 0,
  disposed: 0,
  options: null as { returnSpot?: unknown; look?: unknown } | null,
  snapshot: { x: 3, z: -2, facing: "BS", flip: true, zoom: 0.8, focus: { x: 1.5, y: -0.25 } },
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
    constructor(_el: unknown, _prompt: unknown, events: StubEvents, options: { returnSpot?: unknown }) {
      this.events = events;
      engineCalls.events = events;
      engineCalls.options = options;
      engineCalls.created++;
    }
    setOwnerPresent(present: boolean) {
      engineCalls.setOwnerPresent(present);
    }
    setInsetRight() {}
    snapshot() {
      return engineCalls.snapshot;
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
    setLook(look: unknown, colors: unknown) {
      engineCalls.setLook(look, colors);
    }
    guideTo(target: unknown) {
      engineCalls.guideTo(target);
      this.events.onInteract(target);
    }
    setEditMode() {}
    setEditSelection() {}
    setRoomLayout() {}
    talk() {}
    dispose() {
      engineCalls.disposed++;
    }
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
  return within(screen.getByRole("complementary", { name: "My requests" }));
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  window.localStorage.setItem(VISITOR_LOOK_STORAGE_KEY, "visitor_2");
  navigation.to.mockReset();
  serve([]);
});

describe("InboxView: world view and the docked panel", () => {
  it("opens on the world with the visitor's own requests as cards in the panel beside it", async () => {
    serve([request(3, "done"), request(4, "new", "Grace")]);
    await renderInbox();

    expect(views().getByRole("button", { name: "World" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("region", { name: "The night workshop, walkable" })).toBeTruthy();
    const card = within(await side().findByRole("article", { name: "request 3" }));
    expect(card.getByText("@Ada")).toBeTruthy();
    expect(card.getByText("HZ-0003")).toBeTruthy();
    expect(side().queryByText("request 4")).toBeNull();
    expect(side().queryByRole("tab")).toBeNull();
  });

  it("has no form in the panel: one big Bring a request button opens the reception elf's desk", async () => {
    await renderInbox();
    expect(side().queryByLabelText("What should the night crew do?")).toBeNull();
    expect(side().queryByRole("textbox")).toBeNull();
    fireEvent.click(side().getByRole("button", { name: "Bring a request" }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");
  });

  it("folds the panel to an icon rail and opens it again", async () => {
    await renderInbox();
    fireEvent.click(side().getByRole("button", { name: "Collapse the panel" }));
    const aside = screen.getByRole("complementary", { name: "My requests" });
    expect(aside.classList.contains("is-collapsed")).toBe(true);
    fireEvent.click(within(aside).getAllByRole("button", { name: "Open the panel" })[0]);
    expect(aside.classList.contains("is-collapsed")).toBe(false);
  });

  it("shows the visitor's own requests in the banner and its button opens their list", async () => {
    serve([request(2, "new"), request(1, "in_progress"), request(3, "done", "Grace")]);
    await renderInbox({ source: "https://demo.aiyeban.com/scores" });
    const banner = await screen.findByText("1 of yours in the in-tray, waiting for the crew");
    fireEvent.click(within(banner.closest(".world-banner") as HTMLElement).getByRole("button", { name: "See the list" }));
    expect(navigation.to).not.toHaveBeenCalled();
    expect(side().getByText("request 2")).toBeTruthy();
  });

  it("says nothing personal to a newcomer: other people's finished work stays out, the button opens the reception elf", async () => {
    serve([request(3, "done", "Grace"), request(4, "needs_you", "Grace")]);
    await renderInbox();
    const banner = await screen.findByText("The reception elf is waiting for you · ask her anything");
    expect(screen.queryByText(/done · see the receipts/)).toBeNull();
    fireEvent.click(within(banner.closest(".world-banner") as HTMLElement).getByRole("button", { name: "Go to reception" }));
    expect(navigation.to).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Reception elf" })).toBeTruthy();
  });

  it("has no stray chips over the world: no look chip, no list or send chips", async () => {
    await renderInbox();
    expect(screen.queryByRole("button", { name: "Change look" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open the request list and form without walking" })).toBeNull();
    expect(document.querySelector(".world-tools")).toBeNull();
  });

  it("keeps the top bar clean: no name chip for guests and no Product Creator chip", async () => {
    await renderInbox();
    expect(screen.queryByRole("button", { name: "Sending as Ada. Change name" })).toBeNull();
    expect(screen.queryByText(/Product Creator \(/)).toBeNull();
  });
});

describe("InboxView: the reception elf talks, the 需求精灵 runs the desk", () => {
  it("opens her dialogue with six choices; only I have a request leads to the desk, after a hand-off line", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onInteract({ kind: "crew", role: "triage" }));
    expect(navigation.to).not.toHaveBeenCalled();
    const talk = within(screen.getByRole("dialog", { name: "Reception elf" }));
    skipLines(talk);
    const labels = talk.getAllByRole("button").map((button) => button.textContent?.replace(/^\d/, ""));
    expect(labels.filter((label) => label !== "")).toEqual([
      "Who are you?",
      "What can you do?",
      "How are my requests?",
      "Leave Hao Dazhuang a message",
      "I have a request / 我要提需求",
      "Goodbye",
    ]);
    fireEvent.click(talk.getByRole("button", { name: /I have a request/ }));
    const handoff = within(screen.getByRole("dialog", { name: "Reception elf" }));
    expect(handoff.getByText("I'll ask the Requirements elf to help you get your request clear. One moment~", { selector: ".visually-hidden" })).toBeTruthy();
    skipLines(handoff);
    fireEvent.click(handoff.getByRole("button", { name: /take me to the Requirements elf/ }));
    expect(navigation.to).toHaveBeenCalledWith("/desk");
  });

  it("sends My requests progress to /mine and takes a message for 好大壮 on a card above the box", async () => {
    const posted: unknown[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === "/api/requests" && init?.method === "POST") {
          posted.push(JSON.parse(String(init.body)));
          return Response.json({ request: { ...request(12, "new"), kind: "message" } });
        }
        return url === "/api/requests" ? Response.json({ requests: [] }) : new Response("{}", { status: 404 });
      }),
    );
    await renderInbox();
    await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: "TRIAGE" }));
    let talk = within(screen.getByRole("dialog", { name: "Reception elf" }));
    skipLines(talk);
    fireEvent.click(talk.getByRole("button", { name: /Leave Hao Dazhuang a message/ }));
    const card = within(screen.getByRole("form", { name: "A message for Hao Dazhuang" }));
    fireEvent.change(card.getByRole("textbox", { name: "Message" }), { target: { value: "Thank you for the notices app!" } });
    await act(async () => {
      fireEvent.click(card.getByRole("button", { name: "Put it on her desk" }));
    });
    expect(posted).toEqual([expect.objectContaining({ sender: "Ada", kind: "message", projectId: "heinzel", text: "Thank you for the notices app!" })]);
    expect(screen.queryByRole("form", { name: "A message for Hao Dazhuang" })).toBeNull();
    talk = within(screen.getByRole("dialog", { name: "Reception elf" }));
    expect(talk.getByText(/number HZ-0012/, { selector: ".visually-hidden" })).toBeTruthy();
    skipLines(talk);
    fireEvent.click(talk.getByRole("button", { name: /How are my requests/ }));
    expect(navigation.to).toHaveBeenCalledWith("/mine");
  });

  it("gives the mail slot its own job: the feedback page about Heinzel itself", async () => {
    await renderInbox();
    await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: "INBOX" }));
    expect(navigation.to).toHaveBeenCalledWith("/feedback");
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
    expect(card.getByText(/Anything about the products goes to the reception elf; mail slot, feedback on Heinzel: Give feedback/)).toBeTruthy();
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
    expect(prompt().textContent).toBe("Give feedbackE");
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

  it("opens each prop's own full page when the visitor uses it, never a modal", async () => {
    serve([request(1, "new")]);
    await renderInbox();
    const pages: Record<string, string> = {
      INBOX: "/feedback",
      BOARD: "/board",
      PRINTING_PRESS: "/reports?run=latest",
      ARCHIVE_SHELF: "/reports",
      CORKBOARD: "/insights",
      INSPECTION: "/checks",
    };
    for (const feature of FEATURES) {
      await act(async () => engineCalls.events?.onInteract({ kind: "spot", id: feature.spot }));
      expect(navigation.to).toHaveBeenLastCalledWith(pages[feature.spot]);
      expect(screen.queryByRole("dialog")).toBeNull();
    }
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

describe("InboxView: coming back to the workshop", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("starts at the door on a first visit, remembers the spot on leaving and restores it on return", async () => {
    await renderInbox();
    expect(engineCalls.options?.returnSpot).toBeNull();
    // the visitor opens a page: the browser fires pagehide before it leaves
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(JSON.parse(window.sessionStorage.getItem("heinzel.returnSpot") ?? "null")).toEqual(engineCalls.snapshot);
    cleanup();

    // "回到工坊 / Back to the workshop": the new page load hands the remembered spot to the engine
    await renderInbox();
    expect(engineCalls.options?.returnSpot).toEqual(engineCalls.snapshot);
  });
});

describe("InboxView: the owner walks as 好大壮", () => {
  it("uses her own sheet, without colours, and hides her NPC while she is in the workshop", async () => {
    engineCalls.setOwnerPresent.mockReset();
    engineCalls.setLook.mockReset();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url === "/api/account") {
          return Response.json({ user: { id: "u1", name: "好大壮", login: "hao", look: "visitor_3", lookColors: { hair: "Ember" }, isOwner: true } });
        }
        return url === "/api/requests" ? Response.json({ requests: [] }) : new Response("{}", { status: 404 });
      }),
    );
    window.localStorage.removeItem(VISITOR_LOOK_STORAGE_KEY);
    render(
      <LanguageProvider>
        <AccountProvider>
          <InboxView />
        </AccountProvider>
      </LanguageProvider>,
    );
    await act(async () => undefined);
    await act(async () => undefined);
    expect(engineCalls.setLook).toHaveBeenLastCalledWith("haodazhuang", null);
    expect(engineCalls.setOwnerPresent).toHaveBeenLastCalledWith(true);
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
  it("keeps the same full-size world under panels docked over its edges, and Expand the workshop hides them", async () => {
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

    // the projects: a tile to /projects and the compact panel, each product to its page
    expect(screen.getByRole("link", { name: "Projects" }).getAttribute("href")).toBe("/projects");
    const projects = document.querySelector(".dash-projects") as HTMLElement;
    expect([...projects.querySelectorAll("a.dash-project-row")].map((a) => a.getAttribute("href"))).toEqual([
      "/projects/edu-dashboard",
      "/projects/notice",
      "/projects/afterschool",
      "/projects/heinzel",
    ]);
    expect(projects.closest(".dash-left")?.lastElementChild).toBe(projects);
    // exactly one Expand the workshop: the floating one at the bottom centre
    const expand = screen.getAllByRole("button", { name: "Expand the workshop" });
    expect(expand).toHaveLength(1);
    expect(expand[0].closest(".dash-expand")).toBeTruthy();
    fireEvent.click(expand[0]);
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

  it("creates the engine once across panel toggles, views, dialogs and the language switch", async () => {
    serve([request(1, "new", "Ada")]);
    engineCalls.created = 0;
    engineCalls.disposed = 0;
    await renderInbox();
    const canvasHost = document.querySelector(".world-stage");
    // fold and open the side panel
    fireEvent.click(side().getByRole("button", { name: "Collapse the panel" }));
    fireEvent.click(within(screen.getByRole("complementary", { name: "My requests" })).getAllByRole("button", { name: "Open the panel" })[0]);
    // dashboard and back, twice, with the receipt dialog opened over the world on the way
    for (let i = 0; i < 2; i++) {
      fireEvent.click(views().getByRole("button", { name: "Dashboard" }));
      const mine = within(await screen.findByRole("region", { name: "My requests" }));
      fireEvent.click(mine.getAllByRole("button", { name: "View receipt" })[0]);
      fireEvent.click(within(screen.getByRole("dialog", { name: "Request receipt" })).getAllByRole("button", { name: "Close" })[0]);
      fireEvent.click(views().getByRole("button", { name: "World" }));
    }
    // a conversation
    await act(async () => engineCalls.events?.onInteract({ kind: "crew", role: "fixer" }));
    fireEvent.keyDown(window, { key: "Escape" });
    // the language
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    await act(async () => undefined);
    expect(engineCalls.created).toBe(1);
    expect(engineCalls.disposed).toBe(0);
    expect(document.querySelector(".world-stage")).toBe(canvasHost);
  });

  it("names the views and the side panel in Chinese", async () => {
    await renderInbox();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    const zhViews = within(screen.getByRole("navigation", { name: "视图" }));
    expect(zhViews.getByRole("button", { name: "看板" })).toBeTruthy();
    expect(zhViews.getByRole("button", { name: "工坊" })).toBeTruthy();
    const zhSide = within(screen.getByRole("complementary", { name: "我的需求", hidden: true }));
    expect(zhSide.getByRole("button", { name: "投递需求", hidden: true })).toBeTruthy();
    expect(screen.getByText("前台精灵在等你 · 有事找她")).toBeTruthy();
  });
});
