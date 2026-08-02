// Pure, framework-free reducer that simulates a session entirely on
// the client for Week 2. It reuses the exact same types (lib/types)
// and state-machine transitions (lib/state/session-state-machine.ts)
// that Week 3 will drive from real Socket.IO events — so switching
// from "local" to "networked" is a wiring change, not a rewrite.
//
// This file intentionally throws typed errors instead of returning
// {ok: false} objects, mirroring the ack-error shape already defined
// in lib/types/events.ts, so the UI layer (and, later, socket
// handlers) has one consistent place to catch and translate errors.

import type { Poll, PollResults, Vote } from "@/lib/types/poll";
import type { Session, SessionStatus } from "@/lib/types/session";
import { transition } from "@/lib/state/session-state-machine";

export class DuplicateVoteError extends Error {
  constructor(pollId: string) {
    super(`This participant has already voted in poll ${pollId}.`);
    this.name = "DuplicateVoteError";
  }
}

export class NoActivePollError extends Error {
  constructor() {
    super("There is no poll currently open for voting.");
    this.name = "NoActivePollError";
  }
}

export class PollNotFoundError extends Error {
  constructor(pollId: string) {
    super(`No poll with id ${pollId} in this session.`);
    this.name = "PollNotFoundError";
  }
}

export interface LocalParticipant {
  token: string;
  displayName?: string;
  joinedAt: string;
}

export interface LocalSessionState {
  session: Session;
  polls: Poll[]; // full queue, in orderIndex order
  participants: LocalParticipant[];
  votes: Vote[];
}

const JOIN_CODE_ALPHABET = "23456789ACDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O/1/I

export function generateJoinCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += JOIN_CODE_ALPHABET[Math.floor(Math.random() * JOIN_CODE_ALPHABET.length)];
  }
  return code;
}

export function createLocalSession(hostId: string): LocalSessionState {
  const session: Session = {
    id: `sess_${Math.random().toString(36).slice(2, 10)}`,
    joinCode: generateJoinCode(),
    hostId,
    status: "lobby",
    currentPollId: null,
    createdAt: new Date().toISOString(),
  };
  return { session, polls: [], participants: [], votes: [] };
}

function setSessionStatus(state: LocalSessionState, next: SessionStatus): Session {
  const status = transition(state.session.status, next);
  return { ...state.session, status };
}

function findPoll(state: LocalSessionState, pollId: string): Poll {
  const poll = state.polls.find((p) => p.id === pollId);
  if (!poll) throw new PollNotFoundError(pollId);
  return poll;
}

function replacePoll(state: LocalSessionState, updated: Poll): Poll[] {
  return state.polls.map((p) => (p.id === updated.id ? updated : p));
}

// ---------- host actions ----------

export function addPoll(state: LocalSessionState, poll: Omit<Poll, "orderIndex" | "status">): LocalSessionState {
  const newPoll: Poll = { ...poll, status: "draft", orderIndex: state.polls.length };
  return { ...state, polls: [...state.polls, newPoll] };
}

export function removePoll(state: LocalSessionState, pollId: string): LocalSessionState {
  const remaining = state.polls
    .filter((p) => p.id !== pollId)
    .map((p, i) => ({ ...p, orderIndex: i }));
  return { ...state, polls: remaining };
}

export function launchPoll(state: LocalSessionState, pollId: string): LocalSessionState {
  const poll = findPoll(state, pollId);
  const session = setSessionStatus(state, "poll_active");
  return {
    ...state,
    session: { ...session, currentPollId: poll.id },
    polls: replacePoll(state, { ...poll, status: "open" }),
  };
}

// convenience wrapper for the host's "next" button: finds the next
// not-yet-shown poll in the queue and launches it.
export function launchNextPoll(state: LocalSessionState): LocalSessionState {
  const next = state.polls.find((p) => p.status === "draft");
  if (!next) throw new PollNotFoundError("(no remaining draft polls)");
  return launchPoll(state, next.id);
}

export function closeVoting(state: LocalSessionState): LocalSessionState {
  if (!state.session.currentPollId) throw new NoActivePollError();
  const poll = findPoll(state, state.session.currentPollId);
  const session = setSessionStatus(state, "poll_closed");
  return { ...state, session, polls: replacePoll(state, { ...poll, status: "closed" }) };
}

export function revealResults(state: LocalSessionState): LocalSessionState {
  if (!state.session.currentPollId) throw new NoActivePollError();
  const poll = findPoll(state, state.session.currentPollId);
  const session = setSessionStatus(state, "results_revealed");
  return { ...state, session, polls: replacePoll(state, { ...poll, status: "revealed" }) };
}

export function endSession(state: LocalSessionState): LocalSessionState {
  const session = setSessionStatus(state, "session_ended");
  return { ...state, session: { ...session, endedAt: new Date().toISOString() } };
}

// ---------- participant actions ----------

export function joinSession(state: LocalSessionState, participant: LocalParticipant): LocalSessionState {
  const alreadyJoined = state.participants.some((p) => p.token === participant.token);
  if (alreadyJoined) return state; // idempotent re-join (e.g. reconnect)
  return { ...state, participants: [...state.participants, participant] };
}

export function castVote(
  state: LocalSessionState,
  input: { pollId: string; participantToken: string; optionIds?: string[]; ratingValue?: number }
): LocalSessionState {
  const poll = findPoll(state, input.pollId);

  if (poll.status !== "open" || state.session.currentPollId !== poll.id) {
    throw new NoActivePollError();
  }

  const duplicate = state.votes.some(
    (v) => v.pollId === input.pollId && v.participantToken === input.participantToken
  );
  if (duplicate) {
    throw new DuplicateVoteError(input.pollId);
  }

  const vote: Vote = {
    id: `vote_${Math.random().toString(36).slice(2, 10)}`,
    pollId: input.pollId,
    optionIds: input.optionIds ?? [],
    ratingValue: input.ratingValue,
    participantToken: input.participantToken,
    createdAt: new Date().toISOString(),
  };

  return { ...state, votes: [...state.votes, vote] };
}

// ---------- derived / read-only ----------

export function computeResults(state: LocalSessionState, pollId: string): PollResults {
  const poll = findPoll(state, pollId);
  const pollVotes = state.votes.filter((v) => v.pollId === pollId);

  if (poll.type === "rating") {
    const distribution: Record<number, number> = {};
    let sum = 0;
    for (const v of pollVotes) {
      if (v.ratingValue === undefined) continue;
      distribution[v.ratingValue] = (distribution[v.ratingValue] ?? 0) + 1;
      sum += v.ratingValue;
    }
    return {
      pollId,
      totalVotes: pollVotes.length,
      ratingAverage: pollVotes.length > 0 ? sum / pollVotes.length : 0,
      ratingDistribution: distribution,
    };
  }

  const optionCounts: Record<string, number> = {};
  for (const option of poll.options) optionCounts[option.id] = 0;
  for (const v of pollVotes) {
    for (const optionId of v.optionIds) {
      optionCounts[optionId] = (optionCounts[optionId] ?? 0) + 1;
    }
  }
  return { pollId, totalVotes: pollVotes.length, optionCounts };
}

export function hasVoted(state: LocalSessionState, pollId: string, participantToken: string): boolean {
  return state.votes.some((v) => v.pollId === pollId && v.participantToken === participantToken);
}
