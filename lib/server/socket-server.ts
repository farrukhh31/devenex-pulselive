// Socket.IO wiring. This is the ONLY place that touches the network —
// everything it calls into (session-registry, local-session-store,
// validation, the state machine) is the same pure/typed code already
// unit-tested in Week 1/2. Handlers here are thin: validate payload,
// call a reducer, save, ack, broadcast.
//
// Week 3 build-out (one event added per step, so this file grows
// across small, reviewable diffs instead of one big drop):
//   step 1 (done): connection + session:join
//   step 2 (done): poll:launch / poll:close / poll:reveal
//   step 3 (done): vote:cast with server-authoritative results:update
//   step 4 (this update): session:create / poll:create / poll:remove /
//     session:end — the missing pieces that turned up while wiring the
//     real UI in (there was no way for a session to exist on the
//     server at all before a host had already made one by hand in a
//     test). Everything else in Step 4 (the client hook, the routes)
//     lives outside this file.
//   step 5: three-browser manual test pass

import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/types/events";
import { sessionRoom } from "@/lib/types/events";
import { validateJoinCode } from "@/lib/validation/join-validation";
import { validatePollDraft } from "@/lib/validation/poll-validation";
import {
  joinSession,
  launchPoll,
  closeVoting,
  revealResults,
  addPoll,
  removePoll,
  endSession,
  castVote,
  computeResults,
  PollNotFoundError,
  NoActivePollError,
  DuplicateVoteError,
} from "@/lib/state/local-session-store";
import type { LocalSessionState } from "@/lib/state/local-session-store";
import type { Poll } from "@/lib/types/poll";
import { InvalidTransitionError } from "@/lib/state/session-state-machine";
import {
  createSession,
  getSessionByJoinCode,
  getSessionById,
  saveSession,
} from "@/lib/server/session-registry";

type AppServer = Server<ClientToServerEvents, ServerToClientEvents>;
type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type Ack = (res: { ok: true } | { ok: false; error: string }) => void;

export function attachSocketServer(httpServer: HttpServer): AppServer {
  const io: AppServer = new Server(httpServer, {
    cors: { origin: "*" }, // tightened once a real deploy origin exists (Week 6)
  });

  io.on("connection", (socket: AppSocket) => {
    registerSessionCreate(io, socket);
    registerPollQueueEdits(io, socket);
    registerSessionJoin(io, socket);
    registerPollControls(io, socket);
    registerVoteCast(io, socket);
    registerSessionEnd(io, socket);

    socket.on("disconnect", () => {
      // Week 4 scope: mark participant as disconnected instead of
      // just dropping the socket, so reconnect/late-join can resume
      // the same participant identity. For step 1/2, Socket.IO's own
      // room cleanup is enough — nothing further to do here yet.
    });
  });

  return io;
}

// The host is a participant-shaped identity with no separate secret
// (see runHostAction below), so creating a session and joining it are
// the same act for the host — this handler does both in one round
// trip instead of making the client call session:create then
// session:join back-to-back with its own hostId as the token.
function registerSessionCreate(io: AppServer, socket: AppSocket) {
  socket.on("session:create", (payload, ack) => {
    if (!payload.hostId) {
      ack({ ok: false, error: "Missing host id." });
      return;
    }

    const state = createSession(payload.hostId);
    const room = sessionRoom(state.session.joinCode);
    socket.join(room);
    socket.data.joinCode = state.session.joinCode;
    socket.data.participantToken = payload.hostId;

    ack({ ok: true, session: state.session });
  });
}

