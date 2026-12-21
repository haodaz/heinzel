import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { CheckInCard } from "@/components/world/SystemCards";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

type Props = Partial<Parameters<typeof CheckInCard>[0]>;

function renderCard(props: Props = {}) {
  const onSave = vi.fn();
  render(
    <LanguageProvider>
      <CheckInCard initialName={null} initialLook="visitor_1" accounts logins onSave={onSave} onCancel={vi.fn()} {...props} />
    </LanguageProvider>,
  );
  return onSave;
}

/** Answers the account routes with `user`; sprite sheets get a 404 (the thumbnails stay blank). */
function stubFetch(user: Record<string, unknown>) {
  const fetchMock = vi.fn(async (url: string) =>
    url.startsWith("/api/account") ? Response.json({ user }, { status: 201 }) : new Response(null, { status: 404 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function bodyOf(fetchMock: ReturnType<typeof stubFetch>, url: string): Record<string, unknown> {
  const call = fetchMock.mock.calls.find(([u]) => u === url) as unknown as [string, RequestInit] | undefined;
  return JSON.parse(String(call?.[1].body)) as Record<string, unknown>;
}

function typePassword() {
  const input = screen.getByLabelText(/^Password/) as HTMLInputElement;
  fireEvent.change(input, { target: { value: "lantern-night-7" } });
  return input.value;
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("CheckInCard with logins (migration 0004)", () => {
  it("registers a login, the name we call the visitor and a password, and greets them by that name", async () => {
    const fetchMock = stubFetch({ id: "u1", name: "Ada L.", login: "ada@example.com", look: "visitor_1" });
    const onSave = renderCard();
    expect(screen.getByText(/nobody else sees it/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Login/), { target: { value: " Ada@Example.com " } });
    fireEvent.change(screen.getByLabelText("What should we call you?"), { target: { value: "Ada L." } });
    const password = typePassword();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    });
    expect(bodyOf(fetchMock, "/api/account")).toEqual({ login: "ada@example.com", displayName: "Ada L.", password, look: "visitor_1" });
    expect(onSave).toHaveBeenCalledWith("Ada L.", "visitor_1");
  });

  it("refuses a malformed login before sending anything", async () => {
    const fetchMock = stubFetch({});
    const onSave = renderCard();
    fireEvent.change(screen.getByLabelText(/^Login/), { target: { value: "a b" } });
    fireEvent.change(screen.getByLabelText("What should we call you?"), { target: { value: "Ada" } });
    typePassword();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    });
    expect(screen.getByRole("alert").textContent).toMatch(/email address, or a login of 3–40/);
    expect(fetchMock.mock.calls.some(([u]) => u.startsWith("/api/account"))).toBe(false);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("signs in with login and password only", async () => {
    const fetchMock = stubFetch({ id: "u1", name: "Ada L.", login: "ada@example.com", look: "visitor_3" });
    const onSave = renderCard();
    fireEvent.click(screen.getByRole("button", { name: "I already have an account" }));
    expect(screen.queryByLabelText("What should we call you?")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Login/), { target: { value: "ADA@example.com" } });
    const password = typePassword();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    });
    expect(bodyOf(fetchMock, "/api/account/login")).toEqual({ login: "ada@example.com", password });
    expect(onSave).toHaveBeenCalledWith("Ada L.", "visitor_3");
  });

  it("registers by name alone before migration 0004", async () => {
    const fetchMock = stubFetch({ id: "u1", name: "Ada", login: "ada", look: "visitor_1" });
    renderCard({ logins: false });
    expect(screen.queryByLabelText(/^Login/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ada" } });
    const password = typePassword();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Check in" }));
    });
    expect(bodyOf(fetchMock, "/api/account")).toEqual({ name: "Ada", password, look: "visitor_1" });
  });
});
