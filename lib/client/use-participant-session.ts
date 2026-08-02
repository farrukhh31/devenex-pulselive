"use client";

// Mirrors use-host-session.ts on the participant side: join once, then
// let session:state / results:update broadcasts drive everything. The
// one thing the server never echoes back is "what did *I* vote" (it
// only ever sends aggregate PollResults), so myVote is tracked in
// plain state the moment vote:cast acks ok.

import { useCallback, useEffect, useRef, useState } from "react";
import { getSocket } from "@/lib/client/socket";
import { getParticipantToken } from "@/lib/client/participant-token";
import type { Poll, PollResults } from "@/lib/types/poll";
import type { Session } from "@/lib/types/session";

export interface ParticipantSessionState {
  isConnecting: boolean;
  hasJoined: boolean;
  isJoining: boolean;
  joinError: string | undefined;
  voteError: string | undefined;
  session: Session | null;
  activePoll: Poll | null;
  results: PollResults | null;
  myVote: string[] | number | null;
  hasVotedCurrentPoll: boolean;
  participantCount: number;
  join: (displayName?: string) => void;
  vote: (optionIds?: string[], ratingValue?: number) => void;
}

export function useParticipantSession(joinCode: string): ParticipantSessionState {
  const socket = getSocket();
  const tokenRef = useRef<string>(getParticipantToken());

  // Initial value already accounts for a socket that connected before
  // this hook mounted — the "connect" listener below only needs to
  // handle a socket that connects *after* mount.
  const [isConnecting, setIsConnecting] = useState(!socket.connected);
  const [hasJoined, setHasJoined] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | undefined>(undefined);
  const [voteError, setVoteError] = useState<string | undefined>(undefined);
  const [session, setSession] = useState<Session | null>(null);
  const [activePoll, setActivePoll] = useState<Poll | null>(null);
  const [results, setResults] = useState<PollResults | null>(null);
  const [participantCount, setParticipantCount] = useState(0);
  // pollId -> what I voted, so results already revealed while this tab
  // is open still show "your vote" correctly.
  const [votes, setVotes] = useState<Record<string, string[] | number>>({});

  useEffect(() => {
    function onConnect() {
      setIsConnecting(false);
    }
    function onDisconnect() {
      setIsConnecting(true);
    }
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, [socket]);

  useEffect(() => {
    function onSessionState(payload: { session: Session; polls: Poll[]; activePoll: Poll | null }) {
      // Only react to broadcasts for the session we actually joined —
      // a stray event from a previous join code (e.g. this hook
      // re-mounting on a route change) should never leak in.
      setSession((prev) => (prev && payload.session.id !== prev.id ? prev : payload.session));
      setActivePoll(payload.activePoll);
    }
    function onResultsUpdate(payload: PollResults) {
      setResults(payload);
    }
    function onParticipantCount(payload: { count: number }) {
      setParticipantCount(payload.count);
    }

    socket.on("session:state", onSessionState);
    socket.on("results:update", onResultsUpdate);
    socket.on("participant:count", onParticipantCount);
    return () => {
      socket.off("session:state", onSessionState);
      socket.off("results:update", onResultsUpdate);
      socket.off("participant:count", onParticipantCount);
    };
  }, [socket]);

  const join = useCallback(
    (displayName?: string) => {
      setIsJoining(true);
      socket.emit(
        "session:join",
        { joinCode, participantToken: tokenRef.current, displayName },
        (res) => {
          setIsJoining(false);
          if (res.ok) {
            setJoinError(undefined);
            setHasJoined(true);
            setSession(res.session);
          } else {
            setJoinError(res.error);
          }
        }
      );
    },
    [socket, joinCode]
  );

  const vote = useCallback(
    (optionIds?: string[], ratingValue?: number) => {
      if (!session || !activePoll) return;
      const pollId = activePoll.id;
      socket.emit(
        "vote:cast",
        {
          sessionId: session.id,
          pollId,
          participantToken: tokenRef.current,
          optionIds,
          ratingValue,
        },
        (res) => {
          if (res.ok) {
            setVoteError(undefined);
            setVotes((prev) => ({ ...prev, [pollId]: ratingValue ?? optionIds ?? [] }));
          } else {
            setVoteError(res.error);
          }
        }
      );
    },
    [socket, session, activePoll]
  );

  // Results only ever apply to the poll they were computed for — a
  // stale results:update from the previous poll should never render
  // against the poll that's active now.
  const visibleResults = results && activePoll && results.pollId === activePoll.id ? results : null;
  const myVote = activePoll ? votes[activePoll.id] ?? null : null;
  const hasVotedCurrentPoll = activePoll ? activePoll.id in votes : false;

  return {
    isConnecting,
    hasJoined,
    isJoining,
    joinError,
    voteError,
    session,
    activePoll,
    results: visibleResults,
    myVote,
    hasVotedCurrentPoll,
    participantCount,
    join,
    vote,
  };
}
