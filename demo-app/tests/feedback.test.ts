import { describe, expect, it } from "vitest";
import { FEEDBACK_INBOX, feedbackHref } from "@/lib/feedback";

describe("feedbackHref", () => {
  it("points at the intake inbox", () => {
    expect(FEEDBACK_INBOX).toBe("https://www.aiyeban.com/inbox");
  });

  it("passes the full page address, encoded, as from", () => {
    const page = "https://demo.aiyeban.com/query?school=3&from=2025-12-01&to=2025-12-31";
    const href = feedbackHref(page);

    expect(href).toBe(
      "https://www.aiyeban.com/inbox?from=https%3A%2F%2Fdemo.aiyeban.com%2Fquery%3Fschool%3D3%26from%3D2025-12-01%26to%3D2025-12-31",
    );
    expect(new URL(href).searchParams.get("from")).toBe(page);
  });
});
