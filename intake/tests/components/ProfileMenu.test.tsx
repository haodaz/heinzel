import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { ProfileMenu } from "@/components/ProfileMenu";
import { VISITOR_LOOK_STORAGE_KEY } from "@/components/world/useVisitorLook";
import { LOOK_COLORS_KEY } from "@/lib/world/appearance";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

const navigation = vi.hoisted(() => ({ to: vi.fn() }));
vi.mock("@/lib/navigate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/navigate")>()),
  navigateTo: navigation.to,
}));

const ADA = { id: "8f14e45f-ceea-4672-9c1f-5b2d3a1e6c7b", name: "Ada", login: "ada@example.com", look: "visitor_2" };

/** The account API: who is signed in (or nobody), registration, appearance; plus the notifications. */
function serve(user: Record<string, unknown> | null, unread = 0) {
  let current = user;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/account" && init?.method === "POST") {
      current = { ...ADA, look: null };
      return Response.json({ user: current }, { status: 201 });
    }
    if (url === "/api/account" && init?.method === "PATCH") return Response.json({ ok: true, colors: "device" });
    if (url === "/api/account") return Response.json({ available: true, logins: true, user: current });
    if (url === "/api/notifications") {
      return Response.json({
        notifications: Array.from({ length: unread }, (_, i) => ({
          id: `n${i}`,
          requestId: "r",
          kind: "released",
          title: { zh: "上线了", en: "Live" },
          body: { zh: "", en: "" },
          link: null,
          createdAt: "2026-12-21T10:00:00Z",
          readAt: null,
        })),
      });
    }
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function renderMenu() {
  render(
    <LanguageProvider>
      <ProfileMenu />
    </LanguageProvider>,
  );
  await act(async () => undefined);
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  navigation.to.mockReset();
});

