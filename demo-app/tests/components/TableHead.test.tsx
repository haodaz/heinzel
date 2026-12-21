import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TableHead } from "@/components/TableHead";

describe("TableHead", () => {
  it("renders one column header per column and right-aligns number columns", () => {
    render(
      <table>
        <TableHead columns={[{ label: "Store" }, { label: "Revenue", numeric: true }]} />
      </table>,
    );
    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((header) => header.textContent)).toEqual(["Store", "Revenue"]);
    expect(headers[0].getAttribute("scope")).toBe("col");
    expect(headers[0].hasAttribute("class")).toBe(false);
    expect(headers[1].getAttribute("class")).toBe("number");
  });
});
