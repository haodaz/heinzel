import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { VISITOR_LOOK_STORAGE_KEY } from "@/components/world/useVisitorLook";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import { ENGINE_TIMEOUT_MS } from "@/lib/world3d/loadEngine";

// This browser "has WebGL", but the engine download never finishes (slow or blocked) or fails.
const engine = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/world3d/support", () => ({
  webglAvailable: () => true,
  isTouchDevice: () => false,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/world3d/loadEngine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/world3d/loadEngine")>()),
  loadEngine: engine.load,
  prefetchEngine: vi.fn(),
}));
// one stable router: a new object per render would re-run useRequests' effect forever
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

let fetchMock: ReturnType<typeof vi.fn>;

function beacons() {
  return fetchMock.mock.calls
    .filter(([url]) => url === "/api/client-log")
    .map(([, init]) => JSON.parse((init as RequestInit).body as string) as Record<string, unknown>);
}

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function renderInbox() {
  render(
    <LanguageProvider>
      <InboxView />
    </LanguageProvider>,
  );
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  // a returning visitor, as in InboxWorld.test (the empty states' art is not what is tested here)
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  window.localStorage.setItem(VISITOR_LOOK_STORAGE_KEY, "visitor_2");
  engine.load.mockReset();
  fetchMock = vi.fn(async (url: string) =>
    url === "/api/requests" ? Response.json({ requests: [] }) : new Response(null, { status: 204 }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the 3D world while it loads and when it does not", () => {
  it("fills the stage with a progress line while loading", async () => {
    engine.load.mockReturnValue(new Promise(() => undefined));
    await renderInbox();
    const world = screen.getByRole("region", { name: "The night workshop, walkable" });
    expect(world.parentElement?.classList.contains("shell-stage")).toBe(true);
    expect(world.querySelector(".world-loading")?.textContent).toContain("Lighting the lamps… 0/5");
    expect(world.querySelector(".world-loading")?.textContent).toContain("Downloading the engine");
  });

  it("switches to the simple version after 12 s, logs it, and Retry 3D tries again", async () => {
    engine.load.mockReturnValue(new Promise(() => undefined));
    await renderInbox();
    await flush(ENGINE_TIMEOUT_MS - 100);
    expect(screen.queryByText(/3D is loading slowly/)).toBeNull();
    expect(beacons()).toHaveLength(0);

    await flush(200);
    expect(screen.queryByRole("region", { name: "The night workshop, walkable" })).toBeNull();
    expect(screen.getByText(/3D is loading slowly, here is the simple version/)).toBeTruthy();
    // every main action works without 3D
    expect(screen.getByRole("button", { name: "Reception · Bring a request" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "My requests" }).getAttribute("href")).toBe("/mine");
    expect(screen.getByRole("link", { name: "Board" }).getAttribute("href")).toBe("/board");
    const [beacon] = beacons();
    expect(beacon).toMatchObject({ where: "world.timeout", ms: ENGINE_TIMEOUT_MS });
    expect(Object.keys(beacon).sort()).toEqual(["message", "ms", "userAgent", "where"]);

    fireEvent.click(screen.getByRole("button", { name: "Retry 3D" }));
    await flush();
    expect(screen.getByRole("region", { name: "The night workshop, walkable" })).toBeTruthy();
    expect(engine.load).toHaveBeenCalledTimes(2);
  });

  it("falls back at once when the download throws, with the error's first 200 characters in the log", async () => {
    engine.load.mockRejectedValue(new Error(`Failed to fetch dynamically imported module ${"x".repeat(300)}`));
    await renderInbox();
    expect(screen.getByText(/3D is loading slowly/)).toBeTruthy();
    const [beacon] = beacons();
    expect(beacon.where).toBe("world.load");
    expect(beacon.message).toMatch(/^Error: Failed to fetch dynamically imported module x+$/);
    expect((beacon.message as string).length).toBe(200);
    // the timeout does not fire a second beacon later
    await flush(ENGINE_TIMEOUT_MS * 2);
    expect(beacons()).toHaveLength(1);
  });
});
