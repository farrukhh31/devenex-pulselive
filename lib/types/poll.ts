// Core data model for polls, options, votes, and participants.
// This is the schema every other layer (DB, sockets, UI) should be derived from.

export type PollType = "single_choice" | "multiple_choice" | "rating";

export type PollStatus =
  | "draft"       // created by host, not yet shown to participants
  | "open"        // participants can currently vote
  | "closed"      // voting stopped, results not yet revealed
  | "revealed";   // results shown to participants

export interface PollOption {
  id: string;
  pollId: string;
  label: string;
  // display order within the poll, not a ranking
  orderIndex: number;
}

export interface Poll {
  id: string;
  sessionId: string;
  type: PollType;
  question: string;
  options: PollOption[];
  status: PollStatus;
  // where this poll sits in the host's sequence for the session
  orderIndex: number;
  // rating polls only: inclusive scale bounds, e.g. 1-5
  ratingMin?: number;
  ratingMax?: number;
}

export interface Vote {
  id: string;
  pollId: string;
  // For single_choice: exactly one optionId.
  // For multiple_choice: one or more optionIds.
  // For rating: optionIds is empty, ratingValue is set instead.
  optionIds: string[];
  ratingValue?: number;
  // Anonymous per-browser identity, NOT a user account.
  // Generated client-side on first join, persisted in localStorage.
  participantToken: string;
  createdAt: string; // ISO timestamp, set by the server
}

export interface Participant {
  // == participantToken. Kept as a separate type so call sites
  // are explicit about "identity" vs "a vote's token field".
  token: string;
  sessionId: string;
  displayName?: string;
  joinedAt: string;
}

// Aggregated result shape sent to clients — never raw vote rows.
export interface PollResults {
  pollId: string;
  totalVotes: number;
  // for single/multiple choice
  optionCounts?: Record<string /* optionId */, number>;
  // for rating polls
  ratingAverage?: number;
  ratingDistribution?: Record<number /* rating value */, number>;
}