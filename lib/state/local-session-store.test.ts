import { describe, expect, it } from "vitest";
import {
  addPoll,
  castVote,
  closeVoting,
  computeResults,
  createLocalSession,
  DuplicateVoteError,
  endSession,
  generateJoinCode,
  hasVoted,
  joinSession,
  launchNextPoll,
  launchPoll,
  NoActivePollError,
  PollNotFoundError,
  removePoll,
  revealResults,
} from "./local-session-store";
import { InvalidTransitionError } from "./session-state-machine";
import type { Poll } from "@/lib/types/poll";

function draftPoll(id: string): Omit<Poll, "orderIndex" | "status"> {
  return {
    id,
    sessionId: "sess_1",
    type: "single_choice",
    question: "Which do you prefer?",
    options: [
      { id: `${id}_a`, pollId: id, label: "A", orderIndex: 0 },
      { id: `${id}_b`, pollId: id, label: "B", orderIndex: 1 },
    ],
  };
}

describe("generateJoinCode", () => {
  it("produces a code of the requested length using only unambiguous characters", () => {
    const code = generateJoinCode(6);
    expect(code).toHaveLength(6);
    expect(code).not.toMatch(/[0O1I]/);
  });
});

describe("local session flow", () => {
  it("starts a new session in lobby with no polls or participants", () => {
    const state = createLocalSession("host_1");
    expect(state.session.status).toBe("lobby");
    expect(state.polls).toHaveLength(0);
    expect(state.participants).toHaveLength(0);
  });

  it("supports the full happy path: add polls, join, launch, vote, close, reveal, next, end", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = addPoll(state, draftPoll("poll_2"));
    state = joinSession(state, { token: "p1", joinedAt: new Date().toISOString() });

    state = launchPoll(state, "poll_1");
    expect(state.session.status).toBe("poll_active");
    expect(state.session.currentPollId).toBe("poll_1");

    state = castVote(state, { pollId: "poll_1", participantToken: "p1", optionIds: ["poll_1_a"] });
    expect(hasVoted(state, "poll_1", "p1")).toBe(true);
    expect(computeResults(state, "poll_1").totalVotes).toBe(1);

    state = closeVoting(state);
    expect(state.session.status).toBe("poll_closed");

    state = revealResults(state);
    expect(state.session.status).toBe("results_revealed");

    state = launchNextPoll(state);
    expect(state.session.currentPollId).toBe("poll_2");
    expect(state.session.status).toBe("poll_active");

    state = endSession(state);
    expect(state.session.status).toBe("session_ended");
    expect(state.session.endedAt).toBeDefined();
  });

  it("rejects a second vote from the same participant in the same poll", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = launchPoll(state, "poll_1");
    state = castVote(state, { pollId: "poll_1", participantToken: "p1", optionIds: ["poll_1_a"] });

    expect(() =>
      castVote(state, { pollId: "poll_1", participantToken: "p1", optionIds: ["poll_1_b"] })
    ).toThrow(DuplicateVoteError);
  });

  it("allows two different participants to vote in the same poll", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = launchPoll(state, "poll_1");
    state = castVote(state, { pollId: "poll_1", participantToken: "p1", optionIds: ["poll_1_a"] });
    state = castVote(state, { pollId: "poll_1", participantToken: "p2", optionIds: ["poll_1_b"] });

    expect(computeResults(state, "poll_1").totalVotes).toBe(2);
  });

  it("rejects a vote when no poll is open", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));

    expect(() =>
      castVote(state, { pollId: "poll_1", participantToken: "p1", optionIds: ["poll_1_a"] })
    ).toThrow(NoActivePollError);
  });

  it("rejects a vote against a poll that isn't the currently active one", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = addPoll(state, draftPoll("poll_2"));
    state = launchPoll(state, "poll_1");

    expect(() =>
      castVote(state, { pollId: "poll_2", participantToken: "p1", optionIds: ["poll_2_a"] })
    ).toThrow(NoActivePollError);
  });

  it("rejects voting on a closed poll", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = launchPoll(state, "poll_1");
    state = closeVoting(state);

    expect(() =>
      castVote(state, { pollId: "poll_1", participantToken: "p1", optionIds: ["poll_1_a"] })
    ).toThrow(NoActivePollError);
  });

  it("throws for an unknown poll id", () => {
    const state = createLocalSession("host_1");
    expect(() => launchPoll(state, "nope")).toThrow(PollNotFoundError);
  });

  it("rejects an illegal session transition, e.g. reveal before close", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = launchPoll(state, "poll_1");

    expect(() => revealResults(state)).toThrow(InvalidTransitionError);
  });

  it("re-indexes remaining polls after removing one from the queue", () => {
    let state = createLocalSession("host_1");
    state = addPoll(state, draftPoll("poll_1"));
    state = addPoll(state, draftPoll("poll_2"));
    state = addPoll(state, draftPoll("poll_3"));

    state = removePoll(state, "poll_2");

    expect(state.polls.map((p) => p.id)).toEqual(["poll_1", "poll_3"]);
    expect(state.polls.map((p) => p.orderIndex)).toEqual([0, 1]);
  });

  it("treats re-joining with the same token as a no-op (reconnect)", () => {
    let state = createLocalSession("host_1");
    state = joinSession(state, { token: "p1", joinedAt: new Date().toISOString() });
    state = joinSession(state, { token: "p1", joinedAt: new Date().toISOString() });

    expect(state.participants).toHaveLength(1);
  });
});
