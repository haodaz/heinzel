import { describe, expect, it, vi } from "vitest";
import { SubmitError, createdRequestFrom, failureOf, submitRequest } from "@/lib/submitRequest";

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

  it("resolves to the saved request with its number, for the receipt", async () => {
    const saved = { id: "r1", requestNumber: 7, createdAt: "2026-12-20T10:00:00Z", attachments: [] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ request: saved }, { status: 201 })));

    expect(await submitRequest(input)).toEqual(saved);
  });

  it.each([
    ["no request", {}],
    ["a request without a number", { request: { id: "r1", createdAt: "2026-12-20T10:00:00Z", attachments: [] } }],
    ["a null request", { request: null }],
    ["not an object", "ok"],
  ])("resolves to null when the answer holds %s", (_label, body) => {
    expect(createdRequestFrom(body)).toBeNull();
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

  it("gets upload URLs, uploads each file, then creates the request", async () => {
    const plan = {
      requestId: "r1",
      uploads: [
        { attachmentId: "a1", fileName: "shot.png", mimeType: "image/png", signedUrl: "https://storage.test/a1" },
        { attachmentId: "a2", fileName: "notes.md", mimeType: "text/markdown", signedUrl: "https://storage.test/a2" },
      ],
    };
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/uploads" ? Response.json(plan, { status: 201 }) : new Response("{}", { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const shot = new File(["png"], "shot.png", { type: "image/png" });
    const notes = new File(["# hi"], "notes.md", { type: "" });

    await submitRequest({ ...input, files: [shot, notes] });

    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url]) => url)).toEqual([
      "/api/uploads",
      "https://storage.test/a1",
      "https://storage.test/a2",
      "/api/requests",
    ]);
    expect(JSON.parse(String(calls[0][1].body))).toEqual({
      files: [
        { fileName: "shot.png", sizeBytes: 3 },
        { fileName: "notes.md", sizeBytes: 4 },
      ],
    });
    expect(calls[2][1]).toMatchObject({ method: "PUT", body: notes, headers: { "Content-Type": "text/markdown" } });
    expect(JSON.parse(String(calls[3][1].body))).toEqual({
      ...input,
      requestId: "r1",
      attachments: [
        { attachmentId: "a1", fileName: "shot.png" },
        { attachmentId: "a2", fileName: "notes.md" },
      ],
    });
  });

  it("stops with upload_failed when storage refuses a file", async () => {
    const plan = {
      requestId: "r1",
      uploads: [{ attachmentId: "a1", fileName: "shot.png", mimeType: "image/png", signedUrl: "https://storage.test/a1" }],
    };
    const fetchMock = vi.fn(async (url: string) =>
      url === "/api/uploads" ? Response.json(plan, { status: 201 }) : new Response("{}", { status: 400 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const error = await submitRequest({ ...input, files: [new File(["png"], "shot.png")] }).catch(
      (caught: unknown) => caught,
    );

    expect(failureOf(error)).toBe("upload_failed");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats a network error as failed", () => {
    expect(failureOf(new TypeError("offline"))).toBe("failed");
  });
});
