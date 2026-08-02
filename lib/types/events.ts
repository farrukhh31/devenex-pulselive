// Socket.IO event contract.
// Every event the client or server can emit, with its exact payload shape.
// Both sides import from this file — never hand-write an event name as a
// bare string in application code.

import type { Poll, PollResults, PollType, Vote } from "@/lib/types/poll";
import type { Session, SessionStatus } from "@/lib/types/session";

// ---------- Client -> Server ----------

export interface ClientToServerEvents {
  // Step 4 addition: there was no way for a host to get a session onto
  // the server at all until now (Steps 1-3 assumed one already
  // existed). The host's own socket self-joins the room it creates,
  // the same way registerSessionJoin does for participants.
  "session:create": (
    payload: { hostId: string },
    ack: (res: { ok: true; session: Session } | { ok: false; error: string }) => void
  ) => void;

  // Step 4 addition: builds the poll queue on the server instead of in
  // local-session-store, reusing the exact validatePollDraft rules
  // poll-validation.ts already documented as meant for server reuse.
  // Lobby-only — see lib/server/socket-server.ts.
  "poll:create": (
    payload: {
      sessionId: string;
      draft: { type: PollType; question: string; optionLabels: string[]; ratingMin?: number; ratingMax?: number };
    },
    ack: (res: { ok: true; poll: Poll } | { ok: false; error: string }) => void
  ) => void;

  "poll:remove": (
    payload: { sessionId: string; pollId: string },
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;

  "session:join": (
    payload: { joinCode: string; participantToken: string; displayName?: string },
    ack: (res: { ok: true; session: Session } | { ok: false; error: string }) => void
  ) => void;

  "poll:launch": (
    payload: { sessionId: string; pollId: string },
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;

  "poll:close": (
    payload: { sessionId: string; pollId: string },
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;

  "poll:reveal": (
    payload: { sessionId: string; pollId: string },
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;

  "vote:cast": (
    payload: {
      sessionId: string;
      pollId: string;
      participantToken: string;
      optionIds?: string[];
      ratingValue?: number;
    },
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;

  "session:end": (
    payload: { sessionId: string },
    ack: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
}

// ---------- Server -> Client ----------

export interface ServerToClientEvents {
  // full session snapshot — sent on join and on any status change,
  // so a reconnecting client can resync from scratch. `polls` is the
  // entire ordered queue (draft + launched + closed + revealed) —
  // Step 4 addition, needed so the host lobby can render the poll
  // queue without lib/state/local-session-store.ts in the loop.
  "session:state": (payload: { session: Session; polls: Poll[]; activePoll: Poll | null }) => void;

  "participant:count": (payload: { sessionId: string; count: number }) => void;

  "results:update": (payload: PollResults) => void;

  "poll:status": (payload: { pollId: string; status: Poll["status"] }) => void;

  "session:error": (payload: { message: string; code: string }) => void;
}

// Room naming convention: one Socket.IO room per session, keyed by joinCode.
export const sessionRoom = (joinCode: string) => `session:${joinCode}`;