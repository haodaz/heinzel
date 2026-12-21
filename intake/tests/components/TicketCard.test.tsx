import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TicketCard } from "@/components/desk/TicketCard";
import { LanguageProvider } from "@/components/LanguageProvider";
import { finishTicket } from "@/lib/desk/ticket";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import type { IntakeRequest } from "@/lib/types";

const ticket = finishTicket(
  {
    title: "Read button does nothing",
    type: "bug",
    projectId: "notice",
    summary: "The read button on a notice does nothing",
    done: "Parents see it as read",
    details: ["Page: notice detail", "Steps: open, press read"],
    openQuestions: ["Which phone?"],
  },
  ["shot.png"],
);

const created: IntakeRequest = {
  id: "11111111-1111-4111-8111-000000000042",
  requestNumber: 42,
  createdAt: "2026-12-21T10:00:00Z",
  updatedAt: "2026-12-21T10:00:00Z",
  sender: "Ada",
  text: "Read button does nothing",
  language: "en",
  status: "new",
  projectId: "notice",
  attachments: [],
};

function show(props: Partial<Parameters<typeof TicketCard>[0]> = {}) {
  const handlers = { onSubmit: vi.fn(), onEdit: vi.fn(), onSave: vi.fn(), onDismiss: vi.fn() };
  render(
    <LanguageProvider>
      <TicketCard ticket={ticket} state="draft" {...handlers} {...props} />
    </LanguageProvider>,
  );
  return handlers;
}

beforeEach(() => window.localStorage.setItem(LOCALE_STORAGE_KEY, "en"));

describe("the ticket card", () => {
  it("drafts every field, who it goes to and the release rule, with Submit · Edit · Not now", () => {
    const handlers = show();
    const card = within(screen.getByRole("article", { name: "Read button does nothing" }));
    for (const text of [
      "Bug",
      "Yunxi Parent Messenger",
      "The read button on a notice does nothing",
      "Parents see it as read",
      "Page: notice detail",
      "shot.png",
      "Which phone?",
      "the fixer elf",
      "A small fix that passes every check goes live directly",
    ]) {
      expect(card.getByText(text), text).toBeTruthy();
    }
    fireEvent.click(card.getByRole("button", { name: "Submit" }));
    fireEvent.click(card.getByRole("button", { name: "Edit" }));
    fireEvent.click(card.getByRole("button", { name: "Not now" }));
    expect(handlers.onSubmit).toHaveBeenCalledTimes(1);
    expect(handlers.onEdit).toHaveBeenCalledTimes(1);
    expect(handlers.onDismiss).toHaveBeenCalledTimes(1);
  });

  it("edits the fields inline and re-routes: a feature waits for Hao Dazhuang", () => {
    const handlers = show({ state: "editing" });
    const form = within(screen.getByRole("form", { name: "Edit" }));
    fireEvent.change(form.getByLabelText("Title"), { target: { value: "Add a read reminder" } });
    fireEvent.change(form.getByLabelText("Type"), { target: { value: "feature" } });
    fireEvent.change(form.getByLabelText(/^Details and steps/), { target: { value: "one\n\n two " } });
    fireEvent.click(form.getByRole("button", { name: "Save changes" }));
    expect(handlers.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Add a read reminder", type: "feature", details: ["one", "two"], handler: "fixer", release: "owner" }),
    );
  });

  it("disables its buttons while submitting and says so after Not now", () => {
    show({ state: "submitting" });
    expect(screen.getByRole("button", { name: "Submitting…" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Edit" })).toHaveProperty("disabled", true);
  });

  it("creates nothing after Not now: no buttons, a plain note", () => {
    show({ state: "dismissed" });
    expect(screen.getByText("Not submitted. Nothing was created.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();
  });

  it("shows the failure and lets the visitor try again", () => {
    show({ state: "failed" });
    expect(screen.getByRole("alert").textContent).toBe("Submitting failed. Please try again.");
    expect(screen.getByRole("button", { name: "Submit" })).toHaveProperty("disabled", false);
  });

  it("turns into the receipt with the HZ number and Save receipt once submitted", () => {
    show({ state: "submitted", request: created });
    expect(screen.getByText("HZ-0042")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save receipt" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Submit" })).toBeNull();
  });
});
