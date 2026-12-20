import { describe, expect, it, vi } from "vitest";
import { SubmitError, failureOf, submitRequest } from "@/lib/submitRequest";

const input = { sender: "Ada", text: "Fix it", language: "en" } as const;

describe("submitRequest", () => {
  it("posts the request as JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    await submitRequest(input);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/requests");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(input);
  });

  it.each([
    [401, "unauthorized"],
    [400, "invalid"],
    [413, "invalid"],
    [500, "failed"],
  ] as const)("turns status %i into the reason %s", async (status, reason) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));

    const error = await submitRequest(input).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SubmitError);
    expect(failureOf(error)).toBe(reason);
  });

  it("treats a network error as failed", () => {
    expect(failureOf(new TypeError("offline"))).toBe("failed");
  });
});
