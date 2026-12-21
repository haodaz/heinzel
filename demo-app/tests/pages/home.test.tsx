import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import { useLocale } from "../helpers/i18n";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

describe("home page", () => {
  it("shows the key figures in English", async () => {
    useLocale("en");
    render(await HomePage());
    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getByText("Stores").previousElementSibling?.textContent).toBe("8");
    expect(screen.getByText("Daily sales from 2025-01-01 to 2025-12-31.")).toBeTruthy();
  });

  it("shows the key figures in Chinese when no language is saved", async () => {
    useLocale();
    render(await HomePage());
    expect(screen.getByRole("heading", { name: "概览" })).toBeTruthy();
    expect(screen.getByText("商品品类").previousElementSibling?.textContent).toBe("6");
  });
});
