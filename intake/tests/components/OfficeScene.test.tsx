import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { OfficeScene } from "@/components/OfficeScene";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { DEFAULT_SCENE, SCENE, type SceneConfig } from "@/lib/office/scene";
import type { IntakeRequest, RequestStatus } from "@/lib/types";

function request(requestNumber: number, status: RequestStatus): IntakeRequest {
  return {
    id: `r${requestNumber}`,
    requestNumber,
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:00Z",
    sender: "Ada",
    text: `Request ${requestNumber}`,
    language: "en",
    status,
    attachments: [],
  };
}

const testScene: SceneConfig = {
  ...DEFAULT_SCENE,
  stations: {
    inbox: { x: 5, y: 70 },
    triage: { x: 20, y: 80 },
    fixer: { x: 40, y: 85 },
    checker: { x: 60, y: 82 },
    analyst: { x: 78, y: 66 },
    reporter: { x: 90, y: 88 },
    creator: { x: 50, y: 60 },
  },
  cardOffset: { x: 4, y: -3 },
};

function Scene({ requests, onOpenCard = () => undefined }: { requests: IntakeRequest[]; onOpenCard?: () => void }) {
  return (
    <LanguageProvider>
      <LanguageSwitch />
      <OfficeScene requests={requests} onOpenCard={onOpenCard} scene={testScene} />
    </LanguageProvider>
  );
}

function scene() {
  return within(screen.getByRole("region", { name: "Night workshop" }));
}

function track(button: HTMLElement) {
  return button.closest<HTMLElement>(".office-card-track");
}

beforeEach(() => {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
});

