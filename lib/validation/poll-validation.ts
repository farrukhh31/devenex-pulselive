// Pure validation for a poll *draft* — the shape a host is building in the
// UI before it becomes a real `Poll` (see lib/types/poll.ts) with a
// server-assigned id. No socket, no DB, no React: this is the single
// source of truth for "is this poll allowed to be created", so the same
// rules can be reused server-side in Week 3 without copy-pasting them.

import type { PollType } from "@/lib/types/poll";

export const POLL_RULES = {
  minQuestionLength: 3,
  maxQuestionLength: 300,
  minOptions: 2,
  maxOptions: 8,
  maxOptionLength: 120,
  // absolute bounds a rating scale is allowed to sit within
  minRatingBound: 1,
  maxRatingBound: 10,
  minRatingSpan: 1, // ratingMax must be at least this much above ratingMin
} as const;

export interface PollDraftInput {
  type: PollType;
  question: string;
  // ignored for "rating" polls
  optionLabels: string[];
  // only used for "rating" polls
  ratingMin?: number;
  ratingMax?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function ok(): ValidationResult {
  return { valid: true, errors: [] };
}

function fail(errors: string[]): ValidationResult {
  return { valid: false, errors };
}

export function validatePollDraft(input: PollDraftInput): ValidationResult {
  const errors: string[] = [];
  const question = input.question.trim();

  if (question.length < POLL_RULES.minQuestionLength) {
    errors.push(`Question must be at least ${POLL_RULES.minQuestionLength} characters.`);
  }
  if (question.length > POLL_RULES.maxQuestionLength) {
    errors.push(`Question must be ${POLL_RULES.maxQuestionLength} characters or fewer.`);
  }

  if (input.type === "rating") {
    errors.push(...validateRatingBounds(input.ratingMin, input.ratingMax));
  } else {
    errors.push(...validateOptions(input.optionLabels));
  }

  return errors.length > 0 ? fail(errors) : ok();
}

function validateOptions(rawLabels: string[]): string[] {
  const errors: string[] = [];
  const labels = rawLabels.map((l) => l.trim()).filter((l) => l.length > 0);

  if (labels.length < POLL_RULES.minOptions) {
    errors.push(`Add at least ${POLL_RULES.minOptions} options.`);
  }
  if (labels.length > POLL_RULES.maxOptions) {
    errors.push(`Use ${POLL_RULES.maxOptions} options or fewer.`);
  }

  const tooLong = labels.filter((l) => l.length > POLL_RULES.maxOptionLength);
  if (tooLong.length > 0) {
    errors.push(`Options must be ${POLL_RULES.maxOptionLength} characters or fewer.`);
  }

  const normalized = labels.map((l) => l.toLowerCase());
  const hasDuplicates = new Set(normalized).size !== normalized.length;
  if (hasDuplicates) {
    errors.push("Options must be unique.");
  }

  return errors;
}

function validateRatingBounds(min: number | undefined, max: number | undefined): string[] {
  const errors: string[] = [];

  if (min === undefined || max === undefined || Number.isNaN(min) || Number.isNaN(max)) {
    errors.push("Set both a minimum and maximum rating value.");
    return errors;
  }
  if (!Number.isInteger(min) || !Number.isInteger(max)) {
    errors.push("Rating bounds must be whole numbers.");
    return errors;
  }
  if (min < POLL_RULES.minRatingBound || max > POLL_RULES.maxRatingBound) {
    errors.push(
      `Rating must stay within ${POLL_RULES.minRatingBound}-${POLL_RULES.maxRatingBound}.`
    );
  }
  if (max - min < POLL_RULES.minRatingSpan) {
    errors.push("Rating maximum must be higher than the minimum.");
  }

  return errors;
}
