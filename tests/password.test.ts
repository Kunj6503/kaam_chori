// Tests for passwords and emails. Run with: npm test
import { describe, it, expect } from "vitest";
import { hashPassword, checkPassword, passwordProblem, normalizeEmail, isValidEmail } from "../lib/password";

describe("passwords", () => {
  it("a saved password matches itself and nothing else", () => {
    const stored = hashPassword("correct horse battery");
    expect(checkPassword("correct horse battery", stored)).toBe(true);
    expect(checkPassword("Correct horse battery", stored)).toBe(false);
    expect(checkPassword("", stored)).toBe(false);
  });

  it("the same password is stored differently each time (random salt)", () => {
    expect(hashPassword("samepassword")).not.toBe(hashPassword("samepassword"));
  });

  it("never matches a missing or damaged hash", () => {
    expect(checkPassword("anything", null)).toBe(false);
    expect(checkPassword("anything", "abc")).toBe(false);
    expect(checkPassword("anything", "salt:zz")).toBe(false); // decodes to nothing
  });

  it("needs at least 8 characters", () => {
    expect(passwordProblem("short")).toMatch(/at least 8/);
    expect(passwordProblem("longenough")).toBeNull();
    expect(passwordProblem("x".repeat(129))).toMatch(/too long/);
  });

  it("can't be only spaces (spaces inside a passphrase are fine)", () => {
    expect(passwordProblem("        ")).toMatch(/only spaces/);
    expect(passwordProblem(" \t \n    ")).toMatch(/only spaces/);
    expect(passwordProblem("correct horse")).toBeNull();
  });
});

describe("emails", () => {
  it("are compared lower-case without spaces", () => {
    expect(normalizeEmail("  Neel@Gmail.COM ")).toBe("neel@gmail.com");
  });

  it("must look like an email", () => {
    expect(isValidEmail("neel@gmail.com")).toBe(true);
    expect(isValidEmail("neel@gmail")).toBe(false);
    expect(isValidEmail("neel gmail.com")).toBe(false);
  });
});
