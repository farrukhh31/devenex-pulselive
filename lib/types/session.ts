// Session-level state machine. The server is the ONLY thing allowed
// to move a session between these statuses — clients just render
// whatever status they're told over the socket.

export type SessionStatus =
  | "lobby"            // created, participants can join, no poll active yet
  | "poll_active"       // a poll is currently open for voting
  | "poll_closed"        // current poll closed, results not revealed yet
  | "results_revealed"   // current poll's results are visible to participants
  | "session_ended";     // host ended the session, no further polls

export interface Session {
  id: string;
  joinCode: string;      // short, human-typeable, e.g. "7F3K2Q"
  hostId: string;        // host's own participant-style token
  status: SessionStatus;
  currentPollId: string | null;
  createdAt: string;
  endedAt?: string;
}

// Explicit table of legal transitions. Anything not listed here
// is rejected by the state machine — this is what makes
// "Invalid events rejected" (Week 3 gate) trivial to test.
export const SESSION_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  lobby: ["poll_active", "session_ended"],
  poll_active: ["poll_closed", "session_ended"],
  poll_closed: ["results_revealed", "session_ended"],
  results_revealed: ["poll_active", "session_ended"], // next poll, or end
  session_ended: [], // terminal
};