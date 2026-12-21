import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BoardView, MessageForm } from "@/components/world/FeaturePanels";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import type { IntakeRequest, RequestStatus } from "@/lib/types";

function request(requestNumber: number, status: RequestStatus, extra: Partial<IntakeRequest> = {}): IntakeRequest {
  return {
    id: `11111111-1111-4111-8111-${String(requestNumber).padStart(12, "0")}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text: `request ${requestNumber}`,
    language: "en",
    status,
    attachments: [],
    ...extra,
  };
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("the reception bell", () => {
  it("leaves a message for the Product Creator, filed under the workshop or something else", async () => {
    const created = request(12, "new", { kind: "message", projectId: "heinzel" });
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ request: created }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const onSubmitted = vi.fn();
    const onViewReceipt = vi.fn();
    render(
      <LanguageProvider>
        <MessageForm name="Ada" onSubmitted={onSubmitted} onViewReceipt={onViewReceipt} onCheckIn={() => undefined} />
      </LanguageProvider>,
    );
    fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "Could the gate remember me?" } });
    fireEvent.click(screen.getByLabelText("The workshop itself"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Leave the message" }));
    });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      sender: "Ada",
      text: "Could the gate remember me?",
      language: "en",
      projectId: "heinzel",
      projectSource: "picked",
      kind: "message",
    });
    expect(onSubmitted).toHaveBeenCalledWith(created);
    expect(screen.getByRole("status").textContent).toContain("on the board under Messages");
    fireEvent.click(screen.getByRole("button", { name: "View receipt" }));
    expect(onViewReceipt).toHaveBeenCalledWith(created);
  });

  it("sends a visitor who has not checked in to reception first", () => {
    const onCheckIn = vi.fn();
    render(
      <LanguageProvider>
        <MessageForm name={null} onSubmitted={() => undefined} onViewReceipt={() => undefined} onCheckIn={onCheckIn} />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Go to reception" }));
    expect(onCheckIn).toHaveBeenCalled();
  });
});

describe("the project board, full size", () => {
  const all = [
    request(1, "new", { projectId: "notice" }),
    request(2, "checking", { projectId: "edu-dashboard" }),
    request(3, "new", { kind: "message", projectId: "heinzel" }),
  ];

  it("shows the columns with counts, filters by product, and opens a card's thread and receipt", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          messages: [{ id: "m1", createdAt: "2026-12-20T11:00:00Z", author: "Ada", askedBy: "fixer", question: "Which page?", body: "Scores" }],
        }),
      ),
    );
    const onViewReceipt = vi.fn();
    render(
      <LanguageProvider>
        <BoardView requests={all} onViewReceipt={onViewReceipt} />
      </LanguageProvider>,
    );
    expect(within(screen.getByRole("region", { name: "New" })).getByRole("button", { name: "HZ-0001" })).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Checking" })).getByText("1")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Messages" })).getByRole("button", { name: "HZ-0003" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Notices" }));
    expect(screen.queryByRole("button", { name: "HZ-0002" })).toBeNull();
    expect(screen.getByRole("button", { name: "HZ-0001" })).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "HZ-0001" }));
    });
    const detail = within(screen.getByRole("region", { name: "HZ-0001" }));
    expect(detail.getByText("Scores")).toBeTruthy();
    fireEvent.click(detail.getByRole("button", { name: "View receipt" }));
    expect(onViewReceipt).toHaveBeenCalledWith(all[0]);
  });
});
