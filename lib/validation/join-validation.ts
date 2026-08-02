// Pure validation for joining a session. Kept separate from poll
// validation because it runs on a different, higher-frequency path
// (every join attempt, including retries/typos) and will be the first
// thing rate-limited server-side in Week 4.

export const JOIN_RULES = {
  minCodeLength: 4,
  maxCodeLength: 8,
  maxDisplayNameLength: 40,
} as const;

export interface JoinValidationResult {
  valid: boolean;
  error?: string;
  // normalized value to actually send/use if valid
  normalizedCode?: string;
}

const CODE_PATTERN = /^[A-Z0-9]+$/;

export function validateJoinCode(rawCode: string): JoinValidationResult {
  const normalizedCode = rawCode.trim().toUpperCase();

  if (normalizedCode.length === 0) {
    return { valid: false, error: "Enter a session code." };
  }
  if (normalizedCode.length < JOIN_RULES.minCodeLength) {
    return { valid: false, error: `Session codes are at least ${JOIN_RULES.minCodeLength} characters.` };
  }
  if (normalizedCode.length > JOIN_RULES.maxCodeLength) {
    return { valid: false, error: `Session codes are ${JOIN_RULES.maxCodeLength} characters or fewer.` };
  }
  if (!CODE_PATTERN.test(normalizedCode)) {
    return { valid: false, error: "Session codes only contain letters and numbers." };
  }

  return { valid: true, normalizedCode };
}

export function validateDisplayName(rawName: string): JoinValidationResult {
  const trimmed = rawName.trim();

  if (trimmed.length === 0) {
    // display name is optional
    return { valid: true, normalizedCode: undefined };
  }
  if (trimmed.length > JOIN_RULES.maxDisplayNameLength) {
    return {
      valid: false,
      error: `Name must be ${JOIN_RULES.maxDisplayNameLength} characters or fewer.`,
    };
  }

  return { valid: true };
}
