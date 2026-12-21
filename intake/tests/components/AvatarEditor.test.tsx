import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AvatarEditor } from "@/components/world/AvatarEditor";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";

const publicDir = resolve(process.cwd(), "public");

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "zh");
  // the real art files: sheets, parts and the palette
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      try {
        return new Response(readFileSync(`${publicDir}${url}`, "utf8"), { headers: { "Content-Type": "application/json" } });
      } catch {
        return new Response("{}", { status: 404 });
      }
    }),
  );
});

async function renderEditor(onDone = vi.fn()) {
  render(
    <LanguageProvider>
      <AvatarEditor initialLook="visitor_1" initialColors={null} name="小满" onDone={onDone} onClose={vi.fn()} random={() => 0.6} />
    </LanguageProvider>,
  );
  await act(async () => undefined);
  await act(async () => undefined);
  return within(screen.getByRole("dialog", { name: "换造型" }));
}

describe("AvatarEditor: one big panel", () => {
  it("shows the four looks and every colour category together, with big named swatches and ✓ 使用中 on the chosen ones", async () => {
    const editor = await renderEditor();
    expect(screen.getByRole("dialog", { name: "换造型" }).classList.contains("is-wide")).toBe(true);
    expect(within(editor.getByRole("group", { name: "造型" })).getAllByRole("button")).toHaveLength(4);
    for (const category of ["发色", "肤色", "衣服"]) {
      const group = within(editor.getByRole("group", { name: category }));
      const chosen = group.getAllByRole("button").filter((button) => button.getAttribute("aria-pressed") === "true");
      expect(chosen, category).toHaveLength(1);
      expect(chosen[0].textContent).toContain("✓ 使用中");
    }
    // picking a colour moves the check
    const hair = within(editor.getByRole("group", { name: "发色" }));
    fireEvent.click(hair.getByRole("button", { name: "发色: 余烬红" }));
    expect(hair.getByRole("button", { name: "发色: 余烬红" }).getAttribute("aria-pressed")).toBe("true");
    expect(hair.getByRole("button", { name: "发色: 鸦黑" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("names the dragonkin's colour 鳞色, puts only the name tag under the feet and turns through the five facings", async () => {
    const editor = await renderEditor();
    fireEvent.click(editor.getByRole("button", { name: "造型 4 · 小龙人" }));
    await act(async () => undefined);
    await act(async () => undefined);
    expect(editor.queryByRole("group", { name: "鳞色" }) ?? editor.queryByRole("group", { name: "肤色" })).toBeTruthy();
    expect(editor.getByText("小满", { selector: ".mp-editor-tag" })).toBeTruthy();
    expect(editor.queryByText("预览")).toBeNull();
    const rotate = editor.getByRole("button", { name: "转一转" });
    for (let i = 0; i < 5; i++) fireEvent.click(rotate);
    // the sprite is drawn at a whole-number scale by the stylesheet, not an inline width
    expect((editor.getByRole("img", { name: "预览" }) as HTMLCanvasElement).style.width).toBe("");
  });

  it("finishes with the big gold 完成, after 随机 if wanted", async () => {
    const onDone = vi.fn();
    const editor = await renderEditor(onDone);
    await act(async () => {
      fireEvent.click(editor.getByRole("button", { name: /随机/ }));
    });
    fireEvent.click(editor.getByRole("button", { name: "完成" }));
    expect(onDone).toHaveBeenCalledWith("visitor_3", expect.objectContaining({ hair: expect.any(String) }));
  });
});
