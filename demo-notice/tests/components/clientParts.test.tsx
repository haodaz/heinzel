import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CONFIRMED_KEY, ConfirmReadButton } from "@/components/ConfirmReadButton";
import { DRAFT_KEY, NoticeDraftForm, parseDraft, type DraftLabel } from "@/components/NoticeDraftForm";

const labels: Record<DraftLabel, string> = {
  school: "School",
  target: "To",
  wholeSchool: "Whole school",
  title: "Title",
  body: "Notice",
  attachment: "Attachment file name",
  saved: "Draft saved",
  clear: "Clear draft",
  send: "Send notice",
  sent: "Demo only",
  required: "Needs a title and text",
};

function renderForm() {
  render(
    <NoticeDraftForm
      schools={[
        { value: "P01", label: "Experimental" },
        { value: "P02", label: "No. 1" },
      ]}
      classes={[
        { value: "P01-3-1", label: "Grade 3, Class 1", school: "P01" },
        { value: "P02-4-2", label: "Grade 4, Class 2", school: "P02" },
      ]}
      labels={labels}
    />,
  );
}

beforeEach(() => window.localStorage.clear());

describe("the new-notice form", () => {
  it("saves the draft on this device as it is typed, and brings it back", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Parent meeting" } });
    fireEvent.change(screen.getByLabelText("Notice"), { target: { value: "Friday 4 pm" } });
    expect(parseDraft(window.localStorage.getItem(DRAFT_KEY), "P01")).toMatchObject({
      school: "P01",
      title: "Parent meeting",
      body: "Friday 4 pm",
    });
    expect(screen.getByText("Draft saved")).toBeTruthy();
  });

  it("offers only the chosen school's classes", () => {
    renderForm();
    expect(screen.getByRole("option", { name: "Grade 3, Class 1" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Grade 4, Class 2" })).toBeNull();
    fireEvent.change(screen.getByLabelText("School"), { target: { value: "P02" } });
    expect(screen.getByRole("option", { name: "Grade 4, Class 2" })).toBeTruthy();
  });

  it("asks for a title and text, then clears the draft on sending", () => {
    renderForm();
    fireEvent.click(screen.getByRole("button", { name: "Send notice" }));
    expect(screen.getByRole("alert").textContent).toBe("Needs a title and text");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "T" } });
    fireEvent.change(screen.getByLabelText("Notice"), { target: { value: "B" } });
    fireEvent.click(screen.getByRole("button", { name: "Send notice" }));
    expect(screen.getByRole("status").textContent).toBe("Demo only");
    expect(window.localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it("reads a broken saved draft as an empty one", () => {
    expect(parseDraft("{nope", "P03")).toEqual({ school: "P03", target: "", title: "", body: "", attachment: "" });
  });
});

describe("Confirm read", () => {
  it("remembers the confirmation on this device", () => {
    render(<ConfirmReadButton noticeId="N007" label="Confirm read" confirmedLabel="Read" />);
    fireEvent.click(screen.getByRole("button", { name: "Confirm read" }));
    expect(screen.getByRole("button", { name: "✓ Read" })).toHaveProperty("disabled", true);
    expect(JSON.parse(window.localStorage.getItem(CONFIRMED_KEY) ?? "[]")).toEqual(["N007"]);
  });
});
