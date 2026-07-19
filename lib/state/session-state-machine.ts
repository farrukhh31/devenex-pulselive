// Pure functions only — no socket, no DB, no React. This is what
// gets unit tested in isolation this week, before any wiring exists.

import { SESSION_TRANSITIONS, type SessionStatus } from "@/lib/types/session";

export class InvalidTransitionError extends Error {
  constructor(from: SessionStatus, to: SessionStatus) {
    super(`Invalid transition: ${from} -> ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransition(from: SessionStatus, to: SessionStatus): boolean {
  return SESSION_TRANSITIONS[from].includes(to);
}

// Throws on an illegal transition rather than silently no-op-ing —
// callers (socket handlers) decide how to turn that into an ack error.
export function transition(from: SessionStatus, to: SessionStatus): SessionStatus {
  if (!canTransition(from, to)) {
    throw new InvalidTransitionError(from, to);
  }
  return to;
}
