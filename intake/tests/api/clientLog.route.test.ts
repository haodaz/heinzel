// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST, clientLogLimiter } from "@/app/api/client-log/route";

let warn: ReturnType<typeof vi.spyOn>;

function post(body: unknown, ip = "203.0.113.7") {
  return POST(
    new Request("http://localhost/api/client-log", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip, "user-agent": "HeaderAgent/1" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  clientLogLimiter.reset("203.0.113.7");
});

afterEach(() => {
  warn.mockRestore();
});

describe("POST /api/client-log", () => {
  it("logs one [client] line with where, the first 200 characters, the user agent and the time", async () => {
    const response = await post({ where: "world.timeout", message: "y".repeat(500), userAgent: "Chrome/131 Windows", ms: 12000.4 });
    expect(response.status).toBe(204);
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(line.startsWith("[client] ")).toBe(true);
    const logged = JSON.parse(line.slice("[client] ".length)) as Record<string, unknown>;
    expect(logged).toEqual({ where: "world.timeout", message: "y".repeat(200), userAgent: "Chrome/131 Windows", ms: 12000 });
  });

  it("takes the user agent from the request when the body has none", async () => {
    await post({ where: "world.load", message: "boom", ms: 5 });
    expect(String(warn.mock.calls[0][0])).toContain('"userAgent":"HeaderAgent/1"');
  });

  it.each([
    ["not json", "{"],
    ["a bad where", { where: "<script>", message: "x", ms: 1 }],
    ["no time", { where: "world.load", message: "x" }],
    ["extra personal fields are dropped, not logged", null],
  ])("refuses %s", async (_name, body) => {
    if (body === null) {
      await post({ where: "world.load", message: "x", ms: 1, login: "ada@example.com" });
      expect(String(warn.mock.calls[0][0])).not.toContain("ada@example.com");
      return;
    }
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(warn).not.toHaveBeenCalled();
  });

  it("allows 20 entries per IP in 10 minutes, then answers 429", async () => {
    for (let i = 0; i < 20; i++) {
      expect((await post({ where: "world.load", message: "x", ms: 1 })).status).toBe(204);
    }
    expect((await post({ where: "world.load", message: "x", ms: 1 })).status).toBe(429);
    expect((await post({ where: "world.load", message: "x", ms: 1 }, "198.51.100.1")).status).toBe(204);
    clientLogLimiter.reset("198.51.100.1");
  });
});
