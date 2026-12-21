import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarChart } from "@/components/charts/BarChart";

describe("BarChart", () => {
  it("draws bars to scale with labels, values and segment tooltips", () => {
    const { container } = render(
      <BarChart
        title="Comments"
        bars={[
          {
            key: "a",
            label: "Prices",
            valueLabel: "40",
            segments: [
              { value: 30, tone: "positive", label: "30 positive" },
              { value: 10, tone: "negative", label: "10 negative" },
            ],
          },
          { key: "b", label: "Staff", valueLabel: "20", segments: [{ value: 20, tone: "positive", label: "20 positive" }] },
        ]}
      />,
    );

    expect(screen.getByRole("img", { name: "Comments" })).toBeTruthy();
    expect(screen.getByText("Prices")).toBeTruthy();
    expect(screen.getByText("40")).toBeTruthy();
    const rects = [...container.querySelectorAll("rect")];
    expect(rects.map((rect) => rect.getAttribute("class"))).toEqual(["tone-positive", "tone-negative", "tone-positive"]);
    const widths = rects.map((rect) => Number(rect.getAttribute("width")));
    expect(widths[0] + widths[1]).toBeCloseTo(410, 0);
    expect(widths[2]).toBeCloseTo(205, 0);
    expect(Number(rects[1].getAttribute("x"))).toBeCloseTo(190 + widths[0], 0);
    expect(rects[1].querySelector("title")?.textContent).toBe("10 negative");
  });

  it("copes with no data", () => {
    const { container } = render(<BarChart title="Empty" bars={[]} />);
    expect(container.querySelectorAll("rect")).toHaveLength(0);
  });
});
