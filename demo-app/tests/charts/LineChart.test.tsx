import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LineChart } from "@/components/charts/LineChart";
import { niceMaximum } from "@/components/charts/scale";

describe("niceMaximum", () => {
  it.each([
    [0, 1],
    [7, 10],
    [88, 100],
    [180, 200],
    [2100, 2500],
    [41_000, 50_000],
  ])("rounds %d up to %d", (value, expected) => {
    expect(niceMaximum(value)).toBe(expected);
  });
});

describe("LineChart", () => {
  const labels = ["Autumn 2024", "Spring 2025", "Autumn 2025"];
  const series = [
    {
      key: "math",
      label: "Mathematics",
      points: [
        { value: 70, valueLabel: "70.0" },
        { value: 100, valueLabel: "100.0" },
        { value: 85, valueLabel: "85.0" },
      ],
    },
    {
      key: "english",
      label: "English",
      points: [
        { value: 80, valueLabel: "80.0" },
        { value: 75, valueLabel: "75.0" },
        { value: 60, valueLabel: "60.0" },
      ],
    },
  ];

  it("draws one line per series with labelled points and a legend", () => {
    const { container } = render(<LineChart title="Average score" labels={labels} series={series} formatTick={(value) => `T${value}`} />);

    expect(screen.getByRole("img", { name: "Average score" })).toBeTruthy();
    expect(container.querySelectorAll("path.line")).toHaveLength(2);
    expect(container.querySelectorAll("circle")).toHaveLength(6);
    expect(container.querySelector("circle title")?.textContent).toBe("Mathematics · Autumn 2024: 70.0");
    expect(screen.getByText("Spring 2025")).toBeTruthy();
    expect([...container.querySelectorAll(".legend li")].map((item) => item.textContent)).toEqual(["Mathematics", "English"]);
    expect(container.querySelector("path")?.getAttribute("d")).toMatch(/^M80,\d+(\.\d)? L/);
  });

  it("spans the value axis from the minimum to a rounded top", () => {
    const { container } = render(
      <LineChart title="Average score" labels={labels} series={series} formatTick={(value) => `T${value}`} minimum={60} />,
    );

    expect(screen.getByText("T60")).toBeTruthy();
    expect(screen.getByText("T100")).toBeTruthy();
    const circles = container.querySelectorAll("circle");
    expect(circles[1].getAttribute("cy")).toBe("16");
    expect(circles[5].getAttribute("cy")).toBe("260");
  });

  it("leaves out the legend for a single series", () => {
    const { container } = render(<LineChart title="One" labels={labels} series={[series[0]]} formatTick={String} />);
    expect(container.querySelector(".legend")).toBeNull();
  });
});
