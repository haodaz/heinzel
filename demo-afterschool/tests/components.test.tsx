import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MySignups } from "@/components/MySignups";
import { SignupForm, type SignupLabel } from "@/components/SignupForm";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { translator } from "@/lib/i18n/dictionary";
import { SIGNUPS_KEY, parseSignups } from "@/lib/signups";

vi.mock("@/app/actions", () => ({ setLocale: vi.fn() }));

// jsdom cannot navigate: stop link clicks after React has handled them (form submits still go through).
function stayOnPage(event: Event) {
  if ((event.target as Element | null)?.closest("a")) event.preventDefault();
}

beforeEach(() => {
  window.localStorage.clear();
  document.addEventListener("click", stayOnPage);
  window.history.replaceState(null, "", "/courses?school=P01");
});

afterEach(() => {
  document.removeEventListener("click", stayOnPage);
  window.history.replaceState(null, "", "/");
});

const labels: Record<SignupLabel, string> = {
  child: "Child's name",
  grade: "Grade",
  slot: "Time slot",
  submit: "Sign up",
  done: "Signed up",
  duplicate: "Already signed up",
  nameRequired: "Enter the name",
};

function renderForm() {
  render(
    <SignupForm
      slots={[
        { value: "C001-1", label: "Tuesday" },
        { value: "C001-2", label: "Thursday" },
      ]}
      initialSlot="C001-2"
      grades={[
        { value: "4", label: "Grade 4" },
        { value: "5", label: "Grade 5" },
      ]}
      labels={labels}
    />,
  );
}

describe("header and footer", () => {
  it("shows the app in Chinese, and 提需求 links to the intake inbox with the current page", () => {
    render(<SiteHeader locale="zh" t={translator("zh")} />);
    expect(screen.getByRole("link", { name: "云溪课后伙伴" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "我的报名" }).getAttribute("href")).toBe("/mine");
    expect(screen.getByRole("link", { name: "帮我配课" }).getAttribute("href")).toBe("/match");
    const link = screen.getByRole("link", { name: "提需求" });
    expect(link.getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
    fireEvent.click(link);
    expect(new URL(link.getAttribute("href") ?? "").searchParams.get("from")).toBe(
      `${window.location.origin}/courses?school=P01`,
    );
    cleanup();
    render(<SiteFooter t={translator("en")} />);
    expect(screen.getByRole("link", { name: "Send feedback" }).getAttribute("href")).toBe("https://www.aiyeban.com/inbox");
  });
});

describe("the sign-up form", () => {
  it("saves the sign-up in this browser with the chosen slot and grade", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Child's name"), { target: { value: " 王小明 " } });
    fireEvent.change(screen.getByLabelText("Grade"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
    expect(screen.getByRole("status").textContent).toBe("Signed up");
    expect(parseSignups(window.localStorage.getItem(SIGNUPS_KEY))).toMatchObject([
      { slotId: "C001-2", child: "王小明", grade: 5 },
    ]);
  });

  it("asks for the name and refuses a second sign-up of the same child for the slot", () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
    expect(screen.getByRole("alert").textContent).toBe("Enter the name");
    for (let i = 0; i < 2; i++) {
      fireEvent.change(screen.getByLabelText("Child's name"), { target: { value: "王小明" } });
      fireEvent.click(screen.getByRole("button", { name: "Sign up" }));
    }
    expect(screen.getByRole("alert").textContent).toBe("Already signed up");
  });
});

describe("my sign-ups", () => {
  const mineLabels = { none: "None yet", cancel: "Cancel", child: "Child", course: "Course", when: "When" };

  it("lists the sign-up and cancels it", () => {
    window.localStorage.setItem(
      SIGNUPS_KEY,
      JSON.stringify([{ id: "a", slotId: "C001-1", child: "王小明", grade: 4, at: "2026-12-21T08:00:00Z" }]),
    );
    render(<MySignups slots={{ "C001-1": { course: "Watercolour", school: "P01", when: "Tuesday" } }} labels={mineLabels} />);
    expect(screen.getByText("王小明")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("None yet")).toBeTruthy();
  });
});
