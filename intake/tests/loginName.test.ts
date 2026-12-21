import { describe, expect, it } from "vitest";
import { isEmailLogin, normalizeLogin, signInLogin } from "@/lib/loginName";

describe("normalizeLogin", () => {
  it("accepts an email address, trimmed and lower-cased", () => {
    expect(normalizeLogin("  Ada.Lovelace@Example.COM ")).toBe("ada.lovelace@example.com");
    expect(normalizeLogin("a+night@mail.example.cn")).toBe("a+night@mail.example.cn");
  });

  it("checks a login with @ as an email address", () => {
    expect(isEmailLogin("ada@example.com")).toBe(true);
    expect(isEmailLogin("ada_l")).toBe(false);
    for (const bad of ["ada@", "@example.com", "ada@example", "ada@@example.com", "a da@example.com", "ada@example..com"]) {
      expect(normalizeLogin(bad), bad).toBeNull();
    }
  });

  it("accepts 3–40 letters, digits, dots, underscores and hyphens otherwise", () => {
    expect(normalizeLogin("Ada_L-1.x")).toBe("ada_l-1.x");
    expect(normalizeLogin("abc")).toBe("abc");
    expect(normalizeLogin("a".repeat(40))).toBe("a".repeat(40));
    for (const bad of ["ab", "a".repeat(41), "has space", "夜班精灵", "ada!", ""]) {
      expect(normalizeLogin(bad), bad).toBeNull();
    }
  });

  it.each([null, undefined, 42, {}])("rejects the non-text value %j", (value) => {
    expect(normalizeLogin(value)).toBeNull();
  });
});

describe("signInLogin", () => {
  it("only trims and lower-cases, so old accounts can sign in with their (Chinese) name", () => {
    expect(signInLogin(" Ada@Example.com ")).toBe("ada@example.com");
    expect(signInLogin("张伟")).toBe("张伟");
  });

  it.each(["", "   ", "a".repeat(101), null, 7])("rejects %j", (value) => {
    expect(signInLogin(value)).toBeNull();
  });
});
