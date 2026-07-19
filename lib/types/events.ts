// Socket.IO event contract.
// Every event the client or server can emit, with its exact payload shape.
// Both sides import from this file — never hand-write an event name as a
// bare string in application code.

import type { Poll, PollResults, Vote } from "@/lib/types/poll";
import type { Session, SessionStatus } from "@/lib/types/session";

// ---------- Client -> Server ----------

export interface ClientToServerEvents {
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
  // so a reconnecting client can resync from scratch
  "session:state": (payload: { session: Session; activePoll: Poll | null }) => void;

  "participant:count": (payload: { sessionId: string; count: number }) => void;

  "results:update": (payload: PollResults) => void;

  "poll:status": (payload: { pollId: string; status: Poll["status"] }) => void;

  "session:error": (payload: { message: string; code: string }) => void;
}

// Room naming convention: one Socket.IO room per session, keyed by joinCode.
export const sessionRoom = (joinCode: string) => `session:${joinCode}`;