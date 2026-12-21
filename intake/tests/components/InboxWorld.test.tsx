import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { VISITOR_LOOK_STORAGE_KEY } from "@/components/world/useVisitorLook";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";

// This browser "has WebGL"; the three.js engine is replaced by a stand-in that does nothing.
vi.mock("@/lib/world3d/support", () => ({
  webglAvailable: () => true,
  isTouchDevice: () => false,
  prefersReducedMotion: () => false,
}));
vi.mock("@/lib/world3d/engine", () => ({
  Workshop: class {
    setCreatorAwake() {}
    async start() {}
    setRequests() {}
    setPaused() {}
    setStick() {}
    talk() {}
    dispose() {}
  },
}));
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function renderInbox() {
  render(
    <LanguageProvider>
      <LanguageSwitch />
      <InboxView />
    </LanguageProvider>,
  );
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  window.localStorage.setItem(VISITOR_LOOK_STORAGE_KEY, "visitor_2");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json({ requests: [] })),
  );
});

describe("InboxView with the walkable workshop", () => {
  it("keeps the form and list out of the page, with the controls hint and a skip link under the room", async () => {
    renderInbox();
    await act(async () => undefined);

    expect(screen.getByRole("region", { name: "The night workshop, walkable" })).toBeTruthy();
    expect(screen.queryByLabelText("What should the night crew do?")).toBeNull();
    expect(screen.queryByRole("region", { name: "Requests" })).toBeNull();
    expect(screen.getByText(/Move with WASD or the arrow keys/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Skip the walk: drop a request" }));
    const panel = screen.getByRole("dialog", { name: "Drop it through the mail slot" });
    expect(within(panel).getByLabelText("What should the night crew do?")).toBeTruthy();
    expect(within(panel).queryByRole("region", { name: "Requests" })).toBeNull();
  });

  it("opens the form and the list together from the List button, in Chinese too", async () => {
    renderInbox();
    await act(async () => undefined);
    fireEvent.click(screen.getByRole("button", { name: "中文" }));

    expect(screen.getByRole("button", { name: "不想走动？直接投递" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "不用走动，直接打开请求清单和投递表单" }));
    const panel = screen.getByRole("dialog", { name: "全部请求和回执" });
    expect(within(panel).getByRole("region", { name: "请求列表" })).toBeTruthy();
    expect(await within(panel).findByText("还没有请求。")).toBeTruthy();
  });

  it("offers the skip link while the look is being picked", async () => {
    window.localStorage.removeItem(VISITOR_LOOK_STORAGE_KEY);
    renderInbox();
    await act(async () => undefined);
    expect(screen.getByRole("group", { name: "Pick your look" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip the walk: drop a request" }));
    expect(screen.getByRole("dialog", { name: "Drop it through the mail slot" })).toBeTruthy();
  });
});