// Builds the poll queue before launch. Deliberately restricted to the
// lobby: once a poll has been launched, editing the queue underneath
// participants who are already mid-session is a Week 4+ concern, not
// this step's.
function registerPollQueueEdits(io: AppServer, socket: AppSocket) {
  socket.on("poll:create", (payload, ack) => {
    const state = getSessionById(payload.sessionId);
    if (!state) {
      ack({ ok: false, error: "Session not found." });
      return;
    }
    if (socket.data.participantToken !== state.session.hostId) {
      ack({ ok: false, error: "Only the host can edit the poll queue." });
      return;
    }
    if (state.session.status !== "lobby") {
      ack({ ok: false, error: "Polls can only be added before the session launches." });
      return;
    }

    const draft = payload.draft;
    const validation = validatePollDraft(draft);
    if (!validation.valid) {
      ack({ ok: false, error: validation.errors[0] });
      return;
    }

    const pollId = `poll_${Math.random().toString(36).slice(2, 10)}`;
    const trimmedQuestion = draft.question.trim();
    const newPoll: Omit<Poll, "orderIndex" | "status"> =
      draft.type === "rating"
        ? {
            id: pollId,
            sessionId: state.session.id,
            type: draft.type,
            question: trimmedQuestion,
            options: [],
            ratingMin: draft.ratingMin,
            ratingMax: draft.ratingMax,
          }
        : {
            id: pollId,
            sessionId: state.session.id,
            type: draft.type,
            question: trimmedQuestion,
            options: draft.optionLabels
              .map((label) => label.trim())
              .filter((label) => label.length > 0)
              .map((label, i) => ({ id: `${pollId}_opt_${i}`, pollId, label, orderIndex: i })),
          };

    const nextState = addPoll(state, newPoll);
    saveSession(nextState);
    const savedPoll = nextState.polls[nextState.polls.length - 1];
    ack({ ok: true, poll: savedPoll });
    broadcastSessionState(io, nextState);
  });

  socket.on("poll:remove", (payload, ack) => {
    const state = getSessionById(payload.sessionId);
    if (!state) {
      ack({ ok: false, error: "Session not found." });
      return;
    }
    if (socket.data.participantToken !== state.session.hostId) {
      ack({ ok: false, error: "Only the host can edit the poll queue." });
      return;
    }
    if (state.session.status !== "lobby") {
      ack({ ok: false, error: "Polls can only be removed before the session launches." });
      return;
    }

    const nextState = removePoll(state, payload.pollId);
    saveSession(nextState);
    ack({ ok: true });
    broadcastSessionState(io, nextState);
  });
}

// session:end was already in the event contract from Week 1 but never
// had a handler — the local-only demo (Week 2) called endSession()
// directly. Routed through runHostAction like the other host controls,
// since ending is itself a host-only state-machine transition.
function registerSessionEnd(io: AppServer, socket: AppSocket) {
  socket.on("session:end", (payload, ack) => {
    runHostAction(io, socket, payload.sessionId, ack, (state) => endSession(state));
  });
}

function registerSessionJoin(io: AppServer, socket: AppSocket) {
  socket.on("session:join", (payload, ack) => {
    const codeCheck = validateJoinCode(payload.joinCode);
    if (!codeCheck.valid || !codeCheck.normalizedCode) {
      ack({ ok: false, error: codeCheck.error ?? "Invalid session code." });
      return;
    }

    const state = getSessionByJoinCode(codeCheck.normalizedCode);
    if (!state) {
      ack({ ok: false, error: "No session found for that code." });
      return;
    }

    if (!payload.participantToken) {
      ack({ ok: false, error: "Missing participant token." });
      return;
    }

    const nextState = joinSession(state, {
      token: payload.participantToken,
      displayName: payload.displayName,
      joinedAt: new Date().toISOString(),
    });
    saveSession(nextState);

    const room = sessionRoom(nextState.session.joinCode);
    socket.join(room);
    socket.data.joinCode = nextState.session.joinCode;
    socket.data.participantToken = payload.participantToken;

    ack({ ok: true, session: nextState.session });

    broadcastSessionState(io, nextState);

    const roomSize = io.sockets.adapter.rooms.get(room)?.size ?? nextState.participants.length;
    io.to(room).emit("participant:count", { sessionId: nextState.session.id, count: roomSize });
  });
}

// vote:cast is intentionally NOT routed through runHostAction — any
// joined participant may vote, not just the host, and there's no
// per-poll caller-supplied identity to trust. The one piece of
// server-authoritative identity available is socket.data.participantToken,
// set by session:join and never touched again — so a vote is always
// attributed to whoever actually holds this socket, never to whatever
// participantToken the client puts in the payload. That's what makes
// "server-authoritative vote counts" (the project brief's own wording)
// actually true here, not just a comment.
function registerVoteCast(io: AppServer, socket: AppSocket) {
  socket.on("vote:cast", (payload, ack) => {
    const state = getSessionById(payload.sessionId);
    if (!state) {
      ack({ ok: false, error: "Session not found." });
      return;
    }

    if (!socket.data.participantToken || socket.data.joinCode !== state.session.joinCode) {
      ack({ ok: false, error: "Join the session before voting." });
      return;
    }

    try {
      const nextState = castVote(state, {
        pollId: payload.pollId,
        participantToken: socket.data.participantToken,
        optionIds: payload.optionIds,
        ratingValue: payload.ratingValue,
      });
      saveSession(nextState);
      ack({ ok: true });

      const room = sessionRoom(nextState.session.joinCode);
      const results = computeResults(nextState, payload.pollId);
      io.to(room).emit("results:update", results);
    } catch (err) {
      ack({ ok: false, error: reducerErrorMessage(err) });
    }
  });
}

