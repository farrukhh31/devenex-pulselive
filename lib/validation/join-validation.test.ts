import { describe, expect, it } from "vitest";
import { validateDisplayName, validateJoinCode } from "./join-validation";

describe("validateJoinCode", () => {
  it("accepts a well-formed code and normalizes it", () => {
    const result = validateJoinCode(" 7f3k2q ");
    expect(result).toEqual({ valid: true, normalizedCode: "7F3K2Q" });
  });

  it("rejects an empty code", () => {
    expect(validateJoinCode("   ").valid).toBe(false);
  });

  it("rejects a code that is too short", () => {
    expect(validateJoinCode("AB").valid).toBe(false);
  });

  it("rejects a code that is too long", () => {
    expect(validateJoinCode("ABCDEFGHI").valid).toBe(false);
  });

  it("rejects codes with symbols or spaces inside", () => {
    expect(validateJoinCode("7F3-K2Q").valid).toBe(false);
    expect(validateJoinCode("7F3 K2Q").valid).toBe(false);
  });
});

describe("validateDisplayName", () => {
  it("treats an empty name as valid (optional)", () => {
    expect(validateDisplayName("").valid).toBe(true);
    expect(validateDisplayName("   ").valid).toBe(true);
  });

  it("accepts a normal name", () => {
    expect(validateDisplayName("Ayesha").valid).toBe(true);
  });

  it("rejects a name that is too long", () => {
    const long = "a".repeat(41);
    expect(validateDisplayName(long).valid).toBe(false);
  });
});
