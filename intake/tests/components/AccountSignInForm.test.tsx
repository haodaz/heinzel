import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountSignInForm } from "@/components/AccountSignInForm";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function renderForm() {
  render(
    <LanguageProvider>
      <AccountSignInForm source="https://demo.aiyeban.com/" />
    </LanguageProvider>,
  );
  fireEvent.change(screen.getByLabelText("Login"), { target: { value: "ada@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "lantern-moon-7" } });
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("AccountSignInForm", () => {
  it("signs in with login and password and goes to the inbox, keeping the demo page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ user: { id: "u1", name: "Ada", login: "ada@example.com", look: null } }));
    vi.stubGlobal("fetch", fetchMock);
    renderForm();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    });
    expect(fetchMock).toHaveBeenCalledWith("/api/account/login", expect.objectContaining({ method: "POST" }));
    const sent = JSON.parse(fetchMock.mock.calls[0][1].body as string) as Record<string, string>;
    expect(Object.keys(sent).sort()).toEqual(["login", "password"]);
    expect(sent.login).toBe("ada@example.com");
    expect(sent.password).toBe((screen.getByLabelText("Password") as HTMLInputElement).value);
    expect(router.replace).toHaveBeenCalledWith("/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2F");
  });

  it.each([
    [401, "wrong_credentials", "Login or password is not right."],
    [429, "too_many_attempts", "Too many tries. Please wait a few minutes."],
    [503, "accounts_unavailable", "Something went wrong. Please try again."],
  ])("explains a %i answer", async (status, error, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error }, { status })));
    renderForm();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    });
    expect(screen.getByRole("alert").textContent).toBe(message);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
