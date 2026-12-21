import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { SignOutButton } from "@/components/SignOutButton";
import { TeamCodeForm } from "@/components/TeamCodeForm";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function renderForm() {
  render(
    <LanguageProvider>
      <LanguageSwitch />
      <TeamCodeForm />
    </LanguageProvider>,
  );
}

function submitCode(code: string) {
  fireEvent.change(screen.getByLabelText("Team code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Open inbox" }));
}

beforeEach(() => {
  router.replace.mockReset();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("TeamCodeForm", () => {
  it("keeps the button disabled until a code is typed", () => {
    renderForm();
    expect(screen.getByRole("button", { name: "Open inbox" })).toHaveProperty("disabled", true);
  });

  it("posts the code and opens the inbox", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    renderForm();

    submitCode("night-crew");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/inbox"));
    expect(fetchMock).toHaveBeenCalledWith("/api/session", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ code: "night-crew" });
  });

  it("keeps the demo page when opening the inbox", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
    render(
      <LanguageProvider>
        <TeamCodeForm source="https://demo.aiyeban.com/query?store=3" />
      </LanguageProvider>,
    );

    submitCode("night-crew");

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2Fquery%3Fstore%3D3"),
    );
  });

  it("shows a translated message for a wrong code", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    renderForm();

    submitCode("day-crew");

    expect((await screen.findByRole("alert")).textContent).toBe("That code is not right. Ask your team lead for it.");
    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    expect(screen.getByRole("alert").textContent).toBe("口令不正确，请向团队负责人确认。");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("shows a general message when the server fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));
    renderForm();

    submitCode("night-crew");

    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong. Please try again.");
  });

  it("shows a general message when the network fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    renderForm();

    submitCode("night-crew");

    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong. Please try again.");
    expect(screen.getByRole("button", { name: "Open inbox" })).toHaveProperty("disabled", false);
  });
});

describe("SignOutButton", () => {
  it("clears the session and returns to the gate", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <LanguageProvider>
        <SignOutButton />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(fetchMock).toHaveBeenCalledWith("/api/session", { method: "DELETE" });
  });

  it("returns to the gate even when the request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    render(
      <LanguageProvider>
        <SignOutButton />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});