describe("OfficeScene", () => {
  it("places every elf from the scene layout", () => {
    render(<Scene requests={[]} />);
    const fixer = scene().getByRole("button", { name: "Fixer elf" });
    expect(fixer.style.left).toBe("40%");
    expect(fixer.style.top).toBe("85%");
    expect(scene().getAllByRole("button", { name: /elf$/ })).toHaveLength(5);
  });

  it("uses the shipped scene.json by default", () => {
    render(
      <LanguageProvider>
        <OfficeScene requests={[]} onOpenCard={() => undefined} />
      </LanguageProvider>,
    );
    const analyst = screen.getByRole("button", { name: "Analyst elf" });
    expect(analyst.style.left).toBe(`${SCENE.stations.analyst.x}%`);
    expect(analyst.style.top).toBe(`${SCENE.stations.analyst.y}%`);
  });

  it("puts each card at the station for its status", () => {
    render(
      <Scene
        requests={[
          request(1, "new"),
          request(2, "triaged"),
          request(3, "in_progress"),
          request(4, "needs_you"),
          request(5, "done"),
        ]}
      />,
    );
    const stationOf = (number: string) =>
      track(scene().getByRole("button", { name: new RegExp(number) }))?.dataset.station;
    expect(stationOf("HZ-0001")).toBe("inbox");
    expect(stationOf("HZ-0002")).toBe("triage");
    expect(stationOf("HZ-0003")).toBe("fixer");
    expect(stationOf("HZ-0004")).toBe("creator");
    expect(stationOf("HZ-0005")).toBe("reporter");
    // Beside the elf at a working station, on the spot at the inbox and the chair.
    expect(track(scene().getByRole("button", { name: /HZ-0003/ }))?.style.transform).toBe("translate(44%, 82%)");
    expect(track(scene().getByRole("button", { name: /HZ-0004/ }))?.style.transform).toBe("translate(50%, 60%)");
  });

  it("shows the work sprite only where there is work", () => {
    render(<Scene requests={[request(3, "in_progress")]} />);
    const fixer = scene().getByRole("button", { name: "Fixer elf" });
    const triage = scene().getByRole("button", { name: "Triage elf" });
    expect(fixer.classList.contains("is-working")).toBe(true);
    expect(fixer.querySelector("img")?.getAttribute("src")).toBe("/office/elves/fixer-work.png");
    expect(triage.classList.contains("is-working")).toBe(false);
    expect(triage.querySelector("img")?.getAttribute("src")).toBe("/office/elves/triage-idle.png");
  });

  it("stacks several cards at one station with a count badge", () => {
    const { container } = render(
      <Scene
        requests={[request(9, "in_progress"), request(3, "in_progress"), request(4, "in_progress"), request(5, "new")]}
      />,
    );
    const tracks = ["HZ-0003", "HZ-0004", "HZ-0009"].map((number) =>
      track(scene().getByRole("button", { name: new RegExp(number) })),
    );
    // The oldest is on top; the others peek out slightly offset behind it.
    expect(tracks.map((element) => Number(element?.style.zIndex))).toEqual([203, 202, 201]);
    const offsets = ["HZ-0003", "HZ-0004"].map(
      (number) => scene().getByRole("button", { name: new RegExp(number) }).style.transform,
    );
    expect(offsets[0]).not.toBe(offsets[1]);

    const badges = container.querySelectorAll<HTMLElement>(".office-badge");
    expect(badges).toHaveLength(1);
    expect(badges[0].dataset.station).toBe("fixer");
    expect(badges[0].textContent).toBe("3");
  });

  it("slides a card to its new station when its status changes", () => {
    const { rerender } = render(<Scene requests={[request(3, "triaged")]} />);
    const before = scene().getByRole("button", { name: /HZ-0003/ });
    expect(track(before)?.dataset.station).toBe("triage");

    rerender(<Scene requests={[request(3, "in_progress")]} />);

    const after = scene().getByRole("button", { name: /HZ-0003/ });
    expect(after).toBe(before);
    expect(track(after)?.dataset.station).toBe("fixer");
    expect(track(after)?.style.transform).toBe("translate(44%, 82%)");
  });

  it("opens the receipt when a card is tapped", () => {
    const onOpenCard = vi.fn();
    const card = request(7, "needs_you");
    render(<Scene requests={[card]} onOpenCard={onOpenCard} />);
    fireEvent.click(scene().getByRole("button", { name: "HZ-0007 · Waiting for Hao Dazhuang, open receipt" }));
    expect(onOpenCard).toHaveBeenCalledWith(card);
  });

  it("says who an elf is and what it is doing, in English and Chinese", () => {
    render(<Scene requests={[request(3, "triaged")]} />);
    fireEvent.click(scene().getByRole("button", { name: "Triage elf" }));
    expect(scene().getByRole("status").textContent).toBe("Triage elf: sorting HZ-0003");
    expect(document.querySelector(".office-bubble")?.textContent).toBe("Triage elf: sorting HZ-0003");

    fireEvent.click(screen.getByRole("button", { name: "中文" }));
    const zhScene = within(screen.getByRole("region", { name: "夜班工坊" }));
    expect(zhScene.getByRole("status").textContent).toBe("分诊精灵：正在给 HZ-0003 分类");
    expect(zhScene.getByRole("button", { name: "HZ-0003 · 已分类，查看回执" })).toBeTruthy();
  });

  it("has a resting line for an idle elf, and a second tap closes the bubble", () => {
    render(<Scene requests={[]} />);
    const checker = scene().getByRole("button", { name: "Checker elf" });
    fireEvent.click(checker);
    expect(checker.getAttribute("aria-pressed")).toBe("true");
    expect(scene().getByRole("status").textContent).toBe("Checker elf: polishing the magnifying glass");

    fireEvent.click(checker);
    expect(scene().getByRole("status").textContent).toBe("");
    expect(document.querySelector(".office-bubble")).toBeNull();
  });

  it("closes the bubble by itself after a few seconds", () => {
    vi.useFakeTimers();
    try {
      render(<Scene requests={[]} />);
      fireEvent.click(scene().getByRole("button", { name: "Reporter elf" }));
      expect(document.querySelector(".office-bubble")).not.toBeNull();
      act(() => vi.advanceTimersByTime(6000));
      expect(document.querySelector(".office-bubble")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("labels the inbox and the Product Creator's empty chair", () => {
    render(<Scene requests={[]} />);
    expect(scene().getByText("Inbox")).toBeTruthy();
    expect(scene().getByText("Eyes closed").getAttribute("title")).toBe(
      "The Product Creator's chair: requests waiting for her decision",
    );
  });
});
