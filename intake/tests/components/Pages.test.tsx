import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/LanguageProvider";
import { BoardView } from "@/components/pages/BoardView";
import { ChecksView } from "@/components/pages/ChecksView";
import { FeedbackView } from "@/components/pages/FeedbackView";
import { InsightsView } from "@/components/pages/InsightsView";
import { ProjectView, ProjectsView } from "@/components/pages/ProjectsView";
import { ReportsView } from "@/components/pages/ReportsView";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/locale";
import { SENDER_NAME_STORAGE_KEY } from "@/lib/senderName";
import type { IntakeRequest } from "@/lib/types";
import { REPORT_ROW } from "../helpers/reportFixtures";
import { parseReportRow } from "@/lib/reports";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

function request(n: number, status: IntakeRequest["status"], extra: Partial<IntakeRequest> = {}): IntakeRequest {
  return { id: `r${n}`, requestNumber: n, createdAt: "2026-12-21T03:00:00Z", updatedAt: "2026-12-21T03:00:00Z", sender: "Ada", text: `request ${n}\nmore about ${n}`, language: "en", status, attachments: [], ...extra };
}

const CHECK = {
  id: "r3:check:1",
  runId: "night",
  requestId: "r3",
  requestNumber: 3,
  attempt: 1,
  status: "done",
  startedAt: "2026-12-21T02:00:00Z",
  endedAt: null,
  summary: "PASS",
  pass: false,
  reasons: ["tests failed"],
  commands: [{ name: "npm test", ok: false, tail: "1 failed" }],
  review: { verdict: "fail", reasons: ["no test"] },
  sonar: "gate OK",
};

function serve(requests: IntakeRequest[], extra: Record<string, unknown> = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/requests" && init?.method === "POST") {
      return Response.json({ request: { ...request(9, "new"), attachments: [] } }, { status: 201 });
    }
    if (url === "/api/requests") return Response.json({ requests });
    if (url === "/api/reports") return Response.json({ reports: extra.reports ?? [] });
    if (url === "/api/checks") return Response.json({ checks: extra.checks ?? [] });
    if (url.endsWith("/messages")) return Response.json({ messages: [] });
    return new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function show(node: ReactNode) {
  render(<LanguageProvider>{node}</LanguageProvider>);
  await act(async () => undefined);
  await act(async () => undefined);
}

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  window.localStorage.setItem(SENDER_NAME_STORAGE_KEY, "Ada");
  window.history.replaceState(null, "", "/");
});

