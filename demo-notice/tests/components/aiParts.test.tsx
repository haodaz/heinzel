import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ChasePanel, REMINDED_KEY, type ChaseLabel } from "@/components/ChasePanel";
import { DRAFT_KEY } from "@/components/NoticeDraftForm";
import { TidyPanel, type TidyLabel } from "@/components/TidyPanel";
import { SAMPLE_DRAFT } from "@/lib/sampleDraft";

const tidyLabels: Record<TidyLabel, string> = {
  title: "Tidy up",
  intro: "Intro",
  sample: "Use a sample draft",
  run: "Run tidy up",
  emptyTitle: "Empty envelope",
  empty: "Write something",
  ready: "Ready",
  stale: "Changed",
  summary: "Three key points",
  bigType: "Big type",
  english: "English version",
  keptInChinese: "Kept in Chinese",
  noPoints: "No points",
  demo: "Demo: rule-based",
};

const chaseLabels: Record<ChaseLabel, string> = {
  title: "Chase list",
  headline: "3 parents haven't read yet",
  messageLabel: "Reminder",
  remind: "Remind all 3 parents",
  sent: "3 parents reminded",
  undo: "Undo",
  namesNote: "Demo names",
  demo: "Demo: rule-based",
};

beforeEach(() => window.localStorage.clear());

describe("Tidy up", () => {
  it("shows a friendly empty state until there is a draft", () => {
    render(<TidyPanel firstSchool="P01" labels={tidyLabels} />);
    expect(screen.getByText("Empty envelope")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Run tidy up" })).toHaveProperty("disabled", true);
    expect(screen.getByText("Demo: rule-based")).toBeTruthy();
  });

  it("fills in the sample draft and tidies it into three versions", () => {
    render(<TidyPanel firstSchool="P01" labels={tidyLabels} />);
    fireEvent.click(screen.getByRole("button", { name: "Use a sample draft" }));
    expect(JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "{}")).toMatchObject({ school: "P01", title: SAMPLE_DRAFT.title });
    expect(screen.getByRole("heading", { name: "Three key points" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("When: Friday 26 December, 8:30 am")).toBeTruthy();
    expect(screen.getByText("学校操场")).toBeTruthy();
  });

  it("writes the English version of the sample draft entirely in English", () => {
    render(<TidyPanel firstSchool="P01" labels={tidyLabels} />);
    fireEvent.click(screen.getByRole("button", { name: "Use a sample draft" }));
    fireEvent.click(screen.getByRole("button", { name: "Run tidy up" }));
    const english = screen.getByRole("region", { name: "English version" });
    const letter = english.querySelector(".english-letter")?.textContent ?? "";
    expect(letter).toContain("Dear parents,");
    expect(letter).not.toMatch(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/);
    expect(english.textContent).not.toMatch(/[\u4e00-\u9fff]/);
    expect(screen.queryByText("Kept in Chinese")).toBeNull();
  });

  it("asks to tidy again after the draft changes", () => {
    render(<TidyPanel firstSchool="P01" labels={tidyLabels} />);
    fireEvent.click(screen.getByRole("button", { name: "Use a sample draft" }));
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ school: "P01", title: "T", body: "明天下午3点开家长会。" }));
    act(() => {
      globalThis.dispatchEvent(new Event("storage"));
    });
    expect(screen.getByRole("status").textContent).toBe("Changed");
    fireEvent.click(screen.getByRole("button", { name: "Run tidy up" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("When: tomorrow, 3:00 pm")).toBeTruthy();
  });
});

describe("the chase list", () => {
  function renderPanel() {
    render(
      <ChasePanel
        noticeId="N039"
        groups={[{ code: "J03-8-2", heading: "Grade 8, Class 2: 3 not read", listLabel: "Unread", names: ["#03 Wang", "#11 Li", "#20 Zhao"], more: null }]}
        message="Hello! Please read the notice."
        labels={chaseLabels}
      />,
    );
  }

  it("lists the unread parents with the reminder, and remembers 'sent' on this device", () => {
    renderPanel();
    expect(screen.getByRole("list", { name: "Unread" }).children).toHaveLength(3);
    expect(screen.getByText("Hello! Please read the notice.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remind all 3 parents" }));
    expect(screen.getByRole("status").textContent).toContain("3 parents reminded");
    expect(JSON.parse(window.localStorage.getItem(REMINDED_KEY) ?? "[]")).toEqual(["N039"]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: "Remind all 3 parents" })).toBeTruthy();
  });
});
