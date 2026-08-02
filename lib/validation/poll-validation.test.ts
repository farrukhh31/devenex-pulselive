import { describe, expect, it } from "vitest";
import { validatePollDraft } from "./poll-validation";

describe("validatePollDraft — single/multiple choice", () => {
  it("accepts a well-formed single choice poll", () => {
    const result = validatePollDraft({
      type: "single_choice",
      question: "Which feature matters most?",
      optionLabels: ["Real-time sync", "Export"],
    });
    expect(result).toEqual({ valid: true, errors: [] });
  });

  it("rejects a question that is too short", () => {
    const result = validatePollDraft({
      type: "single_choice",
      question: "Hi",
      optionLabels: ["A", "B"],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("at least"))).toBe(true);
  });

  it("rejects fewer than two options", () => {
    const result = validatePollDraft({
      type: "multiple_choice",
      question: "Pick your favorites",
      optionLabels: ["Only one"],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("at least 2 options"))).toBe(true);
  });

  it("ignores blank option rows when counting", () => {
    const result = validatePollDraft({
      type: "single_choice",
      question: "Pick one",
      optionLabels: ["A", "", "  ", "B"],
    });
    expect(result.valid).toBe(true);
  });

  it("rejects duplicate options (case-insensitive)", () => {
    const result = validatePollDraft({
      type: "single_choice",
      question: "Pick one",
      optionLabels: ["Yes", "yes"],
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("unique"))).toBe(true);
  });

  it("rejects more than the max number of options", () => {
    const result = validatePollDraft({
      type: "single_choice",
      question: "Pick one",
      optionLabels: Array.from({ length: 9 }, (_, i) => `Option ${i}`),
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("8 options or fewer"))).toBe(true);
  });
});

describe("validatePollDraft — rating", () => {
  it("accepts a well-formed rating poll", () => {
    const result = validatePollDraft({
      type: "rating",
      question: "How was the session?",
      optionLabels: [],
      ratingMin: 1,
      ratingMax: 5,
    });
    expect(result).toEqual({ valid: true, errors: [] });
  });

  it("rejects a missing rating bound", () => {
    const result = validatePollDraft({
      type: "rating",
      question: "How was the session?",
      optionLabels: [],
      ratingMin: 1,
      ratingMax: undefined,
    });
    expect(result.valid).toBe(false);
  });

  it("rejects a min/max that is out of allowed bounds", () => {
    const result = validatePollDraft({
      type: "rating",
      question: "How was the session?",
      optionLabels: [],
      ratingMin: 0,
      ratingMax: 20,
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("stay within"))).toBe(true);
  });

  it("rejects a max that isn't higher than the min", () => {
    const result = validatePollDraft({
      type: "rating",
      question: "How was the session?",
      optionLabels: [],
      ratingMin: 3,
      ratingMax: 3,
    });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes("higher than the minimum"))).toBe(true);
  });
});
