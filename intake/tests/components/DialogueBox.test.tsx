import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DialogueBox } from "@/components/world/DialogueBox";
import type { Dialogue } from "@/lib/world/dialogue";

const dialogue: Dialogue = {
  portrait: "reporter",
  name: "Reporter elf",
  line: "No story to write yet. Want to see every request and its receipt?",
  choices: [
    { id: "list", label: "See the list" },
    { id: "leave", label: "Goodbye" },
  ],
};

function typed(container: HTMLElement): string {
  return container.querySelector(".world-dialogue-line")?.textContent ?? "";
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DialogueBox", () => {
  it("types the line out quickly while screen readers get it whole", () => {
    const { container } = render(<DialogueBox dialogue={dialogue} onChoose={() => undefined} />);
    expect(typed(container)).toBe("");
    expect(screen.getByRole("dialog", { name: "Reporter elf" })).toBeTruthy();
    expect(container.querySelector("#world-dialogue-said")?.textContent).toBe(dialogue.line);

    act(() => {
      vi.advanceTimersByTime(300);
    });
    const part = typed(container);
    expect(part.length).toBeGreaterThan(0);
    expect(dialogue.line.startsWith(part)).toBe(true);
    expect(part.length).toBeLessThan(dialogue.line.length);

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(typed(container)).toBe(dialogue.line);
  });

  it("shows the whole line on a click, E or Space, then focuses the first choice", () => {
    for (const skip of ["click", "e", " "]) {
      const { container, unmount } = render(<DialogueBox dialogue={dialogue} onChoose={() => undefined} />);
      const box = screen.getByRole("dialog");
      expect(document.activeElement).toBe(box);
      if (skip === "click") fireEvent.click(box);
      else fireEvent.keyDown(box, { key: skip });
      expect(typed(container)).toBe(dialogue.line);
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "See the list" }));
      unmount();
    }
  });

  it("answers a choice and leaves on Escape", () => {
    const onChoose = vi.fn();
    render(<DialogueBox dialogue={dialogue} onChoose={onChoose} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onChoose).toHaveBeenLastCalledWith("leave");
    fireEvent.click(screen.getByRole("button", { name: "See the list" }));
    expect(onChoose).toHaveBeenLastCalledWith("list");
  });

  it("shows the speaker's portrait beside the box, and none for things", () => {
    const { container, rerender } = render(<DialogueBox dialogue={dialogue} onChoose={() => undefined} />);
    expect(container.querySelector("img.world-dialogue-portrait")?.getAttribute("src")).toBe(
      "/world/portraits/reporter.png",
    );
    rerender(<DialogueBox dialogue={{ ...dialogue, portrait: null }} onChoose={() => undefined} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".world-dialogue")?.classList.contains("has-portrait")).toBe(false);
  });
});
