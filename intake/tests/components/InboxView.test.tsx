import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxView } from "@/components/InboxView";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { formatReceiptTime } from "@/lib/receipt";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest } from "@/lib/types";

// These tests are about the request list: the app runs in name-only mode (no accounts call in the fetch order).
vi.mock("@/components/useAccount", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/useAccount")>()),
  useAccount: () => ({ available: false, user: null, refresh: async () => undefined }),
}));

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const first: IntakeRequest = {
  id: "r1",
  requestNumber: 7,
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: "2026-12-20T10:00:00Z",
  sender: "Ada",
  text: "Fix the login button",
  language: "en",
  status: "needs_you",
  statusNote: "Which browser?",
  attachments: [
    {
      id: "a1",
      fileName: "shot.png",
      kind: "image",
      mimeType: "image/png",
      sizeBytes: 2048,
      storagePath: "requests/r1/a1-shot.png",
    },
  ],
};
const second: IntakeRequest = {
  ...first,
  id: "r2",
  requestNumber: 8,
  status: "done",
  text: "Add CSV export",
  statusNote: undefined,
  attachments: [],
};

function listResponse(requests: IntakeRequest[]) {
  return Response.json({ requests });
}

// The inbox brings its own top bar with the language switch.
function renderInbox() {
  render(
    <LanguageProvider>
      <InboxView />
    </LanguageProvider>,
  );
}

function list() {
  return within(screen.getByRole("region", { name: "Requests" }));
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
});

describe("InboxView request list", () => {
  it("shows each request with its status, crew note and download links", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([first, second])));
    renderInbox();

    expect(list().getByText("Loading requests…")).toBeTruthy();
    expect(await list().findByText("Fix the login button")).toBeTruthy();

    const items = list().getAllByRole("listitem").filter((item) => item.classList.contains("request-item"));
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Waiting for Hao Dazhuang")).toBeTruthy();
    expect(within(items[0]).getByText("Which browser?")).toBeTruthy();
    expect(within(items[0]).getByRole("link", { name: "shot.png" }).getAttribute("href")).toBe("/api/attachments/a1");
    expect(within(items[0]).getByText("(2 KB)")).toBeTruthy();
    expect(within(items[0]).getByText("Ada")).toBeTruthy();
    expect(items[0].querySelector("time")?.getAttribute("datetime")).toBe("2026-12-20T10:00:00Z");
    expect(within(items[1]).getByText("Done")).toBeTruthy();
    expect(within(items[1]).queryByText("Note from the night crew:")).toBeNull();
  });

  it("switches the list to Chinese", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([first])));
    renderInbox();
    await list().findByText("Fix the login button");

    fireEvent.click(screen.getByRole("button", { name: "中文" }));

    const zhList = within(screen.getByRole("region", { name: "请求列表" }));
    expect(zhList.getByText("等好大壮决定")).toBeTruthy();
    expect(zhList.getByText("夜班留言：")).toBeTruthy();
    expect(zhList.getByRole("button", { name: "刷新" })).toBeTruthy();
  });

  it("shows the time on each card in Beijing time, labelled, in another time zone", async () => {
    vi.stubEnv("TZ", "America/New_York");
    expect(new Date(first.createdAt).getHours()).toBe(5);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([first])));
    renderInbox();
    await list().findByText("Fix the login button");

    const meta = () => list().getByText("Ada").closest("p");
    expect(meta()?.querySelector("time")?.textContent).toBe(formatReceiptTime(first.createdAt, "en"));
    expect(meta()?.textContent).toMatch(/Dec 20, 2026, 6:00\sPM Beijing time$/);

    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    const zhMeta = within(screen.getByRole("region", { name: "请求列表" })).getByText("Ada").closest("p");
    expect(zhMeta?.querySelector("time")?.textContent).toBe(formatReceiptTime(first.createdAt, "zh"));
    expect(zhMeta?.textContent).toMatch(/2026年12月20日 18:00 北京时间$/);
  });

  it("says so when there are no requests", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([])));
    renderInbox();
    expect(await list().findByText("No requests yet.")).toBeTruthy();
    expect(list().getByText("Write the first one above; the night crew picks it up tonight.")).toBeTruthy();
  });

  it("shows friendly empty and loading states in Chinese", async () => {
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => (finish = resolve))));
    renderInbox();
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    const zhList = () => within(screen.getByRole("region", { name: "请求列表" }));

    expect(zhList().getByText("正在加载请求…")).toBeTruthy();
    await act(async () => finish(listResponse([])));
    expect(zhList().getByText("还没有请求。")).toBeTruthy();
    expect(zhList().getByText("在上面写下第一个请求，夜班今晚就会处理。")).toBeTruthy();
  });

  it("shows an error and recovers on refresh", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValueOnce(listResponse([first]));
    vi.stubGlobal("fetch", fetchMock);
    renderInbox();

    expect((await list().findByRole("alert")).textContent).toBe("Could not load the requests. Try Refresh.");
    fireEvent.click(list().getByRole("button", { name: "Refresh" }));

    expect(await list().findByText("Fix the login button")).toBeTruthy();
    expect(list().queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/requests", { cache: "no-store" });
  });

  it("shows Refreshing… while a refresh runs", async () => {
    let finish: (response: Response) => void = () => undefined;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(listResponse([first]))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => (finish = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    renderInbox();
    await list().findByText("Fix the login button");

    fireEvent.click(list().getByRole("button", { name: "Refresh" }));

    expect(list().getByRole("button", { name: "Refreshing…" })).toHaveProperty("disabled", true);
    await act(async () => finish(listResponse([second, first])));
    expect(list().getByRole("button", { name: "Refresh" })).toHaveProperty("disabled", false);
    expect(list().getByText("Add CSV export")).toBeTruthy();
  });

  it("returns to the gate when the session has expired", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    renderInbox();
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });

  it("shows the request number on each card and opens its receipt", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([first, second])));
    renderInbox();
    await list().findByText("Fix the login button");
    const items = list().getAllByRole("listitem").filter((item) => item.classList.contains("request-item"));
    expect(within(items[0]).getByText("HZ-0007")).toBeTruthy();
    expect(within(items[1]).getByText("HZ-0008")).toBeTruthy();

    fireEvent.click(within(items[1]).getByRole("button", { name: "View receipt" }));

    const dialog = screen.getByRole("dialog", { name: "Request receipt" });
    expect(within(dialog).getByText("HZ-0008")).toBeTruthy();
    expect(within(dialog).getByText("Add CSV export")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    fireEvent.click(within(items[0]).getByRole("button", { name: "查看回执" }));
    const zhDialog = screen.getByRole("dialog", { name: "请求回执" });
    expect(within(zhDialog).getByText("HZ-0007")).toBeTruthy();
    expect(within(zhDialog).getByText("shot.png")).toBeTruthy();
  });

  it("shows the receipt right after a request is sent", async () => {
    const created: IntakeRequest = { ...second, id: "r9", requestNumber: 42, status: "new" };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "POST" ? Response.json({ request: created }, { status: 201 }) : listResponse([]),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderInbox();
    await list().findByText("No requests yet.");

    fireEvent.change(screen.getByLabelText("What should the night crew do?"), { target: { value: "Add CSV export" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    const dialog = await screen.findByRole("dialog", { name: "Request receipt" });
    expect(within(dialog).getByText("HZ-0042")).toBeTruthy();
    expect(within(dialog).getByText("New")).toBeTruthy();
    expect(within(dialog).getByText("Ada")).toBeTruthy();
  });

  it("reloads the list after a request is sent", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return new Response("{}", { status: 201 });
      }
      return listResponse(fetchMock.mock.calls.length > 2 ? [second] : []);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderInbox();
    await list().findByText("No requests yet.");

    fireEvent.change(screen.getByLabelText("What should the night crew do?"), { target: { value: "Add CSV export" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));

    expect(await list().findByText("Add CSV export")).toBeTruthy();
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/requests")).toHaveLength(3);
  });
});