// Host-only controls: launch / close / reveal each move the session
// state machine forward. Every one of them follows the same shape —
// look up the session, check the caller is the host, run a Week 2
// reducer, save, ack, broadcast — so they share the lookup/auth/error
// plumbing below instead of repeating it three times.
function registerPollControls(io: AppServer, socket: AppSocket) {
  socket.on("poll:launch", (payload, ack) => {
    runHostAction(io, socket, payload.sessionId, ack, (state) => launchPoll(state, payload.pollId));
  });

  socket.on("poll:close", (payload, ack) => {
    runHostAction(io, socket, payload.sessionId, ack, (state) => {
      if (state.session.currentPollId !== payload.pollId) {
        throw new NoActivePollError();
      }
      return closeVoting(state);
    });
  });

  socket.on("poll:reveal", (payload, ack) => {
    runHostAction(io, socket, payload.sessionId, ack, (state) => {
      if (state.session.currentPollId !== payload.pollId) {
        throw new NoActivePollError();
      }
      return revealResults(state);
    });
  });
}

// Shared by all three host actions above. `mutate` is one of Week 2's
// pure reducer calls (launchPoll / closeVoting / revealResults) — this
// function only handles the network/auth/persistence/broadcast parts
// around it, so the actual state-transition logic lives in exactly one
// place (lib/state/local-session-store.ts), not copy-pasted per event.
function runHostAction(
  io: AppServer,
  socket: AppSocket,
  sessionId: string,
  ack: Ack,
  mutate: (state: LocalSessionState) => LocalSessionState
) {
  const state = getSessionById(sessionId);
  if (!state) {
    ack({ ok: false, error: "Session not found." });
    return;
  }

  // The host is whichever socket joined with a participantToken that
  // matches the session's hostId (the host self-joins its own session
  // the same way a participant joins, per lib/state/local-session-store.ts's
  // createLocalSession). There's no separate host secret in the event
  // contract, so this is the only identity check available — a
  // stronger host credential is a Week 4+ hardening item, not a Week 3
  // gate (join/vote rate limiting and duplicate-vote enforcement are
  // the Week 3/4 integrity requirements the project brief calls out).
  if (socket.data.participantToken !== state.session.hostId) {
    ack({ ok: false, error: "Only the host can control this session." });
    return;
  }

  try {
    const nextState = mutate(state);
    saveSession(nextState);
    ack({ ok: true });
    broadcastSessionState(io, nextState);
  } catch (err) {
    ack({ ok: false, error: reducerErrorMessage(err) });
  }
}

function reducerErrorMessage(err: unknown): string {
  if (
    err instanceof PollNotFoundError ||
    err instanceof NoActivePollError ||
    err instanceof InvalidTransitionError ||
    err instanceof DuplicateVoteError
  ) {
    return err.message;
  }
  // Anything unrecognized is a bug, not a validation failure — don't
  // leak internals to the client, but do keep the class distinction
  // visible server-side via a rethrow-free log.
  console.error("[socket-server] unexpected error handling a socket event:", err);
  return "Something went wrong handling that action.";
}

// session:state carries the full snapshot (session + whichever poll is
// currently active, or null) so any client — including one that just
// reconnected — can resync from scratch instead of applying a diff.
// poll:status is the lighter-weight companion event for clients that
// only care about "did the poll I'm looking at change".
function broadcastSessionState(io: AppServer, state: LocalSessionState) {
  const room = sessionRoom(state.session.joinCode);
  const activePoll = state.polls.find((p) => p.id === state.session.currentPollId) ?? null;

  io.to(room).emit("session:state", { session: state.session, polls: state.polls, activePoll });

  if (activePoll) {
    io.to(room).emit("poll:status", { pollId: activePoll.id, status: activePoll.status });
  }
}