describe("the profile button", () => {
  it("signed out: 登录, with 注册 inside; registration asks login, name, password and invite code, and no look", async () => {
    const fetchMock = serve(null);
    await renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    fireEvent.click(screen.getByRole("button", { name: "Register" }));
    const form = within(screen.getByRole("form", { name: "Register" }));
    const fields = form.getAllByRole("textbox").length + document.querySelectorAll("input[type=password]").length;
    expect(fields).toBe(4);
    expect(form.getByLabelText(/^Login/)).toBeTruthy();
    expect(form.getByLabelText(/^What should we call you/)).toBeTruthy();
    expect(form.getByLabelText(/^Invite code/)).toBeTruthy();
    expect(form.queryByRole("button", { name: /Look \d/ })).toBeNull();

    fireEvent.change(form.getByLabelText(/^Login/), { target: { value: "ada@example.com" } });
    fireEvent.change(form.getByLabelText(/^What should we call you/), { target: { value: "Ada" } });
    fireEvent.change(document.querySelector("input[name=password]") as HTMLInputElement, { target: { value: "lantern-night-7" } });
    fireEvent.change(form.getByLabelText(/^Invite code/), { target: { value: "night-crew" } });
    await act(async () => {
      fireEvent.click(form.getByRole("button", { name: "Register" }));
    });
    const sent = fetchMock.mock.calls.find(([url, init]) => url === "/api/account" && init?.method === "POST");
    expect(JSON.parse(String(sent?.[1]?.body))).toEqual({
      login: "ada@example.com",
      displayName: "Ada",
      password: "lantern-night-7",
      inviteCode: "night-crew",
    });

    // then the avatar editor opens as ONE big panel: looks and colours together, no steps or category switch
    const editor = within(screen.getByRole("dialog", { name: "Your look" }));
    expect(editor.queryByRole("group", { name: "Categories" })).toBeNull();
    expect(editor.getByRole("img", { name: "Preview" })).toBeTruthy();
    // no visible "Preview" caption: only the name tag under the feet
    expect(editor.queryByText("Preview")).toBeNull();
    expect(editor.getByText("Ada", { selector: ".mp-editor-tag" })).toBeTruthy();
    const looks = within(editor.getByRole("group", { name: "Look" }));
    expect(looks.getAllByRole("button")).toHaveLength(4);
    fireEvent.click(looks.getByRole("button", { name: "Look 3 · Ember apprentice" }));
    expect(looks.getByRole("button", { name: "Look 3 · Ember apprentice" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(looks.getByRole("button", { name: "Look 3 · Ember apprentice" })).getByText("✓ Wearing")).toBeTruthy();
    expect(editor.getByRole("button", { name: "Random" })).toBeTruthy();
    fireEvent.click(editor.getByRole("button", { name: "Turn the character" }));
    await act(async () => {
      fireEvent.click(editor.getByRole("button", { name: "Done" }));
    });
    expect(window.localStorage.getItem(VISITOR_LOOK_STORAGE_KEY)).toBe("visitor_3");
    expect(window.localStorage.getItem(LOOK_COLORS_KEY)).toBeNull();
    expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/account" && init?.method === "PATCH")).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Your look" })).toBeNull();
  });

  it("signed in: bell, avatar and name; a framed menu with the profile row, 我的需求, 通知, 换造型, rules, deletion and 退出", async () => {
    serve(ADA, 2);
    await renderMenu();
    expect(screen.getByRole("link", { name: "Notifications: 2 unread" }).getAttribute("href")).toBe("/mine#notifications");
    const button = screen.getByRole("button", { name: "Account menu: Ada" });
    expect(button.textContent).toContain("Ada");
    expect(button.querySelector(".profile-avatar-frame .sprite-thumb")).toBeTruthy();
    fireEvent.click(button);
    const menu = within(screen.getByRole("group", { name: "Account menu: Ada" }));
    expect(menu.getByRole("link", { name: /Ada\s*Profile/ }).getAttribute("href")).toBe("/profile");
    expect(menu.getByRole("link", { name: "Rules & Privacy" }).getAttribute("href")).toBe("/profile/rules");
    expect(menu.getByRole("button", { name: "Request account deletion" })).toBeTruthy();
    expect(menu.getByRole("button", { name: "Change look" })).toBeTruthy();
    expect(menu.getByRole("link", { name: "My requests" }).getAttribute("href")).toBe("/mine");
    expect(menu.getByRole("link", { name: /Notifications/ }).textContent).toContain("2 unread");
    expect(menu.queryByRole("link", { name: "Admin" })).toBeNull();
    expect(menu.getByRole("button", { name: "Sign out" })).toBeTruthy();
    fireEvent.click(menu.getByRole("button", { name: "Change look" }));
    expect(screen.getByRole("dialog", { name: "Your look" })).toBeTruthy();
  });

  it("asks 好大壮 to delete the account with a message, after a small confirmation", async () => {
    const fetchMock = serve(ADA);
    fetchMock.mockImplementationOnce(async () => Response.json({ available: true, logins: true, user: ADA }));
    await renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Account menu: Ada" }));
    fireEvent.click(screen.getByRole("button", { name: "Request account deletion" }));
    const confirm = within(screen.getByRole("group", { name: "Request account deletion" }));
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) =>
      url === "/api/requests" && init?.method === "POST"
        ? Response.json({ request: { id: "r1", requestNumber: 9, createdAt: "2026-12-21T10:00:00Z", attachments: [] } }, { status: 201 })
        : Response.json({ available: true, logins: true, user: ADA, notifications: [] }),
    );
    await act(async () => {
      fireEvent.click(confirm.getByRole("button", { name: "Send the request" }));
    });
    const post = fetchMock.mock.calls.find(([url, init]) => url === "/api/requests" && init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ kind: "message", projectId: "heinzel", sender: "Ada" });
    expect(JSON.parse(String(post?.[1]?.body)).text).toContain("ada@example.com");
    expect(screen.getByRole("status").textContent).toContain("Hao Dazhuang will delete your account");
  });

  it("shows 管理后台 to the owner only", async () => {
    serve({ ...ADA, isOwner: true });
    await renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Account menu: Ada" }));
    expect(screen.getByRole("link", { name: "Admin" }).getAttribute("href")).toBe("/studio");
  });

  it("gives the owner no Change look: she is 好大壮 in person", async () => {
    serve({ ...ADA, isOwner: true });
    await renderMenu();
    fireEvent.click(screen.getByRole("button", { name: "Account menu: Ada" }));
    expect(screen.queryByRole("button", { name: "Change look" })).toBeNull();
    expect(screen.getByRole("link", { name: "Admin" })).toBeTruthy();
  });
});
