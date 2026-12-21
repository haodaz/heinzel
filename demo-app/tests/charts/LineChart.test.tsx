import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LineChart } from "@/components/charts/LineChart";
import { niceMaximum } from "@/components/charts/scale";

describe("niceMaximum", () => {
  it.each([
    [0, 1],
    [7, 10],
    [180, 200],
    [2100, 2500],
    [41_000, 50_000],
  ])("rounds %d up to %d", (value, expected) => {
    expect(niceMaximum(value)).toBe(expected);
  });
});

describe("LineChart", () => {
  const points = [
    { label: "Jan", value: 100, valueLabel: "¥1" },
    { label: "Feb", value: 250, valueLabel: "¥2.50" },
    { label: "Mar", value: 180, valueLabel: "¥1.80" },
  ];

  it("draws one labelled point per value under an accessible title", () => {
    const { container } = render(<LineChart points={points} title="Revenue" formatTick={(value) => `T${value}`} />);

    expect(screen.getByRole("img", { name: "Revenue" })).toBeTruthy();
    expect(container.querySelectorAll("circle")).toHaveLength(3);
    expect(container.querySelector("circle title")?.textContent).toBe("Jan: ¥1");
    expect(screen.getByText("Feb")).toBeTruthy();
    expect(container.querySelector("path")?.getAttribute("d")).toMatch(/^M80,\d+(\.\d)? L/);
  });

  it("puts the highest point at the top of a rounded scale", () => {
    const { container } = render(<LineChart points={points} title="Revenue" formatTick={(value) => `T${value}`} />);

    expect(screen.getByText("T250")).toBeTruthy();
    expect(screen.getByText("T0")).toBeTruthy();
    const highest = container.querySelectorAll("circle")[1];
    expect(highest.getAttribute("cy")).toBe("16");
  });
});
