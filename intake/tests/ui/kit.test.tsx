import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { CtaButton, Panel, ReplyBox, initialsOf, tintOf } from "@/components/ui/kit";
import { ICON_PALETTE, ICON_SIZE, PIXEL_ICONS, iconPixels } from "@/lib/ui/pixelIcons";
import { SCENES, sceneStyle } from "@/lib/ui/scenes";
import { statusTone } from "@/lib/ui/statusTone";

describe("pixel icons", () => {
  it.each(Object.keys(PIXEL_ICONS))("%s is 12 × 12 with every letter in the palette", (name) => {
    const rows = PIXEL_ICONS[name as keyof typeof PIXEL_ICONS];
    expect(rows).toHaveLength(ICON_SIZE);
    for (const row of rows) {
      expect(row).toHaveLength(ICON_SIZE);
      for (const letter of row) expect(letter === "." || letter in ICON_PALETTE).toBe(true);
    }
    expect(iconPixels(name as keyof typeof PIXEL_ICONS).length).toBeGreaterThan(10);
  });
});

describe("scenes and tones", () => {
  it("crops the painted art for each card", () => {
    expect(sceneStyle("reception")).toEqual({ backgroundImage: "url(/world/art-workshop.jpg)", backgroundPosition: "8% 60%", backgroundSize: "300% auto" });
    for (const scene of Object.values(SCENES)) expect(scene.image).toMatch(/^\/world\/art-/);
  });

  it("gives each status a dot tone, unknown ones neutral", () => {
    expect(statusTone("new")).toBe("open");
    expect(statusTone("needs_you")).toBe("waiting");
    expect(statusTone("done")).toBe("done");
    expect(statusTone("later")).toBe("info");
  });
});

describe("list card initials", () => {
  it("takes one character for Chinese names and two letters otherwise, with a stable tint", () => {
    expect(initialsOf("好大壮")).toBe("好");
    expect(initialsOf("Ada Lovelace")).toBe("AL");
    expect(initialsOf("@grace")).toBe("GR");
    expect(initialsOf("  ")).toBe("?");
    expect(tintOf("Ada")).toBe(tintOf("Ada"));
  });
});

describe("framed panel, button and reply box", () => {
  it("folds the panel body with its chevron and labels the arrow button by its text", () => {
    window.localStorage.setItem("heinzel.locale", "en");
    render(
      <LanguageProvider>
        <Panel icon="board" title="Board" collapsible>
          <p>inside</p>
        </Panel>
        <CtaButton href="/desk">Bring a request</CtaButton>
      </LanguageProvider>,
    );
    expect(screen.getByRole("region", { name: "Board" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fold: Board" }));
    expect(screen.getByText("inside").closest("[hidden]")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Bring a request" }).getAttribute("href")).toBe("/desk");
  });

  it("fills the reply from a quick chip and sends it", async () => {
    window.localStorage.setItem("heinzel.locale", "en");
    const onSend = vi.fn(async () => true);
    render(
      <LanguageProvider>
        <ReplyBox label="Your reply" quick={["No rush"]} onSend={onSend} />
      </LanguageProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "No rush" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByRole("status");
    expect(onSend).toHaveBeenCalledWith("No rush");
  });
});
