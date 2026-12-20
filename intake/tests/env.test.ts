import { describe, expect, it } from "vitest";
import { ConfigError, readGateConfig } from "@/lib/env";

const SECRET = "s".repeat(32);

describe("readGateConfig", () => {
  it("returns trimmed values", () => {
    expect(readGateConfig({ TEAM_CODE: " night ", SESSION_SECRET: SECRET })).toEqual({
      teamCode: "night",
      sessionSecret: SECRET,
    });
  });

  it("requires TEAM_CODE", () => {
    expect(() => readGateConfig({ TEAM_CODE: "  ", SESSION_SECRET: SECRET })).toThrow(ConfigError);
  });

  it("requires a SESSION_SECRET of at least 32 characters", () => {
    expect(() => readGateConfig({ TEAM_CODE: "night" })).toThrow(/SESSION_SECRET/);
    expect(() => readGateConfig({ TEAM_CODE: "night", SESSION_SECRET: "short" })).toThrow(/SESSION_SECRET/);
  });
});
