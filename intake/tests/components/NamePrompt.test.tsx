import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { NamePrompt } from "@/components/NamePrompt";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";

function renderPrompt() {
  render(
    <LanguageProvider>
      <LanguageSwitch />
      <NamePrompt />
    </LanguageProvider>,
  );
}

function typeAndSave(value: string) {
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("NamePrompt", () => {
  it("asks for a name on a new device", () => {
    renderPrompt();
    expect(screen.getByRole("heading", { name: "Who is sending?" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("saves the cleaned-up name on the device", () => {
    renderPrompt();

    typeAndSave("  Ada   Lovelace ");

    expect(window.localStorage.getItem(SENDER_NAME_STORAGE_KEY)).toBe("Ada Lovelace");
    expect(screen.getByText("Ada Lovelace")).toBeTruthy();
    expect(screen.getByText("Sending as")).toBeTruthy();
  });

  it("remembers the name on the next visit", () => {
    window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
    renderPrompt();
    expect(screen.getByText("Ada")).toBeTruthy();
    expect(screen.queryByLabelText("Your name")).toBeNull();
  });

  it("ignores a stored value that is not a valid name", () => {
    window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "   ");
    renderPrompt();
    expect(screen.getByLabelText("Your name")).toBeTruthy();
  });

  it("rejects a blank or too long name with a translated message", () => {
    renderPrompt();

    typeAndSave("   ");
    expect(screen.getByRole("alert").textContent).toBe("Enter a name of 1 to 60 characters.");

    typeAndSave("a".repeat(61));
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(window.localStorage.getItem(SENDER_NAME_STORAGE_KEY)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(screen.getByRole("alert").textContent).toBe("请输入 1 到 60 个字符的名字。");
  });

  it("changes the name", () => {
    window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
    renderPrompt();

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByLabelText("Your name")).toHaveProperty("value", "Ada");
    typeAndSave("Grace");

    expect(screen.getByText("Grace")).toBeTruthy();
    expect(window.localStorage.getItem(SENDER_NAME_STORAGE_KEY)).toBe("Grace");
  });

  it("keeps the old name when the change is cancelled", () => {
    window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
    renderPrompt();

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Grace" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByText("Ada")).toBeTruthy();
    expect(window.localStorage.getItem(SENDER_NAME_STORAGE_KEY)).toBe("Ada");
  });
});
