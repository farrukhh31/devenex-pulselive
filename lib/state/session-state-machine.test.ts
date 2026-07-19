import { describe, expect, it } from "vitest";
import { canTransition, transition, InvalidTransitionError } from "./session-state-machine";

describe("session state machine", () => {
  it("allows lobby -> poll_active", () => {
    expect(canTransition("lobby", "poll_active")).toBe(true);
    expect(transition("lobby", "poll_active")).toBe("poll_active");
  });

  it("allows the full happy path for one poll", () => {
    let status = transition("lobby", "poll_active");
    status = transition(status, "poll_closed");
    status = transition(status, "results_revealed");
    expect(status).toBe("results_revealed");
  });

  it("allows looping back to poll_active for the next poll", () => {
    expect(canTransition("results_revealed", "poll_active")).toBe(true);
  });

  it("allows ending the session from any non-terminal state", () => {
    expect(canTransition("lobby", "session_ended")).toBe(true);
    expect(canTransition("poll_active", "session_ended")).toBe(true);
    expect(canTransition("poll_closed", "session_ended")).toBe(true);
    expect(canTransition("results_revealed", "session_ended")).toBe(true);
  });

  it("rejects skipping straight from lobby to poll_closed", () => {
    expect(canTransition("lobby", "poll_closed")).toBe(false);
    expect(() => transition("lobby", "poll_closed")).toThrow(InvalidTransitionError);
  });

  it("rejects any transition out of session_ended", () => {
    expect(canTransition("session_ended", "lobby")).toBe(false);
    expect(canTransition("session_ended", "poll_active")).toBe(false);
  });

  it("rejects re-opening a poll that is already open", () => {
    expect(canTransition("poll_active", "poll_active")).toBe(false);
  });
});
