import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { MineView } from "@/components/mine/MineView";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest } from "@/lib/types";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ID = "11111111-1111-4111-8111-000000000007";
const mine: IntakeRequest = {
  id: ID,
  requestNumber: 7,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  sender: "Ada",
  text: "Read button does nothing\n\nOn the notice detail page",
  language: "en",
  status: "done",
  projectId: "notice",
  crewRelease: { tier: "auto", state: "released", previewUrl: "https://preview.example", compareUrl: null, liveUrl: "https://notice.aiyeban.com" },
  attachments: [],
};
const someoneElse: IntakeRequest = { ...mine, id: "11111111-1111-4111-8111-000000000008", requestNumber: 8, sender: "Grace", text: "Not mine" };

function serve(requests: IntakeRequest[]) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/requests") return Response.json({ requests });
    if (url === `/api/requests/${ID}/messages` && init?.method === "POST") return Response.json({ stored: "thread" }, { status: 201 });
    if (url === `/api/requests/${ID}/messages`) {
      return Response.json({
        messages: [{ id: "m1", createdAt: "2026-12-21T11:00:00Z", author: "fixer", askedBy: "fixer", question: "Which phone?", body: "Asked by the crew" }],
      });
    }
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderMine() {
  render(
    <LanguageProvider>
      <MineView />
    </LanguageProvider>,
  );
  await act(async () => undefined);
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
});

describe("My requests", () => {
  it("shows the visitor's tickets with their timeline, links, thread and receipt", async () => {
    serve([mine, someoneElse]);
    await renderMine();
    expect(screen.getByRole("heading", { name: "My requests", level: 1 })).toBeTruthy();
    const card = within(await screen.findByRole("article", { name: "Read button does nothing" }));
    expect(screen.queryByText("Not mine")).toBeNull();
    const stages = within(card.getByRole("list", { name: "Progress" }));
    expect(stages.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Submitted", "Triage", "Fixing", "Checking", "Live"]);
    expect(card.getByRole("link", { name: "Open the live page" }).getAttribute("href")).toBe("https://notice.aiyeban.com");
    expect(card.getByRole("link", { name: "Open the preview" }).getAttribute("href")).toBe("https://preview.example");
    expect(await card.findByText("Asked by the crew")).toBeTruthy();
    fireEvent.click(card.getByRole("button", { name: "View receipt" }));
    expect(within(screen.getByRole("dialog", { name: "Request receipt" })).getByText("HZ-0007")).toBeTruthy();
  });

  it("replies inline under the crew's question", async () => {
    const fetchMock = serve([mine]);
    await renderMine();
    const card = within(await screen.findByRole("article", { name: "Read button does nothing" }));
    fireEvent.change(card.getByLabelText("Your reply"), { target: { value: "An iPhone 15" } });
    await act(async () => {
      fireEvent.click(card.getByRole("button", { name: "Reply" }));
    });
    const post = fetchMock.mock.calls.find(([url, init]) => url === `/api/requests/${ID}/messages` && init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toEqual({ author: "Ada", askedBy: "visitor", question: "Which phone?", body: "An iPhone 15" });
    expect(card.getByRole("status").textContent).toBe("Sent. The crew reads it tonight.");
  });

  it("shows illustrated empty states with the way to the desk", async () => {
    serve([someoneElse]);
    await renderMine();
    expect(await screen.findByText("Nothing here yet. Bring your first request to the Requirements elf.")).toBeTruthy();
    expect(document.querySelectorAll(".empty-state .sprite-thumb").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("No notifications yet. The crew writes here when something changes.")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Go to the desk" })[0].getAttribute("href")).toBe("/desk");
  });
});