describe("InboxView night workshop", () => {
  function workshop() {
    return within(screen.getByRole("region", { name: "Night workshop" }));
  }

  function stationOf(name: RegExp) {
    return workshop().getByRole("button", { name }).closest<HTMLElement>(".office-card-track")?.dataset.station;
  }

  async function flush(ms = 0) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }

  it("shows the workshop above the form and opens a receipt from a card", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(listResponse([first, second])));
    renderInbox();
    await list().findByText("Fix the login button");

    expect(stationOf(/HZ-0007/)).toBe("creator");
    expect(stationOf(/HZ-0008/)).toBe("reporter");
    fireEvent.click(workshop().getByRole("button", { name: "HZ-0008 · Done, open receipt" }));

    const dialog = screen.getByRole("dialog", { name: "Request receipt" });
    expect(within(dialog).getByText("Add CSV export")).toBeTruthy();
  });

  it("fetches the list again every 30 seconds and moves the card", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(listResponse([{ ...first, status: "triaged" }]))
        .mockResolvedValueOnce(listResponse([{ ...first, status: "in_progress" }]));
      vi.stubGlobal("fetch", fetchMock);
      renderInbox();
      await flush();
      expect(stationOf(/HZ-0007/)).toBe("triage");

      await flush(29_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await flush(1_000);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock).toHaveBeenLastCalledWith("/api/requests", { cache: "no-store" });
      expect(stationOf(/HZ-0007/)).toBe("fixer");
      expect(workshop().getByRole("button", { name: "Fixer elf" }).classList.contains("is-working")).toBe(true);
      // A quiet poll never shows "Refreshing…".
      expect(list().getByRole("button", { name: "Refresh" })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the last list when a poll fails", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(listResponse([first]))
        .mockResolvedValueOnce(new Response("{}", { status: 500 }))
        .mockRejectedValueOnce(new TypeError("offline"));
      vi.stubGlobal("fetch", fetchMock);
      renderInbox();
      await flush();

      await flush(30_000);
      await flush(30_000);

      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(list().getByText("Fix the login button")).toBeTruthy();
      expect(list().queryByRole("alert")).toBeNull();
      expect(stationOf(/HZ-0007/)).toBe("creator");
    } finally {
      vi.useRealTimers();
    }
  });
});
