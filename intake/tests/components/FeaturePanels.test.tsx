import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BoardView, FeaturePanels } from "@/components/world/FeaturePanels";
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

describe("empty panels", () => {
  it.each([
    ["board", "Project board", "The board is still empty: no requests yet."],
    ["checks", "Inspection log", "The inspection log is empty: nothing has been checked yet tonight."],
    ["report", "Printing press: the morning report", "No morning report yet: the reporter prints the first one after tonight's shift."],
  ] as const)("shows a pixel figure, a friendly line and the way to the desk on the %s", (panel, title, line) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    const onOpenDesk = vi.fn();
    render(
      <LanguageProvider>
        <FeaturePanels panel={panel} requests={[]} onClose={() => undefined} onViewReceipt={() => undefined} onOpenDesk={onOpenDesk} />
      </LanguageProvider>,
    );
    const dialog = within(screen.getByRole("dialog", { name: title }));
    expect(dialog.getByText(line)).toBeTruthy();
    expect(document.querySelector(".empty-state .sprite-thumb")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Go to the desk" }));
    expect(onOpenDesk).toHaveBeenCalled();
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

    fireEvent.click(screen.getByRole("button", { name: "Messenger" }));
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
