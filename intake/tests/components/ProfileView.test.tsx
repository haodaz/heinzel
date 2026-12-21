import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { ProfileView } from "@/components/profile/ProfileView";
import { RulesView } from "@/components/profile/RulesView";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { PROFILE_STORAGE_KEY } from "@/lib/profile";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const ADA = { id: "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b", name: "Ada", login: "ada@example.com", look: "visitor_2" };

function serve() {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/account") return Response.json({ available: true, logins: true, user: ADA });
    if (url === "/api/profile" && init?.method === "PATCH") return Response.json({ ok: true, stored: "account" });
    if (url === "/api/profile") return Response.json({ profile: { about: "I teach maths", prefs: {} }, stored: "account", member: 1 });
    if (url === "/api/requests") {
      return Response.json({
        requests: [{ id: "r1", requestNumber: 1, createdAt: "2026-12-21T03:00:00Z", updatedAt: "2026-12-21T03:00:00Z", sender: "Ada", userId: ADA.id, text: "x", language: "en", status: "done", attachments: [] }],
      });
    }
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("the profile page", () => {
  it("shows the header, panels, badges and saves about you automatically", async () => {
    const fetchMock = serve();
    render(
      <LanguageProvider>
        <ProfileView />
      </LanguageProvider>,
    );
    await act(async () => undefined);
    await act(async () => undefined);
    expect(screen.getByRole("heading", { level: 1, name: "Ada" })).toBeTruthy();
    expect(screen.getByText("Only you")).toBeTruthy();
    expect(screen.getByText("Heinzel visitor no. 0001")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit look" })).toBeTruthy();
    for (const title of ["About you", "My requests", "Achievements", "Notifications", "Language for receipts and notices"]) {
      expect(screen.getByRole("region", { name: title })).toBeTruthy();
    }
    const about = within(screen.getByRole("region", { name: "About you" }));
    expect(about.getByText("ada@example.com")).toBeTruthy();
    const box = about.getByLabelText("What do you work on?");
    expect(box).toHaveProperty("value", "I teach maths");
    fireEvent.change(box, { target: { value: "I run the parents' group" } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    const patch = fetchMock.mock.calls.find(([url, init]) => url === "/api/profile" && init?.method === "PATCH");
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ about: "I run the parents' group" });
    expect(JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "{}").about).toBe("I run the parents' group");
    const badges = within(screen.getByRole("region", { name: "Achievements" }));
    expect(badges.getByText("First request").closest(".badge")?.classList.contains("is-earned")).toBe(true);
    expect(badges.getByText("First fix live").closest(".badge")?.classList.contains("is-earned")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Public card" }));
    expect(screen.getByRole("complementary", { name: "Public card" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit look" }));
    expect(screen.getByRole("dialog", { name: "Your look" })).toBeTruthy();
  });

  it("switches a notification group off and remembers it", async () => {
    serve();
    render(
      <LanguageProvider>
        <ProfileView />
      </LanguageProvider>,
    );
    await act(async () => undefined);
    const toggle = screen.getByRole("checkbox", { name: "Released live" });
    fireEvent.click(toggle);
    expect(JSON.parse(window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "{}").prefs.notify.released).toBe(false);
  });

  it("has a rules and privacy page in framed panels", () => {
    render(
      <LanguageProvider>
        <RulesView />
      </LanguageProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Rules & Privacy" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Privacy" })).toBeTruthy();
  });
});