describe("full pages with list → detail", () => {
  it("shows the board as a page: product tabs, columns with cards, and a card's detail beside it", async () => {
    serve([request(1, "new"), request(2, "done", { projectId: "notice" })]);
    await show(<BoardView />);
    expect(screen.getByRole("heading", { level: 1, name: "Project board" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const newColumn = within(screen.getByRole("region", { name: "New" }));
    fireEvent.click(newColumn.getByRole("button", { name: /request 1/ }));
    expect(window.location.search).toBe("?card=HZ-0001");
    const detail = within(screen.getByRole("region", { name: "HZ-0001" }));
    expect(detail.getByText("more about 1")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Messenger" }));
    expect(within(screen.getByRole("region", { name: "New" })).queryByRole("button", { name: /request 1/ })).toBeNull();
    expect(within(screen.getByRole("region", { name: "Done" })).getByRole("button", { name: /request 2/ })).toBeTruthy();
  });

  it("lists the morning reports by night and opens the full report", async () => {
    serve([], { reports: [parseReportRow(REPORT_ROW)] });
    await show(<ReportsView />);
    fireEvent.click(screen.getByRole("button", { name: /Two live, one waits for you/ }));
    const detail = within(screen.getByRole("region", { name: "Report of 2026-12-21" }));
    expect(detail.getByText("Look at the preview")).toBeTruthy();
    expect(detail.getByText("fixed the handler")).toBeTruthy();
    expect(window.location.search).toBe("?run=night-2026-12-21");
  });

  it("opens the latest report for the printing press", async () => {
    serve([], { reports: [parseReportRow(REPORT_ROW)] });
    await show(<ReportsView initialRun="latest" />);
    expect(screen.getByRole("region", { name: "Report of 2026-12-21" })).toBeTruthy();
  });

  it("shows check runs and one run's commands, review and Sonar", async () => {
    serve([], { checks: [CHECK] });
    await show(<ChecksView />);
    fireEvent.click(screen.getByRole("button", { name: /npm test/ }));
    const detail = within(screen.getByRole("region", { name: "HZ-0003" }));
    expect(detail.getByText("tests failed")).toBeTruthy();
    expect(detail.getByText("gate OK")).toBeTruthy();
    expect(detail.getByText("1 failed")).toBeTruthy();
  });

  it("shows insight briefs and themes as cards with filters, and a theme's detail", async () => {
    serve([], { reports: [parseReportRow(REPORT_ROW)] });
    await show(<InsightsView />);
    expect(screen.getByRole("heading", { level: 1, name: "Analysis" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    const list = within(screen.getByRole("region", { name: "Briefs and themes" }));
    expect(list.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(list.getByRole("button", { name: /Read button does nothing/ }));
    const detail = within(screen.getByRole("region", { name: "Read button does nothing" }));
    expect(detail.getByText("Parents cannot confirm")).toBeTruthy();
    expect(detail.getByRole("link", { name: "HZ-0003" }).getAttribute("href")).toBe("/board?card=HZ-0003");
    expect(detail.getByText("Fix the read button")).toBeTruthy();
    expect(detail.getByText("Effort: S")).toBeTruthy();
  });

  it("shows illustrated empty states before the first night", async () => {
    serve([]);
    await show(<ReportsView />);
    expect(document.querySelector(".empty-state .sprite-thumb")).toBeTruthy();
  });
});

describe("the feedback box", () => {
  it("saves feedback on Heinzel as a request about project heinzel", async () => {
    const fetchMock = serve([]);
    await show(<FeedbackView />);
    expect(screen.getByRole("heading", { level: 1, name: "Feedback on Heinzel" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Your feedback on Heinzel"), { target: { value: "The board is hard to read on phones" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Post it" }));
    });
    const post = fetchMock.mock.calls.find(([url, init]) => url === "/api/requests" && init?.method === "POST");
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ projectId: "heinzel", kind: "request", sender: "Ada", text: "The board is hard to read on phones" });
    expect(screen.getByRole("status").textContent).toContain("Thank you");
  });
});

describe("project pages", () => {
  it("lists one card per product (the workshop included, 'other' left out) with its host, counts and last activity", async () => {
    serve([request(1, "new", { projectId: "notice" }), request(2, "needs_you", { projectId: "notice" }), request(3, "done", { projectId: "afterschool" })]);
    await show(<ProjectsView />);
    expect(screen.getByRole("heading", { level: 1, name: "Projects" })).toBeTruthy();
    const cards = screen.getAllByRole("article");
    expect(cards.map((card) => within(card).getByRole("heading").textContent)).toEqual([
      "Yunxi Learning Radar",
      "Yunxi Parent Messenger",
      "Yunxi After-school Buddy",
      "Heinzel Night Workshop",
    ]);
    const notice = within(screen.getByRole("article", { name: "Yunxi Parent Messenger" }));
    expect(notice.getByRole("link", { name: "Yunxi Parent Messenger" }).getAttribute("href")).toBe("/projects/notice");
    expect(notice.getByRole("link", { name: /notice\.aiyeban\.com/ }).getAttribute("target")).toBe("_blank");
    expect(notice.getByText("In progress").previousElementSibling?.textContent).toBe("1");
    expect(notice.getByText("With Hao Dazhuang").previousElementSibling?.textContent).toBe("1");
    expect(notice.getByText(/^Last activity:/)).toBeTruthy();
    expect(within(screen.getByRole("article", { name: "Yunxi Learning Radar" })).getByText("No requests yet")).toBeTruthy();
  });

  it("shows a product's page: intro, the big Open the product button, its requests, crew lines, checks, folder and the desk with it chosen", async () => {
    serve([request(3, "done", { projectId: "notice" }), request(5, "new", { projectId: "afterschool" })], {
      reports: [parseReportRow(REPORT_ROW)],
      checks: [CHECK],
    });
    await show(<ProjectView id="notice" />);
    expect(screen.getByRole("heading", { level: 1, name: "Yunxi Parent Messenger" })).toBeTruthy();
    expect(screen.getByText(/Tidy up/)).toBeTruthy();
    const open = screen.getByRole("link", { name: "Open the product ↗" });
    expect(open.getAttribute("href")).toBe("https://notice.aiyeban.com");
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toContain("noopener");
    expect(screen.getByRole("link", { name: "Request something for this product" }).getAttribute("href")).toBe("/desk?project=notice");
    expect(screen.getByRole("link", { name: "All projects" }).getAttribute("href")).toBe("/projects");
    // its requests only, each to its card on the board
    const requests = within(screen.getByRole("region", { name: "Requests" }));
    expect(requests.getByRole("link", { name: /request 3/ }).getAttribute("href")).toBe("/board?card=HZ-0003");
    expect(requests.queryByText(/request 5/)).toBeNull();
    // the morning report's line about it, and the check on its request
    const crew = within(screen.getByRole("region", { name: "Crew activity and releases" }));
    expect(crew.getByText("fixed the handler")).toBeTruthy();
    expect(crew.getByRole("link", { name: "Preview ↗" }).getAttribute("href")).toBe("https://p.example");
    const checks = within(screen.getByRole("region", { name: "Latest checks" }));
    expect(checks.getByRole("link", { name: /HZ-0003/ }).getAttribute("href")).toBe("/checks?check=r3%3Acheck%3A1");
    expect(screen.getByRole("link", { name: "Open the demo-notice/ folder on GitHub ↗" }).getAttribute("href")).toBe(
      "https://github.com/haodaz/heinzel/tree/main/demo-notice",
    );
  });

  it("links the board's product row to the project pages", async () => {
    serve([request(1, "new", { projectId: "notice" })]);
    await show(<BoardView />);
    const row = within(screen.getByRole("navigation", { name: "Projects" }));
    expect(row.getByRole("link", { name: /Messenger/ }).getAttribute("href")).toBe("/projects/notice");
    expect(row.getAllByRole("link")).toHaveLength(4);
  });
});
